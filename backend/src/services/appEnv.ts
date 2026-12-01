/**
 * Per-app .env configuration, driven from the dashboard instead of manual
 * file editing. Reads/writes apps/<name>/.env directly — the backend's
 * APPS_DIR mount is read-write for exactly this purpose.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { extractComposeEnvVars, getService, resolveComposeFile } from '../config/services';
import { escapeEnvValue, parseEnvFile } from '../utils/envFile';
import { getPortsInUseByOtherServices, isPortKey, nextFreePort } from './ports';
import { buildExposureEnvOverrides } from './exposureEnv';
import { getAppTimezone } from '../utils/generalSettings';
import { getHostGatewayIp } from '../utils/network';
import logger from '../utils/logger';

const HOST_GATEWAY_KEY = 'HOST_GATEWAY_IP';
import { HttpError } from '../types';

// A generatable secret still holding one of these is treated as "not set" —
// so a stack cloned with the .env.example placeholders still gets real values
// generated on first start rather than booting with a known password.
const SECRET_PLACEHOLDERS = new Set(['', 'change-me', 'changeme', 'change_me', 'changethis', 'secret', 'password']);

/**
 * A fresh value for a generatable secret. Most keys just want 64 hex chars;
 * `*_APP_KEY` needs a specific shape and gets it here so every generation
 * site agrees: Laravel needs exactly 32 bytes as `base64:<b64>`; a 64-char
 * hex string is 64 bytes and 500s the app on boot ("incorrect key length").
 */
export function generateSecretFor(key: string): string {
  if (/(^|_)APP_KEY$/.test(key)) {
    return `base64:${crypto.randomBytes(32).toString('base64')}`;
  }
  // Some apps enforce a complexity policy on the admin password (NocoDB wants
  // an uppercase letter, a digit and a special char) — a 64-char hex string
  // fails it. Build one that satisfies the common rules; every other app that
  // uses a generated *_ADMIN_PASSWORD accepts an arbitrary string, so this is
  // safe to apply to all of them, and a complex break-glass password is
  // better anyway.
  if (/ADMIN_PASSWORD$/i.test(key)) {
    return generateComplexPassword();
  }
  return crypto.randomBytes(32).toString('hex');
}

/**
 * A 24-char password with at least one lower, upper, digit and special, from
 * a character set that needs no escaping in a `.env` file or a URL (no
 * `$`, quotes, backslash, backtick). Exported for the test.
 */
