/**
 * User management API (`users:manage` — gated at the mount in index.ts).
 * Create, reset password, delete, assign named roles, set an admin's
 * per-feature grants, and set an account's email + SSO app-access list
 * (plan.md §149, §151, §152).
 */

import { Router, Request, Response } from 'express';
import { query, uniqueViolation } from '../utils/database';
import { normaliseEmail } from '../utils/email';
import { hashPassword } from '../utils/password';
import { schemas, validateBody, validateParams } from '../middleware/validation';
import { writeAuditLog } from '../utils/audit';
import { Capability, effectiveCapabilities, Role, webmasterOnlyReason } from '../auth/capabilities';
import {
  getCapabilitiesForUsers,
  getRolesForUsers,
  getUserRoles,
  setUserCapabilities,
  setUserRoles,
  webmasterCount,
} from '../services/userRoles';
import {
  clearPendingNoSsoFanout,
  getAppAccessForUsers,
  getPendingFanoutForUsers,
  getGrantableAppOptionNames,
  getGrantableAppOptions,
  getUserAppAccess,
  setUserAppAccess,
} from '../services/userAppAccess';
import { syncAutheliaUsersSafe } from '../services/autheliaSync';
import { deprovisionNoSsoCredentials, fanOutNoSsoCredentials } from '../services/noSsoCredentialFanout';
import { deprovisionNoSsoAppsForUser } from '../services/userDeletionCleanup';
import { createInvitation } from '../services/userInvitations';
import { sendMail, mailIsConfigured } from '../utils/mailSend';
import { getDashboardBaseUrl } from '../utils/generalSettings';

const router = Router();

interface UserRow {
  id: number;
  username: string;
  email: string | null;
  created_at: string;
  active?: boolean;
}

const SET_PASSWORD_PATH = '/set-password';

/** The plain-text invite email body. */
function inviteEmailBody(username: string, link: string): string {
  return [
    `Hi ${username},`,
    '',
    'An account has been created for you on Business Lab. Set your password to activate it:',
    '',
    link,
    '',
    'This link is valid for 72 hours. If it expires, ask whoever invited you to resend it.',
  ].join('\n');
}

/**
 * Mint an invitation for a freshly-created (or re-invited) account and email
 * the set-password link. Best-effort: returns a warning string instead of
 * throwing when the send fails, so the account still exists to be re-invited.
 */
async function sendInvitation(
  userId: number,
  username: string,
  email: string,
  baseUrl: string
): Promise<string | null> {
  const token = await createInvitation(userId);
  const link = `${baseUrl}${SET_PASSWORD_PATH}?token=${token}`;
  try {
    await sendMail({ to: email, subject: 'Set your Business Lab password', text: inviteEmailBody(username, link) });
    return null;
  } catch (error) {
    console.error('Invite email failed:', (error as Error).message);
    return 'The account was created but the invite email could not be sent — use “Resend invite”.';
  }
}

/**
 * The 403 message when this caller may not administer this target, or null.
 *
 * Roles are read fresh from the database on both sides, same reasoning as
 * `requireCapability`: a demotion has to bite at once, not when the caller's
 * access token runs out. `targetId` is null when there is no target yet (the
 * create route), where only `nextRoles` can be out of bounds.
 */
async function webmasterGuard(
  req: Request,
  targetId: number | null,
  nextRoles?: Role[]
): Promise<string | null> {
  const callerId = req.user?.id;
  if (!callerId) {
    return 'Not authenticated.';
  }
  const [callerRoles, targetRoles] = await Promise.all([
    getUserRoles(callerId),
    targetId === null ? Promise.resolve<string[]>([]) : getUserRoles(targetId),
  ]);
  return webmasterOnlyReason(callerRoles, targetRoles, nextRoles);
}

/** Reject any submitted app name that isn't currently grantable. */
async function rejectUnknownAppAccess(appAccess: string[]): Promise<string | null> {
  if (appAccess.length === 0) {
    return null;
  }
  const allowed = await getGrantableAppOptionNames();
  const unknown = appAccess.filter((name) => !allowed.has(name));
  return unknown.length ? `Not a grantable app: ${unknown.join(', ')}.` : null;
}

