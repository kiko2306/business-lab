import { beforeEach, describe, expect, it, vi } from 'vitest';

// Issue #44 (audit Q35): stopping or uninstalling an app tears its exposure
// down at once, instead of leaving the public hostname up until the 6-hour
// reconcile notices. A failed teardown keeps the row enabled so the sweep
// retries (the #30 behaviour of deprovisionServiceExposure).

const exposure = vi.hoisted(() => ({
  ensureAutoExposure: vi.fn(async () => false),
  provisionServiceIfEnabled: vi.fn(async () => ({ attempted: false })),
  deprovisionServiceExposure: vi.fn(async () => true),
  getServiceExposureRow: vi.fn(async () => null),
}));
const db = vi.hoisted(() => ({ query: vi.fn(async (..._args: unknown[]) => ({ rows: [] as unknown[] })) }));
const audit = vi.hoisted(() => ({ writeAuditLog: vi.fn(async () => {}) }));
const homepage = vi.hoisted(() => ({
  applyHomepageConfig: vi.fn(async () => {}),
  regenerateHomepageServices: vi.fn(async () => {}),
}));
const authelia = vi.hoisted(() => ({
  syncAutheliaAccessControlSafe: vi.fn(async () => null),
  syncAutheliaOidcClientsSafe: vi.fn(async () => null),
}));

vi.mock('./exposure', () => exposure);
vi.mock('../utils/database', () => db);
vi.mock('../utils/audit', () => audit);
vi.mock('./homepageConfig', () => homepage);
// startService writes generated secrets to the app's .env; that dir does not
// exist here, so stub the env helpers (the start half only needs the exposure calls).
vi.mock('./appEnv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./appEnv')>()),
  ensureGeneratedSecrets: vi.fn(async () => {}),
  saveServiceEnv: vi.fn(async () => {}),
}));
vi.mock('./autheliaAccessControl', () => ({ syncAutheliaAccessControlSafe: authelia.syncAutheliaAccessControlSafe }));
vi.mock('./autheliaOidcClients', () => ({ syncAutheliaOidcClientsSafe: authelia.syncAutheliaOidcClientsSafe }));
vi.mock('../utils/logger', () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
// The fake compose path does not exist on disk; serve its text so
// ensureServiceSecrets (requiredSecretsFromCompose) finds no required secrets.
vi.mock('fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('fs')>();
  const readFileSync = ((p: unknown, ...rest: unknown[]) =>
    p === '/nonexistent/apps/nextcloud/docker-compose.yml'
      ? 'services:\n  app:\n    image: nextcloud\n'
      : (real.readFileSync as (...a: unknown[]) => unknown)(p, ...rest)) as typeof real.readFileSync;
  return { ...real, readFileSync, default: { ...real, readFileSync } };
});
// `docker compose down` must not run for real.
vi.mock('child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('child_process')>()),
  exec: (_cmd: string, _opts: unknown, cb: (e: null, out: string, err: string) => void) => cb(null, '', ''),
}));
vi.mock('../config/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/services')>()),
  resolveComposeFile: () => ({
    projectName: 'nextcloud',
    appDir: '/nonexistent/apps/nextcloud',
    composeFile: '/nonexistent/apps/nextcloud/docker-compose.yml',
    composeArgs: '-f /nonexistent/apps/nextcloud/docker-compose.yml',
  }),
}));

import * as executor from './executor';

beforeEach(() => {
  vi.clearAllMocks();
  exposure.deprovisionServiceExposure.mockResolvedValue(true);
  db.query.mockResolvedValue({ rows: [] });
});

describe('stopService exposure teardown', () => {
  it('tears down the app\'s hostnames right away, passing the acting user', async () => {
    await executor.stopService('nextcloud', 7);
    expect(exposure.deprovisionServiceExposure).toHaveBeenCalledTimes(1);
    expect(exposure.deprovisionServiceExposure).toHaveBeenCalledWith('nextcloud', 7);
  });

  it('still reports the stop as a success when the teardown fails', async () => {
    // The containers are down either way; the failed teardown is the sweep's
    // to retry, not a reason to answer 500 for a stop that worked.
    exposure.deprovisionServiceExposure.mockResolvedValue(false);
    const result = await executor.stopService('nextcloud', 7);
    expect(result.success).toBe(true);
  });

  it('leaves the row enabled when the teardown fails, so the sweep retries', async () => {
    exposure.deprovisionServiceExposure.mockResolvedValue(false);
    await executor.stopService('nextcloud', 7);
    const disabled = db.query.mock.calls.filter(([sql]) => /UPDATE service_exposure[\s\S]*enabled = false/.test(String(sql)));
    expect(disabled).toEqual([]);
  });

  it('still reports the stop as a success when the teardown throws', async () => {
    exposure.deprovisionServiceExposure.mockRejectedValue(new Error('npm unreachable'));
    const result = await executor.stopService('nextcloud', 7);
    expect(result.success).toBe(true);
  });
});

describe('stop then start', () => {
  it('does not disable the row on a successful stop, and the next start re-provisions the hostname', async () => {
    // deprovisionServiceExposure keeps the primary row enabled (status
    // not_provisioned), so start's settle + publish path brings the hostname back.
    await executor.stopService('nextcloud', 7);
    const disabled = db.query.mock.calls.filter(([sql]) => /UPDATE service_exposure[\s\S]*enabled = false/.test(String(sql)));
    expect(disabled).toEqual([]);
    expect(exposure.ensureAutoExposure).not.toHaveBeenCalled();

    await executor.startService('nextcloud', 7);
    expect(exposure.ensureAutoExposure).toHaveBeenCalledWith('nextcloud', 7);
    expect(exposure.provisionServiceIfEnabled).toHaveBeenCalledWith('nextcloud', 7);
  });
});
