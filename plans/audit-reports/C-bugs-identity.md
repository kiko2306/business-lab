# C - Bug hunt: identity and per-app integration (read-only audit)

Paths relative to /home/mat/batcave/business-lab/backend/src. All findings verified by reading the code path.
Totals: 0 critical, 11 important, 9 minor.

## Findings ranked

### Important

**I1. Settings capability gate bypass via path case (admin -> exposure:settings)** - high
- routes/settings/index.ts:22-24: `req.path.startsWith('/cloudflare-') || req.path.startsWith('/exposure')` picks exposure:settings vs settings:manage. Sub-routers (cloudflare.ts:45,85; exposure.ts:23,57,106) are matched by Express case-insensitively (no `case sensitive routing` anywhere).
- Scenario: admin with settings:manage but not exposure:settings calls PUT /api/settings/Cloudflare-token or /api/settings/Exposure; startsWith is false, only settings:manage checked, router still serves it. Reads/overwrites Cloudflare token and tunnel/zone IDs.
- Fix: lowercase before comparing, or mount exposure routers behind their own requireCapability('exposure:settings'); or set `case sensitive routing`.

**I2. Restricted admin can escalate to every capability** - high (mechanism), medium (intent)
- routes/users.ts:173-215 (POST /), :257 (PUT roles), :322 (PUT capabilities). webmasterGuard (auth/capabilities.ts:84-98) only blocks the webmaster role. An admin keeping users:manage can POST /users {roles:["admin"]} with an email they control (no grant rows = all-on), or PUT own /capabilities (no self-check, unlike roles at :263), or edit other admins' grants.
- Fix: only webmasters grant `admin` or change capability sets; reject self-edit. Or document users:manage as superuser (Q1).

**I3. Email change in PUT /users/:id/access orphans or mis-targets no-SSO app accounts** - high
- routes/users.ts:376-395: UPDATE users SET email first, then deprovisionNoSsoCredentials(removed, email) with the NEW email. All no-SSO provisioners key on email.
- Scenarios: revoke in same save as email change locks nothing (account under old email stays enabled); later password resets create a second account under the new email; DELETE (userDeletionCleanup.ts:15-18) locks only the current email; the webmaster's email is the admin identity for NocoDB/n8n/Immich/Twenty/MeshCentral bootstraps (getAutheliaAdminUser().email), so changing it breaks provisioner sign-in.
- Fix: deprovision under the old email, re-key or lock old accounts, mark pending_fanout for the new one.

**I4. Any signed-in account (role `user`, zero capabilities) can read service startup logs and status stream** - high
- routes/services.ts:68 POST /stream-ticket has no requireCapability; index.ts:192 + services/serviceLogs.ts:52-67 only check the ticket resolves to some user. Login has no role check (routes/auth.ts:263-326).
- Scenario: SSO-only account mints a ticket and streams docker compose logs of any service; boot logs can print generated credentials.
- Fix: capability check when minting and in startupLogsHandler / WS handler.

**I5. Public subscribe re-subscribes opted-out addresses, no double opt-in** - high
- services/advertSubscribers.ts:28-35 `ON CONFLICT (email) DO UPDATE SET unsubscribed_at = NULL`, from unauthenticated routes/subscribers.ts:26-29. addSubscriber's comment says only the person can re-subscribe, but anyone can POST their address.
- Scenario: opted-out person mailed again; third parties list-bomb addresses; RGPD exposure.
- Fix: confirmation email token before activation; never clear unsubscribed_at from the public path without it.

**I6. Mass-mail publish unguarded: no lock, no audit, request held open** - high
- services/socialPublish.ts:60-100: sequential sendMail, one new SMTP transport per message (utils/mailSend.ts:22-46, no timeouts, nodemailer defaults 2 min/10 min), recordSend after the loop. routes/social.ts:76-90 no lock, no writeAuditLog.
- Scenario: large list outlasts nginx timeout, owner clicks again, list mailed twice; hung SMTP pins request.
- Fix: per-draft `sending` status, background run, pooled transport with timeouts, audit row.

**I7. Samba users.conf renders passwords raw; plaintext at rest** - medium
- services/sambaConfig.ts:136 writes `${entry.password}` into a colon/line-delimited file; passwordSchema allows any char. ':' truncates into homedir (password differs silently); '\n' lets an invitee (public accept, routes/auth.ts:179-224) inject an account line.
- fs.writeFile at :275-285 uses default mode (0644): the just-provisioned real password and legacy SAMBA_PASSWORD sit in plaintext until next regenerate. Same 0644 plaintext secrets: webdavConfig.ts:86, vikunjaConfig.ts:118.
- Fix: reject ':' and CR/LF for the Samba path, mode 0600, re-render with `*` after recreate.

**I8. Samba disable vs grant username derivation inconsistent** - medium
- services/sambaUserProvisioning.ts:89 uses sambaUsernameFor(user.username); grant uses resolveGrantedSambaUsernames (sambaConfig.ts:198-210) which renames collisions to <name>-<id>. Dashboard usernames are case-sensitive, so Bob/bob/a.b/a-b collide.
- Scenario: revoking `Bob` runs smbpasswd -d bob, locking the other user; Bob's own account stays enabled. Deleting id 5 re-resolves names and orphans `bob-9`.
- Fix: persist the derived name or use the same resolver; unique lower(username) (Q4).

