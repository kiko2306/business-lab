import { describe, it, expect, vi } from 'vitest';
import express, { Router, type RequestHandler } from 'express';
import Joi from 'joi';

// Keep auth / capability imports from reaching the DB or JWT config at load.
vi.mock('../services/userRoles', () => ({
  getUserRoles: vi.fn(),
  getUserCapabilities: vi.fn(),
}));
vi.mock('../utils/jwt', () => ({ verifyAccessToken: vi.fn() }));
vi.mock('../utils/recovery', () => ({
  isRecoveryModeEnabled: vi.fn(),
  isLocalRequest: vi.fn(),
}));

import authMiddleware from '../middleware/auth';
import { requireCapability } from '../middleware/requireCapability';
import { validateBody, validateParams, validateQuery } from '../middleware/validation';

// API under test (T1):
//   generateOpenApi(app: express.Express): OpenApiDocument  in ./generate
// The walker reads the Express router stack of `app`, lists only routes under
// the `/api` mount (paths relative to servers[0].url === '/api'), and reads
// tags that validateBody/Params/Query and requireCapability put on the
// middleware they return. authMiddleware is recognised by identity.
import { generateOpenApi } from './generate';

const ok: RequestHandler = (_req, res) => {
  res.json({});
};

type Op = {
  parameters?: Array<{ name: string; in: string; required?: boolean; schema?: unknown }>;
  requestBody?: { content: { 'application/json': { schema: Record<string, unknown> } } };
  security?: Array<Record<string, string[]>>;
  'x-capability'?: string;
  responses: Record<string, unknown>;
};
type Doc = {
  openapi: string;
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, Op>>;
};

function build(setup: (api: Router, app: express.Express) => void): Doc {
  const app = express();
  const api = Router();
  setup(api, app);
  app.use('/api', api);
  return generateOpenApi(app) as unknown as Doc;
}

