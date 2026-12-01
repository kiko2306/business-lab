import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config/services', () => ({
  getProjectName: vi.fn().mockReturnValue(null),
  isValidServiceName: vi.fn().mockReturnValue(true),
  resolveComposeFile: vi.fn().mockReturnValue(null),
}));
vi.mock('./status', () => ({ getServiceStatus: vi.fn() }));
vi.mock('./realtime', () => ({ resolveStreamTicketUser: vi.fn() }));
vi.mock('./userRoles', () => ({ getUserRoles: vi.fn(), getUserCapabilities: vi.fn() }));
vi.mock('../utils/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { resolveStreamTicketUser } from './realtime';
import { getUserCapabilities, getUserRoles } from './userRoles';
import { startupLogsHandler } from './serviceLogs';

// Audit Q13: the startup-logs SSE is ticket-authenticated outside the JWT gate,
// so a valid ticket alone let any signed-in account (even role `user`) read an
// app's container logs. It now needs `apps:control`, same as starting the app.
describe('startup-logs stream capability gate', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    app.get('/services/:name/startup-logs', startupLogsHandler);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveStreamTicketUser).mockReturnValue(5);
    vi.mocked(getUserCapabilities).mockResolvedValue([]);
  });

  const get = () => fetch(`${base}/services/immich/startup-logs?ticket=t`);

  it('returns 403 for an account without apps:control', async () => {
    vi.mocked(getUserRoles).mockResolvedValue(['user']);
    const res = await get();
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toMatch(/not allow/i);
  });

  it('returns 403 for an admin whose apps:control grant was switched off', async () => {
    vi.mocked(getUserRoles).mockResolvedValue(['admin']);
    vi.mocked(getUserCapabilities).mockResolvedValue(['audit:view']);
    expect((await get()).status).toBe(403);
  });

  it('returns 401 for a bad ticket, before any role lookup', async () => {
    vi.mocked(resolveStreamTicketUser).mockReturnValue(null);
    expect((await get()).status).toBe(401);
    expect(getUserRoles).not.toHaveBeenCalled();
  });

  it('streams for an account holding apps:control', async () => {
    vi.mocked(getUserRoles).mockResolvedValue(['admin']);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    await res.text();
  });
});
