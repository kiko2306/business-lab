# Licence due diligence

Every image the stack runs, against the one question that matters commercially:
**can Business Lab operate this model without breaching a licence?**

Researched 2026-09-02. Licences change — re-check any row marked ⚠️ before a
launch, and whenever an image tag is re-pinned.

**Keep this current.** Per CLAUDE.md's "Adding an app" convention, every new app
**and every base or sidecar image in its compose file** gets a row here, with
its licence checked against the model below, as part of the same change that
adds it. A candidate whose licence fails that test does not get added.

## The business model this is checked against

> The software is **free to use** — not sold, no tiers, no hosted service.
> Business Lab sells **domain management, custom configuration and server
> maintenance** (and turnkey hardware alongside). The client owns the box,
> runs it on their own domain / Cloudflare account / user set (§84.7), and
> uses the apps for their **own internal business** — not to resell access to
> anyone else. See the README's "What it is, and how it's sold".

That model is the easy case for almost every licence here. The only things that
can still bite, and the rows to read carefully, are:

1. **AGPL** — obligations trigger only when you *modify* the code **and** serve
   the modified version over a network. Running a stock image, unmodified, for
   internal use creates no source-disclosure duty beyond what upstream already
   publishes. Do not ship patched builds of an AGPL app without also publishing
   the patch.
2. **"Fair-code" / source-available** licences (n8n, Redis 7.4+) — these carry a
   clause against *providing the software to third parties as a service*. The
   line is **who operates the instance**: the client, on their own box, for
   their own use → fine; Business Lab hosting it centrally for several clients →
   not, without a commercial licence.
3. **Non-software terms** — Ookla's Speedtest CLI has its own EULA. A business
   risk to accept or avoid, not a licence blocker.

Under this model, **nothing here blocks pricing.** The ⚠️ rows are conditions to
operate within, listed again at the end.

## Registry apps

