/**
 * Cloudflare Tunnel API client.
 * Idempotently ensures a public hostname route exists on the configured
 * tunnel, pointing at the Nginx Proxy Manager origin.
 * https://developers.cloudflare.com/api/operations/cloudflare-tunnel-configuration-properties
 */

import { requestJson } from '../utils/httpJson';

interface OriginRequestConfig {
  http2Origin?: boolean;
  noTLSVerify?: boolean;
  originServerName?: string;
}

interface IngressRule {
  hostname?: string;
  service: string;
  [key: string]: unknown;
}

interface TunnelConfig {
  ingress: IngressRule[];
  [key: string]: unknown;
}

interface CloudflareApiEnvelope<T> {
  success: boolean;
  errors?: { message?: string }[];
  result?: T;
}

const API_BASE = 'https://api.cloudflare.com/client/v4';

function configUrl(accountId: string, tunnelId: string): string {
  return `${API_BASE}/accounts/${accountId}/cfd_tunnel/${tunnelId}/configurations`;
}

function dnsRecordsUrl(zoneId: string, hostname?: string): string {
  const url = new URL(`${API_BASE}/zones/${zoneId}/dns_records`);
  if (hostname) {
    url.searchParams.set('name', hostname);
  }
  return url.toString();
}

async function getTunnelConfiguration(apiToken: string, accountId: string, tunnelId: string): Promise<TunnelConfig> {
  const response = await requestJson<CloudflareApiEnvelope<{ config?: TunnelConfig }>>(configUrl(accountId, tunnelId), {
    headers: { Authorization: `Bearer ${apiToken}` },
  });

  if (response.statusCode !== 200 || !response.body?.success) {
    throw new Error(
      `Unable to read Cloudflare Tunnel configuration: ${response.body?.errors?.[0]?.message || response.statusCode}`
    );
  }

  return response.body.result?.config ?? { ingress: [] };
}

