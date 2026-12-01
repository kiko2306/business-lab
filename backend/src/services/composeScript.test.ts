import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exec } from 'child_process';
import { runComposeScript } from './composeScript';

vi.mock('child_process', () => ({ exec: vi.fn() }));

const mockedExec = vi.mocked(exec);
const resolved = { projectName: 'demo', composeArgs: '-f /apps/demo/docker-compose.yml' };

function execResult(error: unknown, stdout = '', stderr = '') {
  mockedExec.mockImplementation(((_c: string, _o: unknown, cb: (...a: unknown[]) => void) => {
    cb(error, stdout, stderr);
  }) as unknown as typeof exec);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('runComposeScript', () => {
  it('builds the one-off compose run command with the given args', async () => {
    execResult(null, 'out');
    await runComposeScript(resolved, '--entrypoint /bin/sh demo -c "x"');
    expect(mockedExec.mock.calls[0][0]).toBe(
      'docker compose -p demo -f /apps/demo/docker-compose.yml run --rm --no-deps -T --entrypoint /bin/sh demo -c "x"'
    );
  });

  it('returns trimmed stdout on success', async () => {
    execResult(null, '  done\n');
    expect(await runComposeScript(resolved, 'a')).toEqual({ ok: true, output: 'done' });
  });

  it('returns trimmed stderr on failure, falling back to the error message', async () => {
    execResult(new Error('boom'), '', ' bad thing \n');
    expect(await runComposeScript(resolved, 'a')).toEqual({ ok: false, output: 'bad thing' });
    execResult(new Error('boom'), '', '');
    expect(await runComposeScript(resolved, 'a')).toEqual({ ok: false, output: 'boom' });
  });

  it('defaults to 60s timeout, 4 MiB buffer and the process env', async () => {
    execResult(null);
    await runComposeScript(resolved, 'a');
    expect(mockedExec.mock.calls[0][1]).toEqual({ timeout: 60_000, maxBuffer: 4 * 1024 * 1024, env: process.env });
  });

  it('passes custom timeout, buffer and env through', async () => {
    execResult(null);
    const env = { X: '1' };
    await runComposeScript(resolved, 'a', { timeoutMs: 5_000, maxBuffer: 1024, env });
    expect(mockedExec.mock.calls[0][1]).toEqual({ timeout: 5_000, maxBuffer: 1024, env });
  });

  it('reports a clear error when the script is killed by the timeout', async () => {
    execResult(Object.assign(new Error('Command failed'), { killed: true, signal: 'SIGTERM' }), '', '');
    expect(await runComposeScript(resolved, 'a', { timeoutMs: 30_000 })).toEqual({
      ok: false,
      output: 'timed out after 30s',
    });
  });
});
