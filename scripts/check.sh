#!/usr/bin/env bash
# Run a workspace check in Docker without retyping the long `docker run`
# invocation from CLAUDE.md each time.
#
#   ./scripts/check.sh backend test
#   ./scripts/check.sh backend typecheck
#   ./scripts/check.sh backend openapi      # regenerate docs/openapi.json
#   ./scripts/check.sh frontend build
#   ./scripts/check.sh frontend test        # builds business-lab-frontend-test if missing
#   ./scripts/check.sh frontend test --include src/app/foo/foo.spec.ts   # only that spec
#   ./scripts/check.sh backend test src/services/foo.test.ts             # only that file
#   ./scripts/check.sh tally-web test       # same image; Tally's own Angular app
#   ./scripts/check.sh tally-web build
#
# Resolves the repo root via BASH_SOURCE rather than $PWD: mounting "$PWD" as
# /repo silently breaks once the shell's cwd has drifted into backend/ or
# frontend/ (a real, previously-hit mistake — some backend tests resolve
# paths up to the repo root, not just their own workspace).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# One check at a time per checkout: e2e-tests.sh runs `npm ci` in the bind-mounted
# frontend/ (which deletes node_modules first), so a check running beside it lost
# `ng` mid-run ("ng: not found") when two agents worked in parallel. The lock lives
# in .git so it is never committed.
exec 9>"$ROOT/.git/checks.lock"; flock 9

workspace="${1:-}"
task="${2:-}"
# Anything after the task is passed to the test runner, so a run can target a few
# spec files: `frontend test --include <spec>`, `backend test <file filter>`.
extra=("${@:3}")
if [ ${#extra[@]} -gt 0 ]; then extra=(-- "${extra[@]}"); fi

case "$workspace/$task" in
  backend/test)      docker run --rm -v "$ROOT":/repo -w /repo/backend node:22 npm test "${extra[@]}" ;;
  backend/typecheck)  docker run --rm -v "$ROOT":/repo -w /repo/backend node:22 npm run typecheck ;;
  # Regenerates docs/openapi.json from the real app (spec.drift.test.ts compares it).
  # Runs as the host user so the written file is not root-owned.
  backend/openapi)    docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT":/repo -w /repo/backend node:22 npx ts-node --transpile-only src/openapi/write.ts ;;
  frontend/build)     docker run --rm -v "$ROOT":/repo -w /repo/frontend node:22 npm run build ;;
  frontend/test)
    docker image inspect business-lab-frontend-test >/dev/null 2>&1 \
      || docker build -t business-lab-frontend-test -f "$ROOT/frontend/Dockerfile.test" "$ROOT/frontend"
    docker run --rm -v "$ROOT":/repo -w /repo/frontend business-lab-frontend-test npm run test:ci "${extra[@]}"
    ;;
  tally-web/build)    docker run --rm -v "$ROOT":/repo -w /repo/apps/tally/app/web node:22 npm run build ;;
  tally-web/test)
    # Same image as the dashboard's: node 20 plus the shared libraries headless
    # Chrome needs. Tally's web app had no harness at all until plan.md §806.
    docker image inspect business-lab-frontend-test >/dev/null 2>&1 \
      || docker build -t business-lab-frontend-test -f "$ROOT/frontend/Dockerfile.test" "$ROOT/frontend"
    docker run --rm -v "$ROOT":/repo -w /repo/apps/tally/app/web business-lab-frontend-test npm run test:ci
    ;;
  *)
    echo "Usage: $0 {backend test|backend typecheck|backend openapi|frontend build|frontend test|tally-web test|tally-web build}" >&2
    exit 1
    ;;
esac
