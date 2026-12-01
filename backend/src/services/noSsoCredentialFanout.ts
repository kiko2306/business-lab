/**
 * Credential fan-out for apps that can't sit behind Authelia at all (§480):
 * when a dashboard user has access to one of these apps, their real
 * username/email/password gets pushed into that app's own account instead
 * of a per-app generated secret — the user's explicit choice, having been
 * told the tradeoff (that credential then also lives, hashed, in that app's
 * own database too).
 *
 * Keyed by service name in PROVISIONERS below; an app only becomes
 * grantable in Users & Roles (see `getGrantableAppOptions` in
 * userAppAccess.ts) once it has an entry here. `skipAutheliaProtection`
 * alone isn't enough — Jellyfin is the one no-SSO app left with no
 * provisioner (`lanOnly`, so lower priority) — its own README item.
 *
 * NocoDB's own org-user Meta API turned out to be plain OSS (confirmed
 * against upstream's `org-users.controller.ts`/`users.service.ts`, no
 * Business/Enterprise gate on this path) — `provisionNocodbUser` invites
 * through it, then sets the real password via the same reset-token flow a
 * human clicking the (never-sent, no SMTP configured) invite email would.
 *
 * ITFlow has no such API at all — `provisionItflowUser` signs in as the
 * ITFlow admin and drives its own `admin/users.php` add/edit forms,
 * because the one function that can correctly wrap its site-wide
 * credential-encryption key for a new/changed user (`encryptUserSpecificKey()`)
 * only works from a live logged-in session, the same session-only gap
 * `itflowAdminBootstrap.ts` already found on the admin's own password sync.
 *
 * DocuSeal also covers a later password change, not just first grant (§482):
 * `provisionDocusealTeamMember` falls back to setting the password directly
 * via `rails runner` in DocuSeal's own container when `createTeamUser` 422s
 * on a duplicate active email, since DocuSeal's own `UsersController#update`
 * has no way to do this over HTTP at all.
 *
 * Deliberately NOT wired into the recovery-mode / `recoverAdmin.ts` break-
 * glass paths (§482) — those exist specifically to work when the system is
 * already in a degraded, locked-out state, and adding an HTTP round-trip to
 * a third-party app's login form is exactly the kind of extra failure
 * surface that shouldn't sit on that path.
 *
 * `deprovisionNoSsoCredentials` (§493) is the other direction: when an
 * admin *revokes* one of these apps from Users & Roles, the account in
 * that app is disabled/locked, not deleted — each app's own best
 * equivalent (DocuSeal's own archive, ITFlow's real Disable action, a
 * scrambled unknown password for NocoDB, which has no disable flag at
 * all). Re-granting access re-provisions it (the create/update path
 * already un-archives DocuSeal and re-sets NocoDB/ITFlow's password), so
 * there's no separate "re-enable" entry point needed here.
 *
 * Kimai (§497) is the one app here with no HTTP call at all —
 * `kimaiUserProvisioning.ts` writes `kimai2_users` directly through a cold
 * PHP script (`kimaiDb.ts`), because Kimai's REST API can create a user but
 * can never change an existing one's password over HTTP, and the only web
 * form that can needs a live signed-in session for one field. See that
 * module's doc comment for the full reasoning.
 *
 * Home Assistant (§499) has no REST user-management API at all — the same
 * `config/auth/*` WebSocket commands its own frontend Users page drives,
 * spoken from `homeAssistantClient.ts` over the `ws` package (same
 * approach as `uptimeKumaAdminBootstrap.ts`), authenticated with a fresh
 * access token from HA's own username/password OAuth2 flow rather than a
 * stored one. See `homeAssistantUserProvisioning.ts`'s doc comment.
 *
 * Jellyfin is the odd one out: `lanOnly`, so it never has a
 * `service_exposure` row at all — `getGrantableAppOptions` (userAppAccess.ts)
 * was widened to list a no-SSO provisioner app even with no exposure row,
 * specifically so this one can be granted. Otherwise the simplest of the
 * bunch: `jellyfinUserProvisioning.ts` drives Jellyfin's own full REST API
 * directly, no DB script or scraped session required.
 *
 * Samba (also `lanOnly`, same exposure carve-out as Jellyfin above) is the
 * one with no HTTP surface at all: `sambaUserProvisioning.ts` instead
 * rewrites dockur/samba's own `users.conf` (sambaConfig.ts) and recreates
 * the container so the change applies immediately, then flips the account's
 * enabled flag through a throwaway-container `smbpasswd -e`/`-d`
 * (sambaExec.ts) — `users.conf` alone has no way to touch that flag, so
 * revoke and re-grant both need it. Every granted user shares the one
 * legacy account's UID/GID and lands in the same shared folder — this
 * grants a login, not a private folder per person.
 */

