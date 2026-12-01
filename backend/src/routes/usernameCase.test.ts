import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// Audit Q12: usernames are unique ignoring case, login works in any case, and
// the stored (display) case is kept. The database is a fake users table that
// behaves like Postgres would with the lower(username) unique index: it only
// answers a lookup when the SQL compares case-insensitively, and it refuses an
// insert whose lower-cased name is taken.
const db = vi.hoisted(() => ({
  users: [{ id: 1, username: 'alice' }] as { id: number; username: string }[],
}));

vi.mock('../utils/database', async () => {
  const actual = await vi.importActual<typeof import('../utils/database')>('../utils/database');
  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    if (/FROM users WHERE/i.test(sql) && /username/.test(sql)) {
      const wanted = String(params[0]);
      const ci = /lower\(username\)\s*=\s*lower\(\$1\)/i.test(sql);
      const row = db.users.find((u) => (ci ? u.username.toLowerCase() === wanted.toLowerCase() : u.username === wanted));
      return {
        rows: row ? [{ ...row, email: null, password_hash: 'hash', totp_enabled: false }] : [],
      };
    }
    if (/INSERT INTO users/i.test(sql)) {
      const name = String(params[0]);
      if (db.users.some((u) => u.username.toLowerCase() === name.toLowerCase())) {
        throw Object.assign(new Error('duplicate'), {
          code: '23505',
          constraint: actual.USERS_USERNAME_UNIQUE_INDEX,
        });
      }
      const row = { id: db.users.length + 1, username: name };
      db.users.push(row);
      return { rows: [{ ...row, email: 'n@b.pt', created_at: 'x' }] };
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
vi.mock('../services/autheliaSync', () => ({ syncAutheliaUsersSafe: vi.fn(async () => undefined) }));
vi.mock('../services/userRoles', () => ({
  getUserRoles: vi.fn(async () => ['admin']),
  getUserCapabilities: vi.fn(async () => []),
  getCapabilitiesForUsers: vi.fn(),
  getRolesForUsers: vi.fn(),
  setUserCapabilities: vi.fn(),
  setUserRoles: vi.fn(async () => undefined),
  webmasterCount: vi.fn(),
}));
vi.mock('../services/userAppAccess', () => ({
  clearPendingNoSsoFanout: vi.fn(),
  getAppAccessForUsers: vi.fn(),
  getPendingFanoutForUsers: vi.fn(),
  getPendingNoSsoFanoutApps: vi.fn(async () => []),
  getGrantableAppOptionNames: vi.fn().mockResolvedValue(new Set()),
  getGrantableAppOptions: vi.fn(),
  getUserAppAccess: vi.fn(async () => []),
  setUserAppAccess: vi.fn(),
}));
vi.mock('../services/noSsoCredentialFanout', () => ({
  deprovisionNoSsoCredentials: vi.fn(),
  fanOutNoSsoCredentials: vi.fn(),
}));
vi.mock('../services/userDeletionCleanup', () => ({ deprovisionNoSsoAppsForUser: vi.fn() }));
vi.mock('../services/userInvitations', () => ({
  createInvitation: vi.fn().mockResolvedValue('tok'),
  acceptInvitation: vi.fn(),
  verifyInvitation: vi.fn(),
}));
vi.mock('../utils/mailSend', () => ({ sendMail: vi.fn(), mailIsConfigured: vi.fn().mockResolvedValue(true) }));
vi.mock('../utils/generalSettings', () => ({
  getDashboardBaseUrl: vi.fn().mockResolvedValue('https://dash.example'),
}));
vi.mock('../services/refreshRotation', () => ({ claimRefreshToken: vi.fn() }));

import authRouter from './auth';
import usersRouter from './users';

describe('usernames are case-insensitive (audit Q12)', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: 1 } as typeof req.user;
      next();
    });
    app.use('/auth', authRouter);
    app.use('/users', usersRouter);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.close();
  });
  beforeEach(() => {
    db.users = [{ id: 1, username: 'alice' }];
  });

  const post = (path: string, body: unknown) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('logs in as ALICE for account alice and keeps the stored case', async () => {
    const res = await post('/auth/login', { username: 'ALICE', password: 'whatever-long-enough' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: { username: string } };
    expect(body.user.username).toBe('alice');
  });

  it('rejects creating Alice when alice exists with 409', async () => {
    const res = await post('/users', { username: 'Alice', email: 'n@b.pt', roles: ['user'] });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe('Username already exists');
  });

  it('keeps the typed case when the name is free', async () => {
    const res = await post('/users', { username: 'Bob', email: 'b@b.pt', roles: ['user'] });
    expect(res.status).toBe(201);
    expect(db.users.at(-1)?.username).toBe('Bob');
  });
});
