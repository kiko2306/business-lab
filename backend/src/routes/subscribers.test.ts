import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import {
  requestSubscription,
  confirmSubscription,
  unsubscribeByToken,
  resubscribeByToken,
} from '../services/advertSubscribers';
import { getDashboardBaseUrl } from '../utils/generalSettings';
import { sendMail } from '../utils/mailSend';
import router from './subscribers';

vi.mock('../services/advertSubscribers', () => ({
  requestSubscription: vi.fn().mockResolvedValue({ confirmToken: undefined }),
  confirmSubscription: vi.fn().mockResolvedValue(false),
  unsubscribeByToken: vi.fn().mockResolvedValue(undefined),
  resubscribeByToken: vi.fn().mockResolvedValue(undefined),
  senderFromBaseUrl: (url: string | null) => (url ? new URL(url).host : null),
}));
vi.mock('../utils/generalSettings', () => ({ getDashboardBaseUrl: vi.fn() }));
vi.mock('../utils/mailSend', () => ({ sendMail: vi.fn().mockResolvedValue(undefined) }));

const mockedSubscribe = vi.mocked(requestSubscription);
const mockedUnsubscribe = vi.mocked(unsubscribeByToken);

// Regression test for the real bug found in plan.md §702: the route is
// built for a plain HTML <form method="post">, whose default enctype is
// urlencoded, not JSON — but only express.json() was registered, so a real
// form submit got back "email is required" no matter what was typed in.
describe('POST /subscribers with a urlencoded body (as a real HTML form sends it)', () => {
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    mockedSubscribe.mockClear();
    const app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: false }));
    app.use('/', router);
    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('parses the email field instead of rejecting it as missing', async () => {
    const res = await fetch(`${baseUrl}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'guest@example.com' }).toString(),
    });

    expect(res.status).toBe(200);
    expect(mockedSubscribe).toHaveBeenCalledWith('guest@example.com');
  });
});

// plan.md §854 fix 1: opening the link must not unsubscribe anyone. Mail gateways
// (Safe Links, Proofpoint, Mimecast) open links in a browser that runs scripts, so a
// GET that mutates would remove a customer who never tapped anything.
describe('unsubscribe is a POST, never a GET', () => {
  let server: Server;
  let baseUrl: string;
  const token = 'A'.repeat(43);

  beforeEach(async () => {
    mockedUnsubscribe.mockClear();
    const app = express();
    app.use(express.json());
    app.use('/', router);
    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('unsubscribes on POST and answers 204', async () => {
    const res = await fetch(`${baseUrl}/unsubscribe/${token}`, { method: 'POST' });
    expect(res.status).toBe(204);
    expect(mockedUnsubscribe).toHaveBeenCalledWith(token);
  });

  it('does nothing on GET, however the link is opened', async () => {
    const res = await fetch(`${baseUrl}/unsubscribe/${token}`);
    expect(res.status).toBe(404);
    expect(mockedUnsubscribe).not.toHaveBeenCalled();
  });

  it('rejects a malformed token before touching the database', async () => {
    const res = await fetch(`${baseUrl}/unsubscribe/not-a-token`, { method: 'POST' });
    expect(res.status).toBe(422);
    expect(mockedUnsubscribe).not.toHaveBeenCalled();
  });
});

// plan.md §854 fix 2.
describe('sender and resubscribe', () => {
  let server: Server;
  let baseUrl: string;
  const token = 'B'.repeat(43);

  beforeEach(async () => {
    vi.mocked(resubscribeByToken).mockClear();
    const app = express();
    app.use(express.json());
    app.use('/', router);
    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('GET /sender says whose emails these are, without touching any subscriber', async () => {
    vi.mocked(getDashboardBaseUrl).mockResolvedValue('https://dash.example.com');
    const res = await fetch(`${baseUrl}/sender`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sender: 'dash.example.com' });
    expect(mockedUnsubscribe).not.toHaveBeenCalled();
  });

  it('GET /sender is null, not an error, when the dashboard URL is unknown', async () => {
    vi.mocked(getDashboardBaseUrl).mockResolvedValue(null);
    const res = await fetch(`${baseUrl}/sender`);
    expect(await res.json()).toEqual({ sender: null });
  });

  it('POST /resubscribe/:token undoes a mistaken unsubscribe: 204', async () => {
    const res = await fetch(`${baseUrl}/resubscribe/${token}`, { method: 'POST' });
    expect(res.status).toBe(204);
    expect(resubscribeByToken).toHaveBeenCalledWith(token);
  });

  it('a GET on /resubscribe does nothing, for the same scanner reason as unsubscribe', async () => {
    const res = await fetch(`${baseUrl}/resubscribe/${token}`);
    expect(res.status).toBe(404);
    expect(resubscribeByToken).not.toHaveBeenCalled();
  });

  it('rejects a malformed token on resubscribe', async () => {
    const res = await fetch(`${baseUrl}/resubscribe/nope`, { method: 'POST' });
    expect(res.status).toBe(422);
    expect(resubscribeByToken).not.toHaveBeenCalled();
  });
});

// Audit Q16 / issue #21: double opt-in. The form only requests; mail goes out only
// for a freshly created pending row; the answer is identical either way so the form
// cannot be used to find out who is on (or off) the list.
describe('POST /subscribers is double opt-in', () => {
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    vi.mocked(requestSubscription).mockReset();
    vi.mocked(confirmSubscription).mockReset();
    vi.mocked(sendMail).mockReset().mockResolvedValue(undefined);
    vi.mocked(getDashboardBaseUrl).mockResolvedValue('https://dash.example.com');
    const app = express();
    app.use(express.json());
    app.use('/', router);
    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const post = (email: string) =>
    fetch(`${baseUrl}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });

  it('a new address gets exactly one confirmation email carrying the confirm link, and is not activated', async () => {
    vi.mocked(requestSubscription).mockResolvedValue({ confirmToken: 'C'.repeat(43) });

    const res = await post('new@example.com');

    expect(res.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = vi.mocked(sendMail).mock.calls[0][0];
    expect(mail.to).toBe('new@example.com');
    expect(mail.text).toContain('C'.repeat(43));
    expect(confirmSubscription).not.toHaveBeenCalled();
  });

  it('an opted-out, pending or active address gets no email and the same answer as a new one', async () => {
    vi.mocked(requestSubscription).mockResolvedValueOnce({ confirmToken: 'C'.repeat(43) });
    const fresh = await post('new@example.com');
    const freshBody = await fresh.text();

    vi.mocked(requestSubscription).mockResolvedValueOnce({ confirmToken: undefined });
    vi.mocked(sendMail).mockClear();
    const known = await post('gone@example.com');

    expect(sendMail).not.toHaveBeenCalled();
    expect(known.status).toBe(fresh.status);
    expect(await known.text()).toBe(freshBody);
  });

  it('the page it answers with says to check the inbox, not "you are subscribed"', async () => {
    vi.mocked(requestSubscription).mockResolvedValue({ confirmToken: undefined });
    const body = await (await post('x@example.com')).text();
    expect(body).not.toMatch(/you.re subscribed/i);
    expect(body).toMatch(/confirm/i);
  });
});

