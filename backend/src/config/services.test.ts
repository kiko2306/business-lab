import fs from 'fs';
import os from 'os';
import path from 'path';
import yaml from 'js-yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  SERVICES,
  buildExposureHostname,
  extractComposeEnvVars,
  getPublishedUpstreamPort,
  isAutheliaProtectionRequired,
} from './services';

describe('extractComposeEnvVars', () => {
  it('treats a bare ${VAR} as required', () => {
    const vars = extractComposeEnvVars('PASSWORD: ${PAPERLESS_DB_PASSWORD}');
    expect(vars).toEqual([{ key: 'PAPERLESS_DB_PASSWORD', required: true, defaultValue: null }]);
  });

  it('treats ${VAR:-default} as optional with the given default', () => {
    const vars = extractComposeEnvVars('PORT: ${PAPERLESS_PORT:-8000}');
    expect(vars).toEqual([{ key: 'PAPERLESS_PORT', required: false, defaultValue: '8000' }]);
  });

  it('dedupes repeated keys and stays required if any occurrence lacks a default', () => {
    const content = `
      DBNAME: \${PAPERLESS_DB_NAME:-paperless}
      POSTGRES_DB: \${PAPERLESS_DB_NAME}
    `;
    const vars = extractComposeEnvVars(content);
    expect(vars).toHaveLength(1);
    expect(vars[0]).toEqual({ key: 'PAPERLESS_DB_NAME', required: true, defaultValue: 'paperless' });
  });

  it('allows an empty default', () => {
    const vars = extractComposeEnvVars('FOO: ${FOO:-}');
    expect(vars).toEqual([{ key: 'FOO', required: false, defaultValue: '' }]);
  });

  it('returns nothing for compose content with no variable references', () => {
    expect(extractComposeEnvVars('image: postgres:16-alpine')).toEqual([]);
  });

  it('parses a default that itself references another ${VAR:-default} (Home Page\'s allow-list)', () => {
    const vars = extractComposeEnvVars(
      'HOMEPAGE_ALLOWED_HOSTS: ${HOMEPAGE_ALLOWED_HOSTS:-localhost:${HOMEPAGE_PORT:-10190}}'
    );
    // A `[^}]*`-style default capture would stop at the inner `}`, leaving
    // the outer default truncated to `localhost:${HOMEPAGE_PORT`.
    expect(vars).toContainEqual({
      key: 'HOMEPAGE_ALLOWED_HOSTS',
      required: false,
      defaultValue: 'localhost:${HOMEPAGE_PORT:-10190}',
    });
    expect(vars).toContainEqual({ key: 'HOMEPAGE_PORT', required: false, defaultValue: '10190' });
  });
});

