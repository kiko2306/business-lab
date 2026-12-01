import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// Audit Q11: when the credential fan-out into a no-SSO app fails at login,
// that app's pending marker must stay so the next login retries it. Only the
// apps that succeeded are cleared. fanOutNoSsoCredentials now has to report
// which apps failed (it resolves to the failed app names), and the login
// route clears the pending marker for the rest only.
const fanOut = vi.hoisted(() => ({
  fanOutNoSsoCredentials: vi.fn<(apps: string[], input: unknown) => Promise<string[]>>(),
  getPendingNoSsoFanoutApps: vi.fn<(userId: number) => Promise<string[]>>(),
  clearPendingNoSsoFanout: vi.fn<(userId: number, apps: string[]) => Promise<void>>(),
}));

vi.mock('../utils/database', async () => {
  const actual = await vi.importActual<typeof import('../utils/database')>('../utils/database');
  const query = vi.fn(async (sql: string) => {
    if (/FROM users WHERE/i.test(sql) && /username/.test(sql)) {
      return {
        rows: [{ id: 1, username: 'alice', email: 'alice@example.pt', password_hash: 'hash', totp_enabled: false }],
      };
    }
    return { rows: [] };
  });
  return { ...actual, query, withTransaction: vi.fn() };
});
vi.mock('../utils/password', () => ({
  hashPassword: vi.fn(async () => 'hash'),
  verifyPassword: vi.fn(async () => true),
  getDummyHash: vi.fn(async () => 'dummy'),
}));
vi.mock('../utils/jwt', () => ({
  signAccessToken: vi.fn(() => 'access'),
  signRefreshToken: vi.fn(() => 'refresh'),
  signMfaToken: vi.fn(),
  verifyMfaToken: vi.fn(),
  verifyRefreshToken: vi.fn(),
  refreshTokenExpiryMs: vi.fn(() => 1000),
}));
vi.mock('../utils/audit', () => ({ writeAuditLog: vi.fn(async () => undefined) }));
vi.mock('../services/userRoles', () => ({
  getUserRoles: vi.fn(async () => ['admin']),
  getUserCapabilities: vi.fn(async () => []),
}));
vi.mock('../services/userAppAccess', () => ({
  clearPendingNoSsoFanout: fanOut.clearPendingNoSsoFanout,
  getPendingNoSsoFanoutApps: fanOut.getPendingNoSsoFanoutApps,
  getUserAppAccess: vi.fn(async () => []),
}));
vi.mock('../services/noSsoCredentialFanout', () => ({
  deprovisionNoSsoCredentials: vi.fn(),
  fanOutNoSsoCredentials: fanOut.fanOutNoSsoCredentials,
}));
vi.mock('../services/refreshRotation', () => ({ claimRefreshToken: vi.fn() }));

import authRouter from './auth';

/** Every app name the login route asked to clear, across all calls. */
function clearedApps(): string[] {
  return fanOut.clearPendingNoSsoFanout.mock.calls.flatMap(([, apps]) => apps);
}

describe('login keeps the pending fan-out marker for apps that failed (audit Q11)', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/auth', authRouter);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.close();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    fanOut.clearPendingNoSsoFanout.mockResolvedValue(undefined);
  });

  const login = () =>
    fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'whatever-long-enough' }),
    });

  it('clears the marker only for the app that succeeded when one app fails', async () => {
    fanOut.getPendingNoSsoFanoutApps.mockResolvedValue(['nocodb', 'itflow']);
    fanOut.fanOutNoSsoCredentials.mockResolvedValue(['itflow']);

    const res = await login();

    expect(res.status).toBe(200);
    expect(clearedApps()).toEqual(['nocodb']);
    expect(clearedApps()).not.toContain('itflow');
  });

  it('retries only the failed app on the next login', async () => {
    // Login 1: itflow fails, nocodb succeeds -> only nocodb is cleared.
    fanOut.getPendingNoSsoFanoutApps.mockResolvedValueOnce(['nocodb', 'itflow']);
    fanOut.fanOutNoSsoCredentials.mockResolvedValueOnce(['itflow']);
    await login();

    // Login 2: the store now only lists itflow as pending.
    fanOut.getPendingNoSsoFanoutApps.mockResolvedValueOnce(['itflow']);
    fanOut.fanOutNoSsoCredentials.mockResolvedValueOnce([]);
    const res = await login();

    expect(res.status).toBe(200);
    expect(fanOut.fanOutNoSsoCredentials).toHaveBeenCalledTimes(2);
    expect(fanOut.fanOutNoSsoCredentials.mock.calls[1][0]).toEqual(['itflow']);
    expect(clearedApps()).toEqual(['nocodb', 'itflow']);
  });

  it('clears the marker for every app when all succeed', async () => {
    fanOut.getPendingNoSsoFanoutApps.mockResolvedValue(['nocodb', 'itflow']);
    fanOut.fanOutNoSsoCredentials.mockResolvedValue([]);

    const res = await login();

    expect(res.status).toBe(200);
    expect(clearedApps().sort()).toEqual(['itflow', 'nocodb']);
  });

  it('clears nothing when every app fails', async () => {
    fanOut.getPendingNoSsoFanoutApps.mockResolvedValue(['nocodb', 'itflow']);
    fanOut.fanOutNoSsoCredentials.mockResolvedValue(['nocodb', 'itflow']);

    const res = await login();

    expect(res.status).toBe(200);
    expect(clearedApps()).toEqual([]);
  });
});
