import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { execFile, ExecFileOptions } from 'child_process';
import crypto from 'crypto';
import { query } from '../utils/database';
import { isSecretSettingKey, SEALED_SHAPE, setSettings } from '../utils/settingsStore';
import { openSecret, sealSecret } from '../utils/totpSecret';
import { readKopiaRepositoryPassword } from './kopiaTargetApply';

export const BACKUP_DIR = path.join(process.cwd(), 'backups');

export const BACKUP_SCHEDULE_SETTINGS_KEYS = {
  enabled: 'backup_schedule_enabled',
  frequency: 'backup_schedule_frequency',
  runAtTime: 'backup_schedule_run_at_time',
  retentionCount: 'backup_schedule_retention_count',
  lastRunAt: 'backup_schedule_last_run_at',
  // What the last run actually did. Without these, a run that ticked and a run
  // that worked are the same row (§86.2).
  lastOutcome: 'backup_schedule_last_outcome',
  lastSuccessAt: 'backup_schedule_last_success_at',
  consecutiveFailures: 'backup_schedule_consecutive_failures',
} as const;

export type BackupScheduleFrequency = 'daily' | 'weekly';
export type BackupRunOutcome = 'success' | 'failed';

/** Matches the browser's native `<input type="time">` value: 24h "HH:mm". */
const RUN_AT_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface BackupScheduleConfig {
  enabled: boolean;
  frequency: BackupScheduleFrequency;
  /** Local server time the schedule tries to run at, e.g. "03:00". */
  runAtTime: string;
  retentionCount: number;
  /** When the schedule last *attempted* a run. Drives the cadence. */
  lastRunAt: string | null;
  lastOutcome: BackupRunOutcome | null;
  /**
   * When a run last succeeded end to end. This is the one worth alarming on:
   * "last run was an hour ago" is reassuring and can be true while nothing has
   * been backed up for a week.
   */
  lastSuccessAt: string | null;
  consecutiveFailures: number;
}

/** The settings a user chooses; the run-history fields are read, never defaulted. */
const DEFAULT_SCHEDULE: Pick<BackupScheduleConfig, 'enabled' | 'frequency' | 'runAtTime' | 'retentionCount'> = {
  enabled: false,
  frequency: 'daily',
  runAtTime: '03:00',
  retentionCount: 14,
};

export function safeBackupFileName(name: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(name);
}

export function resolveBackupPath(fileName: string): string {
  if (!safeBackupFileName(fileName)) {
    throw new Error('Invalid backup name.');
  }
  const basePath = path.resolve(BACKUP_DIR) + path.sep;
  const resolvedPath = path.resolve(BACKUP_DIR, fileName);
  if (!resolvedPath.startsWith(basePath)) {
    throw new Error('Invalid backup path.');
  }
  return resolvedPath;
}

export function runCommand(command: string, args: string[], options: ExecFileOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 120000, maxBuffer: 50 * 1024 * 1024, ...options }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr?.toString() || error.message));
        return;
      }
      resolve(stdout.toString());
    });
  });
}

export function pgConnectionEnv(): NodeJS.ProcessEnv {
  const dbUrl = new URL(process.env.DATABASE_URL as string);
  return {
    ...process.env,
    PGHOST: dbUrl.hostname,
    PGPORT: dbUrl.port || '5432',
    PGUSER: decodeURIComponent(dbUrl.username),
    PGPASSWORD: decodeURIComponent(dbUrl.password),
    PGDATABASE: dbUrl.pathname.replace(/^\//, ''),
  };
}

export async function ensureBackupDir(): Promise<void> {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
}

// Encrypted archive layout (#26): magic, scrypt salt, GCM IV, GCM tag, ciphertext.
const BACKUP_MAGIC = Buffer.from('BLCP1', 'ascii');
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = BACKUP_MAGIC.length + SALT_BYTES + IV_BYTES + TAG_BYTES;

/** Encrypt a backup archive with AES-256-GCM under a key scrypt-derived from the passphrase. */
export function encryptBackup(data: Buffer, passphrase: string): Buffer {
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(passphrase, salt, 32), iv);
  const enc = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([BACKUP_MAGIC, salt, iv, cipher.getAuthTag(), enc]);
}

