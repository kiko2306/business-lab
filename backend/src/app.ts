import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { isSameOrigin } from './utils/corsOrigin';

import authRouter from './routes/auth';
import servicesRouter from './routes/services';
import settingsRouter from './routes/settings';
import auditRouter from './routes/audit';
import backupRouter from './routes/backup';
import healthRouter from './routes/health';
import recoveryRouter from './routes/recovery';
import usersRouter from './routes/users';
import networkRouter from './routes/network';
import selfUpdateRouter from './routes/selfUpdate';
import socialRouter from './routes/social';
import subscriberAdminRouter from './routes/subscriberAdmin';
import accessRequestsRouter from './routes/accessRequests';
import subscribersRouter from './routes/subscribers';
import { getAppVersion } from './version';
import authMiddleware from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import setupModeMiddleware from './middleware/setupMode';
import { requireCapability } from './middleware/requireCapability';
import { sseHandler } from './services/realtime';
import { startupLogsHandler } from './services/serviceLogs';

/**
 * Builds the Express app and mounts every route. Nothing here listens, touches
 * the database or starts background work, so the OpenAPI generator and its
 * drift test can build the real app without a running stack. index.ts owns
 * boot (schema, listen, websocket, schedulers).
 */
export function createApp(): Express {
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' },
  });
  const streamLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many stream requests, please try again later' },
  });
  // The shell header polls /health/system every 5s on every page (§455/§456) —
  // 12 req/min just from that, continuously, for as long as a tab is open. On
  // the shared apiLimiter (200/15min, ~13/min average) that alone crowded out
  // real requests (creating a user, loading the Users page) with 429s. Same
  // fix as the SSE/log streams above: split continuous, expected polling onto
  // its own generous budget instead of sharing one with occasional mutations.
  const healthLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' },
  });

  const app = express();

  // Exactly one proxy hop sits in front of this container: the frontend's
  // nginx, which resolves the real client (tunnel or LAN) and *overwrites*
  // X-Forwarded-For with it (frontend/nginx.conf, §516). So express-rate-limit
  // and req.ip trust that single entry. Override via TRUST_PROXY if
  // the deployment adds more hops (e.g. an additional load balancer). Numeric
  // values must be passed as an actual Number — express-rate-limit treats a
  // numeric *string* as a trusted IP/subnet rather than a hop count.
  const trustProxySetting = process.env.TRUST_PROXY;
  app.set(
    'trust proxy',
    trustProxySetting !== undefined && trustProxySetting !== '' && !Number.isNaN(Number(trustProxySetting))
      ? Number(trustProxySetting)
      : trustProxySetting || 1
  );

  // Extra origins to allow beyond same-origin — a separately-hosted frontend
  // (e.g. `ng serve` in local dev, talking to a deployed backend). Empty by
  // default: the normal deployment shape is the frontend's own nginx proxying
  // /api same-origin (frontend/nginx.conf), which every request below already
  // covers without needing this list populated at all.
  const allowedOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  // A static origin allowlist can't be right for this deployment shape: the
  // dashboard is legitimately reachable at several different origins — a LAN
  // IP, the public Cloudflare hostname, `localhost` on the host itself — none
  // of which is knowable in advance. Browsers send `Origin` on same-origin
  // POST/PUT/DELETE requests too (not just cross-origin ones), so comparing it
  // against a fixed value previously rejected the dashboard's own same-origin
  // login from anywhere but whatever one hostname happened to be configured
  // (plan.md §286 — this used to fall back to API_URL, then to a `ng serve`
  // dev default, matching essentially nothing in production). isSameOrigin
  // (utils/corsOrigin.ts) recognizes same-origin by comparing Origin's host
  // against the request's own Host header instead; the static allowlist above
  // is only for a genuinely different origin (a separately-hosted frontend).
  const corsOptionsDelegate: cors.CorsOptionsDelegate<Request> = (req, callback) => {
    const origin = req.headers.origin;
    const allow = !origin || allowedOrigins.includes(origin) || isSameOrigin(origin, req.get('host'));
    callback(null, {
      origin: allow,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
      credentials: false,
    });
  };

  const mutationLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method),
    message: { error: 'Too many mutation requests, please try again later' },
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(cors(corsOptionsDelegate));
  app.use(express.json({ limit: process.env.REQUEST_BODY_LIMIT || '32kb' }));
  // subscribers.ts's POST is meant to be called as a plain HTML
  // <form method="post">, whose default enctype is urlencoded, not JSON.
  app.use(express.urlencoded({ extended: false, limit: process.env.REQUEST_BODY_LIMIT || '32kb' }));
  app.use(mutationLimiter);

  // Health check — always available
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', version: getAppVersion(), timestamp: new Date().toISOString() });
  });

  // Ping check — always available, unauthenticated
  app.get('/ping', (_req: Request, res: Response) => {
    res.status(200).json({ statusCode: 200, message: 'Pong' });
  });

  // App version — public, unauthenticated. Powers the "Business Lab vX.Y.Z"
  // line in the dashboard footer; read live from the repo-root VERSION file on
  // each request (plan.md §343) so a version-only deploy is a bare `git pull`
  // with no rebuild or restart.
  app.get(['/version', '/api/version'], (_req: Request, res: Response) => {
    res.json({ version: getAppVersion() });
  });

  // Every router is served both at the root (e.g. /auth/login) and under /api
  // (e.g. /api/auth/login). /api is what the dashboard's nginx proxies. The bare
  // prefix stays for a deployment that sets API_URL (.env.example, baked into the
  // frontend build): the frontend then addresses the backend directly at its root,
  // with no /api segment (frontend/src/app/core/api.ts). Dropping it would break
  // those deployments for the cost of ~20 non-matching prefix checks per request
  // (plan.md §902).
  const ROUTE_PREFIXES = ['', '/api'];

  const protectedGate = () => [apiLimiter, setupModeMiddleware(false), authMiddleware];

  for (const prefix of ROUTE_PREFIXES) {
    // Auth routes (setup/login are partially gated inside the router)
    app.use(`${prefix}/auth`, authRouter);
    app.use(`${prefix}/recovery`, recoveryRouter);
    // Public, same reasoning as recovery above — see accessRequests.ts.
    app.use(`${prefix}/access-requests`, accessRequestsRouter);
    // Public, same reasoning — see subscribers.ts.
    app.use(`${prefix}/subscribers`, subscribersRouter);
    // The SSE stream authenticates via a short-lived ticket, so it must be
    // registered before the JWT gate below.
    app.get(`${prefix}/services/stream`, streamLimiter, sseHandler);
    // Same deal — the per-service startup log stream is ticket-authenticated.
    app.get(`${prefix}/services/:name/startup-logs`, streamLimiter, startupLogsHandler);

    // API root
    app.get(prefix || '/', ...protectedGate(), (_req: Request, res: Response) => {
      res.json({ message: 'Homelab API v1' });
    });

    // Remaining routes require setup to be complete and a valid JWT. Capability
    // gates (plan.md §149): the whole-router ones live here; `/services` and
    // `/settings` mix concerns, so those gate per-route inside the router.
    app.use(`${prefix}/services`, ...protectedGate(), servicesRouter);
    app.use(`${prefix}/settings`, ...protectedGate(), settingsRouter);
    app.use(`${prefix}/audit-logs`, ...protectedGate(), requireCapability('audit:view'), auditRouter);
    app.use(`${prefix}/backups`, ...protectedGate(), requireCapability('backups:manage'), backupRouter);
    app.use(`${prefix}/users`, ...protectedGate(), requireCapability('users:manage'), usersRouter);
    app.use(`${prefix}/network`, ...protectedGate(), requireCapability('settings:manage'), networkRouter);
    app.use(`${prefix}/self-update`, ...protectedGate(), requireCapability('system:update'), selfUpdateRouter);
    // Before /social, which would otherwise swallow /social/subscribers.
    app.use(`${prefix}/social/subscribers`, ...protectedGate(), requireCapability('settings:manage'), subscriberAdminRouter);
    app.use(`${prefix}/social`, ...protectedGate(), requireCapability('settings:manage'), socialRouter);
    // Mounted after the public liveness probe above, so GET /health stays public
    // while GET /health/system and /health/thresholds remain protected. Its own
    // limiter, not apiLimiter — see healthLimiter above.
    app.use(`${prefix}/health`, healthLimiter, setupModeMiddleware(false), authMiddleware, healthRouter);
  }

  // Global error handler — see middleware/errorHandler.ts.
  app.use(errorHandler);

  return app;
}
