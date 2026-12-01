/**
 * Run a one-off `docker compose run` and collect its output, with one timeout
 * and error shape for every caller. Replaces six hand-rolled copies
 * (itflowDb, kimaiDb, nextcloudOcc, docusealDb, paperlessUsers, sambaExec).
 *
 * `args` is everything after `run --rm --no-deps -T` (see composeRun.ts); the
 * caller builds it with `pipedScript` so no script text reaches the host shell.
 * Never throws: a failure, including a hung container killed by the timeout,
 * comes back as `{ ok: false, output }`.
 */

import { exec } from 'child_process';
import type { ResolvedComposeFile } from '../types';
import { composeRunCommand } from './composeRun';

export interface ComposeScriptResult {
  ok: boolean;
  /** Trimmed stdout on success; stderr, or the error message, on failure. */
  output: string;
}

export interface ComposeScriptOptions {
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxBuffer?: number;
}

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_BUFFER = 4 * 1024 * 1024;

export function runComposeScript(
  resolved: Pick<ResolvedComposeFile, 'projectName' | 'composeArgs'>,
  args: string,
  opts: ComposeScriptOptions = {}
): Promise<ComposeScriptResult> {
  const timeout = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return new Promise((resolve) => {
    exec(
      composeRunCommand(resolved, args),
      { timeout, maxBuffer: opts.maxBuffer ?? DEFAULT_MAX_BUFFER, env: opts.env ?? process.env },
      (error, stdout, stderr) => {
        if (error) {
          // exec kills the child on timeout and sets `killed`; say so plainly
          // instead of the generic "Command failed".
          const output = (error as { killed?: boolean }).killed
            ? `timed out after ${Math.round(timeout / 1000)}s`
            : (stderr?.toString() || error.message).trim();
          resolve({ ok: false, output });
          return;
        }
        resolve({ ok: true, output: stdout.toString().trim() });
      }
    );
  });
}