/** Reverse of encryptBackup. One generic error for every failure so nothing leaks. */
export function decryptBackup(data: Buffer, passphrase: string): Buffer {
  const fail = () => new Error('Backup archive could not be decrypted: wrong passphrase or damaged file');
  if (data.length < HEADER_BYTES || !data.subarray(0, BACKUP_MAGIC.length).equals(BACKUP_MAGIC)) {
    throw fail();
  }
  let offset = BACKUP_MAGIC.length;
  const salt = data.subarray(offset, (offset += SALT_BYTES));
  const iv = data.subarray(offset, (offset += IV_BYTES));
  const tag = data.subarray(offset, (offset += TAG_BYTES));
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', crypto.scryptSync(passphrase, salt, 32), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data.subarray(offset)), decipher.final()]);
  } catch {
    throw fail();
  }
}

function requireKopiaPassword(): string {
  const password = readKopiaRepositoryPassword();
  if (!password) {
    throw new Error(
      'The control-plane backup is encrypted with the Kopia repository password, so Kopia must be installed first.'
    );
  }
  return password;
}

/**
 * Dump the database, a filtered slice of settings, user metadata and the
 * sealing key into one encrypted .tar.gz.enc under BACKUP_DIR. Shared by the
 * manual "Backup Settings" route and the scheduled backup check. The plaintext
 * tar.gz only ever exists in the temp dir, never in BACKUP_DIR.
 */
