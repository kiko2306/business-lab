export interface AuthAccessPayload {
  id: number;
  username: string;
  // Snapshot of the user's roles at token-issue time. Cheap reads (e.g. the
  // frontend) can trust this; anything that gates a real action re-checks the
  // database (see requireCapability) so a demotion isn't stale for the hour.
  roles: string[];
}

export interface AuthRefreshPayload {
  id: number;
}

export interface ServiceHealthCheck {
  enabled: boolean;
  type?: 'http';
  url?: string;
  interval?: number;
  timeout?: number;
}

export interface ServiceExposureEnvKeys {
  // Compose env var(s) that should receive the service's public URL, scheme
  // included — `https://<host>` (e.g. PAPERLESS_URL, OUTLINE_URL).
  url?: string[];
  // Compose env var(s) that should receive the bare public hostname, no
  // scheme (e.g. N8N_HOST, NEXTCLOUD_OVERWRITEHOST).
  host?: string[];
  // Compose env var(s) holding a separated allowed-hosts list that the public
  // hostname must be appended to (e.g. PAPERLESS_ALLOWED_HOSTS,
  // NEXTCLOUD_TRUSTED_DOMAINS).
  allowedHosts?: string[];
  // Separator for the `allowedHosts` lists. Defaults to ",". Nextcloud's
  // NEXTCLOUD_TRUSTED_DOMAINS is space-separated, so it sets " ".
  allowedHostsSeparator?: string;
  // Literal env values to set only while exposure is enabled — for reverse
  // proxy knobs that aren't derived from the hostname, e.g.
  // { N8N_PROTOCOL: 'https' }, { NEXTCLOUD_OVERWRITEPROTOCOL: 'https' }.
  staticOnExposure?: Record<string, string>;
  // Compose env var(s) that should receive the Docker bridge gateway IP while
  // exposure is enabled — for apps that need to trust the NPM container as a
  // reverse proxy by its source address (MeshCentral's tlsOffload, plan.md
  // §62.2). The gateway is host-specific and derived at start, so it can't be
  // a staticOnExposure literal.
  gatewayOnExposure?: string[];
}

// Marks a service that needs a config *file* touched (not just env) before it
// will accept proxied requests once exposed — see services/exposureConfigFiles.ts.
// Currently only Home Assistant (its http: block).

export interface ServiceAdditionalExposure {
  // Appended to the base hostname: <service>-<suffix>.<base-domain>.
  // Exactly one of `suffix` / `apex` per entry.
  suffix?: string;
  // Publish this hostname at the zone apex — the bare <base-domain>, with no
  // label. Cloudflare auto-flattens the proxied CNAME at the apex. Used for
  // the Home Page (plan.md §111); an app is not a managed apex by default.
  apex?: boolean;
  // Shown in the dashboard UI (exposure status, audit logs).
  label: string;
  // The compose ${VAR} name whose published host port this hostname should
  // forward to — required because a multi-container app publishes more than
  // one port, so "first port in the file" (the single-hostname default)
  // can't tell them apart. See getPublishedUpstreamPort.
  portEnvVar: string;
  // True if this upstream serves real gRPC (not grpc-web) alongside its REST
  // API on the same port — native clients need HTTP/2 end-to-end, which
  // plain proxy_pass doesn't provide. See buildGrpcAdvancedConfig in
  // npmClient.ts. Defaults to false (plain HTTP/1.1 proxying).
  grpc?: boolean;
  // Put this secondary hostname behind Authelia, like a primary exposure.
  //
  // Secondary hostnames are public by default and always were: they are
  // provisioned with `autheliaProtected: false` and excluded from the
  // access_control rules (`service_name NOT LIKE '%:%'`), because the first
  // ones existed for native clients that cannot follow a login redirect.
  // That default is right for a guest-facing page and wrong for an admin API
  // sharing an app with one, which is what `apps/hotel/` needs (plan.md §637).
  //
  // A gated secondary admits the *app's* own group — access is granted per
  // app, not per hostname — so the app itself must be Authelia-protected, or
  // that group is never created and only admins get in. services.test.ts
  // checks that pairing.
  autheliaProtected?: boolean;
  // Compose env var to receive this secondary hostname's own public
  // `https://` URL, for a sibling container in the same compose project that
  // needs to build a link to it — e.g. hotel-core emailing a guest a link to
  // the `checkin`/`pulse` secondaries it shares a project with (plan.md
  // §651). Unset for the common case where nothing else needs to know.
  urlEnvKey?: string;
}

