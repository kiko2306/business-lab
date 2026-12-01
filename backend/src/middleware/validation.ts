import { NextFunction, Request, Response } from 'express';
import Joi, { ObjectSchema, ValidationError } from 'joi';
import { CAPABILITIES, ROLES } from '../auth/capabilities';
import { BACKUP_TARGET_KINDS } from '../utils/backupTarget';
import { AI_FEATURES, AI_PROVIDER_IDS } from '../utils/aiSettings';
import { tagMiddleware } from './routeTags';

// At least one role, each a known name, no duplicates (plan.md §149).
const rolesSchema = Joi.array()
  .items(Joi.string().valid(...ROLES))
  .min(1)
  .unique()
  .required();

// A feature-grant set for an admin account (plan.md §152): known capability
// names, no duplicates. Optional and possibly empty on create (empty = the
// all-on default); required and non-empty when replacing an admin's grants.
const capabilitiesSchema = Joi.array()
  .items(Joi.string().valid(...CAPABILITIES))
  .unique();

const validationOptions = {
  abortEarly: false,
  allowUnknown: false,
  convert: true,
};

const usernameSchema = Joi.string()
  .trim()
  .min(3)
  .max(64)
  .pattern(/^[a-zA-Z0-9_.@-]+$/);

const passwordSchema = Joi.string().min(8).max(128);
const emailSchema = Joi.string().trim().email().max(255);
const serviceNameSchema = Joi.string().trim().min(1).max(64).pattern(/^[a-z0-9-]+$/);

// The per-user SSO app-access list (plan.md §151): known managed-app names,
// deduplicated. May be empty — that is "no SSO app access". The route checks
// each name against the currently grantable apps.
const appAccessSchema = Joi.array().items(serviceNameSchema).unique();
const backupNameSchema = Joi.string().trim().max(255).pattern(/^[a-zA-Z0-9._-]+$/);
const domainSchema = Joi.string()
  .trim()
  .min(1)
  .max(255)
  .pattern(/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/);

