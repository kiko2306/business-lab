import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

let pool: Pool | undefined;

function getConnectionString(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const host = process.env.POSTGRES_HOST || 'database';
  const port = process.env.POSTGRES_PORT || '5432';
  const user = process.env.POSTGRES_USER || 'homelab';
  const password = process.env.POSTGRES_PASSWORD || '';
  const dbName = process.env.POSTGRES_DB || 'homelab';
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${dbName}`;
}

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: getConnectionString(),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });
  }
  return pool;
}

/**
 * Run a parameterised query and return the pg Result object.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Run `fn` inside a single transaction on one pooled client: BEGIN, then
 * COMMIT if it resolves, ROLLBACK if it throws. Use when a handful of writes
 * have to land together — e.g. enabling TOTP and inserting its recovery codes.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** The unique index on `lower(users.email)` — see `ensureUserEmailUnique`. */
export const USERS_EMAIL_UNIQUE_INDEX = 'users_email_lower_unique_idx';

/**
 * Which column a Postgres unique violation was about, or null when the error is
 * something else or names a constraint this does not know.
 *
 * `POST /users` mapped every `23505` to "Username already exists", which would
 * report a duplicate address as a duplicate username the moment email gained a
 * unique index of its own. A caller that cannot tell which column it was must
 * fall through to its generic error rather than blame the wrong field.
 */
export function uniqueViolation(error: unknown): 'username' | 'email' | null {
  const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string };
  if (code !== '23505') {
    return null;
  }
  if (constraint === USERS_EMAIL_UNIQUE_INDEX) {
    return 'email';
  }
  return constraint === 'users_username_key' || constraint === USERS_USERNAME_UNIQUE_INDEX ? 'username' : null;
}

/** The unique index on `lower(users.username)` — see `ensureUsernameCaseInsensitive`. */
export const USERS_USERNAME_UNIQUE_INDEX = 'users_username_lower_unique_idx';

type QueryFn = (sql: string) => Promise<{ rows: unknown[] }>;

/** Usernames that exist more than once when case is ignored. */
export async function findUsernameCaseClashes(run: QueryFn = query): Promise<{ name: string; n: number }[]> {
  const result = await run(
    `SELECT lower(username) AS name, COUNT(*)::int AS n
     FROM users GROUP BY lower(username) HAVING COUNT(*) > 1`
  );
  return result.rows as { name: string; n: number }[];
}

/**
 * Usernames are unique ignoring case (audit Q12). Unlike the email index this
 * one refuses loudly: which of two accounts keeps a name is not a guess the
 * code may make, so with clashes present it throws an error naming them and
 * creates nothing. The boot step logs it by name (startup.ts) and the
 * route-level checks of the older case-sensitive constraint still apply.
 */
export async function ensureUsernameCaseInsensitive(run: QueryFn = query): Promise<void> {
  const clashes = await findUsernameCaseClashes(run);
  if (clashes.length) {
    throw new Error(
      'Cannot make usernames case-insensitive: these usernames exist more than once ignoring case, ' +
        'and one account must be renamed or removed first: ' +
        clashes.map((c) => `${c.name} (${c.n})`).join(', ')
    );
  }
  await run(
    `CREATE UNIQUE INDEX IF NOT EXISTS ${USERS_USERNAME_UNIQUE_INDEX} ON users (lower(username))`
  );
}

/**
 * One dashboard account per email address (plan.md §879 item 3). On
 * `lower(email)` rather than the column, because the address is the identity
 * key for a no-SSO app account and those are matched case-insensitively.
 * `WHERE email IS NOT NULL` is belt and braces — Postgres already allows
 * repeated NULLs in a unique index — and keeps accounts that predate the
 * column out of it.
 *
 * Best-effort on purpose. A database that already holds duplicates cannot have
 * this index created, and failing the boot migration forever over it would take
 * the dashboard down rather than fix anything: the duplicates need a human to
 * decide which account keeps the address. So it logs what it could not do and
 * carries on, and the route-level checks still refuse to add new ones.
 */
export async function ensureUserEmailUnique(): Promise<void> {
  await query('UPDATE users SET email = lower(trim(email)) WHERE email IS NOT NULL AND email <> lower(trim(email))');
  try {
    await query(
      `CREATE UNIQUE INDEX IF NOT EXISTS ${USERS_EMAIL_UNIQUE_INDEX}
       ON users (lower(email)) WHERE email IS NOT NULL`
    );
  } catch (error) {
    const duplicates = await query<{ email: string; n: number }>(
      `SELECT lower(email) AS email, COUNT(*)::int AS n
       FROM users WHERE email IS NOT NULL
       GROUP BY lower(email) HAVING COUNT(*) > 1`
    ).catch(() => ({ rows: [] as { email: string; n: number }[] }));
    console.error(
      'Unable to make users.email unique — these addresses are on more than one account, ' +
        'and each shares one login in every no-SSO app: ' +
        (duplicates.rows.map((row) => `${row.email} (${row.n})`).join(', ') || 'none found') +
        `. Original error: ${(error as Error).message}`
    );
  }
}

/**
 * Bring the `user_roles` join table into being (plan.md §149) and make sure
 * every existing account has a role. Roles were removed once (`51387f0`) and
 * are back, wired to capability gates this time.
 *
 * - Creates `user_roles` if absent.
 * - Drops the long-dead `users.role` text column if a very old database still
 *   carries it (its values were never enforced; the join table replaces it).
 * - Backfills `webmaster` for any account with no roles yet — that is every
 *   account on an upgrading database (they were all admins, `51387f0`), and
 *   also the first admin created by `/setup` before this migration ran on a
 *   subsequent boot. `webmaster` is the §152 superuser role.
 */
export async function ensureUserRolesTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS user_roles (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role    VARCHAR(20) NOT NULL,
        PRIMARY KEY (user_id, role)
    )
  `);
  await query('ALTER TABLE users DROP COLUMN IF EXISTS role');
  await query(`
    INSERT INTO user_roles (user_id, role)
    SELECT u.id, 'webmaster'
    FROM users u
    WHERE NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id)
  `);
}

