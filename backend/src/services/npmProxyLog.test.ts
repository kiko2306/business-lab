import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./exposure', () => ({ getServiceExposureRow: vi.fn() }));

import { getServiceExposureRow } from './exposure';
import { readProxyHostLog } from './npmProxyLog';

// Reading NPM's access log is a dashboard action (issue #37) so no console
// `docker exec` step is needed. NPM's ./data/app is its /data, so the log
// lives under the apps dir, one file per proxy host id.
describe('readProxyHostLog', () => {
  let appsDir: string;
  let logDir: string;
  const previousAppsDir = process.env.APPS_DIR;

  const row = (overrides: Record<string, unknown> = {}) =>
    ({ service_name: 'paperless', hostname: 'paperless.example.com', npm_host_id: 7, ...overrides }) as never;

  const writeLog = (id: number, count: number) => {
    const body = Array.from({ length: count }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
    fs.writeFileSync(path.join(logDir, `proxy-host-${id}_access.log`), body);
  };

  beforeAll(() => {
    appsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'npm-proxy-log-'));
    process.env.APPS_DIR = appsDir;
    logDir = path.join(appsDir, 'nginx-proxy-manager/data/app/log');
    fs.mkdirSync(logDir, { recursive: true });
  });

  afterAll(() => {
    if (previousAppsDir === undefined) delete process.env.APPS_DIR;
    else process.env.APPS_DIR = previousAppsDir;
    fs.rmSync(appsDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    vi.mocked(getServiceExposureRow).mockReset();
    for (const f of fs.readdirSync(logDir)) fs.rmSync(path.join(logDir, f));
  });

  it('reads proxy-host-<id>_access.log and returns the hostname', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row({ npm_host_id: 7 }));
    writeLog(7, 3);

    const result = await readProxyHostLog('paperless');

    expect(getServiceExposureRow).toHaveBeenCalledWith('paperless');
    expect(result).toEqual({ hostname: 'paperless.example.com', lines: ['line 1', 'line 2', 'line 3'] });
  });

  it('returns the last N lines', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row());
    writeLog(7, 50);

    const result = await readProxyHostLog('paperless', 5);

    expect(result.lines).toEqual(['line 46', 'line 47', 'line 48', 'line 49', 'line 50']);
  });

  it('defaults to 100 lines', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row());
    writeLog(7, 250);

    const result = await readProxyHostLog('paperless');

    expect(result.lines).toHaveLength(100);
    expect(result.lines[0]).toBe('line 151');
    expect(result.lines[99]).toBe('line 250');
  });

  it('clamps lines above 1000 to 1000', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row());
    writeLog(7, 1200);

    const result = await readProxyHostLog('paperless', 5000);

    expect(result.lines).toHaveLength(1000);
    expect(result.lines[999]).toBe('line 1200');
  });

  it('clamps lines below 1 to 1', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row());
    writeLog(7, 10);

    expect((await readProxyHostLog('paperless', 0)).lines).toEqual(['line 10']);
    expect((await readProxyHostLog('paperless', -20)).lines).toEqual(['line 10']);
  });

  // Only the tail is read, so a big log cannot pin the backend's memory; the
  // cut lands mid-line, and that partial line must not leak into the result.
  it('reads only the tail of a log larger than 512 KB, with whole lines', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row());
    const long = 'x'.repeat(200);
    const body = Array.from({ length: 5000 }, (_, i) => `line ${i + 1} ${long}`).join('\n') + '\n';
    fs.writeFileSync(path.join(logDir, 'proxy-host-7_access.log'), body);
    const result = await readProxyHostLog('paperless', 1000);
    expect(result.lines).toHaveLength(1000);
    expect(result.lines[0]).toBe(`line 4001 ${long}`);
    expect(result.lines[999]).toBe(`line 5000 ${long}`);
  });

  it('returns an empty list when the log file does not exist', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row({ npm_host_id: 99 }));

    const result = await readProxyHostLog('paperless');

    expect(result).toEqual({ hostname: 'paperless.example.com', lines: [] });
  });

  it('throws not-found (404) when the service has no exposure row', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(null);

    await expect(readProxyHostLog('paperless')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws not-found (404) when npm_host_id is null', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row({ npm_host_id: null }));

    await expect(readProxyHostLog('paperless')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws not-found (404) when hostname is null', async () => {
    vi.mocked(getServiceExposureRow).mockResolvedValue(row({ hostname: null }));

    await expect(readProxyHostLog('paperless')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses an id that is not a positive integer before building a path', async () => {
    for (const bad of [0, -1, 1.5, '../x']) {
      vi.mocked(getServiceExposureRow).mockResolvedValue(row({ npm_host_id: bad }));
      await expect(readProxyHostLog('paperless')).rejects.toMatchObject({ statusCode: 404 });
    }
  });
});
