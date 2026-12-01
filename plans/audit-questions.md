# Audit questions for the owner, 2026-12

Open decisions from the [2026-12 audit](audit-2026-12.md). Each has a recommended answer; "yes" accepts it. All answered in the 2026-12-01 grilling session. Next: `/to-spec`.

## A. Security (answer first)

- **Q1** Rotate the leaked hosting DB password from `sample/hotel/WHotWebService/new 1.txt` now? → Yes; owner action at the hosting provider.
  **Answer:** No rotation. Demo credentials, not a live system.
- **Q2** Remove that file from the repo once rotated? → Yes; no history rewrite (rotation is the fix).
  **Answer:** Superseded by Q3: `sample/` leaves the repo, no history rewrite.
- **Q3** Is anything in `sample/` real client data, and should `sample/` stay in the public repo? → Move it to a private repo.
  **Answer:** Add `sample/` to `.gitignore` and untrack it (`git rm -r --cached`). It will be removed from the project.
- **Q4** Bind Wetty to 127.0.0.1 and restrict its host SSH key? → Yes.
  **Answer:** Yes. Amended 2026-12-01: NPM reaches apps through the Docker bridge gateway, so bind to the gateway IP instead of 127.0.0.1 (LAN cannot reach it, NPM still can); moving apps onto NPM's network with no published ports is a TODO.md item.
- **Q5** Put Dozzle and Home Page behind a socket proxy and make Dozzle `lanOnly`? → Yes.
  **Answer:** Yes.
- **Q6** Bind no-login apps (scrutiny, stirling-pdf, it-tools) to 127.0.0.1 behind Authelia; drop scrutiny `privileged`? → Yes where the app still works.
  **Answer:** Yes to 127.0.0.1 + Authelia for all three. Keep scrutiny `privileged` (per-host device list would break principle 2); record the trade-off in `docs/app-conventions.md`. Amended 2026-12-01: NPM reaches apps through the Docker bridge gateway, so bind to the gateway IP instead of 127.0.0.1 (LAN cannot reach it, NPM still can); moving apps onto NPM's network with no published ports is a TODO.md item.
- **Q7** Are tokens in `localStorage` an accepted trade-off? → Yes for now, given CSP; revisit with httpOnly cookies later.
  **Answer:** Yes; httpOnly cookies become a README TODO.
- **Q8** Is the group-writable root `.env` from `start.sh:554` intended? → No; exclude `.env` from the recursive chmod.
  **Answer:** Yes; skip `.env` files in the chmod, `600` (or `660` if the backend must write `apps/*/.env`).

## B. Identity and users

- **Q9** Is `users:manage` meant to be effectively superuser (create admins, edit own grants)? → No; block self-grant edits and admin creation without admin role.
  **Answer:** Yes.
- **Q10** Should delete/revoke also disable accounts inside SSO-backed apps (Paperless, Nextcloud, Immich, Mealie, Vikunja)? → Yes.
  **Answer:** Yes; best-effort per app, failures shown on the Users page.
- **Q11** Should a failed credential fan-out keep its pending marker so the next login retries? → Yes.
  **Answer:** Yes.
- **Q12** Usernames unique ignoring case? → Yes.
  **Answer:** Yes; unique index on `lower(username)`, migration refuses on existing clashes.
- **Q13** Should the startup-logs stream require `apps:control`? → Yes.
  **Answer:** Yes.
- **Q14** Is Authelia self-service password reset on, and should `/auth/setup` be open to anyone on first run? → Keep first-run open only until the first admin exists (verify race).
  **Answer:** Yes; atomic check+insert (transaction + advisory lock). Authelia reset stays on (inert until mail is set up).
- **Q15** Which webmaster counts as "the Authelia admin" when there are several? → The oldest by creation date.
  **Answer:** Yes; oldest webmaster by creation date. Terms recorded in `GLOSSARY.md`.
- **Q16** Public subscribe form: require email confirmation (double opt-in), and never re-subscribe opted-out addresses? → Yes.
  **Answer:** Yes.
- **Q17** Does re-granting DocuSeal after a revoke really set the new password? → Needs a beta test.
  **Answer:** Yes; README host-verify item.

## C. Frontend

- **Q18** Is the `/auth/` refresh exclusion intentional? → No; exclude only unauthenticated endpoints.
  **Answer:** Yes; skip refresh only for login, setup, setup-status, refresh.
