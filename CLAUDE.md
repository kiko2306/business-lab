# Homelab Management

An Angular dashboard, a Node/Express (TypeScript) API and Postgres, all in Docker. The dashboard starts, stops, configures and shows the 44 self-hosted apps that live under `apps/`. The host runs Docker; the dashboard drives it.

Portugal legal: no

## Non-negotiable principles

From `plan.md` §0. They bind every change: if a design cannot meet them, it does not ship until it can.

1. **No router changes.** No port forwards, no static WAN IP or DDNS, no firewall rules. All ingress goes through Cloudflare Tunnel, or the overlay VPN for peers.
2. **No console configuration.** The only command a human runs on the host is `./start.sh`. Everything else (credentials, exposure, per-app config, secrets) goes in through the dashboard UI. No hand-edited YAML, env or conf files, no `docker exec`, no `cscli` steps in a runbook.
3. **Automate everything automatable.** If the system has enough information to derive or create a setting, it must do so without a user step. Ask only for what it truly cannot get (for example a third-party API token), and then in the UI, once.

Fixing something by hand on a live host is a diagnostic, never a fix: it vanishes on the next fresh clone, because `apps/*/data/` is gitignored. Once it works by hand, undo it, make the code do it, then prove the code path.

## `tx-home-utils.com` is a no-guarantees dev/test box

There is no uptime guarantee and no data-durability guarantee: a service being down is fine, data vanishing is fine. The box exists to prove code paths against the real stack. Never build a feature, test or doc that assumes state there survives or that a service stays up.

Being internet-exposed is **not** what makes it dev/test. Production (per-client) deployments are also internet-exposed with the same Cloudflare Tunnel + NPM model, but they are **separate deployments** with their own domain and credentials, and there uptime and client data do matter. The difference is the promise, not the exposure.

## plan.md is the project's memory

`plan.md` is both the spec and the session log. New work is appended as a new numbered `## NN. ...` section, written in plain prose. Record what was tried and rejected, not only what landed (§75.7): that half is what keeps a section worth reading later.

Read **one section at a time, never the whole file**: `./scripts/plan-section.sh <N>` (or `<first> <last>` for a run). Find an unknown section number with `grep -n` on `plan-index.md`; never read that index whole either. Re-run `./scripts/plan-index.sh` after appending.

## Commands

**There is no Node on this host**; everything runs in containers: `./scripts/check.sh backend <test|typecheck|openapi>` (`openapi` regenerates `docs/openapi.json`) or `./scripts/check.sh frontend <test|build>` (there is no backend build or frontend typecheck target) (it finds the repo root itself). Run the affected workspace's check before calling a change done, and run `scripts/e2e-tests.sh` when a change touches auth, the shell or nav, the Users page or the 2FA flow. Details (test image, smoke tests, CI) are in `.claude/rules/commands.md`, loaded when you work in `scripts/`, `backend/`, `frontend/` or `.github/`.

## Session cost

The global routing rules apply: lookups and check runs go to the cheaper panes or agents, not inline fan-out. Read narrowly: `plan-section.sh` for `plan.md`; the SessionStart hook already lists the open items, so do not re-read `TODO.md` to find them. Project-specific measurements are in `docs/session-habits.md`.

## Commits go to `dev`; `dev` → `beta` → `main`

All work is committed to the rolling `dev` branch, never straight to `beta` or `main`. Make one commit per coherent change and push it as it lands, once the affected workspace check passes. Merge `dev` into `beta` only when a commit gives the user something new to test there; `beta` → `main` only when the user explicitly asks. The repo is public: check `git status` before every commit, and a `.env` file must never be in a diff. Commit messages follow the global `git.md` (Conventional Commits, subject under 72 characters). Full rules are in `.claude/rules/workflow-details.md`, loaded when you touch README, TODO.md, plan.md or `VERSION`.

## The working loop

1. **Take an open item from the SessionStart hook list.** It already prints the agent-actionable items plus the size of the host-verify queue. Read an item's full text (deliberately long, because "what to check and how" is the point) only for the one being picked up. Host-verify items are the user's to run; do not propose them.
2. **Propose.** Name the task you would do next, or a short list to choose from. Do not pick one and start.
3. **Implement, test first.** Write a test that describes the change, run it and watch it fail for the right reason, then write the code and run it green. If the behaviour cannot be exercised in a container (host file ownership, live Authelia or NPM, the Windows agent), say so before coding, and either pull the logic out so it can be tested or name the `TODO.md` beta item that carries the proof. Compose-only and doc-only changes have no unit-test surface; their beta item is the test.
4. **Update `plan.md` and `TODO.md`.** A new numbered section says what was done and why; the finished item is **deleted** from `TODO.md`; re-run `./scripts/plan-index.sh`. Scale the section to the work: a real hunt gets the full story with what was tried and rejected, a mechanical item gets a few lines. If the change touches Docker, exposure, network or backup, add a `TODO.md` item naming what must be tested on `beta` and how.
5. **Commit and push to `dev`** once the affected check passes, then apply the branch rule above.
6. **Back to step 1**, unless the item is part of a pre-approved batch; then take the next item in the batch without proposing again.

## TODOs live in TODO.md and get deleted

`TODO.md` is the **only** place open work is tracked. When an item is finished, **delete it**. New work found mid-task goes in as a new item rather than being fixed in passing. Details: `.claude/rules/workflow-details.md`.

## Layout and conventions

Service registry `backend/src/config/services.ts`; business logic `backend/src/services/`; thin routes `backend/src/routes/`; Angular 21 standalone components in `frontend/src/app/`; one compose project per app in `apps/<name>/`; operator docs in `docs/`; terms in `GLOSSARY.md`; decisions in `docs/adr/`. Tests live beside the code (`*.test.ts`, vitest). Comments explain why. Adding an app, the port scheme, and the exposure and dependency rules are in `.claude/rules/layout-conventions.md`, loaded when you work in `backend/src`, `frontend/src`, `apps/` or `docs/`.

## Never

- Commit any `.env` file, secret, token or password. The repo is **public** (`kiko2306/business-lab`); only `.env.example` templates are committed.
- Run `docker compose down` **at the repo root**: it tears down the running dashboard (frontend, backend, database, socket proxy). Restart the individual service instead. `docker compose down` on a *managed app's* own project is fine: that is how an app is stopped, and how a removed app's leftovers are cleaned up.
- Edit an app's compose file from backend code. The backend writes `.env` files and managed config files; compose files are read-only to it.
- Claim something works because it type-checks. This project's history is full of things that passed CI and failed on the host: verify against the real stack when a change touches Docker, exposure, network or backup.
- Assume data on `tx-home-utils.com` is safe or that services there stay up.

The SessionStart hook prints the enforced guards each session. Those refusals are the rules working, so find another way rather than routing around them.

Version bumps: `VERSION` is the single source of truth. Bump only with `scripts/bump-version.sh`; never hand-edit it, and never bump a `package.json` version. Details: `.claude/rules/workflow-details.md`.

## Agent skills

- **Issue tracker:** GitHub Issues (`kiko2306/business-lab`) via `gh`, used by the mattpocock skills only; `TODO.md` stays the tracker for this repo's own loop. See `docs/agents/issue-tracker.md`.
- **Triage labels:** the default five-label vocabulary. See `docs/agents/triage-labels.md`.
- **Domain docs:** single context. See `docs/agents/domain.md`.