import logger from '../utils/logger';
import { disableDocusealTeamMember, provisionDocusealTeamMember } from './docusealTeamProvisioning';
import { disableHomeAssistantUser, provisionHomeAssistantUser } from './homeAssistantUserProvisioning';
import { disableItflowUser, provisionItflowUser } from './itflowUserProvisioning';
import { disableJellyfinUser, provisionJellyfinUser } from './jellyfinUserProvisioning';
import { disableKimaiUser, provisionKimaiUser } from './kimaiUserProvisioning';
import { disableNocodbUser, provisionNocodbUser } from './nocodbUserProvisioning';
import { disableSambaUser, provisionSambaUser } from './sambaUserProvisioning';

export interface NoSsoCredentialInput {
  email: string;
  password: string;
  displayName?: string;
}

type Provisioner = (input: NoSsoCredentialInput) => Promise<string>;
type Deprovisioner = (email: string) => Promise<string>;

const PROVISIONERS: Record<string, Provisioner> = {
  docuseal: provisionDocusealTeamMember,
  nocodb: provisionNocodbUser,
  itflow: provisionItflowUser,
  kimai: provisionKimaiUser,
  'home-assistant': provisionHomeAssistantUser,
  jellyfin: provisionJellyfinUser,
  samba: provisionSambaUser,
};

const DEPROVISIONERS: Record<string, Deprovisioner> = {
  docuseal: disableDocusealTeamMember,
  nocodb: disableNocodbUser,
  itflow: disableItflowUser,
  kimai: disableKimaiUser,
  'home-assistant': disableHomeAssistantUser,
  jellyfin: disableJellyfinUser,
  samba: disableSambaUser,
};

/** Apps that can accept a fanned-out credential today. */
export function getNoSsoCredentialAppNames(): string[] {
  return Object.keys(PROVISIONERS);
}

/**
 * Push `input`'s credentials into every one of `grantedApps` that has a
 * provisioner (apps with none are silently skipped — `grantedApps` may also
 * hold Authelia-gated app names, which never match here). Never throws: one
 * app failing doesn't stop the others. Returns the names of apps whose
 * provisioner threw, so callers keep their pending marker for a retry.
 */
export async function fanOutNoSsoCredentials(grantedApps: string[], input: NoSsoCredentialInput): Promise<string[]> {
  const failed: string[] = [];
  for (const serviceName of grantedApps) {
    const provision = PROVISIONERS[serviceName];
    if (!provision) continue;
    try {
      const outcome = await provision(input);
      if (outcome === 'already-exists') {
        logger.warn(
          `No-SSO credential fan-out (${serviceName}) for ${input.email}: an account already exists there and the password update itself failed — it may now be out of sync.`
        );
      } else {
        logger.info(`No-SSO credential fan-out (${serviceName}) for ${input.email}: ${outcome}`);
      }
    } catch (error) {
      failed.push(serviceName);
      logger.error(`No-SSO credential fan-out (${serviceName}) failed for ${input.email}`, {
        error: (error as Error).message,
      });
    }
  }
  return failed;
}

/**
 * Lock `email`'s account in every one of `removedApps` that has a
 * deprovisioner. Same shape as `fanOutNoSsoCredentials` — never throws,
 * one app failing doesn't stop the others, apps with no deprovisioner
 * (or that were never actually granted) are silently skipped.
 */
export async function deprovisionNoSsoCredentials(removedApps: string[], email: string): Promise<void> {
  for (const serviceName of removedApps) {
    const deprovision = DEPROVISIONERS[serviceName];
    if (!deprovision) continue;
    try {
      const outcome = await deprovision(email);
      logger.info(`No-SSO credential deprovision (${serviceName}) for ${email}: ${outcome}`);
    } catch (error) {
      logger.error(`No-SSO credential deprovision (${serviceName}) failed for ${email}`, {
        error: (error as Error).message,
      });
    }
  }
}