/**
 * Reshape the role model to webmaster / admin / user (plan.md §152). Runs
 * after `ensureUserRolesTable()`.
 *
 * `owner` was the superuser and becomes `webmaster` (every capability, always,
 * never narrowed per account). `it_admin` becomes `admin`, whose dashboard
 * features are per-account grant rows in the new `user_capabilities` table —
 * so before the rename, every `it_admin` account is seeded with exactly the
 * six capabilities that role used to grant, rather than being widened to the
 * "no rows = all-on" default an admin otherwise gets.
 *
 * Idempotent: the rename matches nothing on a second run, and the seed is
 * guarded by `ON CONFLICT DO NOTHING`.
 */
export async function ensureRoleModelReshape(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS user_capabilities (
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        capability VARCHAR(40) NOT NULL,
        PRIMARY KEY (user_id, capability)
    )
  `);

  // Freeze each legacy it_admin's reach before the rename widens the role.
  await query(`
    INSERT INTO user_capabilities (user_id, capability)
    SELECT r.user_id, c.capability
    FROM user_roles r
    CROSS JOIN (VALUES
      ('apps:control'), ('apps:config'),
      ('backups:manage'), ('settings:manage'), ('audit:view')
    ) AS c(capability)
    WHERE r.role = 'it_admin'
    ON CONFLICT DO NOTHING
  `);

  // Rename: insert the new-name row (absorbed if a user already holds it),
  // then drop the old-name rows. Avoids a PK collision an UPDATE would hit for
  // a user holding both an old and a new name.
  await query(`
    INSERT INTO user_roles (user_id, role)
    SELECT user_id, 'webmaster' FROM user_roles WHERE role = 'owner'
    ON CONFLICT DO NOTHING
  `);
  await query(`
    INSERT INTO user_roles (user_id, role)
    SELECT user_id, 'admin' FROM user_roles WHERE role = 'it_admin'
    ON CONFLICT DO NOTHING
  `);
  await query(`DELETE FROM user_roles WHERE role IN ('owner', 'it_admin')`);
}

/**
 * Add `users.email` and the `user_app_access` allowlist table (plan.md §151).
 * `email` is nullable — existing accounts keep NULL until edited; the users
 * API requires it on create. `user_app_access` holds which managed apps an
 * account may reach through Authelia SSO; a row per (user, service). No rows
 * means no SSO app access (an explicit allowlist). No-op on a fresh install —
 * init.sql already has both.
 */
export async function ensureUserAppAccessSchema(): Promise<void> {
  await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255)');
  await query(`
    CREATE TABLE IF NOT EXISTS user_app_access (
        user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        service_name VARCHAR(100) NOT NULL,
        PRIMARY KEY (user_id, service_name)
    )
  `);
  // §493: a no-SSO app granted to a user who already has a dashboard
  // password can't be fanned out immediately — the dashboard only ever
  // holds the plaintext in memory at invite-accept or an admin password
  // reset. This row is the marker that lets the user's own next login
  // (where their real password passes through the bcrypt check) fan it
  // out then, instead of silently never provisioning it.
  await query('ALTER TABLE user_app_access ADD COLUMN IF NOT EXISTS pending_fanout BOOLEAN NOT NULL DEFAULT FALSE');

  // Set when /auth/refresh spends a token. Kept (not deleted) until expiry so a
  // replay of a spent token can be told apart from an unknown one (plan.md §896).
  await query('ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS rotated_at TIMESTAMPTZ');
}

/**
 * Invite-based user creation (plan.md §158): a dashboard-created account has
 * no password until the invitee follows an emailed link, so `password_hash`
 * becomes nullable, and `user_invitations` holds the single-use, expiring
 * token (SHA-256 hash only, like `totp_recovery_codes`). No-op on a fresh
 * install — init.sql already matches.
 */
export async function ensureUserInvitationsSchema(): Promise<void> {
  await query('ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL');
  await query(`
    CREATE TABLE IF NOT EXISTS user_invitations (
        id          SERIAL PRIMARY KEY,
        user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash  TEXT NOT NULL,
        expires_at  TIMESTAMPTZ NOT NULL,
        accepted_at TIMESTAMPTZ,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(
    'CREATE INDEX IF NOT EXISTS user_invitations_token_hash_idx ON user_invitations (token_hash)'
  );
}

/**
 * Add the TOTP columns to `users` and create `totp_recovery_codes` on
 * databases that predate the second-factor feature (plan.md §127). No-op on
 * fresh installs — init.sql already has both.
 */
export async function ensureTotpSchema(): Promise<void> {
  await query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS totp_secret TEXT,
      ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS totp_enrolled_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS totp_last_step BIGINT
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS totp_recovery_codes (
        id         SERIAL PRIMARY KEY,
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash  TEXT NOT NULL,
        used_at    TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query('CREATE INDEX IF NOT EXISTS totp_recovery_codes_user_id_idx ON totp_recovery_codes (user_id)');
}

/**
 * Create the `service_exposure` table on databases created before first-start
 * exposure provisioning was added. No-op on fresh installs, since init.sql
 * already creates it.
 */
export async function ensureServiceExposureTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS service_exposure (
        service_name    VARCHAR(100) PRIMARY KEY,
        enabled         BOOLEAN NOT NULL DEFAULT FALSE,
        hostname        VARCHAR(255),
        upstream_scheme VARCHAR(10) NOT NULL DEFAULT 'http',
        upstream_host   VARCHAR(255),
        upstream_port   INTEGER,
        websocket       BOOLEAN NOT NULL DEFAULT FALSE,
        npm_host_id     INTEGER,
        cf_hostname_id  TEXT,
        status          VARCHAR(50) NOT NULL DEFAULT 'not_provisioned',
        last_error      TEXT,
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

/**
 * Drop the `authelia_protected` column from `service_exposure` on databases
 * that still carry it from when Authelia protection was a per-app toggle.
 * It's now a fixed policy (every exposed app except Home Page and Authelia
 * itself — see isAutheliaProtectionRequired in config/services.ts), computed
 * rather than stored, so the column is dead weight. No-op on fresh installs,
 * since init.sql no longer creates it.
 */
export async function dropServiceExposureAutheliaColumn(): Promise<void> {
  await query(`
    ALTER TABLE service_exposure
    DROP COLUMN IF EXISTS authelia_protected
  `);
}

/**
 * Drop `service_image_updates` on databases that still carry it from the
 * per-app "Update" button era (§209 removed it — managed-app images now only
 * ever update as a batch step of a Business Lab self-update, never
 * independently per app, so there is nothing left to cache a per-app
 * outdated/unknown check against). It was created programmatically
 * (`ensureImageUpdatesTable`, now deleted), never via `init.sql`, so a fresh
 * install never had it in the first place — this only matters for a
 * database from before this change.
 */
export async function dropServiceImageUpdatesTable(): Promise<void> {
  await query(`DROP TABLE IF EXISTS service_image_updates`);
}

/**
 * Add the `audit_logs.created_at` index on databases created before it (plan.md
 * §613) — `routes/audit.ts` sorts/paginates/counts on it on every page load. No-op
 * on fresh installs, since init.sql already creates it.
 */
export async function ensureAuditLogsIndex(): Promise<void> {
  await query('CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs (created_at DESC)');
}
