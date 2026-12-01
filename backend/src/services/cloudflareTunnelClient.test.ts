import { describe, expect, it, vi, beforeEach } from 'vitest';
import { requestJson } from '../utils/httpJson';
import {
  countTokenZones,
  ensureIngressRoute,
  lookupZone,
  removeIngressRoute,
  testCloudflareTunnelAccess,
  verifyCloudflareToken,
} from './cloudflareTunnelClient';

vi.mock('../utils/httpJson', () => ({
  requestJson: vi.fn(),
}));

const mockedRequestJson = vi.mocked(requestJson);

const baseOptions = {
  apiToken: 'token',
  accountId: 'account',
  zoneId: 'zone',
  tunnelId: 'tunnel-1',
  hostname: 'paperless.example.com',
  originUrl: 'http://172.17.0.1:8000',
};

function mockConfig(ingress: Array<{ hostname?: string; service: string; originRequest?: Record<string, unknown> }>) {
  mockedRequestJson.mockResolvedValueOnce({
    statusCode: 200,
    body: { success: true, result: { config: { ingress } } },
    raw: '',
  });
}

function mockDnsRecords(records: Array<{ id: string; type: string; name: string; content: string }>) {
  mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: records }, raw: '' });
}

beforeEach(() => {
  mockedRequestJson.mockReset();
});

describe('ensureIngressRoute', () => {
  it('inserts a new hostname rule ahead of the catch-all and creates a DNS record', async () => {
    mockConfig([{ service: 'http_status:404' }]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([]);
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 200,
      body: { success: true, result: { id: 'dns-1' } },
      raw: '',
    }); // create dns record

    const result = await ensureIngressRoute(baseOptions);

    expect(result).toEqual({ updated: true, dnsRecordId: 'dns-1' });

    const putCall = mockedRequestJson.mock.calls[1];
    const putBody = (putCall[1] as { body: { config: { ingress: Array<{ hostname?: string }> } } }).body;
    expect(putBody.config.ingress[0]).toEqual({ hostname: 'paperless.example.com', service: baseOptions.originUrl });
    expect(putBody.config.ingress[1]).toEqual({ service: 'http_status:404' });
  });

  it('is a no-op against Cloudflare when the rule and DNS record already match', async () => {
    mockConfig([
      { hostname: 'paperless.example.com', service: baseOptions.originUrl },
      { service: 'http_status:404' },
    ]);
    mockDnsRecords([
      { id: 'dns-1', type: 'CNAME', name: 'paperless.example.com', content: 'tunnel-1.cfargotunnel.com' },
    ]);

    const result = await ensureIngressRoute(baseOptions);

    expect(result).toEqual({ updated: false, dnsRecordId: 'dns-1' });
    expect(mockedRequestJson).toHaveBeenCalledTimes(2); // get config + get dns records, no writes
  });

  it('updates the ingress rule when the hostname exists but points elsewhere', async () => {
    mockConfig([
      { hostname: 'paperless.example.com', service: 'http://old-upstream:9999' },
      { service: 'http_status:404' },
    ]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([
      { id: 'dns-1', type: 'CNAME', name: 'paperless.example.com', content: 'tunnel-1.cfargotunnel.com' },
    ]);

    const result = await ensureIngressRoute(baseOptions);

    expect(result).toEqual({ updated: true, dnsRecordId: 'dns-1' });
  });

  it('refuses to touch a DNS record it does not own', async () => {
    mockConfig([{ service: 'http_status:404' }]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([
      { id: 'dns-1', type: 'A', name: 'paperless.example.com', content: '203.0.113.5' },
    ]);

    await expect(ensureIngressRoute(baseOptions)).rejects.toThrow(/already exists and is not managed/);
  });

  it('sets originRequest.http2Origin on a new rule when requested', async () => {
    mockConfig([{ service: 'http_status:404' }]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([]);
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 200,
      body: { success: true, result: { id: 'dns-1' } },
      raw: '',
    }); // create dns record

    await ensureIngressRoute({ ...baseOptions, http2Origin: true });

    const putCall = mockedRequestJson.mock.calls[1];
    const putBody = (putCall[1] as { body: { config: { ingress: Array<{ originRequest?: { http2Origin?: boolean } }> } } }).body;
    expect(putBody.config.ingress[0].originRequest).toEqual({ http2Origin: true });
  });

  it('updates a matching-service rule when http2Origin drifts', async () => {
    // cloudflared defaults to HTTP/1.1 to the origin, so a rule created
    // before this flag existed has no originRequest at all — must be
    // detected as drift and corrected, not treated as already-correct.
    mockConfig([
      { hostname: 'paperless.example.com', service: baseOptions.originUrl },
      { service: 'http_status:404' },
    ]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([
      { id: 'dns-1', type: 'CNAME', name: 'paperless.example.com', content: 'tunnel-1.cfargotunnel.com' },
    ]);

    const result = await ensureIngressRoute({ ...baseOptions, http2Origin: true });

    expect(result).toEqual({ updated: true, dnsRecordId: 'dns-1' });
  });

  it('sets noTLSVerify and originServerName on a new rule when requested', async () => {
    mockConfig([{ service: 'http_status:404' }]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([]);
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 200,
      body: { success: true, result: { id: 'dns-1' } },
      raw: '',
    }); // create dns record

    await ensureIngressRoute({
      ...baseOptions,
      http2Origin: true,
      noTLSVerify: true,
      originServerName: baseOptions.hostname,
    });

    const putCall = mockedRequestJson.mock.calls[1];
    const putBody = (
      putCall[1] as {
        body: { config: { ingress: Array<{ originRequest?: { http2Origin?: boolean; noTLSVerify?: boolean; originServerName?: string } }> } };
      }
    ).body;
    expect(putBody.config.ingress[0].originRequest).toEqual({
      http2Origin: true,
      noTLSVerify: true,
      originServerName: baseOptions.hostname,
    });
  });

  it('treats a matching rule with a stale originServerName as drift', async () => {
    mockConfig([
      {
        hostname: 'paperless.example.com',
        service: baseOptions.originUrl,
        originRequest: { http2Origin: true, noTLSVerify: true, originServerName: 'old-name.example.com' },
      },
      { service: 'http_status:404' },
    ]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: {} }, raw: '' }); // put config
    mockDnsRecords([
      { id: 'dns-1', type: 'CNAME', name: 'paperless.example.com', content: 'tunnel-1.cfargotunnel.com' },
    ]);

    const result = await ensureIngressRoute({
      ...baseOptions,
      http2Origin: true,
      noTLSVerify: true,
      originServerName: 'new-name.example.com',
    });

    expect(result).toEqual({ updated: true, dnsRecordId: 'dns-1' });
  });

  it('throws when reading the tunnel configuration fails', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 403,
      body: { success: false, errors: [{ message: 'forbidden' }] },
      raw: '',
    });

    await expect(ensureIngressRoute(baseOptions)).rejects.toThrow(/Unable to read Cloudflare Tunnel configuration/);
  });
});