// Groups services on the dashboard so the grid reads by function instead of
// as one flat list of 25+ cards.
export type ServiceCategory =
  | 'Networking & Security'
  | 'Monitoring & Management'
  | 'Media'
  | 'Backup & Storage'
  | 'Productivity'
  | 'Home Automation'
  | 'Development'
  | 'Wintouch Interop';

export interface ServiceMailEnvKeys {
  smtpHost?: string[];
  smtpPort?: string[];
  smtpUser?: string[];
  smtpPassword?: string[];
  /** Receives 'tls' | 'ssl' | 'none' as-is. */
  smtpEncryption?: string[];
  /**
   * Translate the encryption value before setting `smtpEncryption` keys.
   * Apps disagree on the vocabulary — Vaultwarden wants
   * starttls/force_tls/off, others want tls/ssl/none or true/false — and
   * passing our name through verbatim silently misconfigures them: the app
   * usually falls back to "no encryption" rather than erroring.
   */
  smtpEncryptionMap?: Partial<Record<'tls' | 'ssl' | 'none', string>>;
  /** Some apps want a boolean "use TLS" rather than a named scheme. */
  smtpTlsBoolean?: string[];
  /**
   * Env vars set only for the configured encryption mode, as
   * `{ mode: { KEY: value, … } }`. For apps that express encryption as one or
   * more booleans whose values differ by mode, where neither a single named
   * scheme (`smtpEncryptionMap`) nor one boolean (`smtpTlsBoolean`) is enough:
   * Paperless splits it across `PAPERLESS_EMAIL_USE_TLS` /
   * `PAPERLESS_EMAIL_USE_SSL`, n8n across `N8N_SMTP_SSL` / `N8N_SMTP_STARTTLS`
   * (both of which default to `true` in n8n — wrong for most servers, so both
   * have to be set explicitly). Only the entry for the active mode is applied.
   */
  smtpEncryptionFlags?: Partial<Record<'tls' | 'ssl' | 'none', Record<string, string>>>;
  fromAddress?: string[];
  fromName?: string[];
  imapHost?: string[];
  imapPort?: string[];
  imapUser?: string[];
  imapPassword?: string[];
  imapEncryption?: string[];
  /** Set verbatim whenever mail is configured — e.g. MAIL_ENABLED=true. */
  /**
   * Env vars that take the whole SMTP config as a single Symfony-style DSN
   * (`smtp://user:pass@host:port`) rather than one field each — Kimai's
   * `MAILER_URL`. Composed by buildMailEnvOverrides, credentials
   * percent-encoded, and `smtps://` for implicit TLS.
   */
  smtpDsn?: string[];
  staticWhenConfigured?: Record<string, string>;
}

