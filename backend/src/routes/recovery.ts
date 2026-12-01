import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { query } from '../utils/database';
import { hashPassword } from '../utils/password';
import { writeAuditLog } from '../utils/audit';
import { isRecoveryModeEnabled, isLocalRequest, recoveryStatusBody, setRecoveryMode } from '../utils/recovery';
import { schemas, validateBody } from '../middleware/validation';

const router = Router();

const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many recovery requests, please try again later.' },
});

router.use(recoveryLimiter);

router.get('/status', async (req: Request, res: Response) => {
  try {
    return res.json(recoveryStatusBody(await isRecoveryModeEnabled(), req));
  } catch {
    return res.status(500).json({ error: 'Unable to read recovery status.' });
  }
});

router.post('/enable', validateBody(schemas.recoveryEnable), async (req: Request, res: Response) => {
  if (!isLocalRequest(req)) {
    return res.status(403).json({ error: 'Recovery mode can only be enabled from localhost.' });
  }

  try {
    await setRecoveryMode(true);
    await writeAuditLog({ action: 'recovery_mode_enable', resource: 'recovery', result: 'success' });
    return res.json({ enabled: true, message: 'Recovery mode enabled.' });
  } catch {
    return res.status(500).json({ error: 'Unable to enable recovery mode.' });
  }
});

router.post('/reset-admin-password', validateBody(schemas.recoveryResetAdminPassword), async (req: Request, res: Response) => {
  const username = req.body.username;
  const password = req.body.password;

  if (!isLocalRequest(req)) {
    return res.status(403).json({ error: 'Recovery actions are localhost only.' });
  }

  if (!(await isRecoveryModeEnabled())) {
    return res.status(403).json({ error: 'Recovery mode is not enabled.' });
  }

  try {
    const passwordHash = await hashPassword(password);
    const result = await query<{ id: number }>(
      // Same statement revokes the account's refresh tokens, as
      // scripts/recoverAdmin.ts does: a recovery reset means the old password
      // (and any session minted with it) is no longer trusted.
      `WITH updated AS (
         UPDATE users SET password_hash = $2 WHERE lower(username) = lower($1) RETURNING id
       ), revoked AS (
         UPDATE refresh_tokens SET revoked = TRUE
         WHERE user_id IN (SELECT id FROM updated) AND revoked = FALSE
       )
       SELECT id FROM updated`,
      [username, passwordHash]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'User not found.' });
    }

    await writeAuditLog({
      userId: result.rows[0].id,
      action: 'recovery_password_reset',
      resource: 'users',
      result: 'success',
    });

    return res.json({ message: 'Admin password reset successfully.' });
  } catch {
    return res.status(500).json({ error: 'Unable to reset admin password.' });
  }
});

router.post('/disable', async (req: Request, res: Response) => {
  if (!isLocalRequest(req)) {
    return res.status(403).json({ error: 'Recovery mode can only be disabled from localhost.' });
  }

  try {
    await setRecoveryMode(false);
    await writeAuditLog({ action: 'recovery_mode_disable', resource: 'recovery', result: 'success' });
    return res.json({ enabled: false, message: 'Recovery mode disabled.' });
  } catch {
    return res.status(500).json({ error: 'Unable to disable recovery mode.' });
  }
});

export default router;
