import type { Express } from 'express';
import authMiddleware from '../middleware/auth';
import { getRouteTag } from '../middleware/routeTags';
import { joiToJsonSchema, type JsonSchema } from './joiToJsonSchema';

// Express 4 keeps these on the router stack; they are not in @types/express.
type Layer = {
  handle: unknown;
  method?: string;
  route?: { path: unknown; methods: Record<string, boolean>; stack: Layer[] };
  regexp?: RegExp & { fast_slash?: boolean };
  keys?: Array<{ name: string }>;
};

// A middleware mounted at `prefix` guards every route at or below it.
type Guard = { prefix: string; secured?: boolean; capability?: string };

type Operation = {
  parameters?: Array<Record<string, unknown>>;
  requestBody?: unknown;
  security?: Array<Record<string, string[]>>;
  'x-capability'?: string;
  responses: Record<string, unknown>;
};

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string };
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: Record<string, unknown> };
}

const API_PREFIX = '/api';
const ALL_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

// Recover the mount path from the regexp Express 4 builds for `use(path, ...)`.
function mountPath(layer: Layer): string {
  if (!layer.regexp || layer.regexp.fast_slash) return '';
  const keys = [...(layer.keys ?? [])];
  return layer.regexp.source
    .replace(/^\^/, '')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
    .replace(/\(\?:\(\[\^\\\/\]\+\?\)\)/g, () => `:${keys.shift()?.name ?? 'param'}`)
    .replace(/\\(.)/g, '$1');
}

function covers(guard: Guard, path: string): boolean {
  return !guard.prefix || path === guard.prefix || path.startsWith(`${guard.prefix}/`);
}

function buildOperation(fullPath: string, handlers: unknown[], guards: Guard[]): Operation {
  const applicable = guards.filter((g) => covers(g, fullPath));
  const params = new Map<string, Record<string, unknown>>();
  for (const [, name] of fullPath.matchAll(/:(\w+)/g)) {
    params.set(`path:${name}`, { name, in: 'path', required: true, schema: { type: 'string' } });
  }
  let requestBody: unknown;
  let secured = applicable.some((g) => g.secured);
  let capability = applicable.map((g) => g.capability).filter(Boolean).pop();

  for (const handler of handlers) {
    if (handler === authMiddleware) secured = true;
    const tag = getRouteTag(handler);
    if (tag?.kind === 'capability') capability = tag.capability;
    if (tag?.kind !== 'validate') continue;
    const schema = joiToJsonSchema(tag.schema) as {
      properties?: Record<string, JsonSchema>;
      required?: string[];
    };
    if (tag.source === 'body') {
      requestBody = { content: { 'application/json': { schema } } };
      continue;
    }
    const location = tag.source === 'params' ? 'path' : 'query';
    for (const [name, propSchema] of Object.entries(schema.properties ?? {})) {
      if (location === 'path' && !params.has(`path:${name}`)) continue;
      params.set(`${location}:${name}`, {
        name,
        in: location,
        required: location === 'path' || (schema.required ?? []).includes(name),
        schema: propSchema,
      });
    }
  }

  const op: Operation = { responses: { default: { description: 'Response' } } };
  if (params.size) {
    op.parameters = [...params.values()].sort(
      (a, b) =>
        String(a.in).localeCompare(String(b.in)) || String(a.name).localeCompare(String(b.name)),
    );
  }
  if (requestBody) op.requestBody = requestBody;
  if (secured) op.security = [{ bearerAuth: [] }];
  if (capability) op['x-capability'] = capability;
  return op;
}

function walk(
  stack: Layer[],
  prefix: string,
  inherited: Guard[],
  out: Array<{ path: string; method: string; op: Operation }>,
): void {
  const guards = [...inherited];
  for (const layer of stack) {
    const route = layer.route;
    if (route) {
      if (typeof route.path !== 'string') continue;
      const fullPath = prefix + route.path;
      const handlers = route.stack.map((l) => l.handle);
      const methods = route.methods._all
        ? ALL_METHODS
        : Object.keys(route.methods).filter((m) => route.methods[m]);
      for (const method of methods) {
        out.push({ path: fullPath, method, op: buildOperation(fullPath, handlers, guards) });
      }
      continue;
    }
    const child = (layer.handle as { stack?: Layer[] } | undefined)?.stack;
    const mounted = prefix + mountPath(layer);
    if (Array.isArray(child)) {
      walk(child, mounted, guards, out);
      continue;
    }
    const tag = getRouteTag(layer.handle);
    if (layer.handle === authMiddleware) guards.push({ prefix: mounted, secured: true });
    else if (tag?.kind === 'capability') guards.push({ prefix: mounted, capability: tag.capability });
  }
}

export function generateOpenApi(app: Express): OpenApiDocument {
  const found: Array<{ path: string; method: string; op: Operation }> = [];
  // Express 4 creates the router lazily; an app with no routes has none.
  const stack = (app as unknown as { _router?: { stack: Layer[] } })._router?.stack ?? [];
  walk(stack, '', [], found);

  // Express serves "/users" and "/users/" the same, so a router root route
  // mounted under a prefix must not surface as "/users/". When two layers then
  // land on one path + method, the first registered wins, as it does in Express.
  const unique = new Map<string, { path: string; method: string; op: Operation }>();
  for (const entry of found) {
    const path = entry.path.length > 1 ? entry.path.replace(/\/+$/, '') || '/' : entry.path;
    const key = `${entry.method} ${path}`;
    if (!unique.has(key)) unique.set(key, { ...entry, path });
  }

  const paths: Record<string, Record<string, Operation>> = {};
  // Sorted so the output does not depend on registration order.
  const sorted = [...unique.values()].sort(
    (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method),
  );
  for (const { path, method, op } of sorted) {
    if (path !== API_PREFIX && !path.startsWith(`${API_PREFIX}/`)) continue;
    const relative = (path.slice(API_PREFIX.length) || '/').replace(/:(\w+)/g, '{$1}');
    (paths[relative] ??= {})[method] = op;
  }

  return {
    openapi: '3.0.3',
    info: { title: 'Business Lab API', version: '1.0.0' },
    servers: [{ url: API_PREFIX }],
    paths,
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
  };
}