export const schemas = {
  authSetup: Joi.object({
    username: usernameSchema.required(),
    // Required so the first webmaster is a usable SSO identity from the start:
    // autheliaSync only writes users that carry an email, so without this the
    // initial admin never lands in Authelia and per-app OIDC has nobody to map.
    email: emailSchema.required(),
    password: passwordSchema.required(),
  }),
  authLogin: Joi.object({
    username: usernameSchema.required(),
    password: Joi.string().min(1).max(128).required(),
  }),
  authLogout: Joi.object({
    refreshToken: Joi.string().max(2048).allow('', null).optional(),
  }),
  authRefresh: Joi.object({
    refreshToken: Joi.string().max(2048).required(),
  }),
  // Second step of a 2FA login: the hand-off token from /auth/login plus a
  // 6-digit TOTP code or a recovery code (the handler tells them apart).
  authLoginTotp: Joi.object({
    mfaToken: Joi.string().max(2048).required(),
    code: Joi.string().trim().min(6).max(32).required(),
  }),
  // Activating TOTP: a 6-digit code from the authenticator app.
  totpActivate: Joi.object({
    code: Joi.string().trim().pattern(/^\d{6}$/).required(),
  }),
  // Disabling TOTP: a current 6-digit code or an unused recovery code. Not the
  // account password: a phished one would remove the second factor (§819).
  totpDisable: Joi.object({
    code: Joi.string().trim().min(6).max(32).required(),
  }),
  serviceNameParam: Joi.object({
    name: serviceNameSchema.required(),
  }),
  // A per-app backup archive: /api/services/:name/backups/:file
  serviceBackupFileParams: Joi.object({
    name: serviceNameSchema.required(),
    file: backupNameSchema.required(),
  }),
  // Body of POST /api/services/:name/backup/restore
  serviceBackupRestore: Joi.object({
    file: backupNameSchema.required(),
  }),
  cloudflareTokenUpdate: Joi.object({
    token: Joi.string().trim().min(20).max(4096).required(),
  }),
  cloudflareTokenTest: Joi.object({
    token: Joi.string().trim().min(20).max(4096).allow('').optional(),
  }),
  // Which Cloudflare account holds the client's zone — a per-deployment
  // contract term, recorded for the record only (plan.md §203/§357 P9b).
  cloudflareAccountModel: Joi.object({
    model: Joi.string().valid('self-controlled', 'contracted').required(),
  }),
  // AI provider keys vary in shape across providers (Anthropic's `sk-ant-…`,
  // Google's, Groq's), so this stays bound loosely, like the Cloudflare
  // token, rather than pattern-matched to one provider's format.
  aiProviderIdParam: Joi.object({
    provider: Joi.string().valid(...AI_PROVIDER_IDS).required(),
  }),
  aiKeyUpdate: Joi.object({
    apiKey: Joi.string().trim().min(20).max(4096).required(),
  }),
  aiKeyTest: Joi.object({
    apiKey: Joi.string().trim().min(20).max(4096).allow('').optional(),
  }),
  aiFeatureProviderUpdate: Joi.object({
    feature: Joi.string().valid(...AI_FEATURES).required(),
    provider: Joi.string().valid(...AI_PROVIDER_IDS).required(),
  }),
  socialDraftCreate: Joi.object({
    prompt: Joi.string().trim().min(1).max(4000).required(),
  }),
  socialDraftUpdate: Joi.object({
    content: Joi.string().trim().min(1).max(10000).required(),
  }),
  socialPublishPreview: Joi.object({
    content: Joi.string().trim().min(1).max(10000).required(),
  }),
  socialDraftIdParam: Joi.object({
    id: Joi.number().integer().positive().required(),
  }),
  backupRestore: Joi.object({
    fileName: backupNameSchema.required(),
  }),
  backupSnapshotRestore: Joi.object({
    snapshotId: Joi.string()
      .trim()
      .pattern(/^[a-f0-9]{8,64}$/)
      .required(),
    app: backupNameSchema.required(),
  }),
  backupDownloadParams: Joi.object({
    fileName: backupNameSchema.required(),
  }),
  backupScheduleUpdate: Joi.object({
    enabled: Joi.boolean().required(),
    frequency: Joi.string().valid('daily', 'weekly').required(),
    runAtTime: Joi.string()
      .pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
      .required(),
    retentionCount: Joi.number().integer().min(1).max(365).required(),
  }),
  backupTarget: Joi.object({
    kind: Joi.string().valid(...BACKUP_TARGET_KINDS).required(),
    path: Joi.string().trim().max(500).allow('').optional(),
    server: Joi.string().trim().max(255).allow('').optional(),
    share: Joi.string().trim().max(500).allow('').optional(),
    username: Joi.string().trim().max(255).allow('').optional(),
    // Optional: omit to keep the stored password unchanged.
    password: Joi.string().max(255).optional(),
    options: Joi.string().trim().max(500).allow('').optional(),
  }),

  mailSettings: Joi.object({
    smtpHost: Joi.string().trim().hostname().max(255).required(),
    smtpPort: Joi.number().integer().min(1).max(65535).required(),
    smtpUser: Joi.string().trim().max(255).allow('').required(),
    // Optional: omit to keep the previously saved password unchanged, same
    // convention as npmPassword above.
    smtpPassword: Joi.string().min(1).max(255).optional(),
    smtpEncryption: Joi.string().valid('tls', 'ssl', 'none').required(),
    fromAddress: Joi.string().trim().email().max(255).required(),
    fromName: Joi.string().trim().max(255).allow('').optional(),
    // Receiving is optional in full: an empty imapHost clears it.
    imapHost: Joi.string().trim().hostname().max(255).allow('').optional(),
    imapPort: Joi.number().integer().min(1).max(65535).allow(null).optional(),
    imapUser: Joi.string().trim().max(255).allow('').optional(),
    imapPassword: Joi.string().min(1).max(255).optional(),
    imapEncryption: Joi.string().valid('tls', 'ssl', 'none').optional(),
  }),

  exposureGlobalSettings: Joi.object({
    baseDomain: domainSchema.required(),
    // npmApiUrl is derived (docker bridge gateway + NPM_ADMIN_PORT), not
    // submitted — see getNpmApiUrl / plan.md §253.
    npmEmail: Joi.string().trim().email().max(255).required(),
    // Optional: omit to keep the previously saved password unchanged.
    npmPassword: Joi.string().min(1).max(255).optional(),
    // Optional overrides: left blank, the account and zone are looked up from the
    // saved token and the base domain (resolveCloudflareIds, plan.md §785).
    cloudflareAccountId: Joi.string().trim().alphanum().length(32).allow('').optional(),
    cloudflareZoneId: Joi.string().trim().alphanum().length(32).allow('').optional(),
    cloudflareTunnelId: Joi.string().trim().min(1).max(255).required(),
  }),
  serviceEnvUpdate: Joi.object({
    values: Joi.object().pattern(/^[A-Z][A-Z0-9_]*$/, Joi.string().allow('').max(2000)).required(),
  }),
  autheliaAdminUserUpdate: Joi.object({
    username: Joi.string().trim().min(1).max(64).pattern(/^[a-zA-Z0-9_.-]+$/).required(),
    displayName: Joi.string().trim().min(1).max(128).required(),
    email: Joi.string().trim().email().max(255).required(),
    // Optional: omit or leave blank to keep the previously saved password.
    password: passwordSchema.allow('').optional(),
  }),
  healthThresholds: Joi.object({
    diskPercent: Joi.number().min(1).max(100).required(),
    memoryPercent: Joi.number().min(1).max(100).required(),
    loadPerCpu: Joi.number().min(0).max(100).required(),
  }),
  recoveryEnable: Joi.object({
    confirm: Joi.string().valid('ENABLE_RECOVERY_MODE').required(),
  }),
  userCreate: Joi.object({
    username: usernameSchema.required(),
    // No password: a dashboard-created account is invited by email and sets
    // its own (plan.md §158). Email is required — the invite has nowhere to
    // go without it.
    email: emailSchema.required(),
    roles: rolesSchema,
    // Seeds an admin's feature grants; ignored for a webmaster/user. Omitted
    // or empty leaves an admin at the all-on default.
    capabilities: capabilitiesSchema.optional(),
    // SSO app-access list; omitted means none.
    appAccess: appAccessSchema.optional(),
  }),
  userIdParam: Joi.object({
    id: Joi.number().integer().positive().required(),
  }),
  userPasswordUpdate: Joi.object({
    password: passwordSchema.required(),
  }),
  userRolesUpdate: Joi.object({
    roles: rolesSchema,
  }),
  // Replace an admin account's feature grants (plan.md §152). At least one —
  // an admin with no features left is a role with nothing to do.
  userCapabilitiesUpdate: Joi.object({
    capabilities: capabilitiesSchema.min(1).required(),
  }),
  // Replace an account's email and SSO app-access list (plan.md §151). Both
  // keys required; appAccess may be an empty array ("no SSO app access").
  userAccessUpdate: Joi.object({
    email: emailSchema.required(),
    appAccess: appAccessSchema.required(),
  }),
  // Redeem a set-password invitation (plan.md §158). A malformed token (not
  // just an unknown one — that's the 410 in routes/auth.ts) used to reach the
  // set-password page as Joi's raw pattern-mismatch string; same wording as
  // the 410 so every "this link doesn't work" case reads the same way to a
  // non-technical visitor, found live during an audit (plan.md §790).
  invitationToken: Joi.object({
    token: Joi.string()
      .trim()
      .pattern(/^[A-Za-z0-9_-]{20,256}$/)
      .required()
      .messages({ 'string.pattern.base': 'This invitation link is no longer valid. Ask for a new one.' }),
  }),
  invitationAccept: Joi.object({
    password: passwordSchema.required(),
  }),
  // Public "request access" form on the /access-denied page (plan.md §463):
  // the hostname the user was turned away from, their own address to reply
  // to, and a free-text reason.
  accessRequest: Joi.object({
    hostname: domainSchema.required(),
    email: emailSchema.required(),
    reason: Joi.string().trim().min(1).max(2000).required(),
  }),
  recoveryResetAdminPassword: Joi.object({
    username: usernameSchema.required(),
    password: passwordSchema.required(),
  }),
  // Public mailing-list subscribe form (plan.md §612): an outside site's
  // plain <form method="post">, not fetch() — redirect is where to bounce
  // the browser back to on success, restricted to http(s) so a crafted form
  // can't land a visitor on a javascript: URI.
  subscriberSubscribe: Joi.object({
    email: emailSchema.required(),
    redirect: Joi.string().trim().uri({ scheme: ['http', 'https'] }).max(2000).optional(),
  }),
  // An address added by hand from the dashboard (plan.md §847); no redirect, unlike the public form.
  subscriberAdd: Joi.object({
    email: emailSchema.required(),
  }),
  // The unsubscribe-link token (plan.md §612) — same shape as invitationToken,
  // and the same raw-Joi-message leak on a malformed one (plan.md §790).
  subscriberToken: Joi.object({
    token: Joi.string()
      .trim()
      .pattern(/^[A-Za-z0-9_-]{20,256}$/)
      .required()
      .messages({ 'string.pattern.base': 'This link is invalid or has expired.' }),
  }),
  auditQuery: Joi.object({
    page: Joi.number().integer().min(1).max(100000).optional(),
    pageSize: Joi.number().integer().min(1).max(100).optional(),
    action: Joi.string().trim().min(1).max(64).pattern(/^[a-zA-Z0-9:._-]+$/).optional(),
    result: Joi.string().trim().min(1).max(64).pattern(/^[a-zA-Z0-9:_-]+$/).optional(),
    startDate: Joi.date().iso().optional(),
    endDate: Joi.date().iso().optional(),
  }),
};

type ValidationSource = 'body' | 'params' | 'query';

function validationError(res: Response, error: ValidationError) {
  return res.status(422).json({
    error: 'Invalid request input',
    details: error.details.map((detail) => detail.message),
  });
}

function validate(schema: ObjectSchema, source: ValidationSource) {
  return tagMiddleware((req: Request, res: Response, next: NextFunction) => {
    const payload = (req[source] as Record<string, unknown>) || {};
    const { error, value } = schema.validate(payload, validationOptions);
    if (error) {
      return validationError(res, error);
    }
    (req as unknown as Record<ValidationSource, unknown>)[source] = value;
    return next();
  }, { kind: 'validate', source, schema });
}

export const validateBody = (schema: ObjectSchema) => validate(schema, 'body');
export const validateParams = (schema: ObjectSchema) => validate(schema, 'params');
export const validateQuery = (schema: ObjectSchema) => validate(schema, 'query');