describe('testCloudflareTunnelAccess', () => {
  const testOptions = { apiToken: 'token', accountId: 'account', zoneId: 'zone', tunnelId: 'tunnel-1' };

  it('resolves when both the tunnel configuration and the zone are reachable', async () => {
    mockConfig([{ service: 'http_status:404' }]);
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: { id: 'zone' } }, raw: '' });

    await expect(testCloudflareTunnelAccess(testOptions)).resolves.toBeUndefined();
    expect(mockedRequestJson).toHaveBeenCalledTimes(2);
  });

  it('throws when the tunnel configuration is not accessible', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 403,
      body: { success: false, errors: [{ message: 'forbidden' }] },
      raw: '',
    });

    await expect(testCloudflareTunnelAccess(testOptions)).rejects.toThrow(/Unable to read Cloudflare Tunnel configuration/);
  });

  it('throws when the zone is not accessible', async () => {
    mockConfig([{ service: 'http_status:404' }]);
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 403,
      body: { success: false, errors: [{ message: 'zone forbidden' }] },
      raw: '',
    });

    await expect(testCloudflareTunnelAccess(testOptions)).rejects.toThrow(/Unable to access Cloudflare zone: zone forbidden/);
  });
});

describe('countTokenZones', () => {
  it('returns result_info.total_count for an account-wide token', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 200,
      body: { success: true, result: [{}, {}], result_info: { total_count: 7 } },
      raw: '',
    });
    await expect(countTokenZones('token')).resolves.toBe(7);
  });

  it('falls back to the result array length when result_info is absent', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 200,
      body: { success: true, result: [{}] },
      raw: '',
    });
    await expect(countTokenZones('token')).resolves.toBe(1);
  });

  it('throws when the zone list is not accessible (no Zone:Read)', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 403,
      body: { success: false, errors: [{ message: 'not allowed' }] },
      raw: '',
    });
    await expect(countTokenZones('token')).rejects.toThrow(/Unable to list Cloudflare zones: not allowed/);
  });
});

// plan.md §785: the account and zone IDs follow from the token and the domain,
// so the dashboard looks them up instead of asking the owner to paste them.
describe('lookupZone', () => {
  it('returns the zone id and its account id for the base domain', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 200,
      body: { success: true, result: [{ id: 'z'.repeat(32), name: 'example.com', account: { id: 'a'.repeat(32) } }] },
      raw: '',
    });

    await expect(lookupZone('token', 'example.com')).resolves.toEqual({ zoneId: 'z'.repeat(32), accountId: 'a'.repeat(32) });
    expect(String(mockedRequestJson.mock.calls[0][0])).toContain('/zones?name=example.com');
  });

  it('says the domain is not in this Cloudflare account when nothing matches', async () => {
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true, result: [] }, raw: '' });
    await expect(lookupZone('token', 'nope.example')).rejects.toThrow(/nope\.example.*not.*(found|in)/i);
  });

  it('surfaces Cloudflare\'s own message when the token cannot read zones', async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 403,
      body: { success: false, errors: [{ message: 'Authentication error' }] },
      raw: '',
    });
    await expect(lookupZone('token', 'example.com')).rejects.toThrow('Authentication error');
  });
});

