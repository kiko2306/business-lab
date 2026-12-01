# IT administrator runbook — running the stack

You **deploy, run and maintain the app stack**. The dashboard is your
interface; `./start.sh` is the only command you run on the host. You do not
touch Cloudflare beyond what `start.sh` automates — that is the
[webmaster](webmaster.md). Everything procedural lives in the docs this page
links to; it is not restated here.

## The one hard rule: no console configuration

The only command a human runs on the host is `./start.sh`. Credentials,
exposure, per-app config, secrets — all entered and applied through the
dashboard UI. **No hand-edited YAML / env / conf, no `docker exec`, no `cscli`
steps.** Fixing something by hand on the live host is a diagnostic, never a
fix: `apps/*/data/` is gitignored, so it evaporates on the next fresh clone
(`plan.md` §0, principle 2). If a hand-fix works, the job is to make the code
do it and delete the hand-fix.

## Install

Follow [first-run.md](first-run.md) end to end — what to have ready, what
`start.sh` prompts for, and what is reachable when it finishes. System
requirements are in [first-run.md](first-run.md#system-requirements); client boxes are x86-64
only, and Raspberry Pi / arm64 is not supported, because many of the bundled
app images have no arm64 build.

After the first run, **only the dashboard is running and published**. Every
other app is started from the dashboard.

## Day to day

- **Start / stop apps** from the dashboard. Order matters on a cold start:
  Nginx Proxy Manager first, then Authelia, then everything else — see
  [first-run.md § The order that works](first-run.md#the-order-that-works).
  The dashboard disables the start button for an app whose hard dependency is
  down.
- **Per-app config**: the dashboard pre-fills generated secrets — just Save.
  First-login credentials for each app are in
  [app-credentials.md](app-credentials.md).
- **Exposure**: automatic. Every app that *can* be exposed (has an HTTP port,
  isn't LAN-only like Samba or overlay-only like the NPM admin UI) gets a
  public `<name>.<domain>` hostname behind Authelia on its next start — there
  is no toggle. Home Page (also served at the bare domain) is behind Authelia
  too, open to every signed-in account rather than granted per user. A handful of
  apps additionally skip their *own* login behind Authelia so there's no
  second form; that's a fixed per-app property, listed in
  [app-credentials.md](app-credentials.md), not a setting. Provisioning
  creates the NPM proxy host, the tunnel ingress rule and the DNS record
  automatically; an app that stops being exposable has all three removed.
  Every ~6 h
  the backend re-asserts all exposed hostnames against the live NPM/Cloudflare
  state, so a hand-edit in NPM or a change made in the Cloudflare dashboard is
  put back automatically; a hostname it can't repair gets an
  `exposure_reconcile` failure in the audit log and a `last_error` on the app's
  card. **Re-verify** on a card runs the same check for one app on demand.
- **Ports**: [ports.md](ports.md). `start.sh` allocates from 10100 upward and
  logs any app it had to move.
- **Global mail**: set it once in Settings → Email. Apps that inherit it are
  listed in [app-credentials.md](app-credentials.md#global-mail-settings--who-inherits-them);
  ITFlow and Uptime Kuma need it copied into their own UI.
- **Updates**: there is no per-app Update button and no Watchtower
  (`plan.md` §82, §209). Managed-app images only ever move as part of a
  Business Lab self-update on the Updates page: `git pull`, rebuild the
  dashboard, then pull and recreate every installed app on whatever tags
  that pull just landed in its compose file — so the whole stack always
  matches one commit of the repository rather than any one app drifting
  ahead on its own.
  **Never `docker compose down` the root stack** — that tears down the running
  dashboard, backend and database.
- **Virus scanning**: if ClamAV is in the deployment, Nextcloud uploads
  (`files_antivirus`) and Paperless document intake (a pre-consume script) are
  both scanned automatically — no setup. A document Paperless rejects as
  infected stays in `apps/paperless/data/consume/` and shows as a failed task
  in the Paperless UI; delete the file to clear it. Both fail *open* if ClamAV
  is stopped (intake keeps working, unscanned), so the dashboard only warns —
  it never blocks a start on ClamAV being down.
- **Two-factor auth**: each admin can add a TOTP code to their own dashboard
  login from **Account security** ([two-factor.md](two-factor.md)). If someone
  loses their authenticator and their recovery codes, clear it on the host
  with `./start.sh recover disable-2fa <username>` — username only, no
  password. Rotating `JWT_SECRET` invalidates every enrolment.

## Backups

- **Off-site (disaster recovery)**: schedule, retention, "Full Backup" and the
  destination are all on the **Backups** page. The schedule card shows the last
  run and its outcome, the destination actually in use, and how many versions
  are on it.
- **Per-app snapshots (rollback point)**: each app's card → **Settings →
  Backups** — "Back up now", plus Restore / Download / Delete for that app's
  local snapshots (last 10). Take one before reconfiguring or updating an app;
  Restore stops it, rolls its data and database back to the snapshot, and
  starts it again. Separate from the off-site backup — see the comparison in
  [recovery-troubleshooting.md](recovery-troubleshooting.md#backuprestore).
- **Stirling-PDF** embeds a database that is copied live, not snapshotted,
  and can restore corrupt — an accepted risk documented in
  [recovery-troubleshooting.md](recovery-troubleshooting.md#apps-without-a-consistent-database-snapshot).
- Full restore detail is in
  [recovery-troubleshooting.md](recovery-troubleshooting.md#backuprestore).
  Locked out of the dashboard: `./start.sh recover reset-password` on the host
  (same page for the details).

## Storage

Docker's data root and growing a filesystem onto a new disk are both handled
by `start.sh` flags (`DOCKER_DATA_ROOT`, `EXPAND_VG_DISK`) — see
[first-run.md](first-run.md#where-docker-keeps-its-data). Decide the data root
before the images pile up.

## Licence conditions you operate under

[licences.md](licences.md) lists the whole stack. The ones that constrain
operations: keep **n8n one box per client** (never a shared multi-tenant
instance), do **not white-label OnlyOffice**, do not enable Stirling-PDF's
paid `proprietary/` features, and never run a modified build of an AGPL/GPL
app without publishing the change. Stock images only.

## When something is not reachable

Work [first-run.md § If something is not reachable](first-run.md#if-something-is-not-reachable):
usually the app is not started, or NPM is down. Backend logs:
`docker compose logs -f backend`. Deeper recovery:
[recovery-troubleshooting.md](recovery-troubleshooting.md).

## Adding an app

That is a code change (a compose project, a `services.ts` entry, doc rows
including a [licences.md](licences.md) row), not an operations task — see the
Conventions section of `CLAUDE.md`.

## Removing an app

Also a code change: delete `apps/<name>/`, drop the `services.ts` entry and
the doc rows. Once that lands and the deployment updates, the backend cleans
up after it **on the next restart** — the self-update already restarts the
backend, so no extra step:

- the app's NPM proxy host and Cloudflare hostname are deprovisioned
  (`reconcileRemovedServices`);
- its containers are torn down with `docker compose down` and its
  `apps/<name>/` directory — the gitignored `data/` and `.env` a `git pull`
  leaves behind — is deleted (`removedAppCleanup.ts`).

If the compose file is somehow still on disk under `apps/<name>/` with no
registry entry (a half-finished new app, or a partial edit), the cleanup
skips that directory and logs a warning instead of deleting it.
