/**
 * Periodic exposure drift reconciliation.
 *
 * `POST /api/services/:name/exposure/verify` re-asserts one service's public
 * hostname against the live NPM + Cloudflare state, on demand. Nothing did
 * that on its own — so an NPM proxy host hand-edited to the wrong upstream, a
 * Cloudflare ingress rule deleted in their dashboard, or a rotated token that
 * broke provisioning after the fact, would sit undetected until someone
 * happened to click Re-verify.
 *
 * This runs the same idempotent path (`provisionServiceIfEnabled`) across
 * every exposed service on a slow cadence. A pass that reconciles cleanly is
 * silent bar a log line and a heartbeat setting; a pass that can't bring a
 * service's exposure back to `provisioned` writes an `exposure_reconcile`
 * failure to the audit log, and the service card already shows the
 * `last_error` that `provisionServiceIfEnabled` recorded on the row.
 *
 * Deliberately not gated by a settings toggle: re-asserting an exposure is
 * safe and always wanted where exposure is used at all, and it no-ops when no
 * service is exposed or global exposure config is missing.
 */

import { writeAuditLog } from '../utils/audit';
import { SERVICES } from '../config/services';
import { getExposureConfig } from '../utils/exposureSettings';
import { ensureAutoExposure, getServiceExposureRow, provisionServiceIfEnabled } from './exposure';
import { regenerateHomepageServices } from './homepageConfig';
import { getServiceStatus } from './status';
import { syncAutheliaAccessControlSafe } from './autheliaAccessControl';
import { syncAutheliaOidcClientsSafe } from './autheliaOidcClients';
import { ensureEdgeWafRule } from './cloudflareWaf';
import { ensureCriticalServiceMonitors } from './uptimeKumaCriticalMonitors';
import logger from '../utils/logger';
import { setSetting } from '../utils/settingsStore';

// Exposure drifts only when NPM/Cloudflare is hand-edited or a token rotates,
// so a gentle cadence is plenty; each pass is one Cloudflare + one NPM
// round-trip per exposed service.
const RECONCILE_INTERVAL_MS = 6 * 60 * 60 * 1000;
// Skip the first pass at boot: NPM, Cloudflare and the apps are still settling
// on a cold start, and each app's own start already provisions its exposure.
// The first reconcile should be a genuine drift check, not startup noise.
const INITIAL_DELAY_MS = 10 * 60 * 1000;
// A trickle between services rather than a burst of API calls.
const BETWEEN_SERVICES_MS = 2_000;

/** Heartbeat: when a reconcile pass last completed. */
export const EXPOSURE_RECONCILE_LAST_RUN_KEY = 'exposure_reconcile_last_run_at';

export interface ExposureReconcileSummary {
  checked: number;
  reconciled: number;
  failed: { service: string; error: string }[];
  // Hostname provisioned fine, but no app behind it: visitors get the
  // "isn't running" page (§525). Reported apart so a pass with stopped apps
  // doesn't read as "all healthy" (§526).
  notRunning: { service: string; state: string }[];
  // Secondary hostnames (`<service>:<suffix>`) of the reconciled primaries.
  // They have their own NPM host and tunnel route, so a pass that only named
  // the primaries said nothing about them (audit Q36).
  secondaryHostnames: { service: string; hostname: string }[];
}

/**
 * Re-assert every enabled primary exposure against NPM + Cloudflare. Returns
 * a summary, or null when there is nothing to do (empty registry, or no
 * global exposure config). Never throws.
 */
