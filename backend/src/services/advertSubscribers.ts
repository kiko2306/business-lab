/**
 * Recipient list for the social-drafts email advert (plan.md §611/§612): a
 * dashboard-DB table of subscriber emails, keyed for a public subscribe form
 * and an unsubscribe link riding in every sent message's footer.
 */

import crypto from 'crypto';
import { query } from '../utils/database';

export async function ensureAdvertSubscribersTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS advert_subscribers (
        id                SERIAL PRIMARY KEY,
        email             VARCHAR(255) NOT NULL UNIQUE,
        unsubscribe_token TEXT NOT NULL UNIQUE,
        subscribed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        unsubscribed_at   TIMESTAMPTZ,
        status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active')),
        confirm_token     TEXT UNIQUE,
        confirm_expires_at TIMESTAMPTZ
    )
  `);
  // Double opt-in (audit Q16, issue #21). DEFAULT 'active' keeps every row that
  // existed before the upgrade mailable.
  await query(`ALTER TABLE advert_subscribers ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active'))`);
  await query('ALTER TABLE advert_subscribers ADD COLUMN IF NOT EXISTS confirm_token TEXT UNIQUE');
  await query('ALTER TABLE advert_subscribers ADD COLUMN IF NOT EXISTS confirm_expires_at TIMESTAMPTZ');
}

/**
 * Public form entry (audit Q16): a new address becomes a PENDING row and its
 * confirm token comes back so the caller can mail the link. A pending address
 * whose link expired gets a fresh token and expiry. Any other known address
 * (opted out, active, pending with a valid link) is left untouched and gets no
 * token, so the form can neither re-activate an opt-out nor reveal who is on the list.
 */
export async function requestSubscription(email: string): Promise<{ confirmToken?: string }> {
  const unsubscribeToken = crypto.randomBytes(32).toString('base64url');
  const confirmToken = crypto.randomBytes(32).toString('base64url');
  const inserted = await query<{ confirm_token: string }>(
    `INSERT INTO advert_subscribers (email, unsubscribe_token, status, confirm_token, confirm_expires_at)
     VALUES ($1, $2, 'pending', $3, NOW() + INTERVAL '48 hours')
     ON CONFLICT (email) DO NOTHING
     RETURNING confirm_token`,
    [email, unsubscribeToken, confirmToken]
  );
  if (inserted.rows.length) {
    return { confirmToken: inserted.rows[0].confirm_token };
  }
  // Known address. Only a pending one whose link has expired may ask again;
  // opted-out, active and still-valid pending rows change nothing and get no mail.
  const existing = await query<{ status: string; unsubscribed_at: Date | null; confirm_expires_at: Date | null }>(
    'SELECT status, unsubscribed_at, confirm_expires_at FROM advert_subscribers WHERE email = $1',
    [email]
  );
  const row = existing.rows[0];
  if (!row || row.status !== 'pending' || row.unsubscribed_at || !row.confirm_expires_at) return {};
  if (new Date(row.confirm_expires_at).getTime() > Date.now()) return {};
  // The guard in the WHERE repeats the checks so a concurrent confirm cannot be undone.
  const renewed = await query<{ confirm_token: string }>(
    `UPDATE advert_subscribers
     SET confirm_token = $2, confirm_expires_at = NOW() + INTERVAL '48 hours'
     WHERE email = $1 AND status = 'pending' AND unsubscribed_at IS NULL AND confirm_expires_at < NOW()
     RETURNING confirm_token`,
    [email, confirmToken]
  );
  return renewed.rows.length ? { confirmToken: renewed.rows[0].confirm_token } : {};
}

/** Activates the pending row behind an unexpired confirm token. False (nothing changed) for an unknown, used or expired token. */
export async function confirmSubscription(token: string): Promise<boolean> {
  const result = await query<{ id: number }>(
    `UPDATE advert_subscribers
     SET status = 'active', confirm_token = NULL, confirm_expires_at = NULL
     WHERE confirm_token = $1 AND status = 'pending' AND confirm_expires_at > NOW()
     RETURNING id`,
    [token]
  );
  return result.rows.length > 0;
}

