import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import type { Server } from 'http';

// plan.md audit Q14: POST /auth/setup must create exactly one Webmaster even
// when two requests arrive together. The DB is faked: `state.users` is the
// users table, a mutex stands in for pg_advisory_xact_lock, and the
// middleware's own count query always reads "0" (the stale read both racers
// get before either has inserted) so only the route's re-check can stop the
// second request.
const state = vi.hoisted(() => ({
  users: 0,
  roles: 0,
  locked: Promise.resolve() as Promise<void>,
  usersInserted: 0,
}));

vi.mock('../utils/database', () => {
  const handle = async (sql: string) => {
    if (/COUNT\(\*\)/i.test(sql)) return { rows: [{ cnt: String(state.users) }] };
    if (/INSERT INTO users/i.test(sql)) {
      // Yield so a racing request can interleave when nothing serialises them.
      await new Promise((r) => setTimeout(r, 20));
      state.users += 1;
      state.usersInserted += 1;
      return { rows: [{ id: state.users, username: 'boss' }] };
    }
    if (/INSERT INTO user_roles/i.test(sql)) {
      state.roles += 1;
      return { rows: [] };
    }
    return { rows: [] };
  };
  return {
    // The middleware's pre-check: always the stale "nobody set up yet" read.
    query: vi.fn(async (sql: string) =>
      /COUNT\(\*\)/i.test(sql) ? { rows: [{ cnt: '0' }] } : handle(sql)
    ),
    withTransaction: vi.fn(async (fn: (c: unknown) => Promise<unknown>) => {
      let release!: () => void;
      const prev = state.locked;
      state.locked = new Promise<void>((r) => (release = r));
      let holdsLock = false;
      const client = {
        query: async (sql: string) => {
          if (/pg_advisory_xact_lock/i.test(sql)) {
            await prev; // wait for the previous holder to commit
            holdsLock = true;
            return { rows: [] };
          }
          return handle(sql);
        },
      };
      try {
        return await fn(client);
      } finally {
        if (!holdsLock) await prev;
        release();
      }
    }),
    uniqueViolation: vi.fn(() => null),
  };
});
vi.mock('../utils/password', () => ({
  hashPassword: vi.fn(async () => 'hash'),
  verifyPassword: vi.fn(),
  getDummyHash: vi.fn(),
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
  getUserRoles: vi.fn(async () => ['webmaster']),
  getUserCapabilities: vi.fn(async () => []),
  setUserRoles: vi.fn(async () => undefined),
}));

import router from './auth';

describe('POST /setup', () => {
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    state.users = 0;
    state.roles = 0;
    state.usersInserted = 0;
    state.locked = Promise.resolve();
    const app = express();
    app.use(express.json());
    app.use('/', router);
    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const setup = (username: string) =>
    fetch(`${baseUrl}/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        email: `${username}@example.com`,
        password: 'Correct-Horse-9-Battery',
      }),
    });

  it('creates the webmaster on a normal single setup', async () => {
    const res = await setup('boss');
    expect(res.status).toBe(201);
    expect(state.usersInserted).toBe(1);
    expect(state.roles).toBe(1);
  });

  it('gives one 201 and one 403 for two parallel setups, and one webmaster', async () => {
    const [a, b] = await Promise.all([setup('boss'), setup('rival')]);
    expect([a.status, b.status].sort()).toEqual([201, 403]);
    expect(state.usersInserted).toBe(1);
    expect(state.roles).toBe(1);
    const loser = a.status === 403 ? a : b;
    expect(await loser.json()).toEqual({ error: 'Setup is already complete' });
  });
});