- **Q19** Should logout revoke the refresh token even with an expired access token? → Yes.
  **Answer:** Yes.
- **Q20** Is `/content` missing from Home tiles on purpose? → Owner to say.
  **Answer:** Yes; Home tile gated `settings:manage`.
- **Q21** Harden the `/recovery` page (validation, in-flight guard, confirm)? → Yes.
  **Answer:** Yes.
- **Q22** Add a seeded non-admin account to E2E? → Yes.
  **Answer:** Yes.

## D. Backup, restore, self-update

- **Q23** Should a control-plane backup restore on a fresh host (needs `JWT_SECRET` or an unsealed export in the archive)? → Yes; include the sealing key in the encrypted backup.
  **Answer:** Yes; sealing key inside the encrypted backup.
- **Q24** Should self-update ever start apps the operator stopped? → No.
  **Answer:** Yes; stopped apps stay stopped.
- **Q25** Is boot-time deletion of `apps/<name>/` acceptable on production client boxes? → No; archive first.
  **Answer:** Yes; archive first, on every deployment.
- **Q26** Should Kopia skip live DB dirs (`data/db`) and rely on dumps? → Yes.
  **Answer:** Yes.
- **Q27** Stamp backup success only after the Kopia snapshot completes with 0 errors? → Yes.
  **Answer:** Yes.
- **Q28** Roll back to the previous backend image when a self-updated backend crash-loops? → Yes.
  **Answer:** Yes.
- **Q29** Take an automatic archive before a per-app restore? → Yes.
  **Answer:** Yes.

## E. Exposure and network

- **Q30** Keep a row enabled when teardown fails so the sweep retries? → Yes.
  **Answer:** Yes.
- **Q31** Add a shared mutex around Cloudflare tunnel-config writes? → Yes.
  **Answer:** Yes.
- **Q32** Global `unhandledRejection` logger, or is crash-and-restart the policy? → Log and keep running.
  **Answer:** Yes; log and keep running; `uncaughtException` still crashes.
- **Q33** NetBird: mint a new setup key when the app env holds `change-me` but a valid same-named key exists? → Yes.
  **Answer:** Yes.
- **Q34** Does NetBird `last_seen` refresh continuously for a connected peer (else `isStaleRouterPeer` deletes a healthy router)? → Needs a check on the live box.
  **Answer:** Yes; README host-verify item, stale-peer delete log-only until checked.
- **Q35** Is the 6 h reconcile cadence fine for exposures that must be removed? → Removal should be immediate; keep 6 h for drift.
  **Answer:** Yes.
- **Q36** Reconciler summary to include secondary hostnames? → Yes.
  **Answer:** Yes.

## F. Apps, CI, dependencies

- **Q37** Log rotation via global `daemon.json` log-opts set by `start.sh`? → Yes (one place, automatic).
  **Answer:** Yes; 10m x 3.
- **Q38** Run CI on `dev` and `beta` pushes too? → Yes.
  **Answer:** Yes.
- **Q39** Move to Node 22 now? → Yes, one commit, all Dockerfiles and CI.
  **Answer:** Yes; rebuild the frontend test image after.
- **Q40** Pin Nextcloud and the ITFlow MariaDB major versions? → Yes.
  **Answer:** Yes; pin to the currently running majors (read from the live box first).
- **Q41** Are the `compose.yaml` names for NPM and paperless intentional? → No; rename so the image-date hook covers them.
  **Answer:** Yes.
- **Q42** Is Raspberry Pi a supported target for client boxes? → Owner to say; update or drop `docs/raspberry-pi.md`.
  **Answer:** No; drop `docs/raspberry-pi.md`, x86-64 only.
- **Q43** Add a convention-check script (registry, doc rows, `.env.example`, homepage labels) to CI? → Yes.
  **Answer:** Yes.
- **Q44** Add knip (dead code) to CI? → No; occasional manual run is enough.
  **Answer:** Yes; manual only.

## G. Plan, docs, README

- **Q45** Nextcloud is AGPL: accepted exception, or remove it? → Owner decision; record it in `docs/licences.md`.
  **Answer:** Yes; accepted exception, reason in `docs/licences.md`.