export interface ServiceDefinition {
  name: string;
  label: string;
  description: string;
  icon: string;
  category: ServiceCategory;
  composePath: string;
  healthCheck: ServiceHealthCheck;
  exposureEnvKeys?: ServiceExposureEnvKeys;
  // See services/exposureConfigFiles.ts — service needs a config file edited
  // on exposure, beyond env overrides.
  exposureConfigFile?: boolean;
  // Compose env var(s) holding a random secret the app needs but can't
  // default (e.g. Vikunja's VIKUNJA_JWT_SECRET). When one of these is still
  // unset, the dashboard's config panel pre-fills it with a freshly
  // generated value so the user just has to hit Save. See services/appEnv.ts.
  autoGeneratedSecrets?: string[];
  // Compose env var(s) that are a plain boolean — the dashboard's config
  // panel renders a true/false choice instead of a free-text field.
  booleanEnvKeys?: string[];
  // Compose env var(s) the dashboard fills with a freshly generated random
  // secret the first time the service's config is saved, and never displays
  // — for tokens the user should neither see nor choose (e.g. Vaultwarden's
  // ADMIN_TOKEN). Implies the `autoGeneratedSecrets` behavior plus hidden.
  hiddenGeneratedSecrets?: string[];
  // Compose env var(s) hidden from the config panel like
  // `hiddenGeneratedSecrets`, but WITHOUT that field's auto-generate-if-blank
  // behavior — for a var that already has a working compose-level default
  // (e.g. a bundled DB's fixed username/database name) where a random value
  // would actively break something (the DB was already initialized with the
  // default, so a random username wouldn't match it) rather than just being
  // dead weight. Nothing to fill in, nothing to show; leave it unset.
  hiddenEnvKeys?: string[];
  // Compose env var(s) whose value the dashboard manages automatically and
  // shows read-only rather than as an editable field — currently the keys it
  // derives from the exposure hostname (e.g. Vaultwarden's DOMAIN, which has
  // to equal the public URL). The client never submits these.
  managedEnvKeys?: string[];
  // The app has no login of its own, so its compose publishes the port as
  // "${HOST_GATEWAY_IP:-0.0.0.0}:${<APP>_PORT}:<port>". NPM reaches apps via
  // the Docker bridge gateway, which the LAN cannot reach. The backend writes
  // HOST_GATEWAY_IP into the app's .env on every save and start; the key is
  // managed and hidden from the config panel.
  hostGatewayBind?: boolean;
  // Whether this service exposes a manageable admin account from the
  // dashboard (currently only Authelia's file-based users_database.yml —
  // see services/autheliaUsers.ts).
  supportsAdminUserManagement?: boolean;
  // Other SERVICES keys (separate compose projects) that must already be
  // running before this one can start — e.g. an app that authenticates
  // against Authelia's OIDC provider needs Authelia up first. Enforced:
  // starting with one of these down is refused (services/executor.ts).
  dependsOn?: string[];
  // Other SERVICES keys this app needs to do its job, but not to boot. The
  // containers come up either way and the app works on its LAN port, so this
  // never blocks a start — the dashboard lists them and warns when one is
  // down. Kept separate from dependsOn deliberately: gating start on these
  // would make "the reverse proxy is stopped" mean "nothing can be started".
  requires?: string[];
  // Docker networks this service's compose file declares as `external: true`
  // — the way two compose projects share one network, since each project
  // otherwise namespaces its own. Compose refuses to start a project whose
  // external network does not exist yet, so the executor creates any listed
  // here (idempotently) before `compose up`. Currently only `crowdsec-lapi`,
  // which joins Nginx Proxy Manager to CrowdSec's local API for the Lua
  // bouncer's decision stream (§119) without publishing LAPI to the LAN.
  externalNetworks?: string[];
  // The host port this service listens on when it runs with
  // `network_mode: host` (currently Home Assistant, which needs host
  // networking for its zeroconf/SSDP/DHCP discovery). Such a service
  // publishes nothing — its compose file has no `ports:` mapping for
  // getPublishedUpstreamPort to read — but it is still reachable on the host
  // at a fixed port, so declaring it here keeps exposure, the health check
  // and the dashboard's "Open" link working. Unset for every bridged service,
  // where the compose file remains the source of truth.
  hostNetworkPort?: number;
  // Disambiguates which published port is the primary exposure's upstream,
  // for services whose compose file publishes more than one port where the
  // web UI isn't simply the first one listed — e.g. Pi-hole publishes DNS
  // (53/tcp, 53/udp) before its web port, so "first port in the file" (the
  // default getPublishedUpstreamPort behavior — see its docstring) would
  // pick DNS instead. Unset for every service with just one published port.
  exposurePortEnvVar?: string;
  // This service runs a database that must be dumped before its files are
  // backed up — copying a live Postgres or MariaDB data directory can restore
  // torn. Only the engine and the compose service name are declared:
  // credentials are read from the running container, so a password rotated in
  // the dashboard cannot leave a stale copy here. See services/appDumps.ts.
  //
  // SQLite apps need no declaration — they are discovered by file header.
  backup?: {
    engine: 'postgres' | 'mariadb' | 'mysql';
    /**
     * Compose service name of the database container, e.g. 'itflow-db'.
     */
    service: string;
  };
  // Which of this service's env vars receive the global mail settings (see
  // services/mailEnv.ts). Declaring them here means SMTP/IMAP credentials are
  // configured once in the dashboard instead of pasted into every app that
  // sends email — and rotating the mailbox password is a single edit.
  mailEnvKeys?: ServiceMailEnvKeys;
  // Public subdomain to expose this service under, when it should differ
  // from the service's own key. The service name is an internal identity
  // (compose project, app directory, registry key); the hostname is a UX
  // decision, and the two shouldn't be forced to match. e.g. the browser
  // terminal is implemented with wetty but lives at ssh.<base-domain>,
  // because that is what a person looks for. Applies to the primary hostname
  // and is the stem for any additionalExposures. Unset = use the service name.
  exposureSubdomain?: string;
  // Secondary public hostnames this service needs beyond its primary one —
  // e.g. NetBird VPN's dashboard is a static SPA with no server-side proxy,
  // so its management API needs its own directly-reachable hostname.
  // Provisioned/torn down automatically alongside the primary exposure.
  additionalExposures?: ServiceAdditionalExposure[];
  // URL path where the app's web UI actually lives, when it isn't the bare
  // root — appended to the public URL for the dashboard "open" link (and any
  // future exposure health check). e.g. Pi-hole serves its admin UI under
  // `/admin`, so its bare hostname just 403s / redirects. Leading slash, no
  // trailing slash; unset for the common "UI is at /" case.
  webPath?: string;
  // URL path a native mobile/desktop client should be pointed at — distinct
  // from `webPath` (a browser UI redirect) because some clients need the API
  // root spelled out explicitly rather than the bare hostname (e.g. Vikunja's
  // apps expect `<host>/api/v1`, not `<host>/`). Surfaced on the card so a
  // user setting up a client doesn't have to go dig it out of the docs.
  // Unset for apps with no such client, or where the bare hostname is enough.
  clientApiPath?: string;
  // A real, dedicated first-party mobile app exists for this service — shown
  // on the card as a small platform badge so an operator knows there's
  // something to hand a user besides the browser. Deliberately narrow:
  // published/maintained by the same project (or, for Vaultwarden, the
  // Bitwarden apps it's explicitly compatible with), not any third-party
  // community client a generic protocol (WebDAV, Subsonic, RSS) happens to
  // support — see plan.md §663 for the app-by-app research and the apps this
  // excluded on that basis (Pi-hole, Navidrome, Paperless-ngx, BookStack,
  // Kimai, Uptime Kuma, n8n, Twenty, OnlyOffice here). Omit both, or the
  // whole field, for an app with no such app.
  mobileApps?: { android?: boolean; ios?: boolean };
  // Keep this app off the public Home Page even when it is running and
  // exposed. For an app whose exposure exists only to serve another app, not
  // a person — OnlyOffice is reachable so the remote browser can load the
  // editor Nextcloud embeds, but it is infrastructure, not a destination.
  // The `homepage.*` labels stay mandatory regardless (services.test.ts).
  hideFromHomePage?: boolean;
  // Every exposed app requires an Authelia login by default — this flag is
  // the named exception. Set on `authelia` (it can't forward-auth-gate its own
  // login page) and on apps that can't hide their own login form. Not
  // user-configurable per app — see isAutheliaProtectionRequired in services.ts.
  skipAutheliaProtection?: boolean;
  // Behind Authelia, but for every signed-in user rather than a per-app grant:
  // its access_control rule has no subject, it gets no `app-<name>` group and
  // no row in the Users page's app picker. Set on `homepage` (plan.md §913) —
  // the start page every account lands on, which lists every exposed app.
  autheliaAllUsers?: boolean;
  // This app serves a non-HTTP LAN protocol (Samba/SMB on 445) that the
  // Cloudflare Tunnel + Nginx Proxy Manager path cannot carry (§0 principle
  // 1). It publishes a host port, so getPublishedUpstreamPort would otherwise
  // report it as exposable — this flag makes the dashboard refuse to offer or
  // enable public exposure for it. It still gets no Home Page tile (that
  // keys off a provisioned exposure, which can never happen here).
  lanOnly?: boolean;
  // A policy call, not a protocol one: this app *can* be carried by the
  // tunnel + NPM path, but it's a keys-to-the-kingdom gateway (Guacamole's
  // RDP/VNC/SSH to every overlay host behind one login; Pi-hole's DNS admin)
  // that shouldn't sit on the public Cloudflare Tunnel even behind Authelia.
  // Reach it over the NetBird/Tailscale overlay instead. Same enforcement
  // shape as `lanOnly` (dashboard refuses to offer or enable exposure), but a
  // distinct reason so "shouldn't" doesn't blur into "can't" (plan.md §210.3).
  overlayOnly?: boolean;
  // Named Authelia groups this app's forward-auth rule requires, on top of
  // the synthetic per-user `app-<name>` group the dashboard manages (plan.md
  // §151/§152). Most apps need none — "is this user allowed this app" is the
  // whole check. Declare one only where the app itself keys behaviour off an
  // Authelia group. Surfaced in the Users & roles app-access picker so the
  // operator sees what a grant implies. Optional, so not in the mandatory
  // `homepage.*` registry test.
  autheliaGroups?: string[];
  // This app logs in against Authelia's own OIDC provider instead of showing
  // its own login form on top of Authelia's (plan.md §216/§217/§270). The
  // dashboard registers a matching confidential client in Authelia's
  // `identity_providers.oidc.clients` on every exposure change — see
  // services/autheliaOidcClients.ts. `redirectPaths` are paths on the app's
  // own public hostname (the sync prepends `https://<hostname>`), so this
  // stays domain-agnostic. `secretEnvKey` must also be in
  // `autoGeneratedSecrets` so its value is filled with no user step.
  /**
   * Path regexes on this app's hostname that Authelia must let through
   * *unauthenticated*, emitted as a `bypass` rule ahead of the app's own
   * `one_factor` rule (Authelia is first-match-wins).
   *
   * Only for APIs that native clients hit with their own credentials, where a
   * 401-redirect-to-login-portal is something the client cannot use (plan.md
   * §415/§423). Each entry widens the public surface of a *publicly exposed*
   * app, so they are written as narrowly as the client allows — anchored, and
   * never a bare prefix that would also admit a registration or admin path.
   */
  /**
   * Secret-shaped keys whose value the config panel must show rather than
   * mask, because the human has to copy it somewhere (ntfy's subscriber
   * credentials go into the phone app). The `*_ADMIN_PASSWORD` convention
   * covers app logins automatically; this is for the cases it does not
   * (plan.md §428).
   */
  readableSecrets?: string[];
  autheliaBypassPaths?: string[];
  oidcClient?: {
    redirectPaths: string[];
    secretEnvKey: string;
    // Defaults to openid/profile/email; override only if the app needs more
    // (e.g. 'groups').
    scopes?: string[];
    // Some apps' OIDC libraries send a PKCE challenge and/or authenticate at
    // the token endpoint with HTTP Basic instead of a POST body — Mealie's
    // authlib client does both (§274). Left unset, the Authelia client is
    // rendered with no PKCE requirement and `client_secret_post`, which is
    // what Vikunja and Mealie use.
    requirePkce?: boolean;
    tokenEndpointAuthMethod?: 'client_secret_post' | 'client_secret_basic';
    // Runtime env that points the app at Authelia's OIDC provider, injected
    // at start the same way `exposureEnvKeys` are — merged over the shell
    // environment for `docker compose up`, never persisted (see
    // services/exposureEnv.ts). Value tokens substituted at start:
    //   {ISSUER}        https://<authelia hostname>
    //   {CLIENT_ID}     the service name
    //   {CLIENT_SECRET} the app's own secretEnvKey value, from its .env
    //   {PUBLIC_URL}    https://<this app's exposed hostname>
    appEnv?: Record<string, string>;
    // Vikunja never checks for an existing Authelia session on page load —
    // it only starts the OIDC flow on its own login button click, so a
    // browser with a live Authelia session still sees Vikunja's login page
    // every visit. Vikunja supports a `?redirectToProvider=<key>` query
    // param that skips straight to that redirect (plan.md §555); this flag
    // has NPM prepend a `location = /` block that 302s a bare `/` visit
    // (only) to `?redirectToProvider=authelia`, so an existing session lands
    // the user straight in the app with no visible login page.
    autoRedirect?: boolean;
  };
}

