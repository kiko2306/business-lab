# First run: before, during, and after `start.sh`

Answers three questions in order: what to have ready, what the script asks
for, and what is actually reachable once it finishes.

Per-app login credentials are in [app-credentials.md](app-credentials.md). For
the ordered end-to-end procedure of provisioning a box for a client — first run
through hand-over — see [deployment-guide.md](deployment-guide.md); this page is
the reference it links into for the `start.sh` half.

## System requirements

- **OS**: Ubuntu/Debian Linux host with access to managed app compose directories
- **CPU architecture**: x86-64 only. Raspberry Pi and other arm64 boards are
  not supported, because many of the bundled app images have no arm64 build;
  32-bit ARM (`armhf`) is not supported either
- **RAM**: 4 GB minimum, 8 GB recommended. The floor is set by the build,
  not the runtime: `start.sh` compiles the Angular frontend inside the
  container, which is the heaviest step of the install
- **Storage**: SSD strongly preferred over microSD/eMMC, because the dashboard's
  Postgres and every managed app's database write continuously
- **Ports**: core stack `10000` (backend) and `10001` (frontend) by default, in the
  `10000`–`10099` range; managed apps use `10100`+; Nginx Proxy Manager uses
  `80` and `443`. See [ports](ports.md)

## Environment variables

Use `.env.example` as the source of truth.

Security-critical values:
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `POSTGRES_PASSWORD`

Hardening value:
- `REQUEST_BODY_LIMIT` (default `32kb`)

## Before you run it

`start.sh` installs packages, manages systemd units and writes to
`/etc/docker`, so it must run as root:

```bash
sudo ./start.sh
```

