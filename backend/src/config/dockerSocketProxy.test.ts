import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { SERVICES } from './services';

// Audit Q5 (issue #15): Dozzle and Home Page only need to read containers,
// logs and events. They must reach Docker through a read-only
// tecnativa/docker-socket-proxy sidecar in their own compose file, never the
// raw /var/run/docker.sock, and never through the dashboard's own proxy
// (which allows POST and BUILD).

const repoRoot = path.resolve(__dirname, '../../..');

type ComposeService = {
  image?: string;
  environment?: Record<string, unknown> | string[];
  volumes?: string[];
};

function loadServices(app: string): Record<string, ComposeService> {
  const text = fs.readFileSync(path.join(repoRoot, 'apps', app, 'docker-compose.yml'), 'utf8');
  return (yaml.load(text) as { services: Record<string, ComposeService> }).services;
}

function envOf(svc: ComposeService): Record<string, string> {
  const env = svc.environment ?? {};
  if (Array.isArray(env)) {
    return Object.fromEntries(
      env.map((line) => {
        const i = line.indexOf('=');
        return i < 0 ? [line, ''] : [line.slice(0, i), line.slice(i + 1)];
      })
    );
  }
  return Object.fromEntries(Object.entries(env).map(([k, v]) => [k, String(v)]));
}

const RAW_SOCKET = '/var/run/docker.sock';

// [app, the service that runs the app itself]
const APPS: Array<[string, string]> = [['dozzle', 'dozzle']];

describe.each(APPS)('%s reads Docker through a read-only socket proxy', (app, appService) => {
  const services = loadServices(app);
  const proxies = Object.entries(services).filter(([, s]) => (s.image ?? '').startsWith('tecnativa/docker-socket-proxy'));

  it('does not mount the raw Docker socket into the app container', () => {
    const volumes = services[appService].volumes ?? [];
    expect(volumes.filter((v) => v.includes('docker.sock'))).toEqual([]);
  });

  it('has its own docker-socket-proxy sidecar, pinned to a version tag', () => {
    expect(proxies).toHaveLength(1);
    expect(proxies[0][1].image).toMatch(/^tecnativa\/docker-socket-proxy:v\d+\.\d+\.\d+$/);
  });

  it('mounts the raw socket only into the proxy, read-only', () => {
    const [proxyName, proxy] = proxies[0];
    expect(proxyName).not.toBe(appService);
    expect(proxy.volumes).toEqual([`${RAW_SOCKET}:${RAW_SOCKET}:ro`]);
  });

  it('allows only containers, logs, events (and info/version/ping), with no POST and no EXEC', () => {
    const env = envOf(proxies[0][1]);
    // Explicitly off, so a future image default cannot turn them on silently.
    expect(env.POST).toBe('0');
    expect(env.EXEC).toBe('0');
    expect(env.CONTAINERS).toBe('1');
    const allowed = new Set(['CONTAINERS', 'EVENTS', 'INFO', 'VERSION', 'PING', 'POST', 'EXEC']);
    const enabled = Object.entries(env)
      .filter(([, v]) => v === '1')
      .map(([k]) => k);
    expect(enabled.filter((k) => !allowed.has(k))).toEqual([]);
    for (const dangerous of ['BUILD', 'IMAGES', 'NETWORKS', 'VOLUMES', 'SECRETS', 'SWARM', 'PLUGINS', 'DELETE', 'ALLOW_START', 'ALLOW_STOP', 'ALLOW_RESTARTS']) {
      expect(env[dangerous] ?? '0').toBe('0');
    }
  });

  it('does not publish the proxy port to the host', () => {
    expect((proxies[0][1] as { ports?: unknown }).ports).toBeUndefined();
  });
});

describe('dozzle', () => {
  it('points DOCKER_HOST at its proxy sidecar over tcp', () => {
    const services = loadServices('dozzle');
    const proxyName = Object.keys(services).find((n) => (services[n].image ?? '').startsWith('tecnativa/docker-socket-proxy'));
    expect(proxyName).toBeDefined();
    expect(envOf(services['dozzle']).DOCKER_HOST).toBe(`tcp://${proxyName}:2375`);
  });

  it('is lanOnly, so auto-exposure never puts it on the tunnel', () => {
    expect(SERVICES['dozzle'].lanOnly).toBe(true);
  });
});

describe('home-page', () => {
  // Home Page does not use Docker at all (docker.yaml is comment-only, tiles
  // come from the generated services.yaml), so it gets no sidecar.
  it('does not mount the raw Docker socket', () => {
    const volumes = loadServices('home-page')['homepage'].volumes ?? [];
    expect(volumes.filter((v) => v.includes('docker.sock'))).toEqual([]);
  });

  it('defines no docker-socket-proxy service', () => {
    const services = loadServices('home-page');
    const proxies = Object.values(services).filter((s) => (s.image ?? '').startsWith('tecnativa/docker-socket-proxy'));
    expect(proxies).toEqual([]);
  });

  it('is not lanOnly (it stays the public start page)', () => {
    expect(SERVICES['homepage'].lanOnly).toBeFalsy();
  });
});