// ---------------------------------------------------------------------------
// GET /api/users/app-access-options — the apps an account can be granted
// access to: Authelia-protected apps plus the no-SSO apps that have a
// credential-fanout provisioner (plan.md §151, §480).
// ---------------------------------------------------------------------------
router.get('/app-access-options', async (_req: Request, res: Response) => {
  try {
    return res.json({ items: await getGrantableAppOptions() });
  } catch (error) {
    console.error('App access options error:', (error as Error).message);
    return res.status(500).json({ error: 'Unable to load the app list.' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/users — list accounts with their roles
// ---------------------------------------------------------------------------
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await query<UserRow>(
      'SELECT id, username, email, created_at, (password_hash IS NOT NULL) AS active FROM users ORDER BY id ASC'
    );
    const ids = result.rows.map((row) => row.id);
    const [roles, grants, appAccess, pendingApps] = await Promise.all([
      getRolesForUsers(ids),
      getCapabilitiesForUsers(ids),
      getAppAccessForUsers(ids),
      getPendingFanoutForUsers(ids),
    ]);
    const items = result.rows.map((row) => ({
      ...row,
      // false while the invite is still outstanding (plan.md §158).
      active: Boolean(row.active),
      roles: roles[row.id] ?? [],
      // The effective set the account actually holds — an admin's grants (or
      // all-on when it has none), everything for a webmaster, nothing for a
      // user. The Roles/Features editor pre-ticks from this.
      capabilities: effectiveCapabilities(roles[row.id] ?? [], grants[row.id] ?? []),
      appAccess: appAccess[row.id] ?? [],
      pendingApps: pendingApps[row.id] ?? [],
    }));
    return res.json({ items });
  } catch (error) {
    console.error('List users error:', (error as Error).message);
    return res.status(500).json({ error: 'Unable to load users.' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/users — create an account and email it a set-password invite
// (plan.md §158). No password is set here; the account is inactive until the
// invitee follows the link.
// ---------------------------------------------------------------------------
router.post('/', validateBody(schemas.userCreate), async (req: Request, res: Response) => {
  const { username } = req.body;
  const email = normaliseEmail(req.body.email as string);
  const roles = req.body.roles as Role[];
  const capabilities = (req.body.capabilities ?? []) as Capability[];
  const appAccess = (req.body.appAccess ?? []) as string[];

  try {
    if (!(await mailIsConfigured())) {
      return res
        .status(400)
        .json({ error: 'Configure the shared mailbox in Settings before inviting users.' });
    }
    const baseUrl = await getDashboardBaseUrl();
    if (!baseUrl) {
      return res
        .status(400)
        .json({ error: 'Set the Dashboard URL in Settings so the invite link can be built.' });
    }

    const badApp = await rejectUnknownAppAccess(appAccess);
    if (badApp) {
      return res.status(400).json({ error: badApp });
    }

    // Otherwise an admin invites a webmaster account to an address it controls.
    const forbidden = await webmasterGuard(req, null, roles);
    if (forbidden) {
      return res.status(403).json({ error: forbidden });
    }

    const result = await query<UserRow>(
      `INSERT INTO users (username, email, is_setup_complete)
       VALUES ($1, $2, TRUE)
       RETURNING id, username, email, created_at`,
      [username.trim(), email]
    );
    const user = result.rows[0];
    await setUserRoles(user.id, roles);
    // Seed feature grants only for an admin that asked for a specific set;
    // an admin with no rows is all-on (§152), and grants are meaningless for
    // a webmaster or a user.
    if (roles.includes('admin') && capabilities.length) {
      await setUserCapabilities(user.id, capabilities);
    }
    if (appAccess.length) {
      await setUserAppAccess(user.id, appAccess);
    }
    const effective = effectiveCapabilities(roles, roles.includes('admin') ? capabilities : []);

    await writeAuditLog({
      userId: req.user?.id ?? null,
      action: 'user_create',
      resource: `${user.username} [${roles.join(', ')}]`,
      result: 'success',
    });

    // No Authelia sync yet — an account with no password hash is skipped by
    // the sync (§157); it lands there when the invite is accepted.
    const warning = await sendInvitation(user.id, user.username, email, baseUrl);

    return res.status(201).json({
      user: { ...user, active: false, roles, capabilities: effective, appAccess },
      invitePending: true,
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    // Which column it was, not just "something was already taken": email is now
    // unique too (§879 item 3), and this used to blame the username for both.
    const clash = uniqueViolation(error);
    if (clash === 'username') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    if (clash === 'email') {
      return res.status(409).json({ error: 'Another account already uses that email address.' });
    }
    console.error('Create user error:', (error as Error).message);
    return res.status(500).json({ error: 'Unable to create user.' });
  }
});

// ---------------------------------------------------------------------------
// PUT /api/users/:id/roles — replace an account's roles
// ---------------------------------------------------------------------------
router.put(
  '/:id/roles',
  validateParams(schemas.userIdParam),
  validateBody(schemas.userRolesUpdate),
  async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const roles = req.body.roles as Role[];

    if (req.user?.id === id) {
      return res.status(403).json({ error: 'You cannot change your own roles.' });
    }

    try {
      const target = await query<{ username: string }>('SELECT username FROM users WHERE id = $1', [id]);
      if (!target.rows[0]) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const forbidden = await webmasterGuard(req, id, roles);
      if (forbidden) {
        return res.status(403).json({ error: forbidden });
      }

      // Don't let the last `webmaster` be demoted — that would leave nobody
      // with unrestricted access (recoverable only via `./start.sh recover`).
      if (!roles.includes('webmaster')) {
        const currentlyWebmaster = await query<{ n: number }>(
          "SELECT COUNT(*)::int AS n FROM user_roles WHERE user_id = $1 AND role = 'webmaster'",
          [id]
        );
        if (currentlyWebmaster.rows[0].n > 0 && (await webmasterCount()) <= 1) {
          return res.status(400).json({ error: 'At least one account must keep the webmaster role.' });
        }
      }

      await setUserRoles(id, roles);
      // Feature grants only mean anything for an admin; drop them when the
      // account is no longer one, so they don't silently resurface later.
      if (!roles.includes('admin')) {
        await setUserCapabilities(id, []);
      }

      await writeAuditLog({
        userId: req.user?.id ?? null,
        action: 'user_roles_update',
        resource: `${target.rows[0].username} → [${roles.join(', ')}]`,
        result: 'success',
      });

      // webmaster ↔ not changes Authelia group membership (the `admins` group
      // and every `app-*`).
      const autheliaWarning = await syncAutheliaUsersSafe('user_roles_update', req.user?.id ?? null);
      const warning = autheliaWarning || null;

      return res.json({ message: 'Roles updated.', roles, ...(warning ? { warning } : {}) });
    } catch (error) {
      console.error('Update user roles error:', (error as Error).message);
      return res.status(500).json({ error: 'Unable to update roles.' });
    }
  }
);

// ---------------------------------------------------------------------------
// PUT /api/users/:id/capabilities — replace an admin account's feature grants
// ---------------------------------------------------------------------------
router.put(
  '/:id/capabilities',
  validateParams(schemas.userIdParam),
  validateBody(schemas.userCapabilitiesUpdate),
  async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const capabilities = req.body.capabilities as Capability[];

    // Otherwise an admin with users:manage widens their own feature set.
    if (req.user?.id === id) {
      return res.status(403).json({ error: 'You cannot change your own features.' });
    }

    try {
      const target = await query<{ username: string }>('SELECT username FROM users WHERE id = $1', [id]);
      if (!target.rows[0]) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const roles = await getUserRoles(id);
      if (roles.includes('webmaster')) {
        return res.status(400).json({ error: 'A webmaster always has every feature; nothing to restrict.' });
      }
      if (!roles.includes('admin')) {
        return res.status(400).json({ error: 'Only an admin account has per-feature grants.' });
      }

      await setUserCapabilities(id, capabilities);
      const effective = effectiveCapabilities(roles, capabilities);

      await writeAuditLog({
        userId: req.user?.id ?? null,
        action: 'user_capabilities_update',
        resource: `${target.rows[0].username} → [${effective.join(', ')}]`,
        result: 'success',
      });

      return res.json({ message: 'Features updated.', capabilities: effective });
    } catch (error) {
      console.error('Update user capabilities error:', (error as Error).message);
      return res.status(500).json({ error: 'Unable to update features.' });
    }
  }
);

// ---------------------------------------------------------------------------
// PUT /api/users/:id/access — replace an account's email and SSO app-access
// list (plan.md §151). Applies to any account; Authelia sync is slice 2c.
// ---------------------------------------------------------------------------
router.put(
  '/:id/access',
  validateParams(schemas.userIdParam),
  validateBody(schemas.userAccessUpdate),
  async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const email = normaliseEmail(req.body.email as string);
    const appAccess = req.body.appAccess as string[];

    try {
      const badApp = await rejectUnknownAppAccess(appAccess);
      if (badApp) {
        return res.status(400).json({ error: badApp });
      }

      const target = await query<{ username: string; password_hash: string | null }>(
        'UPDATE users SET email = $2 WHERE id = $1 RETURNING username, password_hash',
        [id, email]
      );
      if (!target.rows[0]) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const hasPassword = target.rows[0].password_hash !== null;
      const { removed } = await setUserAppAccess(id, appAccess, { markAddedPending: hasPassword });

      // Revoking a no-SSO app locks the account it created there — best
      // effort, never blocks this response (§493).
      if (removed.length) {
        await deprovisionNoSsoCredentials(removed, email);
      }

      await writeAuditLog({
        userId: req.user?.id ?? null,
        action: 'user_access_update',
        resource: `${target.rows[0].username} → [${appAccess.join(', ') || 'no apps'}]`,
        result: 'success',
      });

      const autheliaWarning = await syncAutheliaUsersSafe('user_access_update', req.user?.id ?? null);
      const warning = autheliaWarning || null;

      return res.json({
        message: 'Access updated.',
        email,
        appAccess,
        ...(warning ? { warning } : {}),
      });
    } catch (error) {
      if (uniqueViolation(error) === 'email') {
        return res.status(409).json({ error: 'Another account already uses that email address.' });
      }
      console.error('Update user access error:', (error as Error).message);
      return res.status(500).json({ error: 'Unable to update access.' });
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/users/:id/invitation/resend — mint a fresh set-password link and
// email it again (plan.md §158). Only for an account still pending its invite.
// ---------------------------------------------------------------------------
router.post(
  '/:id/invitation/resend',
  validateParams(schemas.userIdParam),
  async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    try {
      const target = await query<{ username: string; email: string | null; password_hash: string | null }>(
        'SELECT username, email, password_hash FROM users WHERE id = $1',
        [id]
      );
      const user = target.rows[0];
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }
      if (user.password_hash) {
        return res.status(400).json({ error: 'This account is already active — nothing to resend.' });
      }
      if (!user.email) {
        return res.status(400).json({ error: 'This account has no email address to send to.' });
      }
      if (!(await mailIsConfigured())) {
        return res.status(400).json({ error: 'The shared mailbox is not configured.' });
      }
      const baseUrl = await getDashboardBaseUrl();
      if (!baseUrl) {
        return res.status(400).json({ error: 'Set the Dashboard URL in Settings first.' });
      }

      const warning = await sendInvitation(id, user.username, user.email, baseUrl);

      await writeAuditLog({
        userId: req.user?.id ?? null,
        action: 'user_invitation_resend',
        resource: user.username,
        result: warning ? 'failure' : 'success',
      });

      return res.json({ message: 'Invite re-sent.', ...(warning ? { warning } : {}) });
    } catch (error) {
      console.error('Resend invitation error:', (error as Error).message);
      return res.status(500).json({ error: 'Unable to resend the invite.' });
    }
  }
);

// ---------------------------------------------------------------------------
// PUT /api/users/:id/password — reset another account's password
// ---------------------------------------------------------------------------
router.put(
  '/:id/password',
  validateParams(schemas.userIdParam),
  validateBody(schemas.userPasswordUpdate),
  async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const { password } = req.body;

    try {
      // A reset hands the account over, so a webmaster's is a webmaster's own.
      const forbidden = await webmasterGuard(req, id);
      if (forbidden) {
        return res.status(403).json({ error: forbidden });
      }

      const passwordHash = await hashPassword(password);
      // Revoke the account's refresh tokens in the same statement: a reset is
      // usually "someone else may have this password", and without it an old
      // session keeps refreshing for up to JWT_REFRESH_EXPIRES (7 d). Access
      // tokens already issued still run out their own lifetime (1 h).
      const result = await query<{ id: number; username: string; email: string | null }>(
        `WITH updated AS (
           UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING id, username, email
         ), revoked AS (
           UPDATE refresh_tokens SET revoked = TRUE
           WHERE user_id IN (SELECT id FROM updated) AND revoked = FALSE
         )
         SELECT id, username, email FROM updated`,
        [id, passwordHash]
      );
      const user = result.rows[0];
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }

      await writeAuditLog({
        userId: req.user?.id ?? null,
        action: 'user_password_reset',
        resource: user.username,
        result: 'success',
      });

      // The hash Authelia holds for this account has to follow the reset.
      const warning = await syncAutheliaUsersSafe('user_password_reset', req.user?.id ?? null);

      // Same for any no-SSO app this account has a credential-fanout account
      // in (§480) — this is the plaintext's one moment to exist server-side.
      // Covers every granted app unconditionally, so it also settles any
      // pending_fanout marker (§493) without waiting for the next login.
      if (user.email) {
        const grantedApps = await getUserAppAccess(user.id);
        const failed = (await fanOutNoSsoCredentials(grantedApps, { email: user.email, password, displayName: user.username })) ?? [];
        // Keep the marker for apps that failed so the next login retries them.
        const settled = grantedApps.filter((app) => !failed.includes(app));
        if (settled.length) await clearPendingNoSsoFanout(user.id, settled);
      }

      return res.json({ message: 'Password updated successfully.', ...(warning ? { warning } : {}) });
    } catch (error) {
      console.error('Update user password error:', (error as Error).message);
      return res.status(500).json({ error: 'Unable to update password.' });
    }
  }
);

// ---------------------------------------------------------------------------
// DELETE /api/users/:id — remove an account
// ---------------------------------------------------------------------------
router.delete('/:id', validateParams(schemas.userIdParam), async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (req.user?.id === id) {
    return res.status(400).json({ error: 'You cannot delete your own account while signed in as it.' });
  }

  try {
    const forbidden = await webmasterGuard(req, id);
    if (forbidden) {
      return res.status(403).json({ error: forbidden });
    }

    const countResult = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM users');
    if (countResult.rows[0].count <= 1) {
      return res.status(400).json({ error: 'At least one account must remain.' });
    }

    // Removing the last webmaster would leave nobody with unrestricted access.
    const targetIsWebmaster = await query<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM user_roles WHERE user_id = $1 AND role = 'webmaster'",
      [id]
    );
    if (targetIsWebmaster.rows[0].n > 0 && (await webmasterCount()) <= 1) {
      return res.status(400).json({ error: 'At least one account must keep the webmaster role.' });
    }

    // Before the row goes: the deprovisioners look the account up through it.
    await deprovisionNoSsoAppsForUser(id);

    const result = await query<{ username: string }>('DELETE FROM users WHERE id = $1 RETURNING username', [id]);
    const user = result.rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    await writeAuditLog({
      userId: req.user?.id ?? null,
      action: 'user_delete',
      resource: user.username,
      result: 'success',
    });

    const autheliaWarning = await syncAutheliaUsersSafe('user_delete', req.user?.id ?? null);
    const warning = autheliaWarning || null;

    return res.json({ message: 'User deleted successfully.', ...(warning ? { warning } : {}) });
  } catch (error) {
    console.error('Delete user error:', (error as Error).message);
    return res.status(500).json({ error: 'Unable to delete user.' });
  }
});

export default router;