describe('getPublishedUpstreamPort', () => {
  // 'paperless' is a real registry entry whose app directory (basename of
  // its configured composePath) is 'paperless'; pointing APPS_DIR at a temp
  // root and writing a compose file under <tmp>/paperless/ lets
  // resolveComposeFile() find it without touching the checked-in fixtures
  // under apps/, which this test doesn't want to depend on staying in sync.
  let tmpDir: string;
  let originalAppsDir: string | undefined;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'services-test-'));
    fs.mkdirSync(path.join(tmpDir, 'paperless'));
    originalAppsDir = process.env.APPS_DIR;
    process.env.APPS_DIR = tmpDir;
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (originalAppsDir === undefined) {
      delete process.env.APPS_DIR;
    } else {
      process.env.APPS_DIR = originalAppsDir;
    }
  });

  function writeCompose(content: string) {
    fs.writeFileSync(path.join(tmpDir, 'paperless', 'compose.yaml'), content);
  }

  it('reads a literal host port', () => {
    writeCompose('services:\n  app:\n    ports:\n      - "8000:8000"\n');
    expect(getPublishedUpstreamPort('paperless')).toBe(8000);
  });

  it('falls back to the ${VAR:-default} value when no .env overrides it', () => {
    writeCompose('services:\n  app:\n    ports:\n      - "${PAPERLESS_PORT:-8000}:8000"\n');
    expect(getPublishedUpstreamPort('paperless')).toBe(8000);
  });

  it('prefers the app .env value over the compose default', () => {
    writeCompose('services:\n  app:\n    ports:\n      - "${PAPERLESS_PORT:-8000}:8000"\n');
    fs.writeFileSync(path.join(tmpDir, 'paperless', '.env'), 'PAPERLESS_PORT=9001\n');
    expect(getPublishedUpstreamPort('paperless')).toBe(9001);
  });

  it('returns null when the compose file has no ports mapping', () => {
    writeCompose('services:\n  app:\n    image: paperless\n');
    expect(getPublishedUpstreamPort('paperless')).toBeNull();
  });

  it('returns null for a service with no installed compose file', () => {
    fs.rmSync(path.join(tmpDir, 'paperless'), { recursive: true, force: true });
    expect(getPublishedUpstreamPort('paperless')).toBeNull();
  });

  it('returns null for a name not in the registry', () => {
    expect(getPublishedUpstreamPort('not-a-real-service')).toBeNull();
  });

  describe('with a portEnvVar (multi-port apps, e.g. additionalExposures)', () => {
    it('picks the port mapping matching that specific env var, not the first one in the file', () => {
      writeCompose(
        'services:\n' +
          '  dashboard:\n' +
          '    ports:\n' +
          '      - "${DASH_PORT:-8081}:80"\n' +
          '  api:\n' +
          '    ports:\n' +
          '      - "${API_PORT:-8080}:8080"\n'
      );
      expect(getPublishedUpstreamPort('paperless', 'API_PORT')).toBe(8080);
      expect(getPublishedUpstreamPort('paperless', 'DASH_PORT')).toBe(8081);
      // Unqualified call still keeps its old "first port in file" behavior.
      expect(getPublishedUpstreamPort('paperless')).toBe(8081);
    });

    it('respects an app .env override for that specific var', () => {
      writeCompose(
        'services:\n' +
          '  dashboard:\n' +
          '    ports:\n' +
          '      - "${DASH_PORT:-8081}:80"\n' +
          '  api:\n' +
          '    ports:\n' +
          '      - "${API_PORT:-8080}:8080"\n'
      );
      fs.writeFileSync(path.join(tmpDir, 'paperless', '.env'), 'API_PORT=9999\n');
      expect(getPublishedUpstreamPort('paperless', 'API_PORT')).toBe(9999);
    });

    it('returns null when no port mapping uses that env var', () => {
      writeCompose('services:\n  app:\n    ports:\n      - "${DASH_PORT:-8081}:80"\n');
      expect(getPublishedUpstreamPort('paperless', 'API_PORT')).toBeNull();
    });

    it('picks the web port over earlier non-web ports on the same service, given its env var (pihole-shaped)', () => {
      // Regression: pihole publishes DNS (53/tcp, 53/udp) before its web
      // port on the *same* service block — "first port in the file" (the
      // unqualified call) picks DNS, which is why exposure needs
      // exposurePortEnvVar for it (see services.ts).
      writeCompose(
        'services:\n' +
          '  pihole:\n' +
          '    ports:\n' +
          '      - "${PIHOLE_DNS_PORT:-53}:53/tcp"\n' +
          '      - "${PIHOLE_DNS_PORT:-53}:53/udp"\n' +
          '      - "${PIHOLE_WEB_PORT:-8080}:80/tcp"\n'
      );
      expect(getPublishedUpstreamPort('paperless')).toBe(53);
      expect(getPublishedUpstreamPort('paperless', 'PIHOLE_WEB_PORT')).toBe(8080);
    });

    it('picks the web port over an earlier SERVICE that publishes one (netbird-shaped)', () => {
      // Regression: netbird-vpn's signal container is declared first in its
      // compose file and gained a published port when signal was exposed for
      // remote peers. "First port in the file" then resolved to signal's,
      // silently pointing the primary hostname at a gRPC service — which
      // answers a browser GET with `invalid gRPC request method "GET"`.
      // Hence exposurePortEnvVar on netbird-vpn in services.ts.
      writeCompose(
        'services:\n' +
          '  netbird-vpn:\n' +
          '    ports:\n' +
          '      - "${NETBIRD_SIGNAL_PORT:-8086}:80"\n' +
          '  netbird-dashboard:\n' +
          '    ports:\n' +
          '      - "${NETBIRD_DASHBOARD_PORT:-8081}:80"\n' +
          '  netbird-management:\n' +
          '    ports:\n' +
          '      - "${NETBIRD_MGMT_PORT:-8080}:80"\n'
      );
      expect(getPublishedUpstreamPort('paperless')).toBe(8086);
      expect(getPublishedUpstreamPort('paperless', 'NETBIRD_DASHBOARD_PORT')).toBe(8081);
      expect(getPublishedUpstreamPort('paperless', 'NETBIRD_MGMT_PORT')).toBe(8080);
      expect(getPublishedUpstreamPort('paperless', 'NETBIRD_SIGNAL_PORT')).toBe(8086);
    });
  });

  describe('a host-networked service (hostNetworkPort)', () => {
    // 'home-assistant' is the real registry entry carrying hostNetworkPort:
    // it runs with `network_mode: host` so its zeroconf/SSDP/DHCP discovery
    // can see the LAN, and host networking publishes nothing for the compose
    // parser to read.
    function writeHaCompose(content: string) {
      fs.mkdirSync(path.join(tmpDir, 'home-assistant'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'home-assistant', 'docker-compose.yml'), content);
    }

    it('returns the declared port even though the compose file publishes none', () => {
      writeHaCompose('services:\n  home-assistant:\n    network_mode: host\n');
      expect(getPublishedUpstreamPort('home-assistant')).toBe(8123);
    });

    it('still returns null when the app is not installed', () => {
      // The declaration says where an installed service listens, not that an
      // uninstalled one is exposable — exposure keys off this being null.
      expect(getPublishedUpstreamPort('home-assistant')).toBeNull();
    });

    it('leaves portEnvVar lookups to the compose file', () => {
      // An additionalExposures port names a published mapping, so it must
      // keep coming from the file rather than collapsing to the host port.
      writeHaCompose('services:\n  extra:\n    ports:\n      - "${EXTRA_PORT:-9123}:80"\n');
      expect(getPublishedUpstreamPort('home-assistant', 'EXTRA_PORT')).toBe(9123);
      expect(getPublishedUpstreamPort('home-assistant', 'MISSING_PORT')).toBeNull();
    });
  });
});

