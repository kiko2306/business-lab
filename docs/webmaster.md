# Webmaster runbook — the Cloudflare side

You own the **Cloudflare account, domain, DNS, Tunnel and Zero Trust** for one
deployment. You do not touch the app stack — that is the
[IT administrator](it-admin.md). This page is your remit and the few things
that are yours to get wrong; everything procedural lives in
[first-run.md](first-run.md).

## The one hard rule: no router changes

No port forwarding. No static WAN IP, no DDNS. No firewall rules. Every inbound
path is either the **Cloudflare Tunnel** or the **Tailscale overlay** — nothing
listens on the public internet directly. A design that needs a router change
does not ship (`plan.md` §0, principle 1). If someone asks you to "just open a
port", the answer is an ingress rule on the tunnel instead.

## What you set up once

Two things have to exist before `start.sh` runs — see
[first-run.md § Before you run it](first-run.md#before-you-run-it):

1. **The domain is a zone in your Cloudflare account.** Every public hostname
   is `<app>.<your-domain>`.
2. **An API token** scoped to **Account → Cloudflare Tunnel: Edit**,
   **Zone → DNS: Edit** and **Zone → Zone WAF: Edit** — nothing wider. The WAF
   scope is for one dashboard-managed custom rule (ref
   `business_lab_probe_block`) that blocks `/.env*`, `/.git*`, `/.aws/`,
   `/.docker/`, `/vendor/phpunit/` on every hostname and `*.php` on the bare
   domain (plan.md §915). Your own custom rules in the zone are left alone.
   Adding the scope to an existing token keeps its value, so nothing is
   re-entered here.

`start.sh` then creates the tunnel, its ingress rules and the DNS records from
that token. It also looks up the account / zone / tunnel IDs from the domain —
you do not supply them.

## What the dashboard manages after that

Every `<app>.<your-domain>` hostname — its **tunnel ingress rule** and its
**DNS record** — is created automatically for every app that *can* be exposed
(has an HTTP port, isn't LAN-only like Samba or overlay-only like the NPM
admin UI), on that app's next start, and removed when an app stops being
exposable or is removed from the stack (`plan.md` §331). There is no per-app
toggle. You do **not** hand-create DNS records or ingress rules for apps. If
you see a stray `CNAME` to the tunnel for an app that no longer exists, that
is drift worth investigating, not something to add to.

The dashboard also **re-asserts** every exposed hostname (its ingress rule and
DNS record) against your Cloudflare account roughly every 6 hours. A change you
make in the Cloudflare dashboard to an app hostname it manages will be
reverted on the next pass.

**One exception at the zone apex**: exposing the **Home Page** also publishes
it at the bare domain (`<your-domain>` itself), so a proxied `CNAME` at the
apex pointing at the tunnel is *expected* whenever the Home Page is exposed —
not drift. It is created and removed with the Home Page's own exposure, same as
any app hostname. Nothing else is ever published at the apex, and the apex asks for
an Authelia login like the Home Page's own hostname (plan.md §913).

The **dashboard's own hostname is the exception**: `start.sh` publishes it and
routes the tunnel **straight to the frontend port, bypassing Nginx Proxy
Manager**, so a broken NPM can still be repaired through the dashboard. Its
subdomain defaults to `businesslab` and is set by `DASHBOARD_SUBDOMAIN` in the
root `.env`. The API is deliberately **not** published.

## The two things that are yours and bite

### 1. The `cloudflared` connector is pinned to HTTP/2

`setup_server.sh` writes `/etc/systemd/system/cloudflared.service.d/10-grpc-http2.conf`
with `Environment=TUNNEL_TRANSPORT_PROTOCOL=http2`. cloudflared's default QUIC
backbone silently drops HTTP/2 trailers, which breaks NetBird's gRPC — the
management API answers with no `grpc-status` and NetBird fails in a way that
looks like an unrelated bug (`plan.md` §46, §52).

If you **reinstall cloudflared, rewrite its unit, or move the connector to
another host**, re-apply that drop-in (or pass `--protocol http2` on the
`ExecStart`) or NetBird breaks.

### 2. NetBird's signal server does not use the Cloudflare Tunnel

It is published over **Tailscale Funnel** instead, because the tunnel cannot
carry what signalling needs (`plan.md` §52). So the deployment also needs a
Tailscale account, a reusable auth key, and Funnel enabled on the tailnet —
all covered in [first-run.md](first-run.md). This is the one place two
overlays are in play; everything else is the Cloudflare Tunnel.

## Zero Trust / access control

Forward-auth is done **inside the stack** by Nginx Proxy Manager + Authelia,
not by Cloudflare Access. You normally configure no Cloudflare Access
policies. If you do put Cloudflare Access in front of a hostname, it stacks on
top of Authelia — the user then passes two gates, which is rarely what anyone
wants. Every exposed app is gated by Authelia automatically (Home Page is the
only exception); there is no per-app toggle to leave alone or turn off.

## OnlyOffice

OnlyOffice Document Server is unauthenticated by design — the browser loads the
editor straight from it and Nextcloud signs every request with a shared JWT
(`JWT_ENABLED=true`, secret generated by the dashboard). It is exposed
automatically like every other app (`DocumentServerUrl` is its `https://`
hostname, so editing works for any browser); the JWT is what protects it. It
sets `hideFromHomePage: true` so it gets no Home Page tile — it's there for
Nextcloud's editor, not for a person.

§123.2 asked whether its NPM host could be "restricted to Cloudflare IP
ranges". It can't, and it doesn't need to be (§180):

- With a Cloudflare **Tunnel**, `cloudflared` connects **outbound**. No
  Cloudflare edge IP ever connects to NPM, so there is no range to allow.
- NPM's proxy listeners (`:80` / `:443`) are bound to `127.0.0.1` (plan.md
  §279). `cloudflared` runs on the host so it reaches them; a LAN client
  cannot, so it can't send a spoofed `Host:` header straight to NPM and skip
  Cloudflare's WAF. The tunnel origin is `http://127.0.0.1` to match
  (`getNpmOriginUrl`).

## When a hostname is not reachable

Work the list in
[first-run.md § If something is not reachable](first-run.md#if-something-is-not-reachable)
first — most causes are stack-side (app not started, NPM down), not
Cloudflare. Cloudflare-side causes are narrow: DNS not propagated (a new
record takes a minute; a `000` from the host can be a cached NXDOMAIN), the
tunnel connector down (`systemctl status cloudflared`), or an ingress rule
that never got written (check the tunnel's config in the Cloudflare
dashboard against `service_exposure` in the app database).

## Per client

Each client deployment is **its own Cloudflare account, domain, API token and
tunnel** — nothing is shared between clients (`plan.md` §84.7). Handing a
deployment over means handing over that account, or creating the zone and
token inside the client's own account before the first run.
