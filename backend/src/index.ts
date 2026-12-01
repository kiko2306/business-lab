import './loadEnv';
import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { isSameOrigin } from './utils/corsOrigin';
import { installProcessHandlers } from './utils/processHandlers';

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
import { ensureSchema } from './startup';
import authMiddleware from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import setupModeMiddleware from './middleware/setupMode';
import { requireCapability } from './middleware/requireCapability';
import { initWebSocket, sseHandler } from './services/realtime';
import { startupLogsHandler } from './services/serviceLogs';
import { startBackupScheduler } from './services/backupScheduler';
import { startKopiaRcloneKeepalive } from './services/kopiaClient';
import { reconcileRemovedServices } from './services/exposure';
import { syncAutheliaAccessControlSafe } from './services/autheliaAccessControl';
import { syncAutheliaOidcClientsSafe } from './services/autheliaOidcClients';
import { reconcileRemovedAppProjects } from './services/removedAppCleanup';
import { startExposureReconciler } from './services/exposureReconciler';
import { startDocusealSignedCopySweeper } from './services/docusealSignedCopy';
import { startCriticalServiceHealthMonitor } from './services/criticalServiceHealth';
import { regenerateHomepageServices } from './services/homepageConfig';
import { ensureCoreSidecars, startSelfUpdateCheckSweeper } from './services/selfUpdate';
import { startAuditLogPurgeSweeper } from './utils/audit';
import { startHostLanIpRefresh } from './services/networkScan';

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
const PORT = process.env.PORT || 3000;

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

/**
 * Everything that is not the schema: Docker-touching boot work, the reconcilers
 * and the sweepers. Runs *after* `listen`, deliberately — an exposure reconcile
 * talks to Cloudflare and `ensureCoreSidecars` runs compose, so holding
 * readiness on them would trade a startup race for a minutes-long dark window.
 */
function startBackgroundWork(): void {
  // Also on boot, not just after an update: a host that already pulled the commit
  // adding a core sidecar (and only ever ran the Update page) has none yet.
  ensureCoreSidecars().catch((err: Error) => {
    console.error('Unable to ensure core sidecars:', err.message);
  });
  startBackupScheduler();
  startKopiaRcloneKeepalive();
  // An app dropped from the registry keeps its NPM proxy host and Cloudflare
  // hostname otherwise, with no page left in the dashboard to switch them off.
  reconcileRemovedServices().catch((err: Error) => {
    console.error('Unable to reconcile exposure for removed services:', err.message);
  });
  // Auto-exposure (§331) can create a service_exposure row on a start that
  // didn't itself regenerate Authelia's rules (or the rules were hand-edited).
  // Re-assert them once on boot so every enabled hostname has its access_control
  // rule + OIDC client before the first request — idempotent, restarts Authelia
  // only if the block moved.
  syncAutheliaAccessControlSafe('boot', null).catch(() => {});
  syncAutheliaOidcClientsSafe('boot', null).catch(() => {});
  // Exposure is only half of it: a removed app's containers keep running as an
  // unmanaged Compose project and its gitignored apps/<name>/data + .env stay on
  // disk. Tear both down once on boot.
  reconcileRemovedAppProjects().catch((err: Error) => {
    console.error('Unable to clean up removed app projects:', err.message);
  });
  // Then, on a slow cadence, re-assert every still-exposed service against the
  // live NPM/Cloudflare state so hand-edits or a rotated token that broke
  // provisioning get caught and fixed instead of sitting silently broken.
  startExposureReconciler();
  // DocuSeal signed PDFs → shared signed/ folder, hourly while running (§872).
  startDocusealSignedCopySweeper();
  // Tailscale/NetBird: auto-restart after repeated external-reachability
  // failures — the fast-cadence counterpart to the exposure reconciler above,
  // independent of Uptime Kuma's own monitors so the recovery path doesn't go
  // dark if Uptime Kuma itself is down (§443).
  startCriticalServiceHealthMonitor();
  // The Home Page's services.yaml is otherwise only rewritten on a start/stop or
  // an exposure toggle — so a backend restart after app state changed (or a
  // fresh deploy) would leave it stale. Reconcile it once on boot. Best-effort
  // inside the helper (§114).
  regenerateHomepageServices();
  startSelfUpdateCheckSweeper();
  startAuditLogPurgeSweeper();
  startHostLanIpRefresh();
}

// Once, at startup: a rejected background promise is logged, not fatal.
installProcessHandlers();

// The schema first, then the port. These used to be a dozen unawaited
// `ensure*().catch(log)` calls with `app.listen` on the next line, so a request
// arriving in the first moments of a boot — or of the boot after an upgrade that
// adds a table — could hit a table that wasn't there yet (plan.md §884 item 3).
// `ensureSchema` never rejects: a broken migration logs which one it was and the
// API still comes up, because an operator needs the Update panel reachable to
// fix it.
void ensureSchema().then(() => {
  const server = app.listen(PORT, () => {
    console.log(`Homelab backend listening on port ${PORT}`);
  });
  initWebSocket(server);
  startBackgroundWork();
});