describe('samba is LAN-only', () => {
  // Samba publishes 445, so getPublishedUpstreamPort reports a port — the
  // lanOnly flag is what keeps the dashboard from treating that as
  // exposable (routes/services.ts) and from provisioning an NPM host for a
  // non-HTTP protocol (services/exposure.ts).
  it('carries lanOnly and a homepage group but no exposure port var', () => {
    expect(SERVICES['samba'].lanOnly).toBe(true);
    expect(SERVICES['samba'].exposurePortEnvVar).toBeUndefined();
  });

  it('samba, clamav, jellyfin and dozzle are flagged lanOnly', () => {
    const lanOnly = Object.entries(SERVICES)
      .filter(([, s]) => s.lanOnly)
      .map(([name]) => name)
      .sort();
    // samba (SMB/445) — a non-HTTP protocol the tunnel can't carry.
    // clamav (clamd/3310) — its own protocol, no web UI; lanOnly keeps
    // auto-exposure (§331) from publishing a broken hostname for it.
    // jellyfin — media streamed on-premises only (§344); no SSO, weak own
    // login, not for the public tunnel.
    // dozzle — no login of its own, shows every container's logs; never
    // on the tunnel.
    expect(lanOnly).toEqual(['clamav', 'dozzle', 'jellyfin', 'samba']);
  });

  it('flags the keys-to-the-kingdom apps overlayOnly, keeping them off the public tunnel', () => {
    const overlayOnly = Object.entries(SERVICES)
      .filter(([, s]) => s.overlayOnly)
      .map(([name]) => name)
      .sort();
    // nginx-proxy-manager: the proxy's own admin. pihole: DNS admin.
    // guacamole: RDP/VNC/SSH to every overlay host. kopia: reads + deletes
    // every backup. n8n: runs arbitrary code (§344). Each is one weak login
    // away from the whole estate and has no client-facing use — reached over
    // the overlay, never the public tunnel, and never with Authelia stacked
    // in front (two logins — §342). ITFlow is NOT here: its client portal has
    // to be public, so it's batch 2 (expose-direct + own login).
    expect(overlayOnly).toEqual(['guacamole', 'kopia', 'n8n', 'nginx-proxy-manager', 'pihole']);
  });
});

describe('netbird-vpn exposures', () => {
  const netbird = SERVICES['netbird-vpn'];

  it('exposes the management API and the relay', () => {
    const suffixes = (netbird.additionalExposures ?? []).map((e) => e.suffix);
    expect(suffixes).toContain('api');
    expect(suffixes).toContain('relay');
  });

  it('does NOT expose signal through the tunnel', () => {
    // Regression guard, not a style preference. Signal registers a peer by
    // replying with response HEADERS on a gRPC stream that then stays open,
    // and Cloudflare never flushes headers while a stream is open — verified
    // on both the http2 and quic transports, so no connector setting fixes
    // it (plan.md §52). Signal is published over Tailscale Funnel instead
    // (NETBIRD_SIGNAL_HOSTNAME -> Signal.URI, written by start.sh).
    //
    // Re-adding it here would provision a perfectly healthy-looking NPM host
    // + tunnel ingress + DNS record that silently never works, which is
    // exactly how this cost several sessions to diagnose.
    const suffixes = (netbird.additionalExposures ?? []).map((e) => e.suffix);
    expect(suffixes).not.toContain('signal');
  });

  it('keeps the primary hostname pinned to the dashboard port', () => {
    // The signal container is declared first in the compose file and does
    // publish a port, so "first port in the file" would resolve to it.
    expect(netbird.exposurePortEnvVar).toBe('NETBIRD_DASHBOARD_PORT');
  });
});

describe('buildExposureHostname', () => {
  it('defaults to <service>.<base domain>', () => {
    expect(buildExposureHostname('immich', 'example.com')).toBe('immich.example.com');
  });

  it('honours exposureSubdomain when the service sets one', () => {
    // The browser terminal is implemented with wetty but must always be
    // published at ssh.<domain> — the address is what a person types, the
    // service name is internal identity.
    expect(SERVICES['wetty'].exposureSubdomain).toBe('ssh');
    expect(buildExposureHostname('wetty', 'example.com')).toBe('ssh.example.com');
  });

  it('stems additionalExposures from the same subdomain', () => {
    expect(buildExposureHostname('netbird-vpn', 'example.com', 'api')).toBe('netbird-vpn-api.example.com');
    expect(buildExposureHostname('wetty', 'example.com', 'x')).toBe('ssh-x.example.com');
  });

  it('falls back to the service name for an unknown service', () => {
    expect(buildExposureHostname('not-a-service', 'example.com')).toBe('not-a-service.example.com');
  });

  it('returns the bare base domain for an apex exposure', () => {
    // The Home Page is served at the zone apex too (§111) — no subdomain, no
    // suffix, whatever the service name.
    expect(buildExposureHostname('homepage', 'example.com', undefined, { apex: true })).toBe('example.com');
  });
});

describe('homepage apex exposure', () => {
  it('declares an apex additionalExposures entry pointed at the Home Page port', () => {
    const apex = (SERVICES['homepage'].additionalExposures ?? []).find((extra) => extra.apex);
    expect(apex).toBeDefined();
    expect(apex?.suffix).toBeUndefined();
    expect(apex?.portEnvVar).toBe('HOMEPAGE_PORT');
  });
});

