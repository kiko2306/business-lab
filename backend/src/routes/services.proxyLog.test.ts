import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/database', () => ({ query: vi.fn(), withTransaction: vi.fn() }));
vi.mock('../utils/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock('../services/userRoles', () => ({ getUserRoles: vi.fn(), getUserCapabilities: vi.fn() }));
vi.mock('../services/npmProxyLog', () => ({ readProxyHostLog: vi.fn() }));

import { readProxyHostLog } from '../services/npmProxyLog';
import { getUserCapabilities, getUserRoles } from '../services/userRoles';
import servicesRouter from './services';

// Issue #37: reading NPM's access log is a dashboard action behind `audit:view`.
// The real requireCapability runs here; authMiddleware is the mount's job, so a
// stand-in sets req.user.
describe('GET /services/:name/proxy-log', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    app.use((req, _res, next) => {
      (req as unknown as { user: { id: number } }).user = { id: 1 };
      next();
    });
    app.use('/services', servicesRouter);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/services`;
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    vi.mocked(getUserRoles).mockReset();
    vi.mocked(getUserCapabilities).mockReset();
    vi.mocked(readProxyHostLog).mockReset();
  });

  it('is 403 without audit:view', async () => {
    vi.mocked(getUserRoles).mockResolvedValue(['user'] as never);
    vi.mocked(getUserCapabilities).mockResolvedValue([]);

    const response = await fetch(`${base}/paperless/proxy-log`);

    expect(response.status).toBe(403);
    expect(readProxyHostLog).not.toHaveBeenCalled();
  });

  it('is 200 with the log lines when the user holds audit:view', async () => {
    // Grants only narrow an admin; the `user` role holds no capability at all.
    vi.mocked(getUserRoles).mockResolvedValue(['admin'] as never);
    vi.mocked(getUserCapabilities).mockResolvedValue(['audit:view'] as never);
    vi.mocked(readProxyHostLog).mockResolvedValue({ hostname: 'paperless.example.com', lines: ['a', 'b'] });

    const response = await fetch(`${base}/paperless/proxy-log?lines=2`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ hostname: 'paperless.example.com', lines: ['a', 'b'] });
    expect(readProxyHostLog).toHaveBeenCalledWith('paperless', 2);
  });

  it('is 404 when the service has no proxy host', async () => {
    vi.mocked(getUserRoles).mockResolvedValue(['admin'] as never);
    vi.mocked(getUserCapabilities).mockResolvedValue(['audit:view'] as never);
    vi.mocked(readProxyHostLog).mockRejectedValue(Object.assign(new Error('No proxy host.'), { statusCode: 404 }));

    const response = await fetch(`${base}/paperless/proxy-log`);

    expect(response.status).toBe(404);
  });
});