**I9. Fan-out runs synchronously in login / invite-accept / password reset** - medium
- routes/auth.ts:207-212, :290-298; routes/users.ts reset. Provisioners can take 30-120 s each (Samba recreate 60 s + smbpasswd 30 s, DB scripts 60 s, NocoDB polling 40x3 s). Login delayed or timed out by a broken app. clearPendingNoSsoFanout also fires after a failed attempt (userAppAccess.ts comment "never retried more than once"), so failure is permanent until next reset (Q3).
- Fix: respond first, fan out in background, keep pending_fanout on failure.

**I10. SSO-backed apps keep accounts after delete/revoke** - medium
- services/paperlessUsers.ts:30-50 only get_or_creates; nothing deactivates users missing from Authelia; former admin stays superuser. No Nextcloud/Immich/Mealie/Vikunja/Navidrome cleanup (grep for user:disable/user:delete/->delete() empty).
- Scenario: Nextcloud app passwords / Paperless API tokens keep working on direct app URL; re-creating the username inherits old account (and Paperless superuser).
- Fix: per-app deactivate on delete/revoke; reset superuser on admin change.

**I11. Authelia file read-modify-write races** - medium
- autheliaAccessControl.ts:260-273 and autheliaOidcClients.ts:226-238 read configuration.yml, then await rejectsAutheliaConfig (docker run, up to 120 s), then write the stale-derived text, clobbering the other generator. autheliaSync.ts:125 / autheliaUsers.ts:138 are unlocked non-atomic writeFileSync (Authelia watches the file; may read truncated) and concurrent syncs can land an older DB snapshot last.
- Fix: one async mutex around all Authelia generators; temp file + rename.

### Minor

- **M1** (medium) "Authelia admin" is order-dependent: autheliaUsers.ts:72-78 takes first admins entry; autheliaSync.ts:66-75 has no ORDER BY. With two webmasters the identity used by Jellyfin/HA/Navidrome/NocoDB/n8n bootstraps and provisioners (jellyfinUserProvisioning.ts:44, homeAssistantUserProvisioning.ts:44) can flip -> admin-sign-in-failed. Add ORDER BY u.id, store identity explicitly.
- **M2** (medium) HA provisioning not idempotent after partial failure: homeAssistantUserProvisioning.ts:108-128 create then attach credentials; retry's find by username (:83-84) misses the credential-less user and creates another each time. findHaUser's email param unused.
- **M3** (medium) ntfyAuthBootstrap.ts:68 `user add --ignore-exists ... || true` with new password: if an earlier run created the user but saved nothing, next run writes a new password ntfy never got; phone gets 401 while log says created.
- **M4** (medium) PUT /users/:id/access skips webmasterGuard (capabilities.ts:80-82): admin can change a webmaster's email; if Authelia self-service password reset is enabled the reset mail goes to the attacker.
- **M5** (high) Non-atomic user creation: routes/users.ts:200-215 and routes/auth.ts:229-240 insert then setUserRoles separately; failure leaves role-less account (for /setup: nobody is webmaster). /setup check-then-insert race (setupMode.ts:19-31) allows two webmasters.
- **M6** (high) routes/auth.ts:285 logs submitted username on failed login into audit_logs.metadata (visible/exported); passwords typed into the username field leak.
- **M7** (medium) /auth/totp/disable (routes/auth.ts:608-646) only per-IP limiter, no per-account limit, no step claim; stolen access token + rotating IPs can brute-force the code.
- **M8** (high) /auth/logout requires a valid access token (routes/auth.ts:402); after 1 h the refresh token cannot be revoked (valid 7 d).
- **M9** (high) Hardening: open redirect in routes/subscribers.ts:31; bcrypt 72-byte truncation vs 128-char passwords; recovery codes 40-bit unsalted SHA-256 (utils/totp.ts:71,90), refresh tokens stored raw; userIdParam no max (int4 overflow -> 500); mailTest.ts IMAP LOGIN quoting and mailSend.ts fromName unescaped; autheliaUsers.ts:129 overwrites an existing user when admin renamed to a taken name; Guacamole/Mealie default creds live until first successful poll; deprovision runs before the row delete (users.ts:566-572) so a failed DELETE leaves apps locked.

## Checked, no bug found
SQL parameterised everywhere in scope; composeRun base64 pattern with secrets via -e env; every fetch has a timeout; login timing oracle closed; JWT purpose claim; refresh rotation with reuse detection; invitation token hashed and single-use; email normalised with lower(email) unique index; webmasterGuard on roles/password/delete; MFA per-user limiter; isLocalRequest uses socket address.

## Questions for owner
- Q1. Is users:manage meant to be effectively superuser? If not, should non-webmasters create admins or edit grants (I2)? Recommended: webmaster only.
- Q2. Should delete/revoke also disable accounts inside SSO-backed apps (Nextcloud, Paperless, Immich, Mealie, Vikunja, Navidrome) (I10)? Is keeping them intentional?
- Q3. clearPendingNoSsoFanout clears the marker even on failure ("never retried more than once"): intended, or keep it so next login retries?
- Q4. Should usernames be case-insensitively unique (lower(username) index)? Does Authelia treat Bob and bob as one login?
- Q5. Does DocuSeal re-grant after revoke set the new password? docusealDb.ts says reviving an archived user ignores the submitted password; noSsoCredentialFanout.ts header says re-grant works.
- Q6. Is Authelia self-service password reset enabled (M4), and is /auth/setup meant to be open to anyone on first run (no setup token)?
- Q7. Should the public subscribe form need confirmation (I5)? What legal basis covers mail to third-party-typed addresses?
- Q8. Which webmaster is "the Authelia admin" for bootstraps when several exist (M1)?