describe('generateOpenApi', () => {
  it('emits OpenAPI 3.0.3 with servers url /api', () => {
    const doc = build((api) => api.get('/ping', ok));
    expect(doc.openapi).toBe('3.0.3');
    expect(doc.servers).toEqual([{ url: '/api' }]);
    expect(doc.paths['/ping']?.get).toBeDefined();
  });

  it('gives every operation a default response', () => {
    const doc = build((api) => api.get('/ping', ok));
    expect(doc.paths['/ping'].get.responses.default).toBeDefined();
  });

  it('converts :id to {id} and adds a path parameter entry', () => {
    const doc = build((api) => api.get('/apps/:id', ok));
    const op = doc.paths['/apps/{id}'].get;
    expect(doc.paths['/apps/:id']).toBeUndefined();
    expect(op.parameters).toContainEqual(
      expect.objectContaining({ name: 'id', in: 'path', required: true }),
    );
  });

  it('lists several methods on one path', () => {
    const doc = build((api) => {
      api.get('/things', ok);
      api.post('/things', ok);
    });
    expect(Object.keys(doc.paths['/things']).sort()).toEqual(['get', 'post']);
  });

  it('builds the request body schema from validateBody, with required keys', () => {
    const schema = Joi.object({
      name: Joi.string().required(),
      count: Joi.number(),
    });
    const doc = build((api) => api.post('/things', validateBody(schema), ok));
    const body = doc.paths['/things'].post.requestBody!.content['application/json'].schema;
    expect(body.type).toBe('object');
    expect(Object.keys(body.properties as object).sort()).toEqual(['count', 'name']);
    expect(body.required).toEqual(['name']);
  });

  it('builds query parameters from validateQuery', () => {
    const schema = Joi.object({ page: Joi.number().min(1), q: Joi.string().required() });
    const doc = build((api) => api.get('/search', validateQuery(schema), ok));
    const params = doc.paths['/search'].get.parameters!;
    expect(params).toContainEqual(expect.objectContaining({ name: 'page', in: 'query' }));
    const q = params.find((p) => p.name === 'q' && p.in === 'query');
    expect(q).toBeDefined();
    expect(q!.required).toBe(true);
    const page = params.find((p) => p.name === 'page');
    expect(page!.required).toBeFalsy();
  });

  it('uses validateParams to describe path parameters', () => {
    const schema = Joi.object({ id: Joi.string().pattern(/^[a-z-]+$/).required() });
    const doc = build((api) => api.get('/apps/:id', validateParams(schema), ok));
    const p = doc.paths['/apps/{id}'].get.parameters!.find((x) => x.name === 'id');
    expect(p).toMatchObject({ in: 'path', required: true });
    expect(p!.schema).toMatchObject({ type: 'string', pattern: '^[a-z-]+$' });
  });

  it('marks a route with authMiddleware at route level as bearer secured', () => {
    const doc = build((api) => {
      api.get('/secure', authMiddleware, ok);
      api.get('/open', ok);
    });
    expect(doc.paths['/secure'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(doc.paths['/open'].get.security).toBeUndefined();
  });

  it('marks routes behind router.use(authMiddleware) as bearer secured', () => {
    const doc = build((api) => {
      api.get('/before', ok);
      api.use(authMiddleware);
      api.get('/after', ok);
    });
    expect(doc.paths['/after'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(doc.paths['/before'].get.security).toBeUndefined();
  });

  it('marks routes in a sub-router mounted after authMiddleware as secured', () => {
    const doc = build((api) => {
      const child = Router();
      child.get('/inner', ok);
      api.use('/child', authMiddleware, child);
    });
    expect(doc.paths['/child/inner'].get.security).toEqual([{ bearerAuth: [] }]);
  });

  it('marks routes secured by app.use("/api", authMiddleware, router)', () => {
    const app = express();
    const api = Router();
    api.get('/x', ok);
    app.use('/api', authMiddleware, api);
    const doc = generateOpenApi(app) as unknown as Doc;
    expect(doc.paths['/x'].get.security).toEqual([{ bearerAuth: [] }]);
  });

  it('declares the bearerAuth security scheme in components', () => {
    const doc = build((api) => api.get('/secure', authMiddleware, ok)) as unknown as {
      components: { securitySchemes: Record<string, unknown> };
    };
    expect(doc.components.securitySchemes.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
  });

  it('adds x-capability from requireCapability', () => {
    const doc = build((api) => {
      api.post('/start', authMiddleware, requireCapability('apps:control'), ok);
      api.get('/plain', authMiddleware, ok);
    });
    expect(doc.paths['/start'].post['x-capability']).toBe('apps:control');
    expect(doc.paths['/plain'].get['x-capability']).toBeUndefined();
  });

  it('reads x-capability applied at mount level', () => {
    const doc = build((api) => {
      const child = Router();
      child.get('/inner', ok);
      api.use('/admin', authMiddleware, requireCapability('settings:manage'), child);
    });
    expect(doc.paths['/admin/inner'].get['x-capability']).toBe('settings:manage');
  });

  it('lists only routes under the /api mount, relative to /api', () => {
    const app = express();
    const api = Router();
    api.get('/inside', ok);
    app.use('/api', api);
    app.use('/dup', api); // unprefixed duplicate-style mount, not documented
    app.get('/health', ok);
    const doc = generateOpenApi(app) as unknown as Doc;
    expect(Object.keys(doc.paths)).toEqual(['/inside']);
  });

  it('drops the trailing slash of a router root route mounted under a prefix', () => {
    const doc = build((api) => {
      const child = Router();
      child.get('/', ok);
      api.use('/users', child);
    });
    expect(doc.paths['/users']?.get).toBeDefined();
    expect(doc.paths['/users/']).toBeUndefined();
  });

  it('keeps the first registered operation when two layers yield the same path and method', () => {
    const app = express();
    const child = Router();
    child.get('/', ok);
    app.get('/api/x', ok);
    app.use('/api/x', authMiddleware, child);
    const doc = generateOpenApi(app) as unknown as Doc;
    expect(Object.keys(doc.paths)).toEqual(['/x']);
    expect(Object.keys(doc.paths['/x'])).toEqual(['get']);
    expect(doc.paths['/x'].get.security).toBeUndefined();
  });

  it('is deterministic: two runs are deep-equal and serialise identically', () => {
    const make = () =>
      build((api) => {
        api.post('/b', authMiddleware, validateBody(Joi.object({ z: Joi.string().required() })), ok);
        api.get('/a/:id', ok);
        api.get('/c', validateQuery(Joi.object({ y: Joi.number(), x: Joi.string() })), ok);
      });
    const one = make();
    const two = make();
    expect(two).toEqual(one);
    expect(JSON.stringify(two)).toBe(JSON.stringify(one));
  });

  it('is independent of route registration order', () => {
    const a = build((api) => {
      api.get('/a', ok);
      api.get('/b', ok);
    });
    const b = build((api) => {
      api.get('/b', ok);
      api.get('/a', ok);
    });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('converts an unknown Joi type in a body schema to {}', () => {
    const doc = build((api) =>
      api.post('/blob', validateBody(Joi.object({ data: Joi.binary() })), ok),
    );
    const body = doc.paths['/blob'].post.requestBody!.content['application/json'].schema as {
      properties: Record<string, unknown>;
    };
    expect(body.properties.data).toEqual({});
  });
});