describe('oidcClient declarations', () => {
  // autheliaOidcClients.ts reads secretEnvKey from the app's .env and skips
  // the client if it's unset — so the key must also be in autoGeneratedSecrets
  // (or hiddenGeneratedSecrets), or the client silently never registers.
  it('every oidcClient secret is one the dashboard generates', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      if (!service.oidcClient) continue;
      const generated = [
        ...(service.autoGeneratedSecrets ?? []),
        ...(service.hiddenGeneratedSecrets ?? []),
      ];
      expect(generated, `${name}: ${service.oidcClient.secretEnvKey} is not generated`).toContain(
        service.oidcClient.secretEnvKey
      );
    }
  });

  it('every oidcClient redirect path is absolute', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      for (const p of service.oidcClient?.redirectPaths ?? []) {
        expect(p.startsWith('/'), `${name}: redirect path ${p} must start with /`).toBe(true);
      }
    }
  });

  // An app that logs in through Authelia OIDC with its own form hidden must
  // NOT also carry skipAutheliaProtection — that would drop the Authelia
  // client it depends on (§342 filter in userAppAccess).
  it('an OIDC app is never also skipAutheliaProtection', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      if (service.oidcClient) {
        expect(service.skipAutheliaProtection, `${name}`).not.toBe(true);
      }
    }
  });
});

// plan.md §938: Mealie set no admin group, so every Authelia sign-in landed as a
// non-admin and only the dashboard's own account could reach Mealie's admin pages.
// `admins` is what autheliaSync gives an Administrador total (webmaster).
describe('Mealie admins come from Authelia', () => {
  it('maps the Authelia admins group to Mealie admin', () => {
    expect(SERVICES['mealie'].oidcClient?.appEnv?.OIDC_ADMIN_GROUP).toBe('admins');
  });

  // A key the dashboard writes into the app's env file does nothing unless the
  // compose file's `environment:` passes it into the container.
  it('passes every OIDC setting the dashboard writes into the Mealie container', () => {
    const repoRoot = path.resolve(__dirname, '../../..');
    const compose = yaml.load(fs.readFileSync(path.join(repoRoot, 'apps/mealie/docker-compose.yml'), 'utf8')) as {
      services: { mealie: { environment: Record<string, string> } };
    };
    const passed = Object.keys(compose.services.mealie.environment);
    for (const key of Object.keys(SERVICES['mealie'].oidcClient?.appEnv ?? {})) {
      expect(passed, key).toContain(key);
    }
  });
});

describe('Authelia login is mandatory by default', () => {
  it('exempts Authelia itself and apps that cannot hide their own login', () => {
    // Home Page was the public front door (§111) until §913 put it behind
    // Authelia for every signed-in user.
    expect(isAutheliaProtectionRequired('homepage')).toBe(true);
    expect(SERVICES['homepage'].autheliaAllUsers).toBe(true);
    expect(isAutheliaProtectionRequired('authelia')).toBe(false);
    // DocuSeal community has no SSO and no way to hide its login form, so it's
    // exposed directly with only its own login rather than two logins (§342).
    expect(isAutheliaProtectionRequired('docuseal')).toBe(false);
    // ITFlow: SAML-only (no OIDC), can't hide its form, client portal must be
    // public — own login only, wizard-bootstrapped (§350).
    expect(isAutheliaProtectionRequired('itflow')).toBe(false);
  });

  it('requires it for every other exposed app, regardless of any stored state', () => {
    expect(isAutheliaProtectionRequired('paperless')).toBe(true);
    expect(isAutheliaProtectionRequired('vaultwarden')).toBe(true);
  });
});

describe('generated secrets coverage', () => {
  // Principle 3: anything the system can derive, it must derive. A shipped
  // 'change-me' that nobody replaces is a silent misconfiguration — Authelia
  // simply refuses to start, NPM's database rejects its own credentials.
  it('generates every secret that does not have to come from outside', () => {
    const declared = (name: string) => [
      ...(SERVICES[name]?.autoGeneratedSecrets ?? []),
      ...(SERVICES[name]?.hiddenGeneratedSecrets ?? []),
    ];
    expect(declared('code-server')).toEqual(
      expect.arrayContaining(['CODE_SERVER_SUDO_PASSWORD', 'CODE_SERVER_PASSWORD'])
    );
    expect(declared('nginx-proxy-manager')).toEqual(
      expect.arrayContaining(['NPM_DB_PASSWORD', 'NPM_DB_ROOT_PASSWORD'])
    );
    expect(declared('pihole')).toContain('PIHOLE_WEB_PASSWORD');
    expect(declared('authelia')).toEqual(
      expect.arrayContaining(['AUTHELIA_SESSION_SECRET', 'AUTHELIA_JWT_SECRET'])
    );
  });

  it('does not pretend to generate a third-party credential', () => {
    // A Tailscale auth key comes from Tailscale; it cannot be invented. It is
    // prompted for by start.sh instead, which is the honest place for it.
    expect(declared_tailscale()).not.toContain('TAILSCALE_AUTH_KEY');
    function declared_tailscale() {
      return [
        ...(SERVICES['tailscale']?.autoGeneratedSecrets ?? []),
        ...(SERVICES['tailscale']?.hiddenGeneratedSecrets ?? []),
      ];
    }
  });
});