describe('POST /confirm/:token', () => {
  let server: Server;
  let baseUrl: string;
  const token = 'D'.repeat(43);

  beforeEach(async () => {
    vi.mocked(confirmSubscription).mockReset();
    const app = express();
    app.use(express.json());
    app.use('/', router);
    await new Promise<void>((resolve) => {
      server = app.listen(0, resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('a valid token activates the subscriber: 204', async () => {
    vi.mocked(confirmSubscription).mockResolvedValue(true);
    const res = await fetch(`${baseUrl}/confirm/${token}`, { method: 'POST' });
    expect(res.status).toBe(204);
    expect(confirmSubscription).toHaveBeenCalledWith(token);
  });

  it('an expired or unknown token changes nothing: 410', async () => {
    vi.mocked(confirmSubscription).mockResolvedValue(false);
    const res = await fetch(`${baseUrl}/confirm/${token}`, { method: 'POST' });
    expect(res.status).toBe(410);
  });

  it('a GET never confirms (mail scanners open links)', async () => {
    const res = await fetch(`${baseUrl}/confirm/${token}`);
    expect(res.status).toBe(404);
    expect(confirmSubscription).not.toHaveBeenCalled();
  });

  it('rejects a malformed token before touching the database', async () => {
    const res = await fetch(`${baseUrl}/confirm/nope`, { method: 'POST' });
    expect(res.status).toBe(422);
    expect(confirmSubscription).not.toHaveBeenCalled();
  });
});
