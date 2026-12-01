import { describe, expect, it, vi } from 'vitest';
import {
  uniqueViolation,
  USERS_EMAIL_UNIQUE_INDEX,
  USERS_USERNAME_UNIQUE_INDEX,
  findUsernameCaseClashes,
  ensureUsernameCaseInsensitive,
} from './database';

// Audit Q12: the lower(username) index replaces the case-sensitive constraint.
// A database that already holds Alice and alice must not be guessed at.
describe('username case-insensitivity migration', () => {
  const fakeDb = (clashes: { name: string; n: number }[]) => {
    const query = vi.fn(async (sql: string) =>
      /GROUP BY lower\(username\)/i.test(sql) ? { rows: clashes } : { rows: [] }
    );
    return { query };
  };

  it('names the usernames that differ only by case', async () => {
    const db = fakeDb([{ name: 'alice', n: 2 }]);
    expect(await findUsernameCaseClashes(db.query)).toEqual([{ name: 'alice', n: 2 }]);
  });

  it('refuses with an error naming the clashes and creates no index', async () => {
    const db = fakeDb([{ name: 'alice', n: 2 }, { name: 'bob', n: 3 }]);
    await expect(ensureUsernameCaseInsensitive(db.query)).rejects.toThrow(/alice.*bob/s);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('creates the unique index on lower(username) when there are no clashes', async () => {
    const db = fakeDb([]);
    await ensureUsernameCaseInsensitive(db.query);
    const sqls = db.query.mock.calls.map((c) => String(c[0]));
    expect(sqls.some((q) => /CREATE UNIQUE INDEX IF NOT EXISTS/i.test(q) && /lower\(username\)/.test(q))).toBe(true);
  });

  it('reports a violation of the new index as a username clash', () => {
    expect(uniqueViolation({ code: '23505', constraint: USERS_USERNAME_UNIQUE_INDEX })).toBe('username');
  });
});

// plan.md §879 item 3. `POST /users` mapped every 23505 to "Username already
// exists", so once `users.email` had a unique index of its own, a duplicate
// address would have been reported as a duplicate username. The constraint name
// is what tells them apart.
describe('uniqueViolation', () => {
  const violation = (constraint: string) => ({ code: '23505', constraint });

  it('names which column a unique violation was about', () => {
    expect(uniqueViolation(violation('users_username_key'))).toBe('username');
    expect(uniqueViolation(violation(USERS_EMAIL_UNIQUE_INDEX))).toBe('email');
  });

  it('is null for anything that is not a unique violation', () => {
    expect(uniqueViolation({ code: '23503', constraint: 'users_username_key' })).toBeNull();
    expect(uniqueViolation({ code: '42P01' })).toBeNull();
    expect(uniqueViolation(new Error('connection refused'))).toBeNull();
    expect(uniqueViolation(undefined)).toBeNull();
    expect(uniqueViolation(null)).toBeNull();
  });

  it('is null for a unique violation on some other constraint', () => {
    // A caller that cannot say which column it was must not guess — the route
    // falls through to its generic 500 rather than blaming the wrong field.
    expect(uniqueViolation(violation('refresh_tokens_token_key'))).toBeNull();
  });
});
