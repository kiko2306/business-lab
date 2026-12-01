import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// Audit Q19: logging out must end the session server-side even when the access
// token is missing or expired. Today /auth/logout sits behind the JWT gate, so
// an expired access token gets 401 and the refresh token stays valid. Wanted:
// the presented refresh token is revoked whatever the access token's state,
// the answer is 204 either way (no token-validity oracle), and the revoked
// token no longer works at /auth/refresh.
//
// The database is a fake refresh_tokens table. The real refreshRotation
// service runs against it, so "refresh after logout -> 401" is proven end to
// end at the route seam, not assumed from a mocked claim.
interface TokenRow {
  token: string;
  user_id: number;
  revoked: boolean;
  rotated_at: Date | null;
  expires_at: Date;
}
const db = vi.hoisted(() => ({ tokens: [] as TokenRow[] }));

vi.mock('../utils/database', async () => {
  const actual = await vi.importActual<typeof import('../utils/database')>('../utils/database');
  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    // Logout revoke: the token to revoke is always $1; a user_id filter ($2) is optional.
    if (/UPDATE refresh_tokens SET revoked = TRUE WHERE token = \$1/i.test(sql)) {
      const rows = db.tokens.filter((t) => t.token === params[0] && (params.length < 2 || t.user_id === params[1]));
      rows.forEach((t) => (t.revoked = true));
      return { rows: [], rowCount: rows.length };
    }
    // claimRefreshToken: spend a live token.
    if (/UPDATE refresh_tokens rt SET rotated_at/i.test(sql)) {
      const t = db.tokens.find(
        (r) => r.token === params[0] && !r.revoked && r.rotated_at === null && r.expires_at.getTime() > Date.now()
      );
      if (!t) return { rows: [], rowCount: 0 };
      t.rotated_at = new Date();
      return { rows: [{ user_id: t.user_id, username: 'alice' }], rowCount: 1 };
    }
    // claimRefreshToken: classify a token that could not be spent.
    if (/FROM refresh_tokens WHERE token = \$1/i.test(sql)) {
      const t = db.tokens.find((r) => r.token === params[0]);
      return {
        rows: t
          ? [
              {
                user_id: t.user_id,
                revoked: t.revoked,
                rotated_at: t.rotated_at,
                expired: t.expires_at.getTime() <= Date.now(),
                age_ms: t.rotated_at ? Date.now() - t.rotated_at.getTime() : null,
              },
            ]
          : [],
        rowCount: t ? 1 : 0,
      };
    }
    // storeRefreshToken on a successful refresh.
    if (/INSERT INTO refresh_tokens/i.test(sql)) {
      db.tokens.push({
        token: String(params[1]),
        user_id: Number(params[0]),
        revoked: false,
        rotated_at: null,
        expires_at: new Date(Date.now() + 60_000),
      });
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  return { ...actual, query, withTransaction: vi.fn() };
});
vi.mock('../utils/password', () => ({
  hashPassword: vi.fn(async () => 'hash'),
  verifyPassword: vi.fn(async () => true),
  getDummyHash: vi.fn(async () => 'dummy'),
}));
// verifyAccessToken throws: every access token in these tests is expired or bad.
// verifyRefreshToken accepts anything, so only the database decides liveness.
vi.mock('../utils/jwt', () => ({
  signAccessToken: vi.fn(() => 'access'),
  signRefreshToken: vi.fn(() => 'refresh-new'),
  signMfaToken: vi.fn(),
  verifyMfaToken: vi.fn(),
  verifyAccessToken: vi.fn(() => {
    throw new Error('jwt expired');
  }),
  verifyRefreshToken: vi.fn(),
  refreshTokenExpiryMs: vi.fn(() => 60_000),
}));
vi.mock('../utils/recovery', () => ({
  isRecoveryModeEnabled: vi.fn(async () => false),
  isLocalRequest: vi.fn(() => true),
}));
vi.mock('../utils/audit', () => ({ writeAuditLog: vi.fn(async () => undefined) }));
vi.mock('../services/userRoles', () => ({
  getUserRoles: vi.fn(async () => ['admin']),
  getUserCapabilities: vi.fn(async () => []),
}));
vi.mock('../services/userAppAccess', () => ({
  clearPendingNoSsoFanout: vi.fn(),
  getPendingNoSsoFanoutApps: vi.fn(async () => []),
  getUserAppAccess: vi.fn(async () => []),
}));
vi.mock('../services/noSsoCredentialFanout', () => ({
  deprovisionNoSsoCredentials: vi.fn(),
  fanOutNoSsoCredentials: vi.fn(),
}));

import authRouter from './auth';

describe('POST /auth/logout revokes the refresh token without a valid access token (audit Q19)', () => {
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
    db.tokens = [
      { token: 'rt-live', user_id: 1, revoked: false, rotated_at: null, expires_at: new Date(Date.now() + 60_000) },
      { token: 'rt-other', user_id: 2, revoked: false, rotated_at: null, expires_at: new Date(Date.now() + 60_000) },
    ];
  });

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });

  it('revokes the refresh token and answers 204 when the access token is expired', async () => {
    const res = await post('/auth/logout', { refreshToken: 'rt-live' }, { Authorization: 'Bearer expired.jwt.token' });
    expect(res.status).toBe(204);
    expect(db.tokens.find((t) => t.token === 'rt-live')?.revoked).toBe(true);
  });

  it('revokes the refresh token and answers 204 when there is no Authorization header', async () => {
    const res = await post('/auth/logout', { refreshToken: 'rt-live' });
    expect(res.status).toBe(204);
    expect(db.tokens.find((t) => t.token === 'rt-live')?.revoked).toBe(true);
  });

  it('refuses /auth/refresh with the token after logout', async () => {
    await post('/auth/logout', { refreshToken: 'rt-live' }, { Authorization: 'Bearer expired.jwt.token' });
    const res = await post('/auth/refresh', { refreshToken: 'rt-live' });
    expect(res.status).toBe(401);
  });

  it('control: the same token refreshes fine before logout', async () => {
    const res = await post('/auth/refresh', { refreshToken: 'rt-live' });
    expect(res.status).toBe(200);
  });

  it('answers 204 for an unknown refresh token, the same as a known one (no oracle)', async () => {
    const res = await post('/auth/logout', { refreshToken: 'rt-never-issued' });
    expect(res.status).toBe(204);
    expect(db.tokens.every((t) => !t.revoked)).toBe(true);
  });

  it('answers 204 with no refresh token in the body and revokes nothing', async () => {
    const res = await post('/auth/logout', {});
    expect(res.status).toBe(204);
    expect(db.tokens.every((t) => !t.revoked)).toBe(true);
  });

  it("revokes only the presented token, not another user's", async () => {
    await post('/auth/logout', { refreshToken: 'rt-live' });
    expect(db.tokens.find((t) => t.token === 'rt-other')?.revoked).toBe(false);
  });
});