async function putTunnelConfiguration(
  apiToken: string,
  accountId: string,
  tunnelId: string,
  config: TunnelConfig
): Promise<unknown> {
  const response = await requestJson<CloudflareApiEnvelope<unknown>>(configUrl(accountId, tunnelId), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${apiToken}` },
    body: { config },
  });

  if (response.statusCode !== 200 || !response.body?.success) {
    throw new Error(
      `Unable to update Cloudflare Tunnel configuration: ${response.body?.errors?.[0]?.message || response.statusCode}`
    );
  }

  return response.body.result;
}

interface TestCloudflareTunnelAccessOptions {
  apiToken: string;
  accountId: string;
  zoneId: string;
  tunnelId: string;
}

/**
 * Verify the configured token can read the tunnel's configuration (account +
 * tunnel access) and the target zone (DNS access), without changing
 * anything. Throws with a descriptive message identifying which check
 * failed.
 */
export async function testCloudflareTunnelAccess({
  apiToken,
  accountId,
  zoneId,
  tunnelId,
}: TestCloudflareTunnelAccessOptions): Promise<void> {
  await getTunnelConfiguration(apiToken, accountId, tunnelId);

  const response = await requestJson<CloudflareApiEnvelope<{ id: string }>>(`${API_BASE}/zones/${zoneId}`, {
    headers: { Authorization: `Bearer ${apiToken}` },
  });

  if (response.statusCode !== 200 || !response.body?.success) {
    throw new Error(`Unable to access Cloudflare zone: ${response.body?.errors?.[0]?.message || response.statusCode}`);
  }
}

/**
 * The zone for `baseDomain` and the account that holds it, from the token alone
 * (Zone → Zone → Read, which the token already needs — start.sh does the same
 * lookup). Lets Settings skip asking the owner for the two IDs (plan.md §785).
 */
export async function lookupZone(apiToken: string, baseDomain: string): Promise<{ zoneId: string; accountId: string }> {
  const response = await requestJson<CloudflareApiEnvelope<{ id: string; account?: { id?: string } }[]>>(
    `${API_BASE}/zones?name=${encodeURIComponent(baseDomain)}&per_page=1`,
    { headers: { Authorization: `Bearer ${apiToken}` } }
  );

  if (response.statusCode !== 200 || !response.body?.success) {
    throw new Error(`Unable to look up ${baseDomain} in Cloudflare: ${response.body?.errors?.[0]?.message || response.statusCode}`);
  }

  const zone = response.body.result?.[0];
  if (!zone?.id || !zone.account?.id) {
    throw new Error(`${baseDomain} was not found in the Cloudflare account this token can see.`);
  }
  return { zoneId: zone.id, accountId: zone.account.id };
}

export interface CloudflareVerifyResult {
  success: boolean;
  message: string;
}

/** Does Cloudflare accept this API token at all? A transport or parse failure throws. */
export async function verifyCloudflareToken(apiToken: string): Promise<CloudflareVerifyResult> {
  const response = await requestJson<CloudflareApiEnvelope<unknown>>(`${API_BASE}/user/tokens/verify`, {
    headers: { Authorization: `Bearer ${apiToken}` },
  });
  if (!response.body) throw new Error('Unable to parse Cloudflare verification response.');
  if (response.statusCode >= 200 && response.statusCode < 300 && response.body.success) {
    return { success: true, message: 'Cloudflare token verified successfully.' };
  }
  return { success: false, message: response.body.errors?.[0]?.message || 'Cloudflare rejected the supplied token.' };
}

/**
 * How many zones the API token can see. A per-zone-scoped token
 * (Zone Resources → Specific zone) returns 1 (or 0 before the zone exists);
 * an account-level token returns every zone in the account — that wider set
 * is the blast radius if the token leaks, which matters for a reseller-
 * managed ("contracted") account holding several clients (plan.md §202/§357).
 * Needs Zone → Zone → Read; callers treat a throw as "couldn't determine".
 */
export async function countTokenZones(apiToken: string): Promise<number> {
  const response = await requestJson<
    CloudflareApiEnvelope<unknown[]> & { result_info?: { total_count?: number } }
  >(`${API_BASE}/zones?per_page=2`, {
    headers: { Authorization: `Bearer ${apiToken}` },
  });

  if (response.statusCode !== 200 || !response.body?.success) {
    throw new Error(
      `Unable to list Cloudflare zones: ${response.body?.errors?.[0]?.message || response.statusCode}`
    );
  }

  return response.body.result_info?.total_count ?? response.body.result?.length ?? 0;
}

interface EnsureIngressRouteOptions {
  apiToken: string;
  accountId: string;
  zoneId: string;
  tunnelId: string;
  hostname: string;
  originUrl: string;
  // cloudflared defaults to HTTP/1.1 when connecting to the origin,
  // regardless of what the origin itself supports — real gRPC upstreams
  // (see the `grpc` flag on ServiceAdditionalExposure) need this set, or
  // the tunnel silently downgrades every request before it reaches the
  // origin's HTTP/2 listener. Note: this alone does nothing against a
  // plain `http://` origin — it maps to Go's `ForceAttemptHTTP2`, which
  // only applies to TLS connections. For grpc origins, `originUrl` must
  // already be `https://` (see getNpmGrpcOriginUrl in exposure.ts) for
  // this to have any effect.
  http2Origin?: boolean;
  // The origin (NPM) presents a self-signed cert for grpc hosts — see
  // ensureGrpcCertificate in npmClient.ts — so cloudflared must skip
  // verifying it, the same way you would with `cloudflared tunnel ...
  // --no-tls-verify` for any internal self-signed origin.
  noTLSVerify?: boolean;
  // NPM's TLS listener is shared across every proxied hostname and
  // selects which host's config to serve by SNI. The origin URL here is
  // an IP (see getNpmGrpcOriginUrl), so cloudflared must be told to send
  // the real hostname as SNI, or NPM's TLS handshake falls through to its
  // unrelated default vhost instead of this one.
  originServerName?: string;
}

interface DnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  proxied?: boolean;
}

