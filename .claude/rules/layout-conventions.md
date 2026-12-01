---
paths:
  - "backend/src/**"
  - "frontend/src/**"
  - "apps/**"
  - "docs/**"
  - "start.sh"
---

## Layout

| Path | What |
|---|---|
| `backend/src/config/services.ts` | The service registry — the allowlist of every manageable app. Start here when you add an app. |
| `backend/src/services/` | The business logic: running compose, exposure, backup, and making the per-app config. |
| `backend/src/routes/` | The Express routes, kept thin. |
| `frontend/src/app/` | The Angular 21 standalone components, on Bootstrap 5. |
| `apps/<name>/` | One compose project per app: `docker-compose.yml`, `.env.example`, and the gitignored `.env` and `data/`. |
| `docs/` | The operator docs — keep `ports.md`, `app-credentials.md`, `first-run.md` and `licences.md` current, not dreamt up. |
| `start.sh` | Host bootstrap: the daemon config, the port allocation and the first run. |
| `plan-index.md` | The generated map of `plan.md` — the section title and the `sed` range for each section. |

## Conventions

- **Tests** live beside the code as `*.test.ts` (vitest, backend). They cover parse/derive logic; there is no test for Docker itself.
- **Comments explain why, not what.** This codebase leans on them heavily — a non-obvious port pin, a dependency order, and a workaround for upstream behaviour all get a sentence saying what breaks without them. Match that.
- **Ports** follow `docs/ports.md`: the core stack uses `10000`–`10099`, and managed apps use `10100`+ alphabetically in tens. Anything below `10000` is deliberate and documented (NPM `80`/`443`, Pi-hole `53`, Home Assistant `8123`) — the allocator only manages compose defaults of `>= 10000`.
- **Adding an app**: a compose file + `.env.example` in `apps/<name>/`, an entry in `services.ts`, a port per the scheme, and rows in `docs/ports.md`, `docs/app-credentials.md` **and `docs/licences.md`** (the licence check is mandatory; AGPL/fair-code/source-available/non-software ToS means it does not go in).
- **Exposure is automatic** (`plan.md` §331). There is no per-app toggle and no `PUT …/exposure`; `ensureAutoExposure()` sets `enabled` from `getExposability()`. `lanOnly` and `overlayOnly` stay off the tunnel.
- **Exposed running apps get a Home Page tile** from `homepageConfig.ts`; the `homepage.*` compose label (`group`, `name`, `icon`, `description`, `href`) is mandatory, and `hideFromHomePage: true` for a support-only app.
- **Dependencies** in `services.ts`: `dependsOn` = cannot boot without it (blocks the start); `requires` = needed for its job (warns only). Never declare `nginx-proxy-manager`.
- The full rules for the last four: `docs/app-conventions.md`.