| App | Upstream licence | Status | Note |
|---|---|---|---|
| Authelia | Apache-2.0 | ✅ Clean | |
| ClamAV | GPL-2.0 | ✅ Clean | internal use |
| Code Server | MIT | ✅ Clean | VS Code OSS build |
| CrowdSec | MIT | ✅ Clean | Cloudflare bouncer MIT; NPM Lua bouncer MIT, see vendored code below |
| DocuSeal (`docuseal/docuseal`) | **AGPL-3.0** | ✅ Clean | stock unmodified, SQLite for data, single all-in-one container. Community edition; the paid "DocuSeal Pro" is a separate image we don't run. The image bundles **Redis 8.8** (dual-licensed **AGPL-3.0** since Redis 8 — the older RSALv2/SSPL that pushed Paperless to Valkey does not apply here) and **Sidekiq** (LGPL-3.0) for background jobs — both internal, not our sidecars, not redistributed. AGPL obligation falls on the client operating the box, same position as Immich / Mealie / NocoDB. `ruby:4.0.5-alpine` base rowed below |
| Dozzle | MIT | ✅ Clean | |
| Guacamole | Apache-2.0 | ✅ Clean | incl. bundled `guacamole-auth-header` extension, same licence |
| Home Assistant | Apache-2.0 | ✅ Clean | |
| Home Page (gethomepage) | GPL-3.0 | ✅ Clean | internal use |
| Immich | **AGPL-3.0** | ✅ Clean | unmodified |
| ITFlow | GPL-3.0 | ✅ Clean | no paid tiers |
| IT Tools (`corentinth/it-tools`) | **GPL-3.0** | ✅ Clean | stock unmodified, static SPA served by nginx; GPL-3.0 places no restriction on running it internally, not redistributed as software |
| Jellyfin | GPL-2.0 | ✅ Clean | |
| Kimai (`kimai/kimai2:apache`) | **AGPL-3.0** | ✅ Clean | stock unmodified, self-contained Apache+PHP container. AGPL obligation falls on the client operating the box — same position as Immich / Mealie / NocoDB / DocuSeal. Bundled `kimai-db` is `mariadb:11.4` (rowed below). No paid tiers gate the features we use; the marketplace plugins are separate and not installed |
| Kopia | Apache-2.0 | ✅ Clean | official `kopia/kopia` image, built by the project; internal backup use. The image bundles `rclone` (**MIT**, ✅ clean) — used only to reach an FTP destination via Kopia's `rclone` backend (§267); no separate image |
| Mealie | **AGPL-3.0** | ✅ Clean | unmodified |
| MeshCentral (`ghcr.io/ylianst/meshcentral`) | Apache-2.0 | ✅ Clean | stock unmodified, official image, single container (NeDB, no separate DB image) |
| Miniflux (`miniflux/miniflux`) | **Apache-2.0** | ✅ Clean | stock unmodified. Bundled `miniflux-db` is `postgres:16-alpine` (PostgreSQL License, already rowed below) |
| **n8n** | **Sustainable Use License** (fair-code, not OSI) | ⚠️ Condition | client-operated instance for their own workflows = allowed (consulting & support are explicitly permitted). Business Lab hosting n8n *for* clients on infrastructure it operates = needs an n8n Enterprise licence. Keep it one-box-one-client. |
| Navidrome (`deluan/navidrome`) | **GPL-3.0** | ✅ Clean | official image, run stock. GPL-3.0 (not AGPL) places no restriction on running it internally; not modified, not redistributed as software. Bundled SQLite (public domain) and a static ffmpeg build (LGPL/GPL, mere aggregation) are in the image; Alpine base rowed below. No paid tier |
| NetBird | BSD-3-Clause | ✅ Clean | |
| Nextcloud | **AGPL-3.0** | ✅ Clean | stock unmodified, official image. **Accepted exception** to the bar on AGPL apps — we run it unmodified, so AGPL's source-sharing duty for modified network services does not apply. Revisit if Nextcloud is ever patched, or if client boxes are sold as a packaged product (`docs/adr/0002`). Bundled `nextcloud-db` is `postgres:16-alpine` (PostgreSQL License, already rowed below) |
| Nginx Proxy Manager | MIT | ✅ Clean | |
| NocoDB | **AGPL-3.0** | ✅ Clean | unmodified |
| ntfy | Apache-2.0 / GPL-2.0 | ✅ Clean | |
| **OnlyOffice** Docs | **AGPL-3.0** + branding terms | ⚠️ Condition | must keep the ONLYOFFICE name and the "ONLYOFFICE is the original developer" About notice — **no white-labeling the editor**. Historical 20 simultaneous-connection cap (removed in Docs 9.4; irrelevant at ≤15 seats). Fine unmodified. |
| Outline (`outlinewiki/outline`) | **BSL 1.1** (Business Source License; source-available, not OSI) → Apache-2.0 on 2030-09-09 | ⚠️ Condition | the only carve-out is a commercial "Document Service": offering third parties (anyone other than the licensee's employees and contractors) the ability to create their own teams and documents. A client running it on their own box for their own staff is allowed — same shape as n8n: keep it one-box-one-client. Business Lab hosting one shared Outline for many client companies on infrastructure it operates would be a Document Service and needs a commercial licence from Outline. Run stock; the paid Outline Cloud tiers are a separate hosted product. Bundled `outline-db` (`pgautoupgrade:16-alpine`) and `outline-redis` (`valkey:9-alpine`) rowed below. |
| Pantry | **Proprietary** (all rights reserved) | ✅ Clean | our own app; `apps/pantry/LICENSE` — see `docs/adr/0002` |
| Paperless-ngx | GPL-3.0 | ✅ Clean | |
| Pi-hole | EUPL-1.2 | ✅ Clean | weak copyleft, commercial use permitted |
| Price Compare | **Proprietary** (all rights reserved) | ✅ Clean | our own app; `apps/price-compare/LICENSE` — see `docs/adr/0002` |
| Hotel | **Proprietary** (all rights reserved) | ✅ Clean | our own app, `apps/hotel/LICENSE` — see `docs/adr/0002`. rebuild of the legacy Hotel Utils (plan.md §620). Bundled `hotel-db` is `postgres:17-alpine` (PostgreSQL License, already rowed below); runtime base is `node:22-alpine` (already rowed); `hotel-admin`, `hotel-checkin` (plan.md §641) and `hotel-pulse` (plan.md §644) serve their Angular bundles from `nginx:1.27-alpine` (already rowed below) |
| Tally | **Proprietary** (all rights reserved) | ✅ Clean | our own app, `apps/tally/LICENSE` — see `docs/adr/0002`. rebuild of the legacy PBordo (plan.md §622). Bundled `tally-db` is `postgres:17-alpine` (PostgreSQL License, already rowed below) |
| node:slim (Outline's base image, `outlinewiki/outline`) | **MIT** (Node.js) + Debian base (mixed DFSG-free licences) | ✅ Clean | runtime base of the upstream image, not ours; internal use, no redistribution |
| node:22-alpine (Tally) | **MIT** (Node.js) + Alpine base (MIT/BSD) | ✅ Clean | build and runtime base for our own app code; no redistribution of Node itself |
| nginx:1.27-alpine (Hotel) | **BSD-2-Clause** (nginx) + Alpine base (MIT/BSD) | ✅ Clean | stock, unmodified — serves our own static Angular bundle (`hotel-admin`, `hotel-checkin`, `hotel-pulse`); no redistribution of nginx itself |
| Samba (`dockurr/samba`) | GPL-3.0 (Samba); MIT (image wrapper) | ✅ Clean | stock unmodified Samba for internal LAN file sharing — GPL-3.0 places no restriction on running it; not modified, not redistributed |
| Scrutiny (`ghcr.io/analogj/scrutiny`, omnibus) | **MIT** | ✅ Clean | stock unmodified. The omnibus image bundles InfluxDB 2 OSS (MIT), smartmontools (GPL-2.0+) and s6-overlay (ISC) — all clean for internal use, none redistributed as software |
| Speedtest (speedtest-tracker) | MIT | ⚠️ Condition | wraps **Ookla Speedtest CLI**, which has its own EULA the operator must accept (free, but not FOSS and not for "commercial" measurement without Ookla's OK). Swap for LibreSpeed if that matters. |
| Stirling-PDF | **MIT** (core, since v1.0.0) | ✅ Clean | login / SSO / audit features under `app/proprietary/` are paywalled — don't enable or redistribute those |
| Tailscale | BSD-3-Clause (client) | ✅ Clean | coordination is Tailscale's paid SaaS (a subscription cost, not a licence issue); or self-host headscale (BSD-3) |
| Twenty (`twentycrm/twenty`) | **AGPL-3.0** (community) | ⚠️ Condition | run the community edition stock — files marked `/* @license Enterprise */` (SSO/OIDC, row-level permissions) are under Twenty's separate commercial licence and need a paid EE subscription for production use; **don't enable them**. AGPL obligation otherwise falls on the client operating the box, same position as Immich / Mealie / NocoDB. Bundled `twenty-db` (`pgautoupgrade:16-alpine`, MIT) and `twenty-redis` (`valkey:9-alpine`, BSD-3) rowed below. |
| Uptime Kuma | MIT | ✅ Clean | |
| Vaultwarden | **AGPL-3.0** | ✅ Clean | unmodified |
| Vikunja | **AGPL-3.0** | ✅ Clean | unmodified |
| WebDAV (`hacdias/webdav`) | **MIT** | ✅ Clean | stock unmodified, single self-contained Go binary (`FROM scratch`, no bundled sidecars). Actively maintained (GHCR + Docker Hub images). Picked over MinIO for the same S3-shaped need: MinIO's community edition had its admin console stripped in 2025 and the whole repo was archived April 2026 — dead, regardless of its AGPL-3.0 licence being otherwise fine under this model. |
| Web Terminal (wetty) | MIT | ✅ Clean | |

## Infrastructure & dependency images

| Image | Licence | Status | Note |
|---|---|---|---|
| postgres:14/15/16/17-alpine | PostgreSQL License (BSD-like) | ✅ Clean | the internal database for several apps; the PostgreSQL License places no restriction on internal use |
| pgautoupgrade/pgautoupgrade:16/17-alpine (n8n, Outline, Paperless, Twenty) | **MIT** ("Docker PostgreSQL Authors") | ✅ Clean | drop-in for `postgres:NN-alpine` that runs `pg_upgrade` in place on a major bump; bundled PostgreSQL keeps the PostgreSQL License. n8n needs PG ≥ 16 (§118.3); Paperless moved off `postgres:15-alpine` for the same deprecation notice (§182); Twenty pins 16 to match upstream. |
| mariadb:latest (ITFlow), mariadb:11.4 (Kimai) | GPL-2.0 (server) | ✅ Clean | internal use / mere aggregation |
| mysql:8.0 (NPM) | GPL-2.0 + FOSS exception | ✅ Clean | not standardisable on MariaDB — its JSON column type breaks NPM's own migrations (§210.1) |
| valkey:9-alpine (Immich, Outline, Paperless, Twenty) | BSD-3-Clause | ✅ Clean | BSD-3 community fork of Redis 7.2; wire-compatible. Paperless moved here from `redis:7-alpine` (RSALv2/SSPL). |
| ruby:4.0.5-alpine (DocuSeal) | Ruby License / BSD-2-Clause (dual); OpenSSL-linked | ✅ Clean | language runtime base; permissive, no restriction on internal use. Alpine base rowed below |
| alpine | MIT | ✅ Clean | base of several images incl. `dockurr/samba` (`alpine:edge`); bundled `tini` MIT |
| busybox (init containers) | GPL-2.0 | ✅ Clean | unmodified |
| LinuxServer.io images (Code Server, MariaDB, Speedtest) | image build scripts GPL-3.0; bundled apps keep their own licence | ✅ Clean | GPL applies to the packaging scripts, adds no restriction on running the app |

## Vendored source

Third-party source checked into this repo rather than pulled from an image.
Same question, one extra wrinkle: it is *distributed* with the repo (which is
public), so the licence has to permit redistribution, not just use.

| Code | Upstream | Licence | Status | Note |
|---|---|---|---|---|
| `apps/nginx-proxy-manager/crowdsec-bouncer/lua/crowdsec.lua`, `lua/plugins/crowdsec/*` | crowdsecurity/lua-cs-bouncer v1.0.18 | MIT | ✅ Clean | unmodified; `LICENSE.lua-cs-bouncer` kept beside it |
| `apps/nginx-proxy-manager/crowdsec-bouncer/lua/resty/http*.lua` | ledgetech/lua-resty-http v0.17.2 | BSD-2-Clause | ✅ Clean | unmodified; `LICENSE.lua-resty-http` kept beside it. Vendored because the NPM image ships no `resty.http` |

Both permit redistribution with the copyright notice retained, which is why the
upstream `LICENSE` files travel with the code rather than being summarised here.

## This repository has no licence

There is no `LICENSE` file and no `license` field in any `package.json`. A public
repo with no licence is "all rights reserved" by default — nobody has a grant to
use, modify or redistribute it, and contributions have no legal basis. For a
product that clients and IT admins will run, and that the plan treats as
sellable-as-a-service, this needs a deliberate choice (AGPL-3.0 to keep the
same terms as the copyleft apps it bundles, or a permissive licence, or a
source-available one). Out of scope for this table; flagged for whoever owns the
commercial side.

## Conditions to operate within

1. **Keep n8n one-box-one-client.** Never run a shared n8n that holds several
   clients' workflows/credentials without an Enterprise licence.
2. **Don't white-label OnlyOffice.** Keep its name and the About notice.
3. **Don't enable Stirling-PDF's `proprietary/` features** (SSO, audit log) —
   those are paid.
3a. **Don't enable Twenty's `@license Enterprise` features** (SSO/OIDC,
   row-level permissions) — production use of those needs a paid Twenty EE
   subscription. The community edition run stock is fine.
4. **Keep off `redis:7-alpine`** (RSALv2/SSPL). Paperless is on Valkey; if any
   future app needs a Redis, use Valkey or pin `redis:7.2-alpine` (still BSD-3).
5. **Speedtest**: accept the Ookla CLI EULA, or replace with LibreSpeed.
6. **Never ship a modified build** of any AGPL/GPL app without making the source
   available. Stock images only.
7. **Pick a licence for this repo.**

Do those and the "not sold, setup & maintenance only" model is clear of every
licence here.
