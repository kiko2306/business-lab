import fs from 'fs/promises';
import path from 'path';
import { getAppsDir } from '../config/services';
import { HttpError } from '../types';
import { getServiceExposureRow } from './exposure';

const DEFAULT_LINES = 100;
const MAX_LINES = 1000;
// Access logs grow until NPM rotates them; read only the tail so a big log
// cannot pin the backend's memory. 1000 lines of access log fit well inside it.
const TAIL_BYTES = 512 * 1024;

const notFound = (message: string): HttpError => Object.assign(new Error(message), { statusCode: 404 });

/**
 * Last lines of NPM's access log for a service's proxy host, so a "the app
 * cannot connect" diagnosis is a dashboard action rather than a console step.
 * Read from the host mount (NPM's ./data/app is its /data) because the docker
 * socket proxy has EXEC off, so `docker exec tail` is not available.
 */
export async function readProxyHostLog(
  serviceName: string,
  lines: number = DEFAULT_LINES
): Promise<{ hostname: string; lines: string[] }> {
  const row = await getServiceExposureRow(serviceName);
  const id = row?.npm_host_id;
  if (!row || !row.hostname) {
    throw notFound(`${serviceName} has no proxy host.`);
  }
  // The id comes from the database, but it ends up in a path: refuse anything else.
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    throw notFound(`${serviceName} has no proxy host.`);
  }

  const count = Math.min(MAX_LINES, Math.max(1, Math.trunc(Number.isFinite(lines) ? lines : DEFAULT_LINES)));
  const file = path.join(getAppsDir(), 'nginx-proxy-manager/data/app/log', `proxy-host-${id}_access.log`);

  let text: string;
  try {
    const handle = await fs.open(file, 'r');
    try {
      const { size } = await handle.stat();
      const start = Math.max(0, size - TAIL_BYTES);
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(size - start), 0, size - start, start);
      text = buffer.subarray(0, bytesRead).toString('utf8');
      // A read that starts mid-file almost always starts mid-line: drop that partial line.
      if (start > 0) text = text.slice(text.indexOf('\n') + 1);
    } finally {
      await handle.close();
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { hostname: row.hostname, lines: [] };
    }
    throw error;
  }
  return { hostname: row.hostname, lines: text.split('\n').filter((line) => line !== '').slice(-count) };
}