export function generateComplexPassword(): string {
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digit = '23456789';
  const special = '!@#%^*-_=+';
  const all = lower + upper + digit + special;
  const pick = (set: string): string => set[crypto.randomInt(set.length)];
  const chars = [pick(lower), pick(upper), pick(digit), pick(special)];
  while (chars.length < 24) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

// Values for keys matching this are never echoed back to the client, only
// whether they're currently set — same masking pattern as the NPM admin
// password in the global exposure settings.
const SECRET_KEY_PATTERN = /PASSWORD|SECRET|TOKEN|_KEY$|APIKEY/i;

// Managed app ports start here (see start.sh's allocator and docs/ports.md).
// A compose default below this is a protocol port that must stay put.
const MANAGED_PORT_FLOOR = 10000;

/**
 * The port keys a service must not have changed, derived from its compose
 * defaults: anything below MANAGED_PORT_FLOOR is a protocol port.
 *
 * Shared by the read path (which renders them read-only) and the write path
 * (which refuses them). Deriving both from one function is the point — a
 * read-only input is a hint, not a control, and the two must not drift.
 */
function lockedPortKeys(composeContent: string): Set<string> {
  const locked = new Set<string>();
  for (const envVar of extractComposeEnvVars(composeContent)) {
    if (!isPortKey(envVar.key)) continue;
    const dflt = Number.parseInt(envVar.defaultValue ?? '', 10);
    if (Number.isFinite(dflt) && dflt < MANAGED_PORT_FLOOR) {
      locked.add(envVar.key);
    }
  }
  return locked;
}

function lockedPortReason(serviceName: string, key: string): string {
  if (serviceName === 'pihole') {
    return 'DNS clients connect to port 53 and cannot be told to use another, so this must stay as it is.';
  }
  if (key === 'NPM_HTTPS_PORT') {
    return 'The Cloudflare Tunnel connector uses this as its TLS origin. Changing it breaks every published hostname.';
  }
  if (key === 'NPM_HTTP_PORT') {
    return 'The Cloudflare Tunnel connector uses this as its origin. Changing it breaks every published hostname.';
  }
  return 'A fixed protocol port other parts of the system depend on. Changing it breaks them.';
}

export interface ServiceEnvField {
  key: string;
  required: boolean;
  secret: boolean;
  isSet: boolean;
  // A plain boolean toggle — the dashboard renders true/false radios instead
  // of a text field. Set for `booleanEnvKeys` and auto-detected for any field
  // whose current value or compose default is exactly "true"/"false".
  boolean: boolean;
  // Filled and persisted automatically on save, never shown to the user
  // (`hiddenGeneratedSecrets`). The dashboard renders nothing for it.
  hidden: boolean;
  // Value is derived automatically and shown read-only rather than as an
  // editable field: `managedEnvKeys`, or any key the exposure system
  // overrides at start time (`exposureEnvKeys` url/host/allowedHosts/
  // staticOnExposure) while exposure is enabled. The client never submits it.
  managed: boolean;
  // The effective value for a `managed` field — the exposure-derived value
  // when exposure is on, else null (the UI falls back to value/defaultValue).
  managedValue: string | null;
  // Present only for non-secret fields; secret values are never returned.
  value: string | null;
  defaultValue: string | null;
  // A value to pre-fill an unset field with (the client saves it as-is):
  // a freshly generated secret for `autoGeneratedSecrets` keys, or the
  // dashboard-wide timezone for the `TZ` key. Never persisted here.
  suggestedValue: string | null;
  // True for `*_PORT` keys — a host port the dashboard validates against
  // what's already published.
  isPort: boolean;
  // A port that must not be changed, so the dashboard renders it read-only.
  // These are the well-known protocol ports the rest of the system depends
  // on being exactly where they are: NPM's 80/443 (the Cloudflare Tunnel
  // connector's origin) and Pi-hole's 53 (DNS clients don't negotiate a
  // port). Editing one doesn't produce a helpful error — it silently breaks
  // ingress for every hostname, or DNS for the whole LAN. See docs/ports.md.
  locked: boolean;
  // Why it's locked, shown under the read-only field.
  lockedReason: string | null;
  // Set only for port fields: whether the field's effective value (current
  // value, or the compose default) is a host port another service already
  // publishes, and if so the next free port to offer instead.
  portInUse: boolean;
  suggestedPort: number | null;
}

export interface ServiceEnvStatus {
  envFileExists: boolean;
  fields: ServiceEnvField[];
}

async function loadStatus(
  serviceName: string,
  appDir: string,
  composeFile: string,
  projectName: string | null
): Promise<ServiceEnvStatus> {
  const composeContent = fs.readFileSync(composeFile, 'utf8');
  const envVars = extractComposeEnvVars(composeContent);
  const envFilePath = path.join(appDir, '.env');
  const envFileExists = fs.existsSync(envFilePath);
  const currentValues = envFileExists ? parseEnvFile(envFilePath) : {};
  const service = getService(serviceName);
  const hiddenGeneratedSecrets = service?.hiddenGeneratedSecrets ?? [];
  const autoGeneratedSecrets = [...(service?.autoGeneratedSecrets ?? []), ...hiddenGeneratedSecrets];
  // Hidden, but deliberately NOT in autoGeneratedSecrets — see the doc
  // comment on hiddenEnvKeys in types/index.ts for why a random fill would
  // be actively wrong for these, not just unnecessary.
  const hiddenEnvKeys = [...(service?.hiddenEnvKeys ?? []), ...(service?.hostGatewayBind ? [HOST_GATEWAY_KEY] : [])];
  const booleanKeys = new Set(service?.booleanEnvKeys ?? []);
  const managedKeys = new Set([...(service?.managedEnvKeys ?? []), ...(service?.hostGatewayBind ? [HOST_GATEWAY_KEY] : [])]);

  // Values the exposure system injects at `docker compose up` (empty unless
  // exposure is enabled + a base domain is configured). Any key here is shown
  // read-only in the panel, at its exposure-derived value.
  const exposureOverrides = await buildExposureEnvOverrides(serviceName, appDir);
  const globalTimezone = await getAppTimezone();

  const hasPortField = envVars.some((envVar) => isPortKey(envVar.key));
  const portsInUse = hasPortField ? await getPortsInUseByOtherServices(projectName) : new Set<number>();

  const fields: ServiceEnvField[] = envVars.map((envVar) => {
    const hidden = hiddenGeneratedSecrets.includes(envVar.key) || hiddenEnvKeys.includes(envVar.key);
    const managedByExposure = Object.prototype.hasOwnProperty.call(exposureOverrides, envVar.key);
    const managed = managedKeys.has(envVar.key) || managedByExposure;
    // A generated *_ADMIN_PASSWORD is the login for an app with no SSO
    // (ITFlow, DocuSeal, NocoDB, Kimai, Home Assistant, …) — unlike every
    // other secret-shaped key, the human has to be able to read it back, not
    // just set-and-forget it (app-credentials.md documents reading these
    // from the config panel; before this it was write-only like every other
    // secret, so that was never actually true — found live, §381 follow-up).
    // `autoGeneratedSecrets` (never the hidden ones — those stay fully
    // masked) plus the naming convention `generateSecretFor` already uses
    // for password-complexity rules covers every app login.
    //
    // It is not the whole story, though — that was asserted here and ntfy
    // disproved it (§428): its `subscriber` credentials are generated for the
    // human to type into a phone app, and neither key ends in
    // ADMIN_PASSWORD, so both were masked and the feature was unusable
    // without reading .env. Hence `readableSecrets`, an explicit per-service
    // opt-in for exactly that case. Hidden keys are still never revealed.
    const readableGeneratedPassword =
      !hidden &&
      (((service?.autoGeneratedSecrets ?? []).includes(envVar.key) && /ADMIN_PASSWORD$/i.test(envVar.key)) ||
        (service?.readableSecrets ?? []).includes(envVar.key));
    const secret = hidden || (SECRET_KEY_PATTERN.test(envVar.key) && !readableGeneratedPassword);
    const currentValue = currentValues[envVar.key];
    const isSet = Boolean(currentValue);

    const effectiveForType = (currentValue ?? envVar.defaultValue ?? '').trim().toLowerCase();
    const boolean = booleanKeys.has(envVar.key) || effectiveForType === 'true' || effectiveForType === 'false';

    const isPort = isPortKey(envVar.key);
    const effectivePort = isPort ? Number.parseInt(currentValue ?? envVar.defaultValue ?? '', 10) : NaN;
    const portInUse = Number.isFinite(effectivePort) && portsInUse.has(effectivePort);

    // Same rule start.sh's allocator uses: managed app ports live at 10000+,
    // so a compose default below that is a deliberate protocol port rather
    // than an arbitrary choice. Deriving it from the default (not a hardcoded
    // list of keys) means the two stay consistent by construction — a new app
    // that legitimately needs a low port is locked automatically.
    const defaultPort = isPort ? Number.parseInt(envVar.defaultValue ?? '', 10) : NaN;
    const locked = isPort && Number.isFinite(defaultPort) && defaultPort < MANAGED_PORT_FLOOR;

    const suggestedValue =
      !isSet && !hidden && envVar.key === 'TZ'
        ? globalTimezone
        : !isSet && !hidden && autoGeneratedSecrets.includes(envVar.key)
          ? generateSecretFor(envVar.key)
          : null;

    return {
      key: envVar.key,
      // Hidden secrets are generated on save; managed keys come from exposure —
      // neither is something the user must fill in.
      required: envVar.required && !hidden && !managed,
      secret,
      isSet,
      boolean,
      hidden,
      managed,
      managedValue: managedByExposure ? exposureOverrides[envVar.key] : null,
      value: secret ? null : currentValue ?? null,
      defaultValue: envVar.defaultValue,
      suggestedValue,
      isPort,
      locked,
      lockedReason: locked ? lockedPortReason(serviceName, envVar.key) : null,
      // A locked port can't collide with anything the dashboard would move,
      // and offering a "suggested port" for one would invite exactly the
      // change that breaks it.
      portInUse: locked ? false : portInUse,
      suggestedPort: !locked && portInUse ? nextFreePort(effectivePort + 1, portsInUse) : null,
    };
  });

  return { envFileExists, fields };
}

export async function getServiceEnvStatus(serviceName: string): Promise<ServiceEnvStatus | null> {
  const resolved = resolveComposeFile(serviceName);
  if (!resolved?.composeFile) {
    return null;
  }
  return loadStatus(serviceName, resolved.appDir, resolved.composeFile, resolved.projectName);
}

/**
 * Merge `values` into the app's .env (creating it from .env.example if
 * missing), preserving every other existing line untouched. Empty/blank
 * values are skipped so a masked secret field can be left as-is by the
 * client without clearing it.
 */
export async function saveServiceEnv(
  serviceName: string,
  values: Record<string, string>
): Promise<{ status: ServiceEnvStatus; changedKeys: string[] }> {
  const resolved = resolveComposeFile(serviceName);
  if (!resolved?.composeFile) {
    throw { statusCode: 404, message: `Service ${serviceName} is not installed.` } as HttpError;
  }

  // Refuse a change to a fixed protocol port before anything else. The UI
  // renders these read-only, but that is presentation — this is the control.
  const lockedKeys = lockedPortKeys(fs.readFileSync(resolved.composeFile, 'utf8'));
  const currentForLockCheck = fs.existsSync(path.join(resolved.appDir, '.env'))
    ? parseEnvFile(path.join(resolved.appDir, '.env'))
    : {};
  for (const [key, value] of Object.entries(values)) {
    if (!lockedKeys.has(key)) continue;
    const incoming = value.trim();
    // Echoing back the unchanged value is fine — only an actual change is an
    // error, so a client that submits the whole form still works.
    const existing = (currentForLockCheck[key] ?? '').trim();
    if (incoming && incoming !== existing) {
      throw {
        statusCode: 400,
        message: `${key} is a fixed port and cannot be changed. ${lockedPortReason(serviceName, key)}`,
      } as HttpError;
    }
  }

  await assertPortsAvailable(serviceName, resolved.projectName, values);

  const envFilePath = path.join(resolved.appDir, '.env');
  const exampleFilePath = path.join(resolved.appDir, '.env.example');

  let baseContent = '';
  if (fs.existsSync(envFilePath)) {
    baseContent = fs.readFileSync(envFilePath, 'utf8');
  } else if (fs.existsSync(exampleFilePath)) {
    baseContent = fs.readFileSync(exampleFilePath, 'utf8');
  }

  const service = getService(serviceName);
  const managedKeys = new Set(service?.managedEnvKeys ?? []);
  if (service?.hostGatewayBind) managedKeys.add(HOST_GATEWAY_KEY);

  const pendingUpdates = new Map(
    Object.entries(values)
      // Exposure-managed keys (e.g. Vaultwarden's DOMAIN) are driven from the
      // hostname at start time — never written here, even if the client sends one.
      .filter(([key]) => !managedKeys.has(key))
      .map(([key, value]) => [key, value.trim()] as const)
      .filter(([, value]) => value !== '')
  );

  // No-login apps bind their published port to the bridge gateway; the
  // address is derived, never typed, so it is rewritten on every save.
  if (service?.hostGatewayBind) {
    pendingUpdates.set(HOST_GATEWAY_KEY, await getHostGatewayIp());
  }

  // Fill any hidden generated secret the user never sees (e.g. Vaultwarden's
  // ADMIN_TOKEN) with a fresh random value the first time config is saved.
  const currentValues = fs.existsSync(envFilePath) ? parseEnvFile(envFilePath) : {};
  for (const key of service?.hiddenGeneratedSecrets ?? []) {
    if (!currentValues[key] && !pendingUpdates.has(key)) {
      pendingUpdates.set(key, generateSecretFor(key));
    }
  }

  const changedKeys: string[] = [];
  const lines = baseContent.length ? baseContent.split(/\r?\n/) : [];
  const updatedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return line;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      return line;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    if (pendingUpdates.has(key)) {
      changedKeys.push(key);
      const value = pendingUpdates.get(key)!;
      pendingUpdates.delete(key);
      return `${key}=${escapeEnvValue(value)}`;
    }
    return line;
  });

  for (const [key, value] of pendingUpdates) {
    changedKeys.push(key);
    updatedLines.push(`${key}=${escapeEnvValue(value)}`);
  }

  const finalContent = updatedLines.join('\n').replace(/\n*$/, '\n');
  fs.writeFileSync(envFilePath, finalContent, { mode: 0o640 });

  return {
    status: await loadStatus(serviceName, resolved.appDir, resolved.composeFile, resolved.projectName),
    changedKeys,
  };
}

