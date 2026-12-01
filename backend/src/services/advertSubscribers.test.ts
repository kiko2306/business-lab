import { describe, expect, it, vi, beforeEach } from 'vitest';
import { query } from '../utils/database';
import {
  unsubscribeByToken,
  listActiveSubscribers,
  listAllSubscribers,
  addSubscriber,
  removeSubscriber,
  resubscribeByToken,
  senderFromBaseUrl,
  requestSubscription,
  confirmSubscription,
} from './advertSubscribers';

vi.mock('../utils/database', () => ({ query: vi.fn() }));

const mockedQuery = vi.mocked(query);

beforeEach(() => {
  mockedQuery.mockReset();
});

describe('unsubscribeByToken', () => {
  it('marks the matching, still-active row unsubscribed', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] } as never);

    await unsubscribeByToken('tok123');

    const [sql, params] = mockedQuery.mock.calls[0];
    expect(sql).toContain('WHERE unsubscribe_token = $1 AND unsubscribed_at IS NULL');
    expect(params).toEqual(['tok123']);
  });

  it('resolves without error for an unknown token — a repeat hit must not fail', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);

    await expect(unsubscribeByToken('unknown')).resolves.toBeUndefined();
  });
});

describe('listActiveSubscribers', () => {
  it('maps rows to camelCase, excluding unsubscribed addresses at the query level', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [{ email: 'a@example.com', unsubscribe_token: 'tok-a' }],
    } as never);

    await expect(listActiveSubscribers()).resolves.toEqual([{ email: 'a@example.com', unsubscribeToken: 'tok-a' }]);
    const sql = String(mockedQuery.mock.calls[0][0]);
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain('unsubscribed_at IS NULL');
  });
});

// plan.md §847/§845 fix 2: the dashboard's own view of the list.
describe('listAllSubscribers', () => {
  it('returns active and unsubscribed rows alike, never the unsubscribe token', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [
        { id: 1, email: 'a@example.com', subscribed_at: new Date('2026-10-01T10:00:00Z'), unsubscribed_at: null },
        { id: 2, email: 'b@example.com', subscribed_at: new Date('2026-10-02T10:00:00Z'), unsubscribed_at: new Date('2026-10-03T10:00:00Z') },
      ],
    } as never);

    const rows = await listAllSubscribers();

    expect(rows).toEqual([
      { id: 1, email: 'a@example.com', subscribedAt: '2026-10-01T10:00:00.000Z', unsubscribedAt: null },
      { id: 2, email: 'b@example.com', subscribedAt: '2026-10-02T10:00:00.000Z', unsubscribedAt: '2026-10-03T10:00:00.000Z' },
    ]);
    expect(mockedQuery.mock.calls[0][0]).not.toContain('unsubscribe_token');
  });
});

describe('addSubscriber', () => {
  it('adds a new address', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [{ id: 5 }] } as never);

    await expect(addSubscriber('new@example.com')).resolves.toBe('added');
    expect(mockedQuery.mock.calls[0][0]).toContain('ON CONFLICT (email) DO NOTHING');
  });

  it('reports an address that is already on the list, changing nothing', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ unsubscribed_at: null }] } as never);

    await expect(addSubscriber('a@example.com')).resolves.toBe('exists');
  });

  it('does not override an opt-out: only the person can resubscribe, through the public form', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ unsubscribed_at: new Date() }] } as never);

    await expect(addSubscriber('gone@example.com')).resolves.toBe('unsubscribed');
    // No UPDATE ran: two queries, the insert that did nothing and the read.
    expect(mockedQuery).toHaveBeenCalledTimes(2);
    expect(mockedQuery.mock.calls.every(([sql]) => !String(sql).includes('UPDATE'))).toBe(true);
  });
});

describe('removeSubscriber', () => {
  it('deletes the row and says so', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [{ id: 3 }] } as never);

    await expect(removeSubscriber(3)).resolves.toBe(true);
    expect(mockedQuery.mock.calls[0][0]).toContain('DELETE FROM advert_subscribers');
    expect(mockedQuery.mock.calls[0][1]).toEqual([3]);
  });

  it('says false for a row that is not there', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] } as never);

    await expect(removeSubscriber(99)).resolves.toBe(false);
  });
});

// plan.md §854 fix 2: the person who tapped Unsubscribe by mistake can undo it.
describe('resubscribeByToken', () => {
  it('clears the opt-out on the row behind the token, nothing else', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] } as never);

    await resubscribeByToken('tok123');

    const [sql, params] = mockedQuery.mock.calls[0];
    expect(sql).toContain('SET unsubscribed_at = NULL');
    expect(sql).toContain('WHERE unsubscribe_token = $1');
    expect(params).toEqual(['tok123']);
  });

  it('resolves for an unknown token — the page must not reveal which tokens exist', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    await expect(resubscribeByToken('unknown')).resolves.toBeUndefined();
  });
});