/**
 * Marks the address behind a token unsubscribed. Always succeeds — hitting
 * an old email's link twice, or a token that never existed, must not error.
 */
export async function unsubscribeByToken(token: string): Promise<void> {
  await query(
    `UPDATE advert_subscribers SET unsubscribed_at = NOW()
     WHERE unsubscribe_token = $1 AND unsubscribed_at IS NULL`,
    [token]
  );
}

/**
 * Undoes an unsubscribe for the person who tapped it by mistake (plan.md §854).
 * Keyed by their own token, so it is the person speaking — unlike an address the
 * owner types in, which never overrides an opt-out. Always succeeds, like
 * `unsubscribeByToken`: the page must not reveal which tokens exist.
 */
export async function resubscribeByToken(token: string): Promise<void> {
  await query('UPDATE advert_subscribers SET unsubscribed_at = NULL WHERE unsubscribe_token = $1', [token]);
}

/**
 * Whose emails these are, as a customer sees it. The dashboard has no business
 * name (user, 2026-10-06), so it is the dashboard's own address.
 */
export function senderFromBaseUrl(baseUrl: string | null): string | null {
  if (!baseUrl) return null;
  try {
    return new URL(baseUrl).host;
  } catch {
    return null;
  }
}

export interface ActiveSubscriber {
  email: string;
  unsubscribeToken: string;
}

/** Active recipients for the §611 slice-1 sender. */
export async function listActiveSubscribers(): Promise<ActiveSubscriber[]> {
  const result = await query<{ email: string; unsubscribe_token: string }>(
    "SELECT email, unsubscribe_token FROM advert_subscribers WHERE status = 'active' AND unsubscribed_at IS NULL ORDER BY email"
  );
  return result.rows.map((r) => ({ email: r.email, unsubscribeToken: r.unsubscribe_token }));
}

export interface SubscriberRow {
  id: number;
  email: string;
  subscribedAt: string;
  unsubscribedAt: string | null;
}

/** Everyone on the list for the dashboard (plan.md §847) — never the unsubscribe token, which is the person's own key. */
export async function listAllSubscribers(): Promise<SubscriberRow[]> {
  const result = await query<{ id: number; email: string; subscribed_at: Date; unsubscribed_at: Date | null }>(
    'SELECT id, email, subscribed_at, unsubscribed_at FROM advert_subscribers ORDER BY email'
  );
  return result.rows.map((r) => ({
    id: r.id,
    email: r.email,
    subscribedAt: new Date(r.subscribed_at).toISOString(),
    unsubscribedAt: r.unsubscribed_at ? new Date(r.unsubscribed_at).toISOString() : null,
  }));
}

/**
 * Adds an address by hand. Unlike the public form's `requestSubscription()`, it never
 * clears an opt-out: someone who unsubscribed said no, and only they can say
 * yes again (through the public form).
 */
export async function addSubscriber(email: string): Promise<'added' | 'exists' | 'unsubscribed'> {
  const token = crypto.randomBytes(32).toString('base64url');
  const inserted = await query<{ id: number }>(
    `INSERT INTO advert_subscribers (email, unsubscribe_token)
     VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [email, token]
  );
  if (inserted.rows.length) {
    return 'added';
  }
  const existing = await query<{ unsubscribed_at: Date | null }>(
    'SELECT unsubscribed_at FROM advert_subscribers WHERE email = $1',
    [email]
  );
  return existing.rows[0]?.unsubscribed_at ? 'unsubscribed' : 'exists';
}

/** Deletes the row outright — the address is gone, not just opted out. False when it was already gone. */
export async function removeSubscriber(id: number): Promise<boolean> {
  const result = await query<{ id: number }>('DELETE FROM advert_subscribers WHERE id = $1 RETURNING id', [id]);
  return result.rows.length > 0;
}