- **Q46** Are `docker exec` break-glass steps in docs acceptable exceptions to principle 2? → Yes if labelled break-glass; replace NPM log reading with a dashboard action.
  **Answer:** Yes; label break-glass, NPM logs become a dashboard action.
- **Q47** Is host/peer hardening (sshd, `netbird up --disable-dns`) outside principle 2? → Yes; say so in §0.
  **Answer:** Yes; say so in §0.
- **Q48** Is the beta queue being worked elsewhere, or should it be consolidated? → Consolidate (merge the 9 Tally items, drop duplicates).
  **Answer:** Yes.
- **Q49** Rename `apps/home-page` to `homepage`, or document the exception? → Document the exception (rename touches data paths).
  **Answer:** Yes; document the exception.
- **Q50** Is the ITFlow data move (§865) still wanted? → Owner to say.
  **Answer:** No; not wanted. Close §865.
- **Q51** Move the README TODO section to `TODO.md`? → Yes; update hook, CLAUDE.md and `bump-version.sh`.
  **Answer:** Yes.
- **Q52** Fix the doc errors now (openapi, user-guide, webmaster, setup-guide, development-guide, raspberry-pi)? → Yes.
  **Answer:** Yes.
- **Q53** Keep `openapi.yaml` partial but prune dead paths, or regenerate? → Prune now; regenerate later.
  **Answer:** Yes.
- **Q54** Delete `step-by-step.md` and fold `setup-guide.md` into `first-run.md`? → Yes.
  **Answer:** Yes.
- **Q55** Keep the 2026-10-08 no-squash decision for plan.md? → Yes.
  **Answer:** Yes.
- **Q56** Are the price-compare and hotel licence "Decide" rows still open? → Owner to say.
  **Answer:** Yes; proprietary, LICENSE file in each of Pantry, Price Compare, Hotel, Tally.
- **Q57** Approve the two backend refactors (`runComposeScript()`, `bootstrapFirstAdmin()`)? → Yes, first one now, second one app per commit.
  **Answer:** Yes.

## H. Claude configuration

- **Q58** Delete project agents `locate.md` and `checks.md`; use the global ones? → Yes.
  **Answer:** Yes; update CLAUDE.md references.
- **Q59** Delete the "Caveman Behavior Rules" block in CLAUDE.md? → Yes.
  **Answer:** Yes.
- **Q60** Stop caveman-compress and tick-box states for plan.md? → Yes.
  **Answer:** Yes; new sections in plain prose, no state brackets, old sections untouched.
- **Q61** Move the "no `cd <repo> &&` prefix" tip to global `routing.md`? → Yes.
  **Answer:** Yes.
- **Q62** Move `bash-guards.sh` guard 2 (dotenv reads) to global? → No, not yet.
  **Answer:** Keep guard 2 project-only; do not delete, do not move to global (round 6, Q62b).
- **Q63** Delete `secret-scan.sh` once gitleaks is confirmed on every box? → Yes.
  **Answer:** Yes; verify gitleaks on home-srv-01 and office box first.
- **Q64** Rewrite CLAUDE.md in plain prose, then lower the 14000 B cap? → Yes.
  **Answer:** Yes; plain prose, detail to `docs/development-guide.md`, cap 14000 → 10000 B.
- **Q65** Fix the hook text drift about package.json and lockfile bumps? → Yes.
  **Answer:** Yes.
- **Q66** Shrink `docs/session-habits.md` to project-only facts? → Yes.
  **Answer:** Yes.
- **Q67** Delete the empty `.claude/settings.local.json`? → Yes.
  **Answer:** Yes.
- **Q68** Commit the pending `docs/agents/` edits first? → Yes.
  **Answer:** Yes.
- **Q69** Open a ticket for the `bash-guards.sh` heredoc false positive? → Yes.
  **Answer:** Yes.
- **Q70** Inside herdr, route all agent work to the panes instead of in-session sub-agents (decided 2026-12-01)? → Already decided: yes.
  **Answer:** Already decided: yes.

## I. Added during grilling

- **Q71** Project `## Routing` section in CLAUDE.md? → No; nothing differs from global `routing.md`.
  **Answer:** Yes, no section.
- **Q72** ADRs for the sealing key and the licence stance?
  **Answer:** Yes; `docs/adr/0001-backups-carry-sealing-key.md`, `docs/adr/0002-own-apps-proprietary-nextcloud-exception.md`.