// The dashboard has no business name, so the sender a customer sees is the dashboard's address.
describe('senderFromBaseUrl', () => {
  it('is the host of the dashboard URL, without scheme or path', () => {
    expect(senderFromBaseUrl('https://dash.example.com')).toBe('dash.example.com');
    expect(senderFromBaseUrl('https://dash.example.com:8443/app')).toBe('dash.example.com:8443');
  });

  it('is null when there is no usable URL', () => {
    expect(senderFromBaseUrl(null)).toBeNull();
    expect(senderFromBaseUrl('not a url')).toBeNull();
  });
});

// Audit Q16 / issue #21: double opt-in. The public form only ever creates a PENDING
// row; the emailed token activates it; an opt-out is never undone by the form.
// requestSubscription's contract: { confirmToken } is set only when a confirmation
// mail must go out (a new pending row), otherwise it is undefined.
describe('requestSubscription (double opt-in)', () => {
  it('inserts a new address as pending with an expiring confirm token, and returns the token to mail', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [{ confirm_token: 'confirm-tok' }] } as never);

    const result = await requestSubscription('new@example.com');

    expect(result.confirmToken).toBe('confirm-tok');
    const [sql, params] = mockedQuery.mock.calls[0];
    expect(sql).toContain('INSERT INTO advert_subscribers');
    expect(sql).toContain("'pending'");
    expect(sql).toContain('confirm_expires_at');
    expect(sql).toContain('ON CONFLICT (email) DO NOTHING');
    expect(params).toContain('new@example.com');
  });

  it('never re-activates an opted-out address: no mail, no write that clears the opt-out', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never) // insert hit the conflict
      .mockResolvedValueOnce({ rows: [{ status: 'active', unsubscribed_at: new Date() }] } as never);

    const result = await requestSubscription('gone@example.com');

    expect(result.confirmToken).toBeUndefined();
    for (const [sql] of mockedQuery.mock.calls) {
      expect(sql).not.toMatch(/SET[^;]*unsubscribed_at\s*=\s*NULL/);
      expect(sql).not.toMatch(/UPDATE/);
    }
  });

  it('a second subscribe while pending adds no second row and sends no second mail', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ status: 'pending', unsubscribed_at: null }] } as never);

    const result = await requestSubscription('wait@example.com');

    expect(result.confirmToken).toBeUndefined();
    const inserts = mockedQuery.mock.calls.filter(([sql]) => /INSERT/.test(sql));
    expect(inserts).toHaveLength(1);
  });

  it('a pending address whose link expired gets a fresh token and expiry, returned to mail', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never) // insert hit the conflict
      .mockResolvedValueOnce({
        rows: [{ status: 'pending', unsubscribed_at: null, confirm_expires_at: new Date(Date.now() - 60_000) }],
      } as never) // read
      .mockResolvedValueOnce({ rows: [{ confirm_token: 'fresh-tok' }] } as never); // update

    const result = await requestSubscription('stale@example.com');

    expect(result.confirmToken).toBe('fresh-tok');
    const [sql, params] = mockedQuery.mock.calls[2];
    expect(sql).toContain('UPDATE advert_subscribers');
    expect(sql).toContain('confirm_token = $2');
    expect(sql).toMatch(/confirm_expires_at\s*=\s*NOW\(\)\s*\+/);
    expect(sql).toContain("status = 'pending'");
    expect(params).toContain('stale@example.com');
  });

  it('a pending address with a still-valid link is unchanged: no update, no second mail', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({
        rows: [{ status: 'pending', unsubscribed_at: null, confirm_expires_at: new Date(Date.now() + 3_600_000) }],
      } as never);

    const result = await requestSubscription('fresh@example.com');

    expect(result.confirmToken).toBeUndefined();
    expect(mockedQuery.mock.calls.every(([sql]) => !/UPDATE/.test(String(sql)))).toBe(true);
  });

  it('an already-active address is left alone, with no mail', async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ status: 'active', unsubscribed_at: null }] } as never);

    expect((await requestSubscription('in@example.com')).confirmToken).toBeUndefined();
  });
});

describe('confirmSubscription', () => {
  it('activates only a still-pending, unexpired row matching the token, and reports true', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [{ id: 1 }], rowCount: 1 } as never);

    expect(await confirmSubscription('confirm-tok')).toBe(true);

    const [sql, params] = mockedQuery.mock.calls[0];
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain('confirm_token = $1');
    expect(sql).toContain("status = 'pending'");
    expect(sql).toMatch(/confirm_expires_at\s*>\s*NOW\(\)/);
    expect(params).toEqual(['confirm-tok']);
  });

  it('reports false, changing nothing, for an expired or unknown token', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    expect(await confirmSubscription('expired-or-unknown')).toBe(false);
  });
});

describe('listActiveSubscribers (unconfirmed are never mailed)', () => {
  it('selects only confirmed, not-opted-out rows', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] } as never);
    await listActiveSubscribers();
    const [sql] = mockedQuery.mock.calls[0];
    expect(sql).toContain("status = 'active'");
    expect(sql).toContain('unsubscribed_at IS NULL');
  });
});
