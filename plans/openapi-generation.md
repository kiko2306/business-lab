# Generate the OpenAPI spec from the backend routes

Status: spec agreed 2026-12-01, tickets below. Source: TODO.md item "Regenerate docs/openapi.yaml from the backend routes", audit Q53 (plans/audit-questions.md:129).

## Problem

`docs/openapi.yaml` is hand-written, documents 27 of the backend's ~107 endpoints, and drifts every time a route changes. Nothing checks it.

## Decisions (grill, 2026-12-01)

1. Keep a spec, generated from the code rather than written by hand.
2. No new dependency. A generator walks the Express router stack (method, path, middleware chain) and converts Joi schemas via `schema.describe()` into JSON Schema. `validateBody`, `validateParams`, `validateQuery` (backend/src/middleware/validation.ts:326-328) and `requireCapability` (backend/src/middleware/requireCapability.ts:15) tag the middleware they return with their schema / capability so the walker can read them. `authMiddleware` (backend/src/middleware/auth.ts:10) is recognised by identity.
3. Scope per operation: path (Express `:id` becomes `{id}`), method, path parameters, request body and query schemas, security (bearer auth when `authMiddleware` is in the chain, mount-level or route-level) and `x-capability` when `requireCapability` is. No response schemas (none exist in code); each operation gets a plain `default` response.
4. Document only the `/api` mount: `servers: [{ url: /api }]`. The unprefixed duplicate mounts (backend/src/index.ts ROUTE_PREFIXES) are not listed.
5. Output is `docs/openapi.json` (OpenAPI 3.0.3, stable key order, 2-space indent, trailing newline). `docs/openapi.yaml` is deleted; README.md:42 and docs/two-factor.md:115 link the JSON file.
6. Drift check: a vitest test builds the app, generates the spec and compares it with the checked-in `docs/openapi.json`; it fails with a message naming the command to regenerate. It runs in the existing CI `backend` job (`npm test`). A new `./scripts/check.sh backend openapi` target rewrites the file.

## Constraints

- Building the app for the generator must not listen on a port, open the DB or touch Docker. If `backend/src/index.ts` does any of that on import, extract an app factory (for example `createApp()`) that `index.ts` then uses; behaviour of the running server must not change.
- Joi conversion covers what `validation.ts` actually uses (object, string, number, boolean, array, valid/allow, required/optional, min/max, pattern, email); anything unrecognised becomes `{}` rather than failing.
- Generated output must be deterministic (same input, byte-identical file).

## Tickets

### T1 - Generator module

Tag the middleware returned by `validateBody/Params/Query` and `requireCapability`. Add `backend/src/openapi/` with a function that takes an Express app and returns the OpenAPI object, plus the Joi-to-JSON-Schema converter. Tests use a small fixture Express app (not the real one): path param conversion, body/query schema, auth and capability detection on route and mount level, `/api` prefix filtering, deterministic output, unknown Joi type falls back to `{}`.

### T2 - Wire it to the real app, drift check, docs

App factory if needed (see Constraints). Drift test against `docs/openapi.json`. `scripts/check.sh backend openapi` target that writes the file. Generate and commit `docs/openapi.json`, delete `docs/openapi.yaml`, update README.md and docs/two-factor.md links, `.claude/rules/commands.md` and CLAUDE.md check-target lists. Delete the TODO.md item, append a plan.md section, re-run `./scripts/plan-index.sh`.