export type ServiceState = 'running' | 'stopped' | 'starting' | 'error' | 'unknown';

// A container's published host port, read live from `docker ps` rather than
// parsed from the compose file — so it reflects what's actually bound right
// now and covers every container in a multi-container project.
export interface ServicePortMapping {
  hostPort: string;
  containerPort: string;
  protocol: string;
}

export interface ServiceStatusPayload {
  name: string;
  label?: string;
  description?: string;
  icon?: string;
  category?: ServiceCategory;
  state: ServiceState;
  healthy: boolean;
  lastChecked?: Date;
  error?: string;
  adminUserManagementSupported?: boolean;
  dependsOn?: string[];
  requires?: string[];
  // Image refs (`repo:tag@sha256:…`) the last self-update (§209) pinned into
  // the app's managed docker-compose.override.yml — what's actually
  // installed, surfaced on the card as a version-info badge.
  pinnedImages?: string[];
  // Non-`latest` tags baked into the app's own docker-compose.yml (compat
  // pin, e.g. Guacamole/guacd matching versions) — informational, no action.
  versionPinned?: string[];
  ports?: ServicePortMapping[];
  // The service's public hostname, only when exposure is enabled and
  // provisioned successfully — null/absent otherwise, including for
  // services with no published port to expose in the first place.
  exposedHostname?: string | null;
  // URL path suffix for the app's web UI when it isn't at the bare root
  // (e.g. Pi-hole's `/admin`) — the dashboard appends it to the "open" link.
  webPath?: string;
  // URL path a native mobile/desktop client should connect to, when it
  // differs from the browser UI (services.ts `clientApiPath`) — e.g.
  // Vikunja's apps need `<host>/api/v1` spelled out. Absent when the app has
  // no such client.
  clientApiPath?: string;
  // A dedicated first-party mobile app exists for this service (services.ts
  // `mobileApps`) — surfaced as a small platform badge.
  mobileApps?: { android?: boolean; ios?: boolean };
  // Published host port of the app's web UI (the exposurePortEnvVar one when
  // set — e.g. NPM's admin :81, not its proxy :80), while running. Lets the
  // dashboard offer a LAN link even when the app isn't publicly exposed.
  webPort?: number | null;
  // Registry-declared exposure ceiling (services.ts) — never on the public
  // tunnel regardless of getExposability(). Lets the card label a LAN/overlay
  // link with why it isn't a public one.
  lanOnly?: boolean;
  overlayOnly?: boolean;
  // This service's `additionalExposures` (services.ts) that are live right
  // now — secondary hostnames a native client needs instead of the primary
  // one, e.g. NetBird's mobile/desktop app configures itself against the
  // Management API hostname, not the browser dashboard's. Only entries with
  // a provisioned hostname are included (same rule as `exposedHostname`).
  additionalExposureUrls?: { label: string; hostname: string }[];
}