export async function reconcileExposureDrift(): Promise<ExposureReconcileSummary | null> {
  // An unpopulated registry would look like "every service was un-exposed";
  // refuse rather than churn the whole estate.
  if (!Object.keys(SERVICES).length) {
    logger.error('Skipping exposure reconciliation: the service registry is empty');
    return null;
  }
  if (!(await getExposureConfig())) {
    logger.info('Skipping exposure reconciliation: global exposure settings are not configured');
    return null;
  }

  // Auto-exposure (§331): the source of truth is the registry + getExposability,
  // not a per-app toggle. Sweep every primary service — ensureAutoExposure
  // creates/enables the row for anything exposable (and tears down anything that
  // stopped being), then provisionServiceIfEnabled asserts it against NPM +
  // Cloudflare. Secondary keys (`<service>:<suffix>`) ride along inside
  // provisionServiceIfEnabled; orphaned names are reconcileRemovedServices' job.
  const services = Object.keys(SERVICES).filter((name) => !name.includes(':'));

  const summary: ExposureReconcileSummary = { checked: 0, reconciled: 0, failed: [], notRunning: [], secondaryHostnames: [] };
  const secondaryKeys = Object.keys(SERVICES).filter((name) => name.includes(':'));

  for (const name of services) {
    try {
      await ensureAutoExposure(name, null);
      const result = await provisionServiceIfEnabled(name, null);
      // Not exposable (samba, tailscale, nginx-proxy-manager, …) — nothing to
      // check, don't count it or the summary reads "40 checked, 6 failed".
      if (!result.attempted) {
        continue;
      }
      summary.checked += 1;
      const row = await getServiceExposureRow(name);
      if (result.success && row?.status !== 'failed') {
        summary.reconciled += 1;
        const { state } = await getServiceStatus(name);
        if (state !== 'running') summary.notRunning.push({ service: name, state });
        for (const key of secondaryKeys.filter((k) => k.startsWith(`${name}:`))) {
          const secondary = await getServiceExposureRow(key);
          if (secondary?.hostname) summary.secondaryHostnames.push({ service: key, hostname: secondary.hostname });
        }
      } else {
        summary.failed.push({ service: name, error: row?.last_error ?? result.warning ?? 'unknown error' });
      }
    } catch (error) {
      summary.checked += 1;
      summary.failed.push({ service: name, error: (error as Error).message });
    }
    await new Promise((resolve) => setTimeout(resolve, BETWEEN_SERVICES_MS));
  }

  // Re-assert the Authelia access-control rules + OIDC clients against the
  // current enabled-exposure set every pass — this is the backstop that heals
  // drift (a hand-edited configuration.yml, or an app auto-exposed on a start
  // that didn't itself run the sync). Idempotent; restarts Authelia only if
  // the rendered block actually moved.
  await syncAutheliaAccessControlSafe('exposure_reconcile', null);
  await syncAutheliaOidcClientsSafe('exposure_reconcile', null);

  // The edge probe-block rule (§915), healed the same way if it is deleted or
  // switched off in the Cloudflare dashboard. Never throws; a missing token
  // scope lands on the deployment checklist.
  await ensureEdgeWafRule();

  // Re-provisioning can flip a hostname from failed to provisioned, which is
  // the point its Home Page tile becomes linkable.
  await regenerateHomepageServices().catch(() => {});

  // Uptime Kuma's monitors are otherwise reconciled only when the dashboard
  // starts Kuma, so a changed probe URL (§690) would never reach a Kuma that
  // has been up for days — and criticalServiceHealth reads its metrics by URL.
  // Never throws; skipped when Kuma is down so it doesn't warn every pass.
  if ((await getServiceStatus('uptime-kuma')).state === 'running') {
    await ensureCriticalServiceMonitors('uptime-kuma');
  }

  await setSetting(EXPOSURE_RECONCILE_LAST_RUN_KEY, new Date().toISOString()).catch(() => {});

  if (summary.failed.length) {
    logger.warn('Exposure reconciliation: some exposures are unhealthy', { ...summary });
    await writeAuditLog({
      userId: null,
      action: 'exposure_reconcile',
      resource: 'exposure',
      result: 'failure',
      metadata: { ...summary },
    });
  } else if (summary.notRunning.length) {
    logger.info('Exposure reconciliation: hostnames provisioned, but some apps behind them are not running', {
      checked: summary.checked,
      reconciled: summary.reconciled,
      notRunning: summary.notRunning,
    });
  } else {
    logger.info('Exposure reconciliation: all exposed services healthy', {
      checked: summary.checked,
      reconciled: summary.reconciled,
    });
  }
  return summary;
}

export function startExposureReconciler(): void {
  setTimeout(() => {
    void reconcileExposureDrift().catch((error: Error) =>
      logger.error('Initial exposure reconciliation failed', { error: error.message })
    );
  }, INITIAL_DELAY_MS);

  setInterval(() => {
    reconcileExposureDrift().catch((error: Error) =>
      logger.error('Exposure reconciliation failed', { error: error.message })
    );
  }, RECONCILE_INTERVAL_MS);
}