async function ensureTunnelDnsRecord(
  apiToken: string,
  zoneId: string,
  tunnelId: string,
  hostname: string
): Promise<string> {
  const desiredContent = `${tunnelId}.cfargotunnel.com`;
  const response = await requestJson<CloudflareApiEnvelope<DnsRecord[]>>(dnsRecordsUrl(zoneId, hostname), {
    headers: { Authorization: `Bearer ${apiToken}` },
  });

  if (response.statusCode !== 200 || !response.body?.success || !response.body.result) {
    throw new Error(`Unable to read Cloudflare DNS records: ${response.body?.errors?.[0]?.message || response.statusCode}`);
  }

  const existing = response.body.result.find((record) => record.name.toLowerCase() === hostname.toLowerCase());
  if (existing) {
    if (existing.type === 'CNAME' && existing.content.toLowerCase() === desiredContent) {
      return existing.id;
    }
    throw new Error(`Cloudflare DNS record for ${hostname} already exists and is not managed by this tunnel.`);
  }

  const createResponse = await requestJson<CloudflareApiEnvelope<DnsRecord>>(dnsRecordsUrl(zoneId), {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiToken}` },
    body: {
      type: 'CNAME',
      name: hostname,
      content: desiredContent,
      proxied: true,
      ttl: 1,
    },
  });

  if (createResponse.statusCode !== 200 || !createResponse.body?.success || !createResponse.body.result?.id) {
    throw new Error(
      `Unable to create Cloudflare DNS record: ${createResponse.body?.errors?.[0]?.message || createResponse.statusCode}`
    );
  }

  return createResponse.body.result.id;
}

// Cloudflare's tunnel config is one document replaced wholesale by PUT, so
// every writer does GET-modify-PUT. Two interleaved writers (two apps starting
// at once) both read the same snapshot and the later PUT silently drops the
// earlier one's hostname. Serialise the whole cycle through one in-process
// promise chain; the backend is the only writer of this config.
let tunnelConfigLock: Promise<unknown> = Promise.resolve();

function withTunnelConfigLock<T>(task: () => Promise<T>): Promise<T> {
  const run = tunnelConfigLock.then(task, task);
  // A rejected step must not wedge the chain: the next waiter runs regardless.
  tunnelConfigLock = run.catch(() => undefined);
  return run;
}

/**
 * Idempotently ensure the tunnel's ingress rules route `hostname` to
 * `originUrl`. The catch-all rule (a rule with no hostname) is always kept
 * last, as Cloudflare requires.
 */
export async function ensureIngressRoute({
  apiToken,
  accountId,
  zoneId,
  tunnelId,
  hostname,
  originUrl,
  http2Origin,
  noTLSVerify,
  originServerName,
}: EnsureIngressRouteOptions): Promise<{ updated: boolean; dnsRecordId: string }> {
  const updated = await withTunnelConfigLock(async () => {
  const config = await getTunnelConfiguration(apiToken, accountId, tunnelId);
  const ingress = Array.isArray(config.ingress) ? [...config.ingress] : [];

  const existingIndex = ingress.findIndex((rule) => rule.hostname === hostname);
  const expectedOriginRequest: OriginRequestConfig = {};
  if (http2Origin) expectedOriginRequest.http2Origin = true;
  if (noTLSVerify) expectedOriginRequest.noTLSVerify = true;
  if (originServerName) expectedOriginRequest.originServerName = originServerName;
  const hasExpectedOriginRequest = Object.keys(expectedOriginRequest).length > 0;
  const desiredRule: IngressRule = {
    hostname,
    service: originUrl,
    originRequest: hasExpectedOriginRequest ? expectedOriginRequest : undefined,
  };

  let updated = false;
  if (existingIndex >= 0) {
    const existingRule = ingress[existingIndex] as IngressRule & { originRequest?: OriginRequestConfig };
    const existingOriginRequest = existingRule.originRequest ?? {};
    const originRequestMatches =
      Boolean(existingOriginRequest.http2Origin) === Boolean(http2Origin) &&
      Boolean(existingOriginRequest.noTLSVerify) === Boolean(noTLSVerify) &&
      (existingOriginRequest.originServerName ?? '') === (originServerName ?? '');
    if (existingRule.service === originUrl && originRequestMatches) {
      // The ingress route is already correct; still verify the DNS record.
    } else {
      ingress[existingIndex] = { ...existingRule, ...desiredRule };
      updated = true;
    }
  } else {
    const catchAllIndex = ingress.findIndex((rule) => !rule.hostname);
    if (catchAllIndex >= 0) {
      ingress.splice(catchAllIndex, 0, desiredRule);
    } else {
      ingress.push(desiredRule, { service: 'http_status:404' });
    }
    updated = true;
  }

  if (updated) {
    await putTunnelConfiguration(apiToken, accountId, tunnelId, { ...config, ingress });
  }
  return updated;
  });

  const dnsRecordId = await ensureTunnelDnsRecord(apiToken, zoneId, tunnelId, hostname);
  return { updated, dnsRecordId };
}

export interface RemoveIngressRouteOptions {
  apiToken: string;
  accountId: string;
  zoneId: string;
  tunnelId: string;
  hostname: string;
}

/**
 * Remove a hostname's ingress rule and its DNS record — the inverse of
 * ensureIngressRoute.
 *
 * Idempotent, and deliberately forgiving: a hostname that is already absent
 * from either the tunnel config or DNS is a success, not an error. This runs
 * when exposure is turned off or a hostname is renamed, and half-finished
 * cleanup must be safe to re-run rather than wedging on the part that already
 * happened.
 *
 * Only deletes a DNS record that points at THIS tunnel. A record someone
 * repointed elsewhere by hand is left alone — deleting it would be destroying
 * a resource this code no longer owns.
 */
export async function removeIngressRoute({
  apiToken,
  accountId,
  zoneId,
  tunnelId,
  hostname,
}: RemoveIngressRouteOptions): Promise<{ ingressRemoved: boolean; dnsRemoved: boolean }> {
  const ingressRemoved = await withTunnelConfigLock(async () => {
  const config = await getTunnelConfiguration(apiToken, accountId, tunnelId);
  const ingress = Array.isArray(config.ingress) ? [...config.ingress] : [];
  const remaining = ingress.filter((rule) => rule.hostname !== hostname);

  let removed = false;
  if (remaining.length !== ingress.length) {
    // Cloudflare rejects a config whose last rule has a hostname, so keep the
    // catch-all. Removing the only hostname rule would otherwise leave an
    // ingress list that fails validation.
    if (!remaining.some((rule) => !rule.hostname)) {
      remaining.push({ service: 'http_status:404' });
    }
    await putTunnelConfiguration(apiToken, accountId, tunnelId, { ...config, ingress: remaining });
    removed = true;
  }
  return removed;
  });

  let dnsRemoved = false;
  const listResponse = await requestJson<CloudflareApiEnvelope<DnsRecord[]>>(dnsRecordsUrl(zoneId, hostname), {
    headers: { Authorization: `Bearer ${apiToken}` },
  });

  if (listResponse.statusCode === 200 && listResponse.body?.success && listResponse.body.result) {
    const owned = listResponse.body.result.find(
      (record) =>
        record.name.toLowerCase() === hostname.toLowerCase() &&
        record.type === 'CNAME' &&
        record.content.toLowerCase() === `${tunnelId}.cfargotunnel.com`
    );

    if (owned) {
      const deleteResponse = await requestJson<CloudflareApiEnvelope<unknown>>(
        `${dnsRecordsUrl(zoneId)}/${owned.id}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${apiToken}` } }
      );
      if (deleteResponse.statusCode !== 200 && deleteResponse.statusCode !== 404) {
        throw new Error(
          `Unable to delete Cloudflare DNS record for ${hostname}: ${deleteResponse.body?.errors?.[0]?.message || deleteResponse.statusCode}`
        );
      }
      dnsRemoved = true;
    }
  }

  return { ingressRemoved, dnsRemoved };
}