export interface ServiceStatusSummary {
  total: number;
  running: number;
  stopped: number;
  error: number;
  starting: number;
}

export interface ServiceStatusResponse {
  timestamp: Date;
  services: ServiceStatusPayload[];
  summary: ServiceStatusSummary;
  // Host-wide, not per-service — a LAN/overlay-only app's access link
  // targets this instead of the dashboard's own (possibly public) hostname.
  hostLanIp?: string | null;
}

export interface ResolvedComposeFile {
  projectName: string;
  appDir: string;
  composeFile: string | null;
  // The `-f` flags for a `docker compose` command: the base compose file, plus
  // the dashboard-managed `docker-compose.override.yml` when it exists (image
  // pins from the last self-update, §209 — services/composeOverride.ts). Empty string
  // when there is no compose file. Use this for command strings; keep reading
  // `composeFile` for parsing the app's own compose content.
  composeArgs: string;
}

/** A thrown error shape used across route handlers for consistent HTTP responses. */
export interface HttpError {
  statusCode?: number;
  message: string;
  details?: unknown;
  code?: string;
  stderr?: string;
}

export interface ExposureGlobalConfig {
  baseDomain: string;
  npmApiUrl: string;
  npmEmail: string;
  npmPassword: string;
  cloudflareAccountId: string;
  cloudflareZoneId: string;
  cloudflareTunnelId: string;
  cloudflareApiToken: string;
}

export interface ServiceExposureRow {
  service_name: string;
  enabled: boolean;
  hostname: string | null;
  upstream_scheme: string;
  upstream_host: string | null;
  upstream_port: number | null;
  websocket: boolean;
  npm_host_id: number | null;
  cf_hostname_id: string | null;
  status: string;
  last_error: string | null;
  updated_at: Date;
}

export interface ExposureProvisionResult {
  attempted: boolean;
  success?: boolean;
  warning?: string;
  hostname?: string;
}