export async function createBackupArchive(): Promise<string> {
  const passphrase = requireKopiaPassword();
  let tmpDir = '';
  let outDir = '';
  try {
    await ensureBackupDir();
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'homelab-backup-'));
    const pgEnv = pgConnectionEnv();

    const dbDumpPath = path.join(tmpDir, 'database.sql');
    const settingsPath = path.join(tmpDir, 'settings.json');
    const usersPath = path.join(tmpDir, 'users.json');

    await runCommand('pg_dump', ['--no-owner', '--no-privileges', '--dbname', pgEnv.PGDATABASE as string], {
      env: pgEnv,
    }).then((stdout) => fs.writeFile(dbDumpPath, stdout, 'utf8'));

    const settingsResult = await query(
      `SELECT key, value, updated_at
       FROM settings
       WHERE key LIKE 'cloudflare_%' OR key LIKE 'health_%' OR key LIKE 'backup_schedule_%' OR key = 'recovery_mode_enabled'`
    );
    await fs.writeFile(settingsPath, JSON.stringify(settingsResult.rows, null, 2), 'utf8');

    const usersResult = await query('SELECT id, username, is_setup_complete, created_at FROM users ORDER BY id ASC');
    await fs.writeFile(usersPath, JSON.stringify(usersResult.rows, null, 2), 'utf8');

    // Lets a restore on a host with a different JWT_SECRET re-seal the secrets.
    await fs.writeFile(
      path.join(tmpDir, 'sealing-key.json'),
      JSON.stringify({ jwtSecret: process.env.JWT_SECRET }),
      { encoding: 'utf8', mode: 0o600 }
    );

    // The plaintext tar is built outside the payload dir so tar never archives
    // itself, and outside BACKUP_DIR so no unencrypted copy is ever left there.
    outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'homelab-backup-out-'));
    const plainTar = path.join(outDir, 'archive.tar.gz');
    await runCommand('tar', ['-czf', plainTar, '-C', tmpDir, '.']);
    const encrypted = encryptBackup(await fs.readFile(plainTar), passphrase);

    const fileName = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz.enc`;
    await fs.writeFile(path.join(BACKUP_DIR, fileName), encrypted, { mode: 0o600 });

    return fileName;
  } finally {
    for (const dir of [tmpDir, outDir]) {
      if (dir) {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }
}

/**
 * Re-seal every sealed value (users.totp_secret, secret settings rows) from the
 * key the archive was made under to this host's JWT_SECRET. A row that does not
 * open with the old key is left alone.
 */
export async function resealSecrets(oldMaster: string): Promise<void> {
  if (oldMaster === process.env.JWT_SECRET) {
    return;
  }
  const reseal = (value: unknown): string | null => {
    if (typeof value !== 'string' || !SEALED_SHAPE.test(value)) return null;
    try {
      return sealSecret(openSecret(value, oldMaster));
    } catch {
      return null;
    }
  };

  const users = await query<{ id: number; totp_secret: string }>(
    'SELECT id, totp_secret FROM users WHERE totp_secret IS NOT NULL'
  );
  for (const row of users.rows) {
    const sealed = reseal(row.totp_secret);
    if (sealed) {
      await query('UPDATE users SET totp_secret = $1 WHERE id = $2', [sealed, row.id]);
    }
  }

  const settings = await query<{ key: string; value: string }>('SELECT key, value FROM settings');
  for (const row of settings.rows) {
    if (!isSecretSettingKey(row.key)) continue;
    const sealed = reseal(row.value);
    if (sealed) {
      await query('UPDATE settings SET value = $1 WHERE key = $2', [sealed, row.key]);
    }
  }
}

/**
 * Turn the archived settings.json rows into the plaintext map setSettings
 * expects. Secret values come out of the archive sealed (under the old key), so
 * they are opened here and setSettings seals them once, under the current key.
 */
export function settingsFromArchive(entries: unknown[], oldMaster: string): Record<string, string> {
  const restored: Record<string, string> = {};
  for (const entry of entries) {
    const { key, value } = (entry ?? {}) as { key?: unknown; value?: unknown };
    if (typeof key !== 'string' || !/^[a-z0-9_]+$/.test(key)) {
      continue;
    }
    const text = String(value ?? '').slice(0, 4096);
    if (isSecretSettingKey(key) && SEALED_SHAPE.test(text)) {
      try {
        restored[key] = openSecret(text, oldMaster || undefined);
      } catch {
        // Not openable with the archived key: drop it rather than store garbage.
      }
      continue;
    }
    restored[key] = text;
  }
  return restored;
}

/**
 * Restore a control-plane archive: decrypt (.enc), extract, load the dump,
 * re-seal secrets from the archived key, then apply settings.json.
 */
export async function restoreBackupArchive(fileName: string, backupPath: string): Promise<void> {
  let tmpDir = '';
  try {
    await fs.access(backupPath);
    const pgEnv = pgConnectionEnv();
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'homelab-restore-'));

    let tarPath = backupPath;
    if (fileName.endsWith('.enc')) {
      const passphrase = requireKopiaPassword();
      tarPath = path.join(tmpDir, 'archive.tar.gz');
      await fs.writeFile(tarPath, decryptBackup(await fs.readFile(backupPath), passphrase), { mode: 0o600 });
    }
    const extractDir = path.join(tmpDir, 'extracted');
    await fs.mkdir(extractDir);
    await runCommand('tar', ['-xzf', tarPath, '-C', extractDir]);

    await runCommand('psql', ['--dbname', pgEnv.PGDATABASE as string, '-f', path.join(extractDir, 'database.sql')], {
      env: pgEnv,
    });

    let oldMaster = process.env.JWT_SECRET ?? '';
    const keyRaw = await fs.readFile(path.join(extractDir, 'sealing-key.json'), 'utf8').catch(() => null);
    if (keyRaw !== null) {
      let archived: unknown;
      try {
        archived = (JSON.parse(keyRaw) as { jwtSecret?: unknown }).jwtSecret;
      } catch {
        // JSON.parse quotes the bad input in its message, and the route logs
        // the message: a generic error keeps the key out of the logs.
        throw new Error('Backup archive has an unreadable sealing-key.json');
      }
      if (typeof archived === 'string' && archived) {
        oldMaster = archived;
      }
      await resealSecrets(oldMaster);
    }

    const settingsRaw = await fs.readFile(path.join(extractDir, 'settings.json'), 'utf8').catch(() => '[]');
    const settings = JSON.parse(settingsRaw);
    if (Array.isArray(settings)) {
      await setSettings(settingsFromArchive(settings, oldMaster));
    }
  } finally {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

/**
 * Delete the oldest backup archives beyond retentionCount, oldest first.
 * Returns the names of the files that were deleted.
 */
export async function pruneOldBackups(retentionCount: number): Promise<string[]> {
  await ensureBackupDir();
  const entries = await fs.readdir(BACKUP_DIR, { withFileTypes: true });
  const files = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && (entry.name.endsWith('.tar.gz') || entry.name.endsWith('.tar.gz.enc')))
      .map(async (entry) => {
        const fullPath = path.join(BACKUP_DIR, entry.name);
        const stat = await fs.stat(fullPath);
        return { name: entry.name, mtimeMs: stat.mtimeMs };
      })
  );

  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const deleted: string[] = [];
  for (const file of files.slice(retentionCount)) {
    try {
      await fs.unlink(path.join(BACKUP_DIR, file.name));
      deleted.push(file.name);
    } catch {
      // One undeletable archive is not worth failing the whole prune over — the
      // next run tries again. It stays out of the returned list so callers
      // never report a file as gone while it is still in the backup list.
    }
  }
  return deleted;
}

export async function getBackupScheduleConfig(): Promise<BackupScheduleConfig> {
  const result = await query<{ key: string; value: string }>('SELECT key, value FROM settings WHERE key = ANY($1)', [
    Object.values(BACKUP_SCHEDULE_SETTINGS_KEYS),
  ]);
  const values = Object.fromEntries(result.rows.map((row) => [row.key, row.value]));

  const frequencyRaw = values[BACKUP_SCHEDULE_SETTINGS_KEYS.frequency];
  const frequency: BackupScheduleFrequency = frequencyRaw === 'weekly' ? 'weekly' : DEFAULT_SCHEDULE.frequency;

  const retentionRaw = Number.parseInt(values[BACKUP_SCHEDULE_SETTINGS_KEYS.retentionCount] ?? '', 10);
  const retentionCount = Number.isFinite(retentionRaw) && retentionRaw > 0 ? retentionRaw : DEFAULT_SCHEDULE.retentionCount;

  const runAtTimeRaw = values[BACKUP_SCHEDULE_SETTINGS_KEYS.runAtTime];
  const runAtTime = runAtTimeRaw && RUN_AT_TIME_PATTERN.test(runAtTimeRaw) ? runAtTimeRaw : DEFAULT_SCHEDULE.runAtTime;

  const outcomeRaw = values[BACKUP_SCHEDULE_SETTINGS_KEYS.lastOutcome];
  const lastOutcome: BackupRunOutcome | null =
    outcomeRaw === 'success' || outcomeRaw === 'failed' ? outcomeRaw : null;

  const failuresRaw = Number.parseInt(values[BACKUP_SCHEDULE_SETTINGS_KEYS.consecutiveFailures] ?? '', 10);

  return {
    enabled: values[BACKUP_SCHEDULE_SETTINGS_KEYS.enabled] === 'true',
    frequency,
    runAtTime,
    retentionCount,
    lastRunAt: values[BACKUP_SCHEDULE_SETTINGS_KEYS.lastRunAt] ?? null,
    lastOutcome,
    lastSuccessAt: values[BACKUP_SCHEDULE_SETTINGS_KEYS.lastSuccessAt] ?? null,
    consecutiveFailures: Number.isFinite(failuresRaw) && failuresRaw > 0 ? failuresRaw : 0,
  };
}

export async function saveBackupScheduleConfig(config: {
  enabled: boolean;
  frequency: BackupScheduleFrequency;
  runAtTime: string;
  retentionCount: number;
}): Promise<void> {
  const values: Record<string, string> = {
    [BACKUP_SCHEDULE_SETTINGS_KEYS.enabled]: String(config.enabled),
    [BACKUP_SCHEDULE_SETTINGS_KEYS.frequency]: config.frequency,
    [BACKUP_SCHEDULE_SETTINGS_KEYS.runAtTime]: config.runAtTime,
    [BACKUP_SCHEDULE_SETTINGS_KEYS.retentionCount]: String(config.retentionCount),
  };
  await setSettings(values);
}

/**
 * Record the end of a scheduled run: when it happened, and whether it worked.
 *
 * One writer for all four values because they only make sense together. Writing
 * the timestamp on its own — which is what this function used to do, before the
 * step that matters had even run — is precisely what let 2026-09-01 look like a
 * successful backup while nothing left the machine (§86.2).
 *
 * `lastSuccessAt` only moves on success, so it is the value that can say "the
 * last working backup was six days ago" while `lastRunAt` says "an hour".
 */
export async function recordBackupScheduleRun(outcome: BackupRunOutcome, at: Date = new Date()): Promise<void> {
  const iso = at.toISOString();
  // Read back rather than take a count from the caller: the streak is an
  // invariant of these rows, and a caller passing a stale one would quietly
  // reset the retry budget.
  const previous = await getBackupScheduleConfig();

  const values: Record<string, string> = {
    [BACKUP_SCHEDULE_SETTINGS_KEYS.lastRunAt]: iso,
    [BACKUP_SCHEDULE_SETTINGS_KEYS.lastOutcome]: outcome,
    [BACKUP_SCHEDULE_SETTINGS_KEYS.consecutiveFailures]: String(
      outcome === 'success' ? 0 : previous.consecutiveFailures + 1
    ),
  };
  if (outcome === 'success') {
    values[BACKUP_SCHEDULE_SETTINGS_KEYS.lastSuccessAt] = iso;
  }

  await setSettings(values);
}

// ---------------------------------------------------------------------------
// The last app-database dump, read back for the dashboard (plan.md §75.2).
//
// The scheduler writes one audit row per run (§88.5) carrying which app dumps
// failed and why. The schedule card showed the run's own outcome but not this,
// so "the backup ran" could sit next to eight silently-stale databases.
// ---------------------------------------------------------------------------

export interface AppDumpFailure {
  app: string;
  kind: string;
  detail: string;
}

export interface LastAppDataDump {
  /** ISO 8601. */
  at: string;
  /** The audit row's own result — 'success' | 'failure'. */
  result: string;
  /** How many databases dumped / failed on that run, when the row recorded it. */
  dumped: number | null;
  failed: number | null;
  trigger: string | null;
  /**
   * Per-app failure reasons. Empty for rows written before §88.5 added them,
   * even when `failed` is non-zero — the frontend says so rather than implying
   * there were none.
   */
  failures: AppDumpFailure[];
}

/** Shape one `audit_logs` row (metadata is jsonb) into what the card needs. */
export function toLastAppDataDump(
  row: { result: string; created_at: Date | string; metadata: unknown } | undefined
): LastAppDataDump | null {
  if (!row) {
    return null;
  }
  const meta = (row.metadata && typeof row.metadata === 'object' ? row.metadata : {}) as Record<string, unknown>;
  const rawFailures = Array.isArray(meta.failures) ? meta.failures : [];
  return {
    at: new Date(row.created_at).toISOString(),
    result: String(row.result ?? ''),
    dumped: typeof meta.dumped === 'number' ? meta.dumped : null,
    failed: typeof meta.failed === 'number' ? meta.failed : null,
    trigger: typeof meta.trigger === 'string' ? meta.trigger : null,
    failures: rawFailures
      .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
      .map((entry) => ({
        app: String(entry.app ?? ''),
        kind: String(entry.kind ?? ''),
        detail: String(entry.detail ?? ''),
      })),
  };
}

export async function getLastAppDataDump(options?: { onlySuccess?: boolean }): Promise<LastAppDataDump | null> {
  // Both resources are app-database dumps: the scheduler writes 'app-data',
  // the manual "dump apps" route writes 'app-databases'. Newest of either.
  const result = await query<{ result: string; created_at: Date; metadata: unknown }>(
    `SELECT result, created_at, metadata FROM audit_logs
     WHERE action = 'backup_create' AND resource IN ('app-data', 'app-databases')
       ${options?.onlySuccess ? "AND result = 'success'" : ''}
     ORDER BY created_at DESC
     LIMIT 1`
  );
  return toLastAppDataDump(result.rows[0]);
}