describe('home-assistant host networking', () => {
  const ha = SERVICES['home-assistant'];
  // Read the checked-in compose file directly (not via APPS_DIR, which other
  // suites here repoint at a temp root) so this guards the real coupling:
  // three files have to agree on 8123, and nothing else forces them to.
  const composeText = fs.readFileSync(
    path.resolve(__dirname, '../../..', ha.composePath),
    'utf8'
  );

  it('runs with host networking, which is what makes discovery work', () => {
    // zeroconf/mDNS, SSDP/UPnP and the DHCP sniffer all read broadcast and
    // multicast traffic that never crosses a Docker bridge. Put HA back on a
    // bridge and its "Discovered" section is permanently empty.
    expect(composeText).toMatch(/^\s*network_mode:\s*host\s*$/m);
  });

  it('publishes no port, because host networking cannot remap one', () => {
    expect(composeText).not.toMatch(/^\s*ports:\s*$/m);
  });

  it('declares the port it binds, so exposure and health checks can find it', () => {
    // With no ports: mapping there is nothing in the compose file to parse —
    // hostNetworkPort is the only thing pointing exposure at the right port.
    expect(ha.hostNetworkPort).toBe(8123);
    expect(composeText).toContain(`:${ha.hostNetworkPort}/manifest.json`);
    expect(ha.healthCheck.url).toContain(`:${ha.hostNetworkPort}/`);
  });
});

describe('NetBird signal port coupling', () => {
  // plan.md §69: the §59 port renumbering moved signal from 8086 to 10252 but
  // left start.sh's Tailscale Funnel fallback on 8086, so Funnel proxied a
  // dead port and every peer failed to pair — with nothing in the repo or
  // Docker keeping the two in sync. Three checked-in places carry that port
  // and nothing else forces them to agree, so this test does.
  const repoRoot = path.resolve(__dirname, '../../..');
  const read = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

  const composeDefault = read('apps/netbird-vpn/docker-compose.yml').match(
    /\$\{NETBIRD_SIGNAL_PORT:-(\d+)\}:80/
  )?.[1];
  const envExample = read('apps/netbird-vpn/.env.example').match(
    /^NETBIRD_SIGNAL_PORT=(\d+)/m
  )?.[1];
  // start.sh: SIGNAL_PORT="${SIGNAL_PORT:-10252}" — the fallback used on a host
  // whose netbird-vpn/.env never set the variable (exactly the §69 case).
  const startShFallback = read('start.sh').match(
    /SIGNAL_PORT="\$\{SIGNAL_PORT:-(\d+)\}"/
  )?.[1];

  it('finds the port declared in all three places', () => {
    expect(composeDefault, 'compose ${NETBIRD_SIGNAL_PORT:-N}:80').toBeDefined();
    expect(envExample, '.env.example NETBIRD_SIGNAL_PORT=N').toBeDefined();
    expect(startShFallback, 'start.sh SIGNAL_PORT fallback').toBeDefined();
  });

  it('agrees on the port everywhere, so Funnel never points at a dead one', () => {
    expect(envExample).toBe(composeDefault);
    expect(startShFallback).toBe(composeDefault);
  });
});

describe('dependency declarations', () => {
  const entries = Object.entries(SERVICES);

  it('only names services that exist in the registry', () => {
    for (const [name, service] of entries) {
      for (const dep of [...(service.dependsOn ?? []), ...(service.requires ?? [])]) {
        expect(SERVICES[dep], `${name} declares an unknown dependency: ${dep}`).toBeDefined();
      }
    }
  });

  it('never declares a service as its own dependency', () => {
    for (const [name, service] of entries) {
      expect([...(service.dependsOn ?? []), ...(service.requires ?? [])]).not.toContain(name);
    }
  });

  it('keeps dependsOn free of cycles, which would make both apps unstartable', () => {
    // Only the hard tier can deadlock: it is the one that blocks a start.
    const seen = new Set<string>();
    const visit = (name: string, trail: string[]): void => {
      if (trail.includes(name)) {
        throw new Error(`dependsOn cycle: ${[...trail, name].join(' -> ')}`);
      }
      if (seen.has(name)) {
        return;
      }
      seen.add(name);
      for (const dep of SERVICES[name]?.dependsOn ?? []) {
        visit(dep, [...trail, name]);
      }
    };
    expect(() => entries.forEach(([name]) => visit(name, []))).not.toThrow();
  });

  it('gates a start only on what actually stops the app booting', () => {
    // NetBird crash-loops without Authelia's OIDC provider, so that one blocks
    // the start. Tailscale (signal via Funnel) and NPM (its API + login
    // routes) break what it does, not whether it comes up — gating starts on
    // the proxy would mean nothing could be started while NPM is down.
    expect(SERVICES['netbird-vpn'].dependsOn).toEqual(['authelia']);
    expect(SERVICES['netbird-vpn'].requires).toEqual(
      expect.arrayContaining(['tailscale', 'nginx-proxy-manager'])
    );
    expect(SERVICES['netbird-vpn'].requires).not.toContain('authelia');
    // CrowdSec parses NPM's access logs; with NPM down it is healthy and idle.
    expect(SERVICES['crowdsec'].requires).toEqual(['nginx-proxy-manager']);
    expect(SERVICES['crowdsec'].dependsOn).toBeUndefined();
  });
});

