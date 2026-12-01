import './loadEnv';
import { installProcessHandlers } from './utils/processHandlers';

import { createApp } from './app';
import { ensureSchema } from './startup';
import { initWebSocket } from './services/realtime';
import { startBackupScheduler } from './services/backupScheduler';
import { startKopiaRcloneKeepalive } from './services/kopiaClient';
import { reconcileRemovedServices } from './services/exposure';
import { syncAutheliaAccessControlSafe } from './services/autheliaAccessControl';
import { syncAutheliaOidcClientsSafe } from './services/autheliaOidcClients';
import { reconcileRemovedAppProjects } from './services/removedAppCleanup';
import { startExposureReconciler } from './services/exposureReconciler';
import { startDocusealSignedCopySweeper } from './services/docusealSignedCopy';
import { startCriticalServiceHealthMonitor } from './services/criticalServiceHealth';
import { regenerateHomepageServices } from './services/homepageConfig';
import { ensureCoreSidecars, startSelfUpdateCheckSweeper } from './services/selfUpdate';
import { startAuditLogPurgeSweeper } from './utils/audit';
import { startHostLanIpRefresh } from './services/networkScan';

// The app itself (middleware, routes, error handler) is built in app.ts so the
// OpenAPI generator can build it without booting anything.
const app = createApp();
const PORT = process.env.PORT || 3000;

/**
 * Everything that is not the schema: Docker-touching boot work, the reconcilers
 * and the sweepers. Runs *after* `listen`, deliberately — an exposure reconcile
 * talks to Cloudflare and `ensureCoreSidecars` runs compose, so holding
 * readiness on them would trade a startup race for a minutes-long dark window.
 */
function startBackgroundWork(): void {
  // Also on boot, not just after an update: a host that already pulled the commit
  // adding a core sidecar (and only ever ran the Update page) has none yet.
  ensureCoreSidecars().catch((err: Error) => {
    console.error('Unable to ensure core sidecars:', err.message);
  });
  startBackupScheduler();
  startKopiaRcloneKeepalive();
  // An app dropped from the registry keeps its NPM proxy host and Cloudflare
  // hostname otherwise, with no page left in the dashboard to switch them off.
  reconcileRemovedServices().catch((err: Error) => {
    console.error('Unable to reconcile exposure for removed services:', err.message);
  });
  // Auto-exposure (§331) can create a service_exposure row on a start that
  // didn't itself regenerate Authelia's rules (or the rules were hand-edited).
  // Re-assert them once on boot so every enabled hostname has its access_control
  // rule + OIDC client before the first request — idempotent, restarts Authelia
  // only if the block moved.
  syncAutheliaAccessControlSafe('boot', null).catch(() => {});
  syncAutheliaOidcClientsSafe('boot', null).catch(() => {});
  // Exposure is only half of it: a removed app's containers keep running as an
  // unmanaged Compose project and its gitignored apps/<name>/data + .env stay on
  // disk. Tear both down once on boot.
  reconcileRemovedAppProjects().catch((err: Error) => {
    console.error('Unable to clean up removed app projects:', err.message);
  });
  // Then, on a slow cadence, re-assert every still-exposed service against the
  // live NPM/Cloudflare state so hand-edits or a rotated token that broke
  // provisioning get caught and fixed instead of sitting silently broken.
  startExposureReconciler();
  // DocuSeal signed PDFs → shared signed/ folder, hourly while running (§872).
  startDocusealSignedCopySweeper();
  // Tailscale/NetBird: auto-restart after repeated external-reachability
  // failures — the fast-cadence counterpart to the exposure reconciler above,
  // independent of Uptime Kuma's own monitors so the recovery path doesn't go
  // dark if Uptime Kuma itself is down (§443).
  startCriticalServiceHealthMonitor();
  // The Home Page's services.yaml is otherwise only rewritten on a start/stop or
  // an exposure toggle — so a backend restart after app state changed (or a
  // fresh deploy) would leave it stale. Reconcile it once on boot. Best-effort
  // inside the helper (§114).
  regenerateHomepageServices();
  startSelfUpdateCheckSweeper();
  startAuditLogPurgeSweeper();
  startHostLanIpRefresh();
}

// Once, at startup: a rejected background promise is logged, not fatal.
installProcessHandlers();

// The schema first, then the port. These used to be a dozen unawaited
// `ensure*().catch(log)` calls with `app.listen` on the next line, so a request
// arriving in the first moments of a boot — or of the boot after an upgrade that
// adds a table — could hit a table that wasn't there yet (plan.md §884 item 3).
// `ensureSchema` never rejects: a broken migration logs which one it was and the
// API still comes up, because an operator needs the Update panel reachable to
// fix it.
void ensureSchema().then(() => {
  const server = app.listen(PORT, () => {
    console.log(`Homelab backend listening on port ${PORT}`);
  });
  initWebSocket(server);
  startBackgroundWork();
});