describe('verifyCloudflareToken', () => {
  it('reports a verified token', async () => {
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 200, body: { success: true }, raw: '' });
    expect(await verifyCloudflareToken('tok')).toEqual({
      success: true,
      message: 'Cloudflare token verified successfully.',
    });
    const [url, options] = mockedRequestJson.mock.calls.at(-1)!;
    expect(url).toBe('https://api.cloudflare.com/client/v4/user/tokens/verify');
    expect(options?.headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it("passes on Cloudflare's own reason when it rejects the token", async () => {
    mockedRequestJson.mockResolvedValueOnce({
      statusCode: 400,
      body: { success: false, errors: [{ message: 'Invalid API Token' }] },
      raw: '',
    });
    expect(await verifyCloudflareToken('bad')).toEqual({ success: false, message: 'Invalid API Token' });
  });

  it('falls back to a generic rejection when no reason is given', async () => {
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 403, body: { success: false }, raw: '' });
    expect(await verifyCloudflareToken('bad')).toEqual({
      success: false,
      message: 'Cloudflare rejected the supplied token.',
    });
  });

  it('throws when the reply is not JSON', async () => {
    mockedRequestJson.mockResolvedValueOnce({ statusCode: 502, body: null, raw: '<html>' });
    await expect(verifyCloudflareToken('tok')).rejects.toThrow('Unable to parse Cloudflare verification response.');
  });
});

// Audit Q31 (issue #30): every read-modify-write of the tunnel config shares
// one in-process mutex. The fake below keeps real state and yields between
// GET and PUT, so without the lock both calls read the same snapshot and the
// second PUT silently drops the first call's hostname (lost update).
describe('tunnel config read-modify-write is serialised (Q31)', () => {
  function fakeCloudflare(initialIngress: Array<{ hostname?: string; service: string }>) {
    const state = { ingress: [...initialIngress] };
    const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
    mockedRequestJson.mockImplementation((async (url: string, options?: { method?: string; body?: unknown }) => {
      const method = options?.method ?? 'GET';
      if (String(url).includes('/configurations')) {
        if (method === 'GET') {
          const snapshot = state.ingress.map((rule) => ({ ...rule }));
          await tick(); // lets a concurrent caller read the same snapshot
          return { statusCode: 200, body: { success: true, result: { config: { ingress: snapshot } } }, raw: '' };
        }
        await tick();
        state.ingress = (options!.body as { config: { ingress: typeof state.ingress } }).config.ingress;
        return { statusCode: 200, body: { success: true, result: {} }, raw: '' };
      }
      if (method === 'POST') {
        return { statusCode: 200, body: { success: true, result: { id: 'dns-new' } }, raw: '' };
      }
      // DNS list (GET) and delete (DELETE): no records to find or remove.
      return { statusCode: 200, body: { success: true, result: [] }, raw: '' };
    }) as never);
    return state;
  }

  it('two concurrent ensureIngressRoute calls (host A and host B) both persist', async () => {
    const state = fakeCloudflare([{ service: 'http_status:404' }]);

    await Promise.all([
      ensureIngressRoute({ ...baseOptions, hostname: 'a.example.com', originUrl: 'http://172.17.0.1:1' }),
      ensureIngressRoute({ ...baseOptions, hostname: 'b.example.com', originUrl: 'http://172.17.0.1:2' }),
    ]);

    const hosts = state.ingress.map((rule) => rule.hostname).filter(Boolean);
    expect(hosts.sort()).toEqual(['a.example.com', 'b.example.com']);
    expect(state.ingress[state.ingress.length - 1]).toEqual({ service: 'http_status:404' });
  });

  it('a concurrent add and remove do not overwrite each other', async () => {
    const state = fakeCloudflare([
      { hostname: 'old.example.com', service: 'http://172.17.0.1:9' },
      { service: 'http_status:404' },
    ]);

    await Promise.all([
      ensureIngressRoute({ ...baseOptions, hostname: 'new.example.com', originUrl: 'http://172.17.0.1:3' }),
      removeIngressRoute({
        apiToken: 'token',
        accountId: 'account',
        zoneId: 'zone',
        tunnelId: 'tunnel-1',
        hostname: 'old.example.com',
      }),
    ]);

    const hosts = state.ingress.map((rule) => rule.hostname).filter(Boolean);
    expect(hosts).toEqual(['new.example.com']);
  });
});