/**
 * Fill any of a service's declared generatable secrets (`autoGeneratedSecrets`
 * + `hiddenGeneratedSecrets`) that are still unset — or left at a well-known
 * placeholder like `change-me` — with a fresh random value, right before the
 * service starts. So an app whose only outstanding config is generatable
 * secrets comes up with no dashboard step at all (project principle §0.3).
 *
 * Only touches blank/placeholder values: a secret already holding a real value
 * is never rotated, so this can't break a Postgres/app that has already
 * initialised with the current one. No-op for services without generatable
 * secrets declared.
 */
export async function ensureGeneratedSecrets(serviceName: string): Promise<string[]> {
  const service = getService(serviceName);
  const keys = [...(service?.autoGeneratedSecrets ?? []), ...(service?.hiddenGeneratedSecrets ?? [])];
  if (!keys.length && !service?.hostGatewayBind) {
    return [];
  }

  const resolved = resolveComposeFile(serviceName);
  if (!resolved?.composeFile) {
    return [];
  }

  // A gateway-bound app has no secrets but still needs its .env written so
  // HOST_GATEWAY_IP is present (and current) at every start.
  if (service?.hostGatewayBind) {
    const { changedKeys } = await saveServiceEnv(serviceName, {});
    if (!keys.length) return changedKeys;
  }

  const envFilePath = path.join(resolved.appDir, '.env');
  const exampleFilePath = path.join(resolved.appDir, '.env.example');
  const base = fs.existsSync(envFilePath) ? envFilePath : fs.existsSync(exampleFilePath) ? exampleFilePath : null;
  const currentValues = base ? parseEnvFile(base) : {};

  const generated: Record<string, string> = {};
  for (const key of keys) {
    if (SECRET_PLACEHOLDERS.has((currentValues[key] ?? '').trim().toLowerCase())) {
      generated[key] = generateSecretFor(key);
    }
  }

  if (!Object.keys(generated).length) {
    return [];
  }

  const { changedKeys } = await saveServiceEnv(serviceName, generated);
  if (changedKeys.length) {
    logger.info(`Generated ${changedKeys.length} secret(s) for ${serviceName}`, { service: serviceName, keys: changedKeys });
  }
  return changedKeys;
}

