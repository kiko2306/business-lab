import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/database', () => ({
  query: vi.fn(),
  uniqueViolation: vi.fn(),
  withTransaction: vi.fn(),
}));
vi.mock('../services/userRoles', () => ({
  getCapabilitiesForUsers: vi.fn(),
  getRolesForUsers: vi.fn(),
  getUserRoles: vi.fn(),
  getUserCapabilities: vi.fn(),
  setUserCapabilities: vi.fn(),
  setUserRoles: vi.fn(),
  webmasterCount: vi.fn(),
}));
vi.mock('../services/userAppAccess', () => ({
  clearPendingNoSsoFanout: vi.fn(),
  getAppAccessForUsers: vi.fn(),
  getPendingFanoutForUsers: vi.fn(),
  getGrantableAppOptionNames: vi.fn().mockResolvedValue(new Set()),
  getGrantableAppOptions: vi.fn(),
  getUserAppAccess: vi.fn(),
  setUserAppAccess: vi.fn(),
}));
vi.mock('../services/autheliaSync', () => ({ syncAutheliaUsersSafe: vi.fn().mockResolvedValue(null) }));
vi.mock('../services/noSsoCredentialFanout', () => ({
  deprovisionNoSsoCredentials: vi.fn(),
  fanOutNoSsoCredentials: vi.fn(),
}));
vi.mock('../services/userDeletionCleanup', () => ({ deprovisionNoSsoAppsForUser: vi.fn() }));
vi.mock('../services/userInvitations', () => ({ createInvitation: vi.fn().mockResolvedValue('tok') }));
vi.mock('../utils/mailSend', () => ({ sendMail: vi.fn(), mailIsConfigured: vi.fn().mockResolvedValue(true) }));
vi.mock('../utils/generalSettings', () => ({
  getDashboardBaseUrl: vi.fn().mockResolvedValue('https://dash.example'),
}));
vi.mock('../utils/audit', () => ({ writeAuditLog: vi.fn() }));
vi.mock('../utils/password', () => ({ hashPassword: vi.fn() }));

import { query } from '../utils/database';
import { getUserRoles, setUserCapabilities, setUserRoles } from '../services/userRoles';
import type { Role } from '../auth/capabilities';
import usersRouter from './users';

const mockedQuery = vi.mocked(query);
const mockedGetUserRoles = vi.mocked(getUserRoles);
const mockedSetUserRoles = vi.mocked(setUserRoles);
const mockedSetUserCapabilities = vi.mocked(setUserCapabilities);

const CALLER = 2;
const OTHER = 3;

// Roles by account id; each test sets the caller's and the target's.
let rolesById: Record<number, Role[]> = {};

// Audit Q9 (plan.md §873 follow-up): a `users:manage` holder must not edit their
// own grants or roles, and only a Webmaster hands out the Webmaster role. The
// capability gate itself lives at the mount in index.ts; this tests the router.
describe('users router grant rules', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: CALLER } as typeof req.user;
      next();
    });
    app.use('/users', usersRouter);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/users`;
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    rolesById = { [CALLER]: ['admin'], [OTHER]: ['admin'] };
    mockedGetUserRoles.mockImplementation(async (id: number): Promise<Role[]> => rolesById[id] ?? []);
    mockedQuery.mockImplementation((async (sql: string) => {
      if (sql.includes('INSERT INTO users')) {
        return { rows: [{ id: 9, username: 'new', email: 'n@b.pt', created_at: 'x' }] };
      }
      if (sql.includes('FROM user_roles')) {
        return { rows: [{ n: 0 }] };
      }
      return { rows: [{ username: 'target' }] };
    }) as unknown as typeof query);
  });

  const errorOf = async (res: Response) => ((await res.json()) as { error: string }).error;

  const send = (method: string, path: string, body: unknown) =>
    fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('refuses a caller editing their own feature grants with 403', async () => {
    const res = await send('PUT', `/${CALLER}/capabilities`, { capabilities: ['audit:view'] });
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toMatch(/own/i);
    expect(mockedSetUserCapabilities).not.toHaveBeenCalled();
  });

  it('still lets a caller edit another admin\'s feature grants', async () => {
    const res = await send('PUT', `/${OTHER}/capabilities`, { capabilities: ['audit:view'] });
    expect(res.status).toBe(200);
    expect(mockedSetUserCapabilities).toHaveBeenCalledWith(OTHER, ['audit:view']);
  });

  it('refuses a caller changing their own roles with 403', async () => {
    const res = await send('PUT', `/${CALLER}/roles`, { roles: ['admin', 'user'] });
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toMatch(/own/i);
    expect(mockedSetUserRoles).not.toHaveBeenCalled();
  });

  it('refuses a non-Webmaster promoting another account to Webmaster', async () => {
    const res = await send('PUT', `/${OTHER}/roles`, { roles: ['webmaster'] });
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toMatch(/webmaster/i);
    expect(mockedSetUserRoles).not.toHaveBeenCalled();
  });

  it('lets a Webmaster promote another account to Webmaster', async () => {
    rolesById[CALLER] = ['webmaster'];
    const res = await send('PUT', `/${OTHER}/roles`, { roles: ['webmaster'] });
    expect(res.status).toBe(200);
    expect(mockedSetUserRoles).toHaveBeenCalledWith(OTHER, ['webmaster']);
  });

  it('refuses a non-Webmaster creating a Webmaster account', async () => {
    const res = await send('POST', '/', { username: 'newone', email: 'n@b.pt', roles: ['webmaster'] });
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toMatch(/webmaster/i);
    expect(mockedSetUserRoles).not.toHaveBeenCalled();
  });

  it('lets a Webmaster create a Webmaster account', async () => {
    rolesById[CALLER] = ['webmaster'];
    const res = await send('POST', '/', { username: 'newone', email: 'n@b.pt', roles: ['webmaster'] });
    expect(res.status).toBe(201);
    expect(mockedSetUserRoles).toHaveBeenCalledWith(9, ['webmaster']);
  });
});