// composePath is nominal — upstream projects name the file inconsistently, so
// the app directory is probed the same way resolveComposeFile does.
const composeText = (composePath: string) => {
  const dir = path.resolve(__dirname, '../../..', path.dirname(composePath));
  const found = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml']
    .map((file) => path.join(dir, file))
    .find((file) => fs.existsSync(file));
  if (!found) {
    throw new Error(`no compose file in ${dir}`);
  }
  return fs.readFileSync(found, 'utf8');
};

describe('compose comments never spell out a literal variable-substitution example', () => {
  // extractComposeEnvVars scans raw file text for ${...}, comments included —
  // it can't tell a real reference from a comment illustrating the syntax.
  // webdav's own comment about this fix wrote `${VAR}` literally and got a
  // phantom required "VAR" field in the config panel for its trouble (found
  // live); vaultwarden had the same landmine (`${VAR:-}`) pre-existing.
  // Fixed by rewording both comments to describe the syntax without writing
  // it; this guards against a third one.
  it('produces no phantom "VAR" key from any service compose file', () => {
    for (const service of Object.values(SERVICES)) {
      const text = composeText(service.composePath);
      const keys = extractComposeEnvVars(text).map((v) => v.key);
      expect(keys, `${service.name}: a comment likely spells out \${VAR} literally`).not.toContain('VAR');
    }
  });
});

describe('a gated additionalExposure', () => {
  // plan.md §637. A secondary hostname is public by default — provisioned with
  // autheliaProtected: false and excluded from the access_control rules — so
  // opting one into the gate is the new case, not opting one out.
  const gatedExtras = Object.values(SERVICES).flatMap((service) =>
    (service.additionalExposures ?? [])
      .filter((extra) => extra.autheliaProtected)
      .map((extra) => ({ service, extra }))
  );

  it("belongs to an app that is itself Authelia-protected", () => {
    for (const { service } of gatedExtras) {
      // The rule admits the app's own group, and autheliaSync only creates
      // that group for an app in getAppAccessOptions. On a skipAuthelia app
      // the rule would name a group that never exists, quietly admitting
      // nobody but admins — a gate that looks configured and is not.
      expect(
        isAutheliaProtectionRequired(service.name),
        `${service.name} has a gated additionalExposure but is not itself Authelia-protected`
      ).toBe(true);
    }
  });

  it('is off by default, so existing secondary hostnames stay public', () => {
    // NetBird's management API and relay are reached by native clients that
    // cannot follow a login redirect; flipping the default would break them.
    const netbird = SERVICES['netbird-vpn'].additionalExposures ?? [];
    expect(netbird.length).toBeGreaterThan(0);
    for (const extra of netbird) {
      expect(extra.autheliaProtected, `netbird ${extra.suffix} must stay public`).toBeFalsy();
    }
    // The Home Page's apex is gated like the page itself (§913) — it lists
    // every exposed app's hostname.
    const apex = (SERVICES['homepage'].additionalExposures ?? []).find((e) => e.apex);
    expect(apex?.autheliaProtected).toBe(true);
  });
});

describe('Home Page discovery labels', () => {
  // homepageConfig.ts generates the Home Page's services.yaml from these
  // labels (name/group/icon/description) — a tile per running, exposed app
  // (plan.md §114). An app missing them would generate a broken or nameless
  // tile, so the labels stay mandatory for every app in the registry, checked
  // here rather than left to whoever reviews the next compose file.

  it('are carried by every app', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      const text = composeText(service.composePath);
      expect(text, `${name} has no homepage.name label`).toContain('homepage.name=');
      expect(text, `${name} has no homepage.group label`).toContain('homepage.group=');
    }
  });

  // An app flagged hideFromHomePage still needs the labels — the registry-wide
  // check above covers it, and the flag only suppresses the tile, not the
  // metadata (§131.2).
  it('are still required for an app that is hidden from the Home Page', () => {
    expect(SERVICES['onlyoffice'].hideFromHomePage).toBe(true);
    const text = composeText(SERVICES['onlyoffice'].composePath);
    expect(text).toContain('homepage.name=');
    expect(text).toContain('homepage.group=');
  });
});

describe('mobileApps (plan.md §663)', () => {
  // Curated, not derived — a real dedicated first-party app exists for each
  // of these and no others, researched app-by-app rather than assumed from
  // "self-hosted app therefore has a companion app" (most don't). Regression
  // test: a typo here silently drops or wrongly adds a platform badge.
  const EXPECTED: Record<string, { android?: boolean; ios?: boolean }> = {
    'netbird-vpn': { android: true, ios: true },
    'home-assistant': { android: true, ios: true },
    tailscale: { android: true, ios: true },
    vaultwarden: { android: true, ios: true },
    nextcloud: { android: true, ios: true },
    immich: { android: true, ios: true },
    vikunja: { android: true, ios: true },
    ntfy: { android: true, ios: true },
    jellyfin: { android: true, ios: true },
    mealie: { android: true, ios: true },
    meshcentral: { android: true, ios: true },
  };

  it('is set only on the researched apps, with the researched platforms', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      expect(service.mobileApps, `${name}.mobileApps`).toEqual(EXPECTED[name]);
    }
  });
});

