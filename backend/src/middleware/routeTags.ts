import type { ObjectSchema } from 'joi';

/**
 * What a route-guard middleware says about itself, so the OpenAPI generator
 * can read it back off the Express router stack. A WeakMap keeps the tag off
 * the function object, so the middleware behaves exactly as before.
 */
export type RouteTag =
  | { kind: 'validate'; source: 'body' | 'params' | 'query'; schema: ObjectSchema }
  | { kind: 'capability'; capability: string };

const tags = new WeakMap<object, RouteTag>();

export function tagMiddleware<T extends object>(middleware: T, tag: RouteTag): T {
  tags.set(middleware, tag);
  return middleware;
}

export function getRouteTag(middleware: unknown): RouteTag | undefined {
  return typeof middleware === 'function' ? tags.get(middleware) : undefined;
}
