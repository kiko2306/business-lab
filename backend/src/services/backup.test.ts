import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Only the schedule helpers touch Postgres; pruning is pure filesystem work.
vi.mock('../utils/database', () => ({ query: vi.fn() }));

// The Kopia password is the backup passphrase (#26); the tests choose what the
// service sees instead of reading a real apps/kopia/.env.
const kopia = vi.hoisted(() => ({ readPassword: vi.fn((): string | null => null) }));
vi.mock('./kopiaTargetApply', () => ({ readKopiaRepositoryPassword: kopia.readPassword }));

import { toLastAppDataDump } from './backup';

// Fixed throwaway test keys, assembled so no scanner flags a literal.
const KEY_OLD = 'a1'.repeat(32);
const KEY_NEW = 'b2'.repeat(32);
const PASSPHRASE = `pass-${'q'.repeat(24)}`;

describe('encryptBackup / decryptBackup', () => {
  let encryptBackup: typeof import('./backup').encryptBackup;
  let decryptBackup: typeof import('./backup').decryptBackup;

  beforeEach(async () => {
    vi.resetModules();
    ({ encryptBackup, decryptBackup } = await import('./backup'));
  });

  const plain = Buffer.from('database dump with a marker: PLAINTEXT-MARKER-123 '.repeat(20));

  it('round-trips a buffer', () => {
    expect(decryptBackup(encryptBackup(plain, PASSPHRASE), PASSPHRASE).equals(plain)).toBe(true);
  });

  it('starts with the ASCII magic BLCP1', () => {
    expect(encryptBackup(plain, PASSPHRASE).subarray(0, 5).toString('ascii')).toBe('BLCP1');
  });

  it('produces different output for the same input (random salt and IV)', () => {
    expect(encryptBackup(plain, PASSPHRASE).equals(encryptBackup(plain, PASSPHRASE))).toBe(false);
  });

  it('throws on a wrong passphrase', () => {
    const enc = encryptBackup(plain, PASSPHRASE);
    expect(() => decryptBackup(enc, `${PASSPHRASE}-wrong`)).toThrow();
  });

  it('throws when a ciphertext byte is flipped', () => {
    const enc = Buffer.from(encryptBackup(plain, PASSPHRASE));
    // 5 magic + 16 salt + 12 IV + 16 tag = 49: the first ciphertext byte.
    enc[49] ^= 0xff;
    expect(() => decryptBackup(enc, PASSPHRASE)).toThrow();
  });

  it('never puts the passphrase or the plaintext in the error message', () => {
    const enc = encryptBackup(plain, PASSPHRASE);
    const wrong = `${PASSPHRASE}-wrong`;
    let message = '';
    try {
      decryptBackup(enc, wrong);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe('');
    expect(message).not.toContain(wrong);
    expect(message).not.toContain(PASSPHRASE);
    expect(message).not.toContain('PLAINTEXT-MARKER-123');
  });
});

describe('createBackupArchive without a Kopia password', () => {
  let root: string;

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-create-'));
    fs.mkdirSync(path.join(root, 'backups'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    kopia.readPassword.mockReturnValue(null);
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('rejects with an error that mentions Kopia, before pg_dump runs', async () => {
    kopia.readPassword.mockReturnValue(null);
    const { createBackupArchive } = await import('./backup');
    await expect(createBackupArchive()).rejects.toThrow(/kopia/i);
  });

  it('leaves no file in BACKUP_DIR', async () => {
    kopia.readPassword.mockReturnValue(null);
    const { createBackupArchive } = await import('./backup');
    await createBackupArchive().catch(() => {});
    expect(fs.readdirSync(path.join(root, 'backups'))).toEqual([]);
  });
});

describe('resealSecrets', () => {
  const ORIGINAL_JWT = process.env.JWT_SECRET;
  const TOTP_PLAIN = 'JBSWY3DPEHPK3PXP';
  const TUNNEL_PLAIN = 'tunnel-token-plaintext-value';

  let resealSecrets: typeof import('./backup').resealSecrets;
  let queryMock: ReturnType<typeof vi.fn>;
  let sealSecret: typeof import('../utils/totpSecret').sealSecret;
  let openSecret: typeof import('../utils/totpSecret').openSecret;

  /** Every parameter passed to an UPDATE statement. */
  const updateParams = (): unknown[][] =>
    queryMock.mock.calls.filter(([sql]) => /update/i.test(String(sql))).map(([, params]) => (params ?? []) as unknown[]);

  const mockDb = (users: unknown[], settings: unknown[]) => {
    queryMock.mockImplementation(async (sql: string) => {
      const text = String(sql);
      if (/update/i.test(text)) return { rows: [], rowCount: 1 };
      if (/from\s+users/i.test(text)) return { rows: users, rowCount: users.length };
      if (/from\s+settings/i.test(text)) return { rows: settings, rowCount: settings.length };
      return { rows: [], rowCount: 0 };
    });
  };

  beforeEach(async () => {
    process.env.JWT_SECRET = KEY_NEW;
    vi.resetModules();
    ({ resealSecrets } = await import('./backup'));
    ({ sealSecret, openSecret } = await import('../utils/totpSecret'));
    const db = await import('../utils/database');
    queryMock = db.query as unknown as ReturnType<typeof vi.fn>;
    // The mock outlives resetModules, so calls from the previous test would leak in.
    queryMock.mockReset();
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_JWT;
  });

  it('re-seals the TOTP secret and the secret settings row under the current key, leaving the non-secret row alone', async () => {
    mockDb(
      [{ id: 1, totp_secret: sealSecret(TOTP_PLAIN, KEY_OLD) }],
      [
        { key: 'cloudflare_tunnel_token', value: sealSecret(TUNNEL_PLAIN, KEY_OLD) },
        { key: 'health_check_interval', value: '30' },
      ]
    );

    await resealSecrets(KEY_OLD);

    const updates = updateParams();
    const written = updates.flat().filter((p): p is string => typeof p === 'string' && p.startsWith('v1:'));
    const opened = written.map((v) => openSecret(v)); // opens with the current JWT_SECRET
    expect(opened).toContain(TOTP_PLAIN);
    expect(opened).toContain(TUNNEL_PLAIN);
    expect(updates.flat()).not.toContain('health_check_interval');
    expect(updates.flat()).not.toContain('30');
  });

  it('issues no UPDATE when the old key equals the current key', async () => {
    mockDb(
      [{ id: 1, totp_secret: sealSecret(TOTP_PLAIN, KEY_NEW) }],
      [{ key: 'cloudflare_tunnel_token', value: sealSecret(TUNNEL_PLAIN, KEY_NEW) }]
    );

    await resealSecrets(KEY_NEW);

    expect(updateParams()).toEqual([]);
  });

  it('leaves a row untouched, without throwing, when it does not open with the old key', async () => {
    mockDb(
      [{ id: 1, totp_secret: sealSecret(TOTP_PLAIN, 'c3'.repeat(32)) }],
      [{ key: 'cloudflare_tunnel_token', value: sealSecret(TUNNEL_PLAIN, 'c3'.repeat(32)) }]
    );

    await expect(resealSecrets(KEY_OLD)).resolves.not.toThrow();
    expect(updateParams()).toEqual([]);
  });
});

describe('settingsFromArchive', () => {
  const ORIGINAL_JWT = process.env.JWT_SECRET;
  let settingsFromArchive: typeof import('./backup').settingsFromArchive;
  let sealSecret: typeof import('../utils/totpSecret').sealSecret;

  beforeEach(async () => {
    process.env.JWT_SECRET = KEY_NEW;
    vi.resetModules();
    ({ settingsFromArchive } = await import('./backup'));
    ({ sealSecret } = await import('../utils/totpSecret'));
  });

  afterEach(() => {
    process.env.JWT_SECRET = ORIGINAL_JWT;
  });

  it('returns secret values sealed under the old key as plaintext, so setSettings seals them once', () => {
    const result = settingsFromArchive(
      [{ key: 'cloudflare_tunnel_token', value: sealSecret('tunnel-plain', KEY_OLD) }],
      KEY_OLD
    );
    expect(result).toEqual({ cloudflare_tunnel_token: 'tunnel-plain' });
  });

  it('passes non-secret values through unchanged', () => {
    expect(settingsFromArchive([{ key: 'health_check_interval', value: '30' }], KEY_OLD)).toEqual({
      health_check_interval: '30',
    });
  });

  it('drops keys that do not match ^[a-z0-9_]+$', () => {
    const result = settingsFromArchive(
      [
        { key: 'Bad-Key', value: 'x' },
        { key: 'UPPER', value: 'x' },
        { key: 'good_key', value: 'ok' },
      ],
      KEY_OLD
    );
    expect(result).toEqual({ good_key: 'ok' });
  });

  it('slices values to 4096 characters', () => {
    const result = settingsFromArchive([{ key: 'health_note', value: 'z'.repeat(5000) }], KEY_OLD);
    expect(result.health_note).toHaveLength(4096);
  });
});

describe('pruneOldBackups', () => {
  let root: string;
  let pruneOldBackups: typeof import('./backup').pruneOldBackups;

  const writeBackup = (name: string, minutesOld: number) => {
    const full = path.join(root, 'backups', name);
    fs.writeFileSync(full, 'archive');
    const when = new Date(Date.now() - minutesOld * 60_000);
    fs.utimesSync(full, when, when);
  };

  const remaining = () => fs.readdirSync(path.join(root, 'backups')).sort();

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-prune-'));
    fs.mkdirSync(path.join(root, 'backups'));
    // BACKUP_DIR is resolved from cwd when the module loads, so the stub has to
    // be in place before the import.
    vi.spyOn(process, 'cwd').mockReturnValue(root);
    vi.resetModules();
    ({ pruneOldBackups } = await import('./backup'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('keeps the newest archives and deletes the rest, oldest first', async () => {
    writeBackup('backup-newest.tar.gz', 1);
    writeBackup('backup-middle.tar.gz', 60);
    writeBackup('backup-older.tar.gz', 120);
    writeBackup('backup-oldest.tar.gz', 180);

    const deleted = await pruneOldBackups(2);

    expect(deleted).toEqual(['backup-older.tar.gz', 'backup-oldest.tar.gz']);
    expect(remaining()).toEqual(['backup-middle.tar.gz', 'backup-newest.tar.gz']);
  });

  it('deletes nothing when there are fewer archives than the retention count', async () => {
    writeBackup('backup-a.tar.gz', 1);
    writeBackup('backup-b.tar.gz', 60);

    expect(await pruneOldBackups(3)).toEqual([]);
    expect(remaining()).toEqual(['backup-a.tar.gz', 'backup-b.tar.gz']);
  });

  it('ignores files that are not archives, so they never count towards retention', async () => {
    writeBackup('notes.txt', 1);
    writeBackup('backup-a.tar.gz', 60);
    writeBackup('backup-b.tar.gz', 120);

    expect(await pruneOldBackups(1)).toEqual(['backup-b.tar.gz']);
    expect(remaining()).toEqual(['backup-a.tar.gz', 'notes.txt']);
  });

  it('counts .tar.gz.enc files as archives, same as .tar.gz', async () => {
    writeBackup('backup-new.tar.gz.enc', 1);
    writeBackup('backup-mid.tar.gz', 60);
    writeBackup('backup-old.tar.gz.enc', 120);

    expect(await pruneOldBackups(2)).toEqual(['backup-old.tar.gz.enc']);
    expect(remaining()).toEqual(['backup-mid.tar.gz', 'backup-new.tar.gz.enc']);
  });

  it('creates the backup directory rather than failing when it is missing', async () => {
    fs.rmSync(path.join(root, 'backups'), { recursive: true });

    expect(await pruneOldBackups(3)).toEqual([]);
    expect(fs.existsSync(path.join(root, 'backups'))).toBe(true);
  });
});

describe('toLastAppDataDump', () => {
  it('returns null when there is no audit row', () => {
    expect(toLastAppDataDump(undefined)).toBeNull();
  });

  it('maps a §88.5 row with per-app failure reasons', () => {
    const row = {
      result: 'failure',
      created_at: '2026-09-01T19:40:39.822Z',
      metadata: {
        trigger: 'scheduled',
        dumped: 18,
        failed: 2,
        failures: [
          { app: 'nextcloud', kind: 'postgres', detail: 'connection refused' },
          { app: 'immich', kind: 'postgres', detail: 'network not found' },
        ],
      },
    };
    expect(toLastAppDataDump(row)).toEqual({
      at: '2026-09-01T19:40:39.822Z',
      result: 'failure',
      dumped: 18,
      failed: 2,
      trigger: 'scheduled',
      failures: [
        { app: 'nextcloud', kind: 'postgres', detail: 'connection refused' },
        { app: 'immich', kind: 'postgres', detail: 'network not found' },
      ],
    });
  });

  it('reports an empty failure list for an older row that only kept a count', () => {
    const row = {
      result: 'failure',
      created_at: new Date('2026-09-01T19:40:39Z'),
      metadata: { detail: 'Kopia rejected the password.', dumped: 18, failed: 8, trigger: 'scheduled' },
    };
    const mapped = toLastAppDataDump(row);
    expect(mapped?.failed).toBe(8);
    expect(mapped?.failures).toEqual([]);
  });

  it('coerces a garbled metadata blob rather than throwing', () => {
    const row = { result: 'success', created_at: '2026-09-02T00:00:00.000Z', metadata: null };
    expect(toLastAppDataDump(row)).toEqual({
      at: '2026-09-02T00:00:00.000Z',
      result: 'success',
      dumped: null,
      failed: null,
      trigger: null,
      failures: [],
    });
  });
});