describe('database backup coverage', () => {
  // An app whose compose file runs a database server needs a `backup:` entry,
  // or the scheduled dump skips it and the file backup copies its live data
  // files raw — which can restore corrupt, silently, and is only discovered
  // the day someone needs it.
  //
  // guacamole shipped without one (§88.6) and nothing caught it, which is why
  // this is a registry-wide rule rather than a review habit. onlyoffice is the
  // case this cannot see: its Postgres lives inside the documentserver image
  // rather than as its own compose service, so there is no image line to match.
  const DB_IMAGE = /^\s+image:.*(postgres|mariadb|mysql|percona)/im;

  it('declares a dump for every app that runs a database server', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      if (!DB_IMAGE.test(composeText(service.composePath))) {
        continue;
      }
      expect(
        service.backup,
        `${name} runs a database container but declares no backup: entry, so nothing dumps it`
      ).toBeDefined();
    }
  });

  it('names a compose service that the app actually defines', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      if (!service.backup) {
        continue;
      }
      // A typo here fails open: findContainer finds nothing and the dump is
      // reported as "not running — skipped", which counts as a success.
      expect(
        composeText(service.composePath),
        `${name} declares backup.service '${service.backup.service}', which is not a service in its compose file`
      ).toMatch(new RegExp(`^\\s+${service.backup.service}:\\s*$`, 'm'));
    }
  });
});

describe('memory limits', () => {
  // Every service in every managed app's compose file carries a `mem_limit`
  // (plan.md §300 Phase C). Without one, a single runaway container can push
  // the whole 14 GiB host into swap-thrash — the exact problem §290–§299 hit
  // during a self-update. Checked registry-wide here so a new app can't ship
  // without a cap. `mem_reservation` is advisory and not required.
  const KNOWN_UNLIMITED = new Set<string>([]);

  it('are declared on every service of every registry app', () => {
    for (const [name, service] of Object.entries(SERVICES)) {
      const doc = yaml.load(composeText(service.composePath)) as {
        services?: Record<string, Record<string, unknown>>;
      };
      for (const [svc, body] of Object.entries(doc.services ?? {})) {
        if (KNOWN_UNLIMITED.has(svc) || body === null || typeof body !== 'object') {
          continue;
        }
        expect(
          body.mem_limit,
          `${name}: compose service '${svc}' has no mem_limit`
        ).toBeDefined();
      }
    }
  });
});

// §425: two ways a bypass pattern silently fails, both of which took Authelia
// down on the live host. A TypeScript string literal eats the backslash in
// '\?' (so the config got `(?.*)?$`, which Go's regexp rejects outright and
// Authelia refuses to boot on), and Authelia matches `resources` against the
// path *plus query string*, so a bare `$` never matches a real request.
describe('autheliaBypassPaths', () => {
  const withBypass = Object.values(SERVICES).filter((s) => s.autheliaBypassPaths?.length);

  it('is declared by at least the services that need it', () => {
    expect(withBypass.map((s) => s.name).sort()).toEqual(['hotel', 'navidrome', 'ntfy', 'tally', 'vaultwarden', 'vikunja']);
  });

  it('compiles as a regex — a lost backslash makes Authelia refuse to start', () => {
    for (const service of withBypass) {
      for (const pattern of service.autheliaBypassPaths ?? []) {
        expect(() => new RegExp(pattern), `${service.name}: ${pattern}`).not.toThrow();
        // `(?` is the tell for the eaten backslash: valid in JS as a group
        // modifier, rejected by Go's regexp, so it passes a naive compile
        // check and still breaks Authelia.
        expect(pattern, `${service.name}: ${pattern} looks like '\\?' lost its backslash`).not.toContain('(?.');
      }
    }
  });

  const matchesAny = (patterns: string[], path: string) => patterns.some((p) => new RegExp(p).test(path));

  it("admits the requests native clients actually send, query strings included", () => {
    const ntfy = SERVICES.ntfy.autheliaBypassPaths ?? [];
    expect(matchesAny(ntfy, '/homelab-alerts/json')).toBe(true);
    // The credential check the Android app makes before subscribing — the
    // one whose absence made the app say "no connection" (§430).
    expect(matchesAny(ntfy, '/homelab-alerts/auth')).toBe(true);
    expect(matchesAny(ntfy, '/homelab-alerts/json?poll=1&since=cFdmck')).toBe(true);
    expect(matchesAny(ntfy, '/homelab-alerts/ws')).toBe(true);
    expect(matchesAny(ntfy, '/v1/health')).toBe(true);

    // hotel's property agent, same shape as tally's below.
    const hotel = SERVICES.hotel.autheliaBypassPaths ?? [];
    expect(matchesAny(hotel, '/agent/enrol')).toBe(true);
    expect(matchesAny(hotel, '/agent/units?since=2026-01-01')).toBe(true);
    // The admin API stays gated — a bypass swallowing it would publish every
    // guest's passport details.
    expect(matchesAny(hotel, '/api/units')).toBe(false);

    // tally's shop agents: they carry an enrolment-issued token, so they can
    // never follow a redirect to Authelia's login form (§627). The query-string
    // case is the one that matters — a WebSocket handshake carries one.
    const tally = SERVICES.tally.autheliaBypassPaths ?? [];
    expect(matchesAny(tally, '/agent')).toBe(true);
    expect(matchesAny(tally, '/agent/connect')).toBe(true);
    expect(matchesAny(tally, '/agent/connect?store=7a31eb60')).toBe(true);
    // Admin routes stay gated — a bypass that swallowed them would publish
    // every shop's takings.
    expect(matchesAny(tally, '/api/stores')).toBe(false);
    expect(matchesAny(tally, '/agents')).toBe(false);

    const vw = SERVICES.vaultwarden.autheliaBypassPaths ?? [];
    expect(matchesAny(vw, '/identity/connect/token')).toBe(true);
    expect(matchesAny(vw, '/api/sync?excludeDomains=true')).toBe(true);
    expect(matchesAny(vw, '/notifications/hub/negotiate')).toBe(true);

    const vikunja = SERVICES.vikunja.autheliaBypassPaths ?? [];
    expect(matchesAny(vikunja, '/api/v1/login')).toBe(true);
    expect(matchesAny(vikunja, '/api/v1/tasks/1?filter=done')).toBe(true);

    const navidrome = SERVICES.navidrome.autheliaBypassPaths ?? [];
    expect(matchesAny(navidrome, '/rest/ping.view?u=a&t=b&s=c&v=1.16.1&c=x')).toBe(true);
    expect(matchesAny(navidrome, '/rest/stream?id=1')).toBe(true);
    // The web UI, the native API and lookalike prefixes stay gated.
    expect(matchesAny(navidrome, '/')).toBe(false);
    expect(matchesAny(navidrome, '/api/user')).toBe(false);
    expect(matchesAny(navidrome, '/restore')).toBe(false);
  });

  it('does not admit what must stay behind Authelia', () => {
    const ntfy = SERVICES.ntfy.autheliaBypassPaths ?? [];
    // Publishing from outside, and the web UI.
    expect(matchesAny(ntfy, '/homelab-alerts')).toBe(false);
    expect(matchesAny(ntfy, '/')).toBe(false);

    const vw = SERVICES.vaultwarden.autheliaBypassPaths ?? [];
    // Registration must stay gated or open signups become public; the admin
    // panel and the web vault likewise.
    expect(matchesAny(vw, '/identity/accounts/register')).toBe(false);
    expect(matchesAny(vw, '/admin')).toBe(false);
    expect(matchesAny(vw, '/admin/diagnostics')).toBe(false);
    expect(matchesAny(vw, '/')).toBe(false);

    const vikunja = SERVICES.vikunja.autheliaBypassPaths ?? [];
    // The web UI keeps requiring an Authelia session.
    expect(matchesAny(vikunja, '/')).toBe(false);
  });
});

