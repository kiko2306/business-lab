# User Guide

## Dashboard

- View service status in real time.
- Start/stop allowlisted services.
- Inspect health and audit sections.

## Two-factor authentication

- The dashboard login can take a time-based one-time code (TOTP) on top of your
  password. It is per account and opt-in.
- Turn it on from **Account security** in the user menu: scan the QR into an
  authenticator app, enter a code to activate, then **save the ten recovery
  codes** — they are shown once.
- Once on, signing in asks for a 6-digit code after the password. No code? Use
  one of the recovery codes (each works once).
- Turn it off from the same page with a current code or your password.
- Lost the authenticator *and* the recovery codes? That is a lockout — the
  host operator runs `./start.sh recover disable-2fa <username>`.
- Full details: [two-factor.md](two-factor.md).

## Settings

- Save Cloudflare token in the Settings panel.
- Use built-in validation and token test flow.
- Configure first-start exposure provisioning with the base domain, Cloudflare
  account, zone, and tunnel IDs, plus Nginx Proxy Manager credentials. For the
  bundled Docker stacks, use `http://host.docker.internal:81` as the Nginx
  Proxy Manager API URL. This address is reachable from the backend container,
  and the Cloudflare Tunnel reaches NPM through the host gateway on port 80.
- Exposure is automatic, with no toggle. An app that can be exposed is
  published when it runs: the upstream host/port come from the service's own
  compose file, so there's nothing to enter by hand. Apps that are LAN-only
  (Samba) or overlay-only (Nginx Proxy Manager admin) stay off the tunnel. The
  card shows a read-only "forwarding to..." line once configured. The proxy
  host and tunnel route are applied after the next successful start.
- Per-app secrets (e.g. a service's admin password or API key) are configured
  from that service's card too, under **Configuration** — fill in the
  required fields and save; the backend writes the app's `.env` for you.

## Content

- Enter an Anthropic (Claude) API key once on the **Settings** page ("Claude
  API key" panel); the free "Test key" button confirms it works.
- On the **Content** page, write a brief and click **Generate** — Claude
  returns one social-media post, saved as a draft.
- Edit a draft's text inline and **Save**, or **Delete** it. Publishing and
  scheduling are not part of this page yet.

## Backup and recovery

- Choose where backups are written on the **Settings** page: another disk on
  the machine, an SMB/Windows share, or an NFS export. Kopia mounts it the same
  way the kernel mounts any of the three, so **Test destination** writes to it
  directly.
- Create backups from the dashboard.
- "Full Backup" on the schedule card runs the app-data backup on demand (dump
  every app database, then a Kopia snapshot) — use it to check a destination
  you have just changed rather than waiting for the next scheduled run.
- **Per-app snapshot** — on an app's card, open **Settings → Backups** and
  click **Back up now**. That takes a local copy of just that app's data and
  database, kept alongside its last few snapshots. Handy right before you
  change an app's configuration or update its image: if it goes wrong,
  **Restore** rolls that one app back (it stops, restores, and starts again;
  anything changed since the snapshot is lost). This is separate from, and
  does not replace, the scheduled off-site backup.
- Restore when needed.
- Stirling-PDF embeds a database (H2) that is copied live, not snapshotted,
  so it can restore corrupt — an accepted risk because it holds little that
  isn't quickly rebuilt. See `docs/recovery-troubleshooting.md`.
- Locked out of the dashboard? Run `./start.sh recover reset-password` on the
  host — it prompts for the username and a new password and resets it inside
  the backend container. `./start.sh recover list` shows the usernames; add
  `create-admin` if no account exists at all. See
  `docs/recovery-troubleshooting.md`.