/**
 * Reject a save that would point a `*_PORT` field at a host port another
 * service already publishes — `docker compose up` would fail with "port is
 * already allocated" and leave the app stuck in `created`. Ports this
 * service's own project already publishes are fine (it's re-saving its own).
 */
async function assertPortsAvailable(
  serviceName: string,
  projectName: string | null,
  values: Record<string, string>
): Promise<void> {
  const portEntries = Object.entries(values).filter(([key]) => isPortKey(key));
  if (!portEntries.length) {
    return;
  }

  const portsInUse = await getPortsInUseByOtherServices(projectName);
  for (const [key, raw] of portEntries) {
    const port = Number.parseInt(String(raw).trim(), 10);
    if (Number.isFinite(port) && portsInUse.has(port)) {
      throw {
        statusCode: 409,
        message: `Port ${port} is already in use by another service — pick a different ${key}.`,
      } as HttpError;
    }
  }
}

/**
 * Read a single value from an app's `.env`.
 *
 * For values the dashboard generated and now needs itself — e.g. Kopia's
 * server password, so it can drive Kopia's own API rather than asking the
 * user to re-enter a password the dashboard chose.
 */
export function readAppEnvValue(serviceName: string, key: string): string | null {
  const resolved = resolveComposeFile(serviceName);
  if (!resolved?.appDir) return null;
  const envPath = path.join(resolved.appDir, '.env');
  if (!fs.existsSync(envPath)) return null;
  try {
    return parseEnvFile(envPath)[key] ?? null;
  } catch {
    return null;
  }
}
