# Setup Guide

## System requirements

- Ubuntu/Debian Linux host with access to managed app compose directories
- **CPU architecture**: x86-64 only. Raspberry Pi and other arm64 boards are
  not supported, because many of the bundled app images have no arm64 build;
  32-bit ARM (`armhf`) is not supported either
- **RAM**: 4 GB minimum, 8 GB recommended. The floor is set by the build,
  not the runtime — `start.sh` compiles the Angular frontend inside the
  container, which is the heaviest step of the install
- **Storage**: SSD strongly preferred over microSD/eMMC — the dashboard's
  Postgres and every managed app's database write continuously
- Ports: core stack `10000` (backend) and `10001` (frontend) by default, in the
  `10000`–`10099` range; managed apps use `10100`+; Nginx Proxy Manager uses
  `80` and `443`. See [ports](ports.md)
- Docker Engine + Docker Compose — not a manual prerequisite: `sudo ./start.sh`
  installs both automatically if they're missing (see Quick start in the
  [README](/README.md))

## Environment variables

Use `.env.example` as the source of truth.

Security-critical values:
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `POSTGRES_PASSWORD`

Phase F hardening value:
- `REQUEST_BODY_LIMIT` (default `32kb`)

## First-time setup

1. Start stack: `sudo ./start.sh` (installs Docker/Compose if missing, then
   builds and starts the stack — see the README's Quick start)
2. Open frontend and complete the initial admin setup form.
3. Sign in and verify dashboard/API connectivity.
