# Development Guide

## Local development

There is no Node on the host. Backend and frontend run in containers, so
there is no `npm install` or `npm start` step on the host.

## Build and test validation

Run each check in its container:
```bash
./scripts/check.sh backend typecheck
./scripts/check.sh backend build
./scripts/check.sh backend test
./scripts/check.sh frontend build
./scripts/check.sh frontend test
```

Run the Playwright E2E suite when a change touches auth, the shell or nav, the
Users page or the 2FA flow:
```bash
scripts/e2e-tests.sh
```

## Smoke validation

`./scripts/smoke-tests.sh` runs on the host against an already-running backend.
It is not part of CI.
