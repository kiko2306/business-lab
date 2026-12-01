import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ query: vi.fn() }));
const audit = vi.hoisted(() => ({ writeAuditLog: vi.fn(async () => {}) }));
const exposureSettings = vi.hoisted(() => ({ getExposureConfig: vi.fn() }));
const exposure = vi.hoisted(() => ({
  ensureAutoExposure: vi.fn(),
  provisionServiceIfEnabled: vi.fn(),
  getServiceExposureRow: vi.fn(),
}));
const homepage = vi.hoisted(() => ({ regenerateHomepageServices: vi.fn(async () => {}) }));
const authelia = vi.hoisted(() => ({
  syncAutheliaAccessControlSafe: vi.fn(async () => null),
  syncAutheliaOidcClientsSafe: vi.fn(async () => null),
}));
const waf = vi.hoisted(() => ({ ensureEdgeWafRule: vi.fn(async () => 'active') }));
const kumaMonitors = vi.hoisted(() => ({ ensureCriticalServiceMonitors: vi.fn(async () => {}) }));
const registry = vi.hoisted(() => ({ SERVICES: {} as Record<string, unknown> }));
const status = vi.hoisted(() => ({ getServiceStatus: vi.fn(async (name: string) => ({ name, state: 'running' })) }));

vi.mock('../utils/database', () => db);
vi.mock('../utils/audit', () => audit);
vi.mock('../utils/exposureSettings', () => exposureSettings);
vi.mock('./exposure', () => exposure);
vi.mock('./homepageConfig', () => homepage);
vi.mock('./autheliaAccessControl', () => ({ syncAutheliaAccessControlSafe: authelia.syncAutheliaAccessControlSafe }));
vi.mock('./autheliaOidcClients', () => ({ syncAutheliaOidcClientsSafe: authelia.syncAutheliaOidcClientsSafe }));
vi.mock('./uptimeKumaCriticalMonitors', () => kumaMonitors);
vi.mock('./cloudflareWaf', () => waf);
vi.mock('../config/services', () => registry);
vi.mock('./status', () => status);
vi.mock('../utils/logger', () => ({
  default: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { reconcileExposureDrift as reconcile, EXPOSURE_RECONCILE_LAST_RUN_KEY } from './exposureReconciler';

/**
 * Run a reconcile pass, pumping fake timers so the 2s between-services pause
 * doesn't make the test wait for real.
 */
async function reconcileExposureDrift(): ReturnType<typeof reconcile> {
  const pending = reconcile();
  await vi.runAllTimersAsync();
  return pending;
}

beforeEach(() => {
  vi.clearAllMocks();
  status.getServiceStatus.mockImplementation(async (name: string) => ({ name, state: 'running' }));
  vi.useFakeTimers();
  // Two exposable (nextcloud, vaultwarden), one not (samba), plus a secondary key.
  registry.SERVICES = { nextcloud: {}, vaultwarden: {}, samba: {}, 'nextcloud:api': {} };
  exposureSettings.getExposureConfig.mockResolvedValue({ baseDomain: 'example.com' });
  exposure.ensureAutoExposure.mockResolvedValue(undefined);
  // Not-exposable services report attempted:false from provisionServiceIfEnabled
  // (their row never gets enabled) — the reconciler skips them in its tally.
  exposure.provisionServiceIfEnabled.mockImplementation(async (name: string) =>
    name === 'samba' ? { attempted: false } : { attempted: true, success: true }
  );
  exposure.getServiceExposureRow.mockResolvedValue({ status: 'provisioned', last_error: null });
  db.query.mockResolvedValue({ rows: [] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('reconcileExposureDrift', () => {
  it('bails when the service registry is empty', async () => {
    registry.SERVICES = {};
    expect(await reconcileExposureDrift()).toBeNull();
    expect(exposure.provisionServiceIfEnabled).not.toHaveBeenCalled();
  });

  it('bails when global exposure config is not set', async () => {
    exposureSettings.getExposureConfig.mockResolvedValue(null);
    expect(await reconcileExposureDrift()).toBeNull();
    expect(exposure.provisionServiceIfEnabled).not.toHaveBeenCalled();
  });

  it('sweeps every primary registry service and reports a clean pass', async () => {
    const summary = await reconcileExposureDrift();

    // Every primary (secondary `nextcloud:api` filtered out); ensureAutoExposure
    // first so an exposable app that has no row yet gets one.
    expect(exposure.ensureAutoExposure.mock.calls.map((c) => c[0])).toEqual(['nextcloud', 'vaultwarden', 'samba']);
    expect(exposure.provisionServiceIfEnabled.mock.calls.map((c) => c[0])).toEqual([
      'nextcloud',
      'vaultwarden',
      'samba',
    ]);
    // userId null — no real user behind an unattended reconcile pass (the
    // audit_logs FK rejects a fake numeric id, §441).
    expect(exposure.provisionServiceIfEnabled).toHaveBeenCalledWith('nextcloud', null);
    // samba is not exposable (attempted:false) — not counted.
    expect(summary).toEqual({ checked: 2, reconciled: 2, failed: [], notRunning: [], secondaryHostnames: [] });
    expect(audit.writeAuditLog).not.toHaveBeenCalled();
    expect(homepage.regenerateHomepageServices).toHaveBeenCalledOnce();
  });

  // Issue #44 (Q36): the summary named only primary hostnames, so a pass said
  // nothing about e.g. `nextcloud:api`, which has its own NPM host and tunnel route.
  it('lists an app\'s secondary hostnames in the summary, beside the primary', async () => {
    exposure.getServiceExposureRow.mockImplementation(async (key: string) => ({
      status: 'provisioned',
      last_error: null,
      hostname: key === 'nextcloud:api' ? 'api.example.com' : `${key}.example.com`,
    }));
    const summary = await reconcileExposureDrift();
    expect(summary?.secondaryHostnames).toEqual([{ service: 'nextcloud:api', hostname: 'api.example.com' }]);
  });

  it('re-asserts Uptime Kuma\'s monitors each pass, but only while Kuma is running', async () => {
    await reconcileExposureDrift();
    expect(kumaMonitors.ensureCriticalServiceMonitors).toHaveBeenCalledWith('uptime-kuma');

    kumaMonitors.ensureCriticalServiceMonitors.mockClear();
    status.getServiceStatus.mockImplementation(async (name: string) => ({ name, state: 'stopped' }));
    await reconcileExposureDrift();
    expect(kumaMonitors.ensureCriticalServiceMonitors).not.toHaveBeenCalled();
  });

  it('records the heartbeat setting after a pass', async () => {
    await reconcileExposureDrift();
    const write = db.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO settings'));
    expect(write).toBeDefined();
    expect(write![1][0]).toEqual([EXPOSURE_RECONCILE_LAST_RUN_KEY]);
  });

  it('never touches secondary keys directly', async () => {
    await reconcileExposureDrift();
    expect(exposure.ensureAutoExposure.mock.calls.map((c) => c[0])).not.toContain('nextcloud:api');
    expect(exposure.provisionServiceIfEnabled.mock.calls.map((c) => c[0])).not.toContain('nextcloud:api');
  });

  // §915: the edge rule heals the same way — deleted or disabled in the
  // Cloudflare dashboard, it is back within one pass.
  it('re-asserts the Cloudflare WAF probe rule every pass', async () => {
    await reconcileExposureDrift();
    expect(waf.ensureEdgeWafRule).toHaveBeenCalledOnce();
  });

  it('re-asserts the Authelia rules + OIDC clients every pass (drift backstop)', async () => {
    await reconcileExposureDrift();
    expect(authelia.syncAutheliaAccessControlSafe).toHaveBeenCalledOnce();
    expect(authelia.syncAutheliaOidcClientsSafe).toHaveBeenCalledOnce();
  });

  it('flags a service whose exposure will not come back, with an audit row', async () => {
    exposure.getServiceExposureRow.mockImplementation(async (name: string) =>
      name === 'vaultwarden'
        ? { status: 'failed', last_error: 'NPM host 7 not found' }
        : { status: 'provisioned', last_error: null }
    );

    const summary = await reconcileExposureDrift();

    expect(summary).toEqual({
      checked: 2,
      reconciled: 1,
      failed: [{ service: 'vaultwarden', error: 'NPM host 7 not found' }],
      notRunning: [],
      secondaryHostnames: [],
    });
    expect(audit.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'exposure_reconcile', result: 'failure' })
    );
  });

  // §526: a provisioned hostname with a stopped app behind it isn't a
  // failure (no audit row), but mustn't be summarised as "all healthy".
  it('reports exposed apps that are not running separately from failures', async () => {
    status.getServiceStatus.mockImplementation(async (name: string) => ({
      name,
      state: name === 'vaultwarden' ? 'stopped' : 'running',
    }));

    const summary = await reconcileExposureDrift();

    expect(summary?.reconciled).toBe(2);
    expect(summary?.failed).toEqual([]);
    expect(summary?.notRunning).toEqual([{ service: 'vaultwarden', state: 'stopped' }]);
    expect(audit.writeAuditLog).not.toHaveBeenCalled();
  });

  it('treats a thrown provisioning error as a failure, not a crash', async () => {
    exposure.provisionServiceIfEnabled.mockImplementation(async (name: string) => {
      if (name === 'nextcloud') throw new Error('cloudflare 403');
      if (name === 'samba') return { attempted: false };
      return { attempted: true, success: true };
    });

    const summary = await reconcileExposureDrift();

    expect(summary?.failed).toEqual([{ service: 'nextcloud', error: 'cloudflare 403' }]);
    // nextcloud threw (counted), vaultwarden ok, samba skipped → checked 2.
    expect(summary?.checked).toBe(2);
    expect(summary?.reconciled).toBe(1);
  });
});