It installs Docker itself if missing, so a bare Ubuntu/Debian host is enough
(hardware and OS limits are under [System requirements](#system-requirements)).

What it does **not** do, and you need in advance:

| Prerequisite | Why | Notes |
|---|---|---|
| **A domain on Cloudflare** | Every public hostname is `<app>.<your-domain>`, published through a Cloudflare Tunnel | The domain must already be a zone in your Cloudflare account |
| **A Cloudflare API token** | Creates the tunnel, its ingress rules and DNS records | Needs **Account → Cloudflare Tunnel: Edit** and **Zone → DNS: Edit**, plus **Zone → Zone WAF: Edit** for the edge rule that drops secret-file/PHP probes (plan.md §915 — without it everything else works and the deployment checklist says what to add). Leave its **TTL** on Cloudflare's default (*No expire date*) — nothing here rotates this token, so an expiring one silently breaks tunnel/DNS provisioning later with no warning |
| **A Tailscale account + auth key** | NetBird's signal server is published over Tailscale Funnel; it cannot work through the Cloudflare Tunnel (see plan.md §52) | A **reusable** auth key from <https://login.tailscale.com/admin/settings/keys>, with the longest expiration Tailscale's UI offers — same reasoning as the Cloudflare token above |
| **Tailscale Funnel enabled** | Same reason | One-time per tailnet. If it isn't, `start.sh` prints the exact one-click URL to enable it — you can also do this after the fact and re-run |

Both Tailscale steps above are only needed to bootstrap the very first
start — once the dashboard is up, pasting a Tailscale OAuth client into the
Tailscale app's config panel hands both to the backend from then on
(mint/refresh the auth key, keep Funnel enabled), no more manual key
generation or Funnel clicks on any future re-enrollment. See
[deployment-guide.md § Optional: automate Tailscale's own setup](deployment-guide.md#optional-automate-tailscales-own-setup).
| **`cloudflared` installed** | `start.sh` configures the tunnel but does not install the connector | It *does* pin the connector's transport, which NetBird depends on |
| **systemd running as PID 1** | The tunnel connector is a systemd unit | WSL needs `systemd=true` in `/etc/wsl.conf`; `start.sh` warns loudly if it is missing |

Only the domain and the two credentials genuinely have to exist beforehand.
Everything else the script either installs or warns about clearly.

### Where Docker keeps its data

Worth deciding before the images pile up, because Ubuntu's installer creates a
root filesystem of about 100 GiB and hands the rest of the disk to `/home` —
so a 500 GB machine can still run Docker out of space while most of the disk
sits idle. Check with `lsblk` and `df -h /` before the first run.

To put Docker's storage somewhere else, set `DOCKER_DATA_ROOT` when running the
script:

```bash
sudo DOCKER_DATA_ROOT=/home/docker ./start.sh
```

Opt-in and idempotent. On a fresh host it costs nothing — there is nothing to
copy yet. On a host that has been running a while it stops the daemon (so every
container with it), checks there is room, copies the tree with `rsync -aHAX`,
adds `data-root` to `/etc/docker/daemon.json` keeping the address pools, and
restarts, then compares the image and container counts either side.

The old tree is left in place. Rollback is removing `data-root` from
`daemon.json` and restarting Docker; reclaim the space with
`sudo rm -rf /var/lib/docker` once you're satisfied.

### Adding a disk later

When the machine gets a second disk, nothing uses it until something claims it.
If the filesystem you want to grow is on LVM — which it is on a default Ubuntu
Server install — the disk can be absorbed into the existing volume group and
the filesystem grown **while everything stays running**:

```bash
sudo EXPAND_VG_DISK=/dev/sdX ./start.sh
```

`lsblk -dno NAME,SIZE,MODEL` lists the disks; pick the whole disk, not a
partition. By default it grows whatever holds `/home`, which is where Docker's
data root and containerd's root live once the move above has run — set
`EXPAND_VG_TARGET` to grow a different mount point instead.

**It erases the named disk.** Before doing anything it refuses a disk that has
a mounted filesystem or belongs to another volume group, prints the partition
table it is about to destroy, and asks you to type the disk name back. Set
`EXPAND_VG_ASSUME_YES=1` only when you are scripting it and certain.

The disk becomes a whole-disk physical volume, with no partition table —
`lsblk` will show it as an `LVM2_member` with no children. Running it a second
time with the same disk is a no-op.

One thing to be clear about before you do this: a volume group spanning two
disks with no redundancy fails if **either** disk fails, and takes the
filesystem with it. That is a fine trade when backups are known to work, and a
bad one when they are not. `start.sh` prints the same warning every time it
runs.

`./scripts/test-vg-expansion.sh` exercises this against loopback disks — the
refusals, the grow, and a repeat run — without touching a real one.

## What it asks you for

Four things, all remembered in `.env` so a re-run never asks twice:

| Prompt | Example | Used for |
|---|---|---|
| `BASE_DOMAIN` | `example.com` | Every public hostname, plus Authelia's and NetBird's URLs |
| `CLOUDFLARE_API_TOKEN` | *(hidden input)* | Tunnel + DNS provisioning |
| `TUNNEL_NAME` | defaults to the hostname | Names the Cloudflare Tunnel for this host |
| `TAILSCALE_OAUTH_CLIENT_ID` + `_SECRET` | *(hidden input)* | Joins the tailnet so NetBird signalling can be published — **and never expires**: the dashboard mints and re-mints the auth key itself from it (§408). Press Enter to skip and be asked for a plain `TAILSCALE_AUTH_KEY` instead, which lasts 90 days (Tailscale's own maximum) and must then be replaced by hand. |

Everything else is derived or generated: per-app secrets, database passwords,
Authelia's signing keys, NetBird's store-encryption key and relay secret, the
web terminal's SSH key, host port allocation, and the Cloudflare account/zone
/tunnel IDs (looked up from the domain).

For an unattended install with no TTY to prompt on, copy
`start.config.example` to `start.config` and fill in these same values
ahead of time — `start.sh` reads it before asking anything, so nothing gets
skipped for lack of a terminal. Never commit `start.config`; it holds real
credentials, same as `.env`.

Non-interactive runs (no TTY) skip the prompts and the setup they gate, then
tell you to re-run interactively — they never hang waiting for input.

### Two more prompts, from `setup_server.sh`

`start.sh` sources `setup_server.sh` for the host-only half of bootstrap
(packages, Docker, the daemon address-pool, cloudflared's transport) before
any of the above. That file also offers three one-time, opt-in y/N prompts of
its own, all skipped automatically without a TTY:

| Prompt | What it does | Why it asks instead of just doing it |
|---|---|---|
| **Set a fixed IP** | Writes a netplan config for a static address, applied with `netplan try` (auto-reverts unless you press ENTER within 45s) — or, pre-answered in `start.config`, written and validated but **not applied live** (takes effect on the next boot instead) | A wrong gateway/DNS value can cut off the very session used to fix it, or an unattended install with no one to confirm `try` |
| **Remove the sudo password prompt** | A `NOPASSWD:ALL` sudoers entry for the invoking user | Full passwordless sudo is a real privilege grant — safe now that code-server's LAN port requires its own login (plan.md §93), but still asked every time, not assumed |
| **Free port 53 for Pi-hole** | Disables systemd-resolved's stub listener (`DNSStubListener=no` drop-in, resolved restarted) to free `127.0.0.53:53`, and replaces `/etc/resolv.conf` with a static `1.1.1.1 / 8.8.8.8` so the host and every container keep a resolver (plan.md §284, §339) | It's a host-DNS change; only matters if this host will run Pi-hole, and only shown when the stub listener is up. Recreate running containers afterwards so they pick up the new resolver |

Say no (or just press Enter) to skip any of them; re-run `./start.sh` later to
be asked again.

For an unattended install, all three can be pre-answered in `start.config`
(§422, §423). Absent, they behave exactly as before: skipped, with no
terminal to ask on.

`SETUP_FREE_PORT_53` and `SETUP_NOPASSWD_SUDO` are plain yes/no — anything
other than a yes-spelling counts as no, so a typo cannot grant a privilege.

The fixed IP needs `SETUP_FIXED_IP_IFACE`, `_ADDR`, `_GATEWAY` and `_DNS`
**all four**, set together — no guessed defaults for a value the operator
didn't state, since a wrong one has no terminal to walk it back from. That's
also why the unattended path never runs `netplan try`/`netplan apply` at
all: it only writes the config (validated first with `netplan generate`)
and leaves it for the next boot, rather than ever risking the live link
unattended.

### This host is already on the NetBird overlay — nothing to enroll

There is no host-level enrollment step, and the `netbird` CLI is not
installed on the host at all. NetBird VPN's own `netbird-client` container
(the routing peer, provisioned automatically — plan.md §404/§405) runs
`network_mode: host`, so the `wt0` interface and its `100.64.0.0/10` address
live in the **host's** network namespace. The host is a full overlay
participant either way: it answers on that address, and it initiates
connections out over it.

Read the address off any enrolled peer with `netbird status`, or on the box
with `ip -4 addr show wt0`. It is what [SSH over NetBird](ssh-keys.md) uses,
and being inside `100.64.0.0/10` it can never collide with a client's home
network (plan.md §411.5/§412).

A *separate* machine enrolling natively (a laptop, a phone) is a different
matter, and **if that machine runs Pi-hole or any local resolver on `:53`,
enroll it with `--disable-dns`**:

```bash
sudo netbird up --disable-dns
```

A fresh (or re-)enrollment turns NetBird's DNS management on by default: it
rewrites `/etc/resolv.conf` to point at its own embedded resolver and tries
to bind `:53`, so the resolver cannot start and **all DNS on that machine
breaks** until `--disable-dns` is (re-)applied. It persists across restarts
and reboots (`DisableDNS: true` in `/var/lib/netbird/default.json`), so it
only needs doing once per enrollment — but a re-enrollment that forgets the
flag breaks DNS again (`plan.md` §368, and §411 for the same bug inside the
routing-peer container, fixed there with `NB_DISABLE_DNS`).

## What is reachable when it finishes

**The dashboard, and only the dashboard** — on the host, and publicly:

```
http://<this-host>:10001          always
https://businesslab.<your-domain> once the tunnel is up
```

That is deliberate but easy to misread as a failure. `start.sh` brings up the
*core stack* — dashboard frontend, backend, database, docker-socket-proxy —
plus Tailscale, because NetBird signalling depends on it. Every other app is
started from the dashboard, so nothing else is running or published yet.

`start.sh` publishes the dashboard's own hostname itself, and does it
differently from every other app: the tunnel routes **straight to
`localhost:<FRONTEND_PORT>`, bypassing Nginx Proxy Manager**. Routing it
through NPM would make the one tool you would use to repair a broken NPM
depend on NPM being healthy. The subdomain defaults to `businesslab` and can
be changed with `DASHBOARD_SUBDOMAIN` in the root `.env`.

The **API is not published**. The frontend proxies `/api` to the backend over
the compose network, so a public API hostname would add attack surface without
adding capability.

Your first login sets the dashboard's own admin account (it is in setup mode
until you do). Sign in, then check that the dashboard reaches the API.

**Settings → Deployment checklist** then shows what a new box still needs set —
base domain, Cloudflare token, tunnel, proxy credentials, email, backup
destination, admin account — each marked *Set* or *To do* with where to set it.
Use it to confirm a per-client box is fully provisioned before handover.

### The order that works

Some apps depend on others, and starting them out of order fails in ways that
look like unrelated bugs:

1. **Nginx Proxy Manager** — every public hostname is served through it, so
   nothing can be exposed until it runs. No manual credential step: the
   dashboard claims/rotates its admin account itself the first time it needs
   the API (see [app-credentials.md](app-credentials.md)).
2. **Authelia** — the login gate in front of every exposed app but Home
   Page. Anything you expose returns errors until Authelia is up, and
   NetBird refuses to start at all without it.
3. **Everything else**, in any order.

### Then, per app

- Start it from the dashboard.
- Set any config it needs (the dashboard pre-fills generated secrets — just
  save).

That's it — every app that can be exposed (has an HTTP port, isn't LAN-only
like Samba or overlay-only like the NPM admin UI) gets a public
`<name>.<domain>` hostname behind Authelia on that start. There is no toggle.
Provisioning creates the NPM proxy host, the tunnel ingress rule and the DNS
record automatically. Home Page is behind Authelia as well, for every
signed-in account (no per-user grant needed).

## If something is not reachable

- **The app is not started.** The most common cause; check the dashboard.
- **NPM is not running.** Everything public depends on it.
- **DNS has not propagated.** New hostnames take a minute; a `000` from the
  host itself can also be a cached NXDOMAIN from before the record existed.
- **The port collided.** `start.sh` allocates from 10100 upward and logs any
  app it had to move; see [ports.md](ports.md).