// §428: a credential generated for the human to copy elsewhere has to be
// readable in the config panel, and the *_ADMIN_PASSWORD convention that
// covers app logins does not cover every such case — ntfy's subscriber
// credentials go into a phone app.
describe('readableSecrets', () => {
  it('never marks a key that is also hidden — hidden always wins', () => {
    for (const service of Object.values(SERVICES)) {
      for (const key of service.readableSecrets ?? []) {
        expect(service.hiddenGeneratedSecrets ?? [], `${service.name}: ${key}`).not.toContain(key);
        expect(service.hiddenEnvKeys ?? [], `${service.name}: ${key}`).not.toContain(key);
      }
    }
  });

  // A guard against this becoming a habit: every entry turns a write-only
  // secret into a readable one, so the list should stay short and deliberate.
  it('is declared only where a human genuinely has to read the value', () => {
    const declaring = Object.values(SERVICES)
      .filter((s) => s.readableSecrets?.length)
      .map((s) => s.name)
      .sort();
    expect(declaring).toEqual(['ntfy', 'webdav']);
    expect(SERVICES.ntfy.readableSecrets).toEqual(['NTFY_SUBSCRIBE_TOKEN', 'NTFY_SUBSCRIBE_PASSWORD']);
    // WebDAV's one account is for a native client (a backup tool) to paste
    // in, same shape as ntfy's subscriber credentials going into a phone app.
    expect(SERVICES.webdav.readableSecrets).toEqual(['WEBDAV_PASSWORD']);
  });

  // The config panel's field list comes from extractComposeEnvVars against
  // the app's own compose file (appEnv.ts loadStatus), not from services.ts
  // directly — a readableSecrets key the compose file never references as
  // `${VAR}` is declared but invisible, exactly the webdav bug found live
  // (§470): the panel showed nothing to read, despite the value being
  // generated correctly underneath. Same trick as ntfy's
  // NTFY_SUBSCRIBE_TOKEN/PASSWORD fixes it — pass the key through as a
  // compose `environment:` entry even if the app itself never reads it.
  it('every readable secret is referenced in its own compose file, so the panel can show it', () => {
    for (const service of Object.values(SERVICES)) {
      if (!service.readableSecrets?.length) continue;
      const text = composeText(service.composePath);
      const referenced = new Set(extractComposeEnvVars(text).map((v) => v.key));
      for (const key of service.readableSecrets) {
        expect(referenced.has(key), `${service.name}: ${key} is readableSecrets but not in its compose file`).toBe(
          true
        );
      }
    }
  });
});
