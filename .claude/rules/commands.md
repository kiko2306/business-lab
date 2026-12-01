---
paths:
  - "scripts/**"
  - "backend/**"
  - "frontend/**"
  - ".github/**"
---

## Commands

**There is no Node on this host** — everything runs in a container. Use `./scripts/check.sh backend <test|typecheck|openapi>` (`openapi` regenerates `docs/openapi.json`, which `spec.drift.test.ts` compares) or `./scripts/check.sh frontend <test|build>` (there is no backend build or frontend typecheck target). It finds the repo root itself; mounting `$PWD` directly breaks it, because some backend tests resolve a path up to the repo root. `frontend test` builds the `business-lab-frontend-test` image on first use (a plain `node:22` image is missing Chrome and the library that headless Chrome needs). Rebuild that image (`docker build -t business-lab-frontend-test -f frontend/Dockerfile.test frontend`) when the `puppeteer` version in `frontend/package-lock.json` changes — the `Dockerfile.test` pin must match the Chrome download.

Extra arguments after the task go to the test runner, to run only some specs: `./scripts/check.sh frontend test --include <spec path or glob>` (relative to `frontend/`), `./scripts/check.sh backend test <file filter>`; with none, the full suite runs.

`./scripts/smoke-tests.sh` runs on the host against an already-running backend. CI runs the backend typecheck and tests, the frontend test:ci and build, the `apps/price-compare/app` tests, and the Playwright E2E suite (`scripts/e2e-tests.sh`); the smoke tests are not in CI. Run the affected workspace check before saying a change is done. Run `scripts/e2e-tests.sh` when a change touches auth, shell/nav, the Users page or the 2FA flow.
