# Changelog

All notable changes to Business Lab are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning is
[semantic](https://semver.org/) but pre-1.0, so a **minor** bump marks a new
user-facing feature or a breaking change and a **patch** bump marks a fix or a
small internal change. `MAJOR` stays `0` until a `1.0.0` is declared
deliberately.

The version string shown in the dashboard footer lives in the repo-root
`VERSION` file, which the backend reads live (bind-mounted) and serves at
`GET /version` (plan.md §343). `scripts/bump-version.sh` writes `VERSION`,
this file, and the README line together; the `package.json` version fields
are frozen and unused.

## [0.175.2] — 2026-12-01

### Changed

- API reference is now docs/openapi.json, generated from the routes and checked for drift in CI

## [0.175.1] — 2026-12-01

### Added

- OpenAPI generator that walks the Express routes and Joi schemas (backend/src/openapi)

## [0.175.0] — 2026-12-01

### Security

- Control-plane backups are now encrypted with the Kopia repository password and carry the sealing key, so a restore on new hardware can open stored secrets; restore also no longer double-seals secret settings (#26).

## [0.174.0] — 2026-12-01

### Added

- NPM proxy log for an exposed app, from its service card (audit:view)

## [0.173.52] — 2026-12-01

### Fixed

- Stopping an app removes its public address right away

## [0.173.51] — 2026-12-01

### Fixed

- A failed exposure teardown is retried, and simultaneous tunnel changes no longer overwrite each other

## [0.173.50] — 2026-12-01

### Security

- Newsletter sign-ups need email confirmation, and opted-out addresses stay opted out

## [0.173.49] — 2026-12-01

### Changed

- The recovery page checks its input and asks before resetting a password

## [0.173.48] — 2026-12-01

### Security

- Logging out always ends the session, even with an expired sign-in

## [0.173.47] — 2026-12-01

### Fixed

- A failed app-account setup is retried at the next login

## [0.173.46] — 2026-12-01

### Fixed

- Logout and two-factor calls refresh an expired session instead of failing

## [0.173.45] — 2026-12-01

### Security

- Dozzle reads Docker through a read-only proxy and stays off the tunnel; Home Page no longer mounts the Docker socket

## [0.173.44] — 2026-12-01

### Security

- The web terminal is reachable only through Authelia, and its host key is restricted

## [0.173.43] — 2026-12-01

### Security

- Scrutiny, Stirling-PDF and IT-Tools are no longer reachable from the LAN without Authelia

## [0.173.42] — 2026-12-01

### Fixed

- The Authelia admin is always the oldest Webmaster

## [0.173.41] — 2026-12-01

### Security

- Usernames are unique ignoring case, and login accepts any case

## [0.173.40] — 2026-12-01

### Changed

- Nginx Proxy Manager and Paperless use the standard compose file name

## [0.173.39] — 2026-12-01

### Fixed

- A failed background task is logged instead of restarting the backend

## [0.173.38] — 2026-12-01

### Added

- Content has its own tile on the Home page

## [0.173.37] — 2026-12-01

### Security

- First-run setup can no longer create two Webmasters at once

## [0.173.36] — 2026-12-01

### Security

- Users can no longer change their own features, and startup logs need app control

## [0.173.35] — 2026-12-01

### Changed

- One shared helper runs one-off compose scripts, with a clear timeout message

## [0.173.34] — 2026-10-21

### Fixed

- Auto-restart accepts Uptime Kuma 'pending' as confirmation, so a real NetBird or Tailscale outage restarts on time

## [0.173.33] — 2026-10-21

### Fixed

- Auto-restart no longer counts a NetBird probe that fails at Cloudflare while NetBird itself answers

## [0.173.32] — 2026-10-20

### Fixed

- Public Uptime Kuma monitors retry 5 times before alerting, so Cloudflare peak-hour latency stops sending Down/Up pushes

## [0.173.31] — 2026-10-14

### Fixed

- Content: when the AI provider is busy, a draft is retried once and then written by another provider that has a key, instead of failing straight away.

## [0.173.30] — 2026-10-14

### Fixed

- Backups: the two Destination boxes now always agree — picking a kind in one updates the other.

## [0.173.29] — 2026-10-14

### Fixed

- Backups: the main Destination box names the saved kind (WebDAV, NFS, FTP, FTPS) instead of showing blank.

## [0.173.28] — 2026-10-14

### Fixed

- On the sign-in page, "Locked out?" and "Lost your authenticator?" open on the first press: leaving an empty field no longer flashes an error that moved them.

## [0.173.27] — 2026-10-14

### Fixed

- An update that restarts the dashboard backend now recreates the changed apps after the restart, so new app settings are filled in without a manual stop/start.

## [0.173.26] — 2026-10-14

### Fixed

- Administrador total accounts are Mealie admins when they sign in through Authelia, including accounts Mealie had already created as plain users

## [0.173.25] — 2026-10-14

### Fixed

- The AI key test and save results read in the page's language

## [0.173.24] — 2026-10-14

### Fixed

- Mealie can save again: its data folder is opened to Mealie's own user before each start, so sign-ins and recipe imports no longer fail on a read-only database

## [0.173.23] — 2026-10-14

### Changed

- Content drafts on a Google key use gemini-3.6-flash, which answers when the newer 3.8-flash is overloaded

## [0.173.22] — 2026-10-14

### Fixed

- The ntfy topic hint no longer shows stray backticks

## [0.173.21] — 2026-10-14

### Fixed

- On a laptop the Users table no longer splits dates and action buttons mid-word

## [0.173.20] — 2026-10-14

### Removed

- A webmaster-only route guard left unused since the Unpin button went, and wording that still pointed at that button

## [0.173.19] — 2026-10-14

### Fixed

- Promoting an App user to Admin shows and saves the features in the same edit

## [0.173.18] — 2026-10-14

### Fixed

- ntfy alert switches grey out Test at once and say they are saving; the topic hint no longer claims anyone can read it

## [0.173.17] — 2026-10-14

### Fixed

- An app with nothing to configure no longer shows a Save button

## [0.173.16] — 2026-10-14

### Fixed

- Back up now on an app that keeps no data explains why instead of a generic English failure

## [0.173.15] — 2026-10-14

### Fixed

- Home's backup badge is green when the last backup is recent, yellow only when one was missed

## [0.173.14] — 2026-10-14

### Fixed

- Starting or stopping an app confirms it in the page's language

## [0.173.13] — 2026-10-14

### Fixed

- A rate-limited request says so in the page's language instead of English

## [0.173.12] — 2026-10-14

### Fixed

- Find devices names this server's own row with its host name instead of "Unknown"

## [0.173.11] — 2026-10-14

### Fixed

- New two-factor set-ups appear as "Business Lab" in the authenticator app, not the old "Homelab Management"

## [0.173.10] — 2026-10-14

### Removed

- The CrowdSec stale-bouncer cleanup: CrowdSec refuses to delete its auto-created per-IP bouncer rows, so it never removed anything while logging that it had

## [0.173.9] — 2026-10-14

### Fixed

- The confirm before stopping a public app names the app on its button instead of a raw {{label}}

## [0.173.8] — 2026-10-14

### Fixed

- Content drafts and Mealie recipe parsing work again with a Gemini or Groq key: both providers' withdrawn models are replaced, and a provider error now shows its real message

## [0.173.7] — 2026-10-13

### Fixed

- The Installed and app-store chips in an app's settings window are readable in light mode

## [0.173.6] — 2026-10-13

### Fixed

- Tapping anywhere on an app-access row in Users ticks its box, not only its label text

## [0.173.5] — 2026-10-13

### Fixed

- The unsubscribe page says it could not reach the server when the backend is down, instead of a generic failure

## [0.173.4] — 2026-10-13

### Fixed

- Starting an app again after a failed start publishes its port instead of running unreachable

## [0.173.3] — 2026-10-13

### Fixed

- Media apps start even when their shared folder was left root-owned

## [0.173.2] — 2026-10-13

### Fixed

- Updates now also refresh the self-update watchdog and its Docker proxy

## [0.173.1] — 2026-10-13

### Fixed

- Daily and weekly scheduled backups no longer skip every other run

## [0.173.0] — 2026-10-13

### Added

- Cloudflare edge rule blocks secret-file and PHP exploit probes; the deployment checklist shows its state

## [0.172.1] — 2026-10-13

### Changed

- Logging in at the Authelia portal directly now lands on the Home Page

## [0.172.0] — 2026-10-13

### Changed

- Home Page now asks for a login (any signed-in account), at its own address and the bare domain

## [0.171.9] — 2026-10-13

### Changed

- CrowdSec: exploit attempts are banned for a day at first, not 4 hours

## [0.171.8] — 2026-10-13

### Fixed

- CrowdSec: old proxy bouncer registrations left by each proxy restart are removed automatically

## [0.171.7] — 2026-10-13

### Fixed

- Lists keep their rows across refreshes instead of rebuilding them all

## [0.171.6] — 2026-10-13

### Changed

- Internal: per-app backups are their own panel component, out of the 840-line app card

## [0.171.5] — 2026-10-13

### Changed

- Internal: the per-app after-start steps live in their own file, out of the 1300-line service runner

## [0.171.4] — 2026-10-13

### Changed

- Internal: one shared builder for the one-off container commands eleven services ran by hand

## [0.171.3] — 2026-10-13

### Fixed

- Auth: token checks accept only the HS256 algorithm the tokens are signed with

## [0.171.2] — 2026-10-13

### Fixed

- Backups: a scheduled run lasting over an hour no longer starts a second run beside itself

## [0.171.1] — 2026-10-09

### Fixed

- Content: a saved draft with trailing whitespace no longer shows Save as active; the brief box shows a character counter near its 4000 limit

## [0.171.0] — 2026-10-09

### Added

- Paperless copies each new document to the share's paperless-archive folder

## [0.170.0] — 2026-10-09

### Added

- Stirling-PDF folder scanning: PDFs dropped in the share's to-stirling-compress folder come out compressed in from-stirling

## [0.169.6] — 2026-10-08

### Security

- Health check mounts one host file instead of the whole host root

## [0.169.5] — 2026-10-08

### Changed

- Settings routes split into one router per topic (no behaviour change)

## [0.169.4] — 2026-10-08

### Changed

- Comment: why the bare API route prefix stays (API_URL deployments)

## [0.169.3] — 2026-10-08

### Changed

- Post-start reconcilers run only for the app being started

## [0.169.2] — 2026-10-08

### Fixed

- Cloudflare and AI key checks use the shared HTTP client (no key in timeout errors)

## [0.169.1] — 2026-10-08

### Security

- Authenticate once per request on /services instead of twice

## [0.169.0] — 2026-10-08

### Security

- Angular 18 → 21 for the dashboard (closes four high-severity advisories)

## [0.168.0] — 2026-10-08

### Security

- Refresh tokens rotate on every refresh; replaying a spent token revokes the user's sessions

## [0.167.6] — 2026-10-08

### Security

- Cap child-process and HTTP response output at 4 MB

## [0.167.5] — 2026-10-08

### Changed

- Cloudflare token, NPM, mail, backup and AI-provider secrets are now encrypted at rest in the database

## [0.167.4] — 2026-10-08

### Changed

- nodemailer 6 to 10, closing the last high-severity advisory

## [0.167.3] — 2026-10-08

### Changed

- Database query helper uses pool.query directly

## [0.167.2] — 2026-10-08

### Fixed

- Update branch name can no longer start with a dash, so it cannot reach git as a flag

## [0.167.1] — 2026-10-08

### Performance

- nginx only sends Connection: upgrade on a real WebSocket handshake now, so ordinary API calls reuse the upstream connection instead of opening a new one each time (plan.md §888).

## [0.167.0] — 2026-10-08

### Fixed

- The API now finishes its schema migrations before it listens, so a request in the first moments of a boot cannot hit a missing table; an oversized body answers 413 and a malformed one 400, instead of both reporting an internal error (plan.md §887).

## [0.166.9] — 2026-10-08

### Fixed

- The HTTP health probe now destroys its request on a timeout instead of leaking a connection per status tick against an app that accepts but never answers (plan.md §886).

## [0.166.8] — 2026-10-08

### Security

- Pin both docker-socket-proxy instances to v0.5.0 instead of latest — the only boundary between the dashboard and the host Docker daemon should not change image without review (plan.md §885).

## [0.166.7] — 2026-10-08

### Security

- The recovery-mode localhost gate now reads the socket's peer address instead of the proxy-derived req.ip, so no forwarding header can claim loopback (plan.md §883).

## [0.166.6] — 2026-10-08

### Security

- One dashboard account per email address: a unique index on lower(email), lowercasing on every write, and a 409 instead of two accounts quietly sharing one login in every no-SSO app (plan.md §882).

## [0.166.5] — 2026-10-08

### Security

- Stream tickets now come from crypto.randomUUID() instead of Math.random(), and the live-status stream no longer accepts an access token in the query string, where nginx logged it (plan.md §881).

## [0.166.4] — 2026-10-08

### Security

- Access tokens now carry a purpose claim that is checked on verify: a refresh token could otherwise be presented as a Bearer token on a deployment where JWT_REFRESH_SECRET is unset, bypassing logout for its full 7 days (plan.md §880).

## [0.166.3] — 2026-10-08

### Changed

- Delete four exported functions nothing called, three Phase-A container scripts the dashboard replaced, and a superseded NetBird write-up; drop the export keyword from eight functions used only inside their own file (plan.md §877).

## [0.166.2] — 2026-10-08

### Performance

- Cache the per-service compose/pin reads and the system-health reading: a status pass made roughly 150 synchronous file reads across the registry every 15 s, and /health/system ran two queries plus two df spawns on every 5 s poll per open tab (plan.md §876).

## [0.166.1] — 2026-10-08

### Security

- Bump proxy-addr, joi and qs: the proxy-addr advisory (IP spoofing via an IPv4-mapped IPv6 trust subnet) lands on the trust-proxy hop every rate limiter and the recovery-mode localhost gate read (plan.md §875).

## [0.166.0] — 2026-10-08

### Security

- Only a webmaster can grant the webmaster role, or reset or delete a webmaster's account — an admin holds users:manage by default and could otherwise promote a second account and sign in as it (plan.md §873 item 1).

## [0.165.20] — 2026-10-08

### Added

- DocuSeal copies signed PDFs to the signed folder on the Samba share

## [0.165.19] — 2026-10-08

### Added

- Jellyfin, Navidrome and Immich read media, music and photos dropped into the Samba share

## [0.165.18] — 2026-10-08

### Fixed

- Deleting a user now locks their Samba and other app-specific logins

## [0.165.17] — 2026-10-08

### Added

- Users page: grants waiting for a password are labelled

## [0.165.16] — 2026-10-07

### Fixed

- Watchdog probe-failed audit rows keep the Uptime Kuma verdict (it sat after the IP list and got clipped)

## [0.165.15] — 2026-10-07

### Fixed

- Audit log: rows with a long resource (the watchdog's probe-failed, with its resolved IPs) were silently dropped; now clipped to fit

## [0.165.14] — 2026-10-07

### Fixed

- Audit logs: filtering by a dotted action such as critical-service.probe-failed no longer fails with 422

## [0.165.13] — 2026-10-07

### Added

- Find devices: this server first, unrecognised devices set apart

## [0.165.12] — 2026-10-07

### Fixed

- Update now retries apps that failed to update, and a failed build

## [0.165.11] — 2026-10-07

### Changed

- Audit logs: filters in a form, row range, retention and time zone, dates as instants

## [0.165.10] — 2026-10-07

### Changed

- Access denied: signed-in account, other-account button, enabled submit, focus, shared card

## [0.165.9] — 2026-10-07

### Changed

- Unsubscribe: failures translated, Try again, 15 s timeout, 429 message

## [0.165.8] — 2026-10-07

### Changed

- Audit logs: loading, failed and empty are distinct, announced states

## [0.165.7] — 2026-10-07

### Changed

- Audit logs: Result first, actions as plain sentences, resource wraps

## [0.165.6] — 2026-10-06

### Changed

- The unsubscribe page now says whose emails they are, offers Subscribe again if you tapped by mistake, sits in the shared card and no longer points a customer at the admin sign-in

## [0.165.5] — 2026-10-06

### Changed

- Advert emails now say whose list you are on and carry a List-Unsubscribe header so mail apps can offer their own one-click unsubscribe; the API can say who is sending and undo a mistaken unsubscribe

## [0.165.4] — 2026-10-06

### Fixed

- Opening an unsubscribe link no longer unsubscribes anyone: the page now asks, and only a tap on its button ends the emails, so a mail scanner that opens the link cannot remove a customer

## [0.165.3] — 2026-10-06

### Changed

- Content opens on its task (the Generate box is open on arrival, and Drafts too when there are some) and asks What should the post say? instead of Brief

## [0.165.2] — 2026-10-06

### Changed

- Content page: Generate announces its wait and keeps keyboard focus, a missing AI key is explained beside the button with a link to Settings, a new draft opens and takes the cursor, Save and Delete leave the cursor somewhere sensible, a failed draft list offers Try again, and errors are always in your language

## [0.165.1] — 2026-10-06

### Changed

- A content email that reached most but not all subscribers is now a warning with the number who missed it, and the draft keeps a line saying so until the next send

## [0.165.0] — 2026-10-06

### Added

- Content drafts lead with Copy, and the email send is now called Email to subscribers: its confirm names how many people get it, the subject and a preview of the text, warns if the draft already went out, and each sent draft shows Sent date to N

## [0.164.1] — 2026-10-06

### Changed

- A content draft now remembers when it was emailed and to how many people, and the API can say what a send would do (subject and recipient count) before it happens

## [0.164.0] — 2026-10-06

### Added

- Content has a Subscribers panel: see everyone on the email list with their status, add an address by hand, and remove one. Adding never overrides someone who unsubscribed

## [0.163.23] — 2026-10-06

### Fixed

- Publishing a draft you have edited but not saved now saves your edit first and emails that text, instead of silently emailing the old saved copy; a cleared draft cannot be published

## [0.163.22] — 2026-10-06

### Changed

- Utils is gone from the menu and Home: server health is on Home, the network scan is in Settings, and an old /utils link lands on Home

## [0.163.21] — 2026-10-06

### Changed

- The network scan moves from Utils to Settings (Find devices on your network): it keeps keyboard focus, announces the wait and the result, shows failures beside the button, and needs the settings permission

## [0.163.20] — 2026-10-06

### Changed

- Home shows server health as plain sentences and bars, with a state word per row, a checked-at time and Try again (replaces the Utils page's health text)

## [0.163.19] — 2026-10-06

### Added

- Tailscale/NetBird watchdog writes each failed probe, restart, give-up and recovery to the Audit log, with the error, timing, resolved address and Uptime Kuma's verdict

## [0.163.18] — 2026-10-03

### Changed

- Updates: the page opens with its panel open, leads with one status line that reads the latest run as well as the check, badges are 13px, and a routine update's confirm is no longer danger red

## [0.163.17] — 2026-10-03

### Changed

- Updates: progress is a live status line with a step count and a leave-this-page-open note, focus stays on the page through each step, and disabled buttons point at the progress

## [0.163.16] — 2026-10-03

### Changed

- Updates: toasts, the failed-check line and the progress detail no longer show the server's English; the raw text sits behind Technical details

## [0.163.15] — 2026-10-03

### Changed

- Updates: the confirm says that changed apps are updated too and that no backup is made first, pointing at the Backups page

## [0.163.14] — 2026-10-03

### Changed

- Updates: a failed update says what state the dashboard and apps are in, keeps the raw output behind Technical details, a retry after a failed build now rebuilds instead of reporting up to date, and a run with failed apps names them

## [0.163.13] — 2026-10-03

### Changed

- Sign-in: one shared card for login, setup, set-password and recovery, centred on every width (it sat 12px left), recovery no longer a separate design

## [0.163.12] — 2026-10-03

### Changed

- Sign-in: show-password buttons, the 8-character rule stated up front, the cursor starts in the first field, and text fields are 44px tall on a phone

## [0.163.11] — 2026-10-03

### Changed

- Sign-in: a failed set-password or setup is said inside the card, a dead invitation link has a full-width Back to sign in, and setup flags a password mismatch under the field

## [0.163.10] — 2026-10-03

### Changed

- Sign-in: a Locked out? line on the login page names the way back in, and /recovery says it only works on the box itself instead of answering 403

## [0.163.9] — 2026-10-03

### Changed

- Sign-in: a failed sign-in is announced, in your own language, says what to try, and puts the cursor back in the field (also set-password and setup)

## [0.163.8] — 2026-10-02

### Users

- Users: roles have plain names and a line saying what they are, and an admin's features start from a preset (Everything, Day to day, View only)

## [0.163.7] — 2026-10-02

### Account

- Account: set up two-factor from a phone: open-in-app link, copy key, named QR, focus kept after each step

## [0.163.6] — 2026-10-02

### Changed

- On a phone, buttons are 44px tall and checkboxes have a 44px tappable row; desktop density is unchanged (dashboard, Tally and the hotel apps share the rule)

## [0.163.5] — 2026-10-02

### Account

- Account: the two-factor panel is open on arrival, and the page says "two-factor" and "setup" instead of TOTP and enrolment

## [0.163.4] — 2026-10-02

### Changed

- Account: the recovery-codes screen leads with "Save these now", says 2FA is on once instead of three times, sets the codes in neutral ink, and holds Done until they are copied, downloaded or marked stored

## [0.163.3] — 2026-10-02

### Fixed

- Account: a wrong 2FA code is shown beside its field, announced to screen readers, in your own language and saying what to try, instead of a silent banner at the top of the page

## [0.163.2] — 2026-10-02

### Changed

- Turning off two-factor sign-in now needs a code from the app or a recovery code (never the account password) and asks for confirmation first

## [0.163.1] — 2026-10-02

### Fixed

- Shared theme: control edges and the focus ring now meet 3:1 (a solid 2px ring on everything focusable, and visible borders on inputs, selects and unchecked boxes), in the dashboard, Tally and the hotel apps

## [0.163.0] — 2026-10-02

### Changed

- Users: the account list opens by default and each person is one line — roles read as words with an Edit roles button, instead of eleven checkboxes per admin

## [0.162.9] — 2026-10-02

### Changed

- Users: delete names the apps the person loses, the access editor shows what Save will remove or add, and the password editor states its 8-character rule before Save

## [0.162.8] — 2026-10-02

### Fixed

- The confirm dialog is a real modal: focus moves into it, Tab stays inside, focus returns afterwards, and Enter no longer answers yes from anywhere on the page

## [0.162.7] — 2026-10-02

### Fixed

- Users: the table fits at laptop and phone widths — a long email or an admin's feature checkboxes no longer push Reset password and Delete off the screen

## [0.162.6] — 2026-10-02

### Fixed

- Every Bootstrap link, secondary, info and outline colour now meets 4.5:1 in light and dark; the Users page's search and password fields are named (plan.md §811)

## [0.162.5] — 2026-10-02

### Performance

- Service cards use OnPush: 50 idle cards no longer re-check their bindings on every event (5,000 translate calls per 10 passes down to 0) (plan.md §808)

## [0.162.4] — 2026-10-02

### Fixed

- Outline buttons and red/green/yellow text meet the 4.5:1 contrast floor in both light and dark (warning text in light was 1.5:1), in the shared theme (plan.md §807)

## [0.162.3] — 2026-10-02

### Fixed

- Tally's Tables in use now counts tables waiting to pay, and a failed request no longer vanishes or shows a raw status code (plan.md §806.6)

## [0.162.2] — 2026-10-02

### Fixed

- Tally's chart colours in dark mode actually apply (the override never matched under Angular view encapsulation), and the shop view keeps its day in the URL (plan.md §806.5)

## [0.162.1] — 2026-10-01

### Fixed

- Light-mode links now meet the 4.5:1 contrast floor, in the dashboard theme and the four apps that share it (plan.md §806.3)

## [0.162.0] — 2026-10-01

### Fixed

- A running app that never published its host port now reports as an error instead of green — the state that left every Authelia-gated app answering 500 for 28 hours (plan.md §805)

## [0.161.0] — 2026-10-01

### Accessibility

- Every inline form error now names its field for a screen reader, the alert switches and draft editors carry names, and Users' table headers have a scope (plan.md §804)

## [0.160.2] — 2026-10-01

### Changed

- Touch-sized controls on touch devices, a shorter phone header, visible card edges in light mode and reduced-motion support throughout (plan.md §803)

## [0.160.1] — 2026-10-01

### Performance

- Apps page filters and groups its services once per change instead of on every event, and each card resolves its dependencies once instead of scanning every app on every pass (plan.md §802)

## [0.160.0] — 2026-10-01

### Accessibility

- Named every form control, gave panels real headings, added a skip link and a per-route document title (plan.md §801)

## [0.159.2] — 2026-10-01

### Changed

- App settings panels no longer show image digests or host-port fields — ports are allocated automatically, so a save leaves them untouched

## [0.159.1] — 2026-10-01

### Changed

- Every write to the settings table goes through one batched upsert, so a multi-key save (exposure, mail, backup target, backup schedule) can no longer land half-applied

## [0.159.0] — 2026-10-01

### Performance

- Status polls now build from one `docker ps` and one exposure query instead of ~100 of each, cache compose YAML on mtime, and share a single build across every open dashboard stream

## [0.158.4] — 2026-10-01

### Responsive

- Fix phone-width overflow: a category header's chevron/badge and a long dependency-warning line both pushed the Apps page into horizontal scroll

## [0.158.3] — 2026-10-01

### Error handling

- Stop a toast from stacking on the inline error Settings', Backups' destination, and Account's TOTP forms already show

## [0.158.2] — 2026-10-01

### Error handling

- Stop a failed request from showing two stacked error toasts, across 28 call sites

## [0.158.1] — 2026-10-01

### Updates

- Rewrite the commit-hash detail block and in-progress messages in plain language

## [0.158.0] — 2026-10-01

### Realtime

- Fix live service status never reaching the browser: WebSocket had no nginx route, SSE fallback was buffered into uselessness

## [0.157.4] — 2026-09-30

### Polish

- Fix the theme toggle icon and remove leftover stack/Docker jargon from Utils and Updates

## [0.157.3] — 2026-09-30

### Public links

- Fix a raw Joi validation error leaking to anonymous visitors on a malformed set-password/unsubscribe token

## [0.157.2] — 2026-09-30

### Backups

- Fix a missing space after the destination/dump status labels (found during a polish pass)

## [0.157.1] — 2026-09-30

### Audit fixes

- Fix four issues an /impeccable audit found on a real render: emoji icons, a broken pt-PT plural, a stranded mobile tile, and lazy-load every route

## [0.157.0] — 2026-09-30

### Home

- Badge the Updates and Backups tiles with a pending update and last-backup age; compact icon-led tiles

## [0.156.5] — 2026-09-30

### Settings

- Translate the deployment checklist and drop the two console-only instructions

## [0.156.4] — 2026-09-30

### Backups

- Keep four destination kinds up front, move the rest and every extra-flags field under Advanced

## [0.156.3] — 2026-09-30

### Settings

- Derive the Cloudflare account and zone IDs from the token instead of asking for them

## [0.156.2] — 2026-09-30

### Frontend

- Backups: the restore, backup-run and engine-restart dialogs now take focus, keep Tab inside, and close on Escape when they offer a way out; snapshot restore is red like the settings-file restore

## [0.156.1] — 2026-09-30

### Frontend

- Apps: stopping an app that has a public address now asks first, naming where it goes offline; row badges no longer each announce state changes

## [0.156.0] — 2026-09-30

### Frontend

- Home says how the box is doing ("All 36 apps are fine" / "3 of 36 apps need you"), the Updates tile opens the Updates page, and the duplicate Networking tile is gone

## [0.155.6] — 2026-09-30

### Frontend

- Settings: the setup checklist's "set it in…" is now a link that opens the panel or page, and reseller and Docker wording is gone from the page

## [0.155.5] — 2026-09-30

### Frontend

- Backups page: the two lists are now "Saved settings files" and "App data backups", each with a plain sentence, and no Kopia or rclone wording

## [0.155.4] — 2026-09-30

### Frontend

- Say it in plain words on the Apps page: "needs attention" instead of "error", "Port 4000" instead of a container mapping, no docker or API wording

## [0.155.3] — 2026-09-30

### Frontend

- Polish the Apps page: drop the ⓥ glyph, inline dialog outline styles and dead running-table CSS

## [0.155.2] — 2026-09-30

### Fixed

- Apps page: Show details now appears under a failed start, with the compose error

## [0.155.1] — 2026-09-30

### Fixed

- Apps page: a running app that is not publicly exposed gets a Local network link in its row again, replacing the removed Running table's LAN link

## [0.155.0] — 2026-09-30

### Changed

- Apps page: the Running apps table is gone; a Running tile filters the list and each app's published ports moved into its Settings

## [0.154.0] — 2026-09-30

### Added

- Apps page: a blocked app offers 'Start it with what it needs', which starts its required apps in order and then the app

## [0.153.19] — 2026-09-30

### Changed

- Apps page: app tiles show initials instead of OS-dependent emoji, long names get a tooltip, the last-refresh date follows the language, and the redundant Total tile is gone

## [0.153.18] — 2026-09-30

### Added

- Apps page: a one-line headline (all fine / N need you), Issues and Stopped tiles that filter the list, and categories holding a failed app stay open

## [0.153.17] — 2026-09-30

### Changed

- Apps page: the row heading keeps state, a health badge only when a check fails, and one link; version, phone apps and secondary URLs moved into the Settings dialog

## [0.153.16] — 2026-09-30

### Fixed

- Apps page: a stray click outside the Settings dialog no longer discards unsaved edits; dialogs keep keyboard focus inside and return it on close

## [0.153.15] — 2026-09-30

### Changed

- Apps page: a failed start shows a plain cause with Try again and Show details, a starting app shows a busy Start button, and stopping Authelia or the proxy asks first

## [0.153.14] — 2026-09-30

### Fixed

- Apps page: category names, access badges (Local network only / VPN only), Yes/No radios and setting labels are translated and plain-language instead of raw keys

## [0.153.13] — 2026-09-30

### Fixed

- Service card CSS back under its size budget: badge alignment uses Bootstrap utility classes

## [0.153.12] — 2026-09-30

### Fixed

- Service-row icon tile tint follows the theme's primary colour

## [0.153.11] — 2026-09-30

### Fixed

- Apps page: state badge is translated, the settings and startup-log dialogs are named for screen readers, and the search focus ring follows the theme's primary colour

## [0.153.10] — 2026-09-29

### Fixed

- Users page: the per-user access editor's app chips match the create form's layout

## [0.153.9] — 2026-09-29

### Fixed

- Users page: app-access chips are all the same height

## [0.153.8] — 2026-09-29

### Changed

- Self-update: comment records that only vetted, date-bumped apps move (test deploy for §750)

## [0.153.7] — 2026-09-29

### Changed

- Self-update: apps are pulled and recreated only when their own files changed in the deploy again — a :latest app updates when a new version has been vetted and its image-check date bumped, not on every update

## [0.153.6] — 2026-09-29

### Fixed

- Immich: the admin bootstrap no longer logs a failure on every restart — v3 reworded its 'admin already exists' reply

## [0.153.5] — 2026-09-29

### Fixed

- n8n: the managed CrowdSec workflow file is replaced by rename, so a root-owned copy no longer blocks the rewrite

## [0.153.4] — 2026-09-29

### Fixed

- Navidrome: native Subsonic clients can now authenticate through the public hostname (Authelia bypass for /rest)

## [0.153.3] — 2026-09-29

### Fixed

- Samba: giving every granted user the legacy account's UID crash-looped the container

## [0.153.2] — 2026-09-29

### Fixed

- Samba: the legacy account stopped being created the moment any user was granted access (or even before)

## [0.153.1] — 2026-09-29

### Fixed

- Samba: a fresh grant's password no longer gets clobbered by the restart that applies it

## [0.153.0] — 2026-09-29

### Added

- Samba: grant a dashboard user their own share login, matching Users & Roles' no-SSO fan-out model

## [0.152.0] — 2026-09-28

### Changed

- A self-update now pulls every installed app and recreates the ones whose image actually moved, so an app on a floating tag stops missing upstream releases

## [0.151.17] — 2026-09-28

### Changed

- Twenty pinned at v2.43.0 (was v2.39.5) after re-auditing the dashboard's admin-bootstrap GraphQL chain against that tag's source

## [0.151.16] — 2026-09-28

### Performance

- Memoise the Authelia OIDC client-secret pbkdf2 digest — the exposure reconciler and the test suite stop re-hashing the same secrets (backend tests: 50.9s of test time to 19.4s).

## [0.151.15] — 2026-09-28

### Fixed

- An exposure whose NPM host id was lost can re-adopt the host it generated, instead of staying permanently failed

## [0.151.14] — 2026-09-28

### Fixed

- Paperless's ClamAV pre-consume script is written to a directory the backend owns, instead of one Paperless chowns to itself — it had been failing with EACCES on every start since 2026-09-08

## [0.151.13] — 2026-09-28

### Fixed

- Removed a dead assignment in the dashboard's polling start-up

## [0.151.12] — 2026-09-28

### Changed

- One appBaseUrl helper replaces fourteen copies of the host-gateway URL an app is reached at from the backend container

## [0.151.11] — 2026-09-28

### Changed

- Post-start bootstraps share one sleep/poll helper (utils/wait.ts) instead of thirteen copies and nine hand-written retry loops

## [0.151.10] — 2026-09-28

### Changed

- Post-start app reconcilers run from one ordered table with per-entry error isolation, so one failing no longer reports a running app as a failed start

## [0.151.9] — 2026-09-28

### Fixed

- Scheduled backups ran at the configured hour in UTC instead of the timezone set in Settings

## [0.151.8] — 2026-09-28

### Fixed

- A failed app start is no longer retried, which used to run the whole docker compose up a second time on top of the first run's side effects

## [0.151.7] — 2026-09-28

### Fixed

- Renamed secondary hostnames (additionalExposures) left the old NPM host and Cloudflare route orphaned, and an incomplete exposure config erased a live hostname from the exposure row

## [0.151.6] — 2026-09-28

### Fixed

- Auto-exposure hostname renames left the old NPM/Cloudflare host orphaned instead of tearing it down

## [0.151.5] — 2026-09-28

### Changed

- Outline now exposed at wiki.<domain> instead of outline.<domain>

## [0.151.4] — 2026-09-28

### Fixed

- An app installed after the host's first boot (Tally, Outline) never got its data/ directory owned by the backend, so its scheduled Postgres dump failed EACCES every run; the fix itself was also missed by the backend-rebuild-trigger regex, so it's fixed in the same commit

## [0.151.3] — 2026-09-28

### Fixed

- Subscribing via a real HTML form now works: the backend only parsed JSON bodies, so a plain <form method="post"> submit (the endpoint's own intended use) was rejected as missing the email field

## [0.151.2] — 2026-09-25

### Fixed

- The installed phone app now picks up new dashboard builds: index.html is served no-cache, and an update touching only nginx.conf or frontend/public now rebuilds the frontend

## [0.151.1] — 2026-09-25

### Fixed

- The Update page now creates missing core sidecars (host-timezone-sync) itself: only start.sh did, so a service added after first install never existed

## [0.151.0] — 2026-09-25

### Added

- Light and dark mode for the dashboard and Tally: follows the OS by default, with a header/navbar toggle that remembers the choice

## [0.150.7] — 2026-09-25

### Fixed

- Home Page and dashboard link for Speedtest now open /admin/login instead of the public results page

## [0.150.6] — 2026-09-25

### Fixed

- Paperless: non-admin Authelia users get a usable account (an "Authelia users" group with ordinary document permissions), provisioned on start and after each user sync

## [0.150.5] — 2026-09-25

### Fixed

- Paperless behind Authelia no longer 403s the signed-in admin: the Authelia admin is made a Paperless superuser on every start

## [0.150.4] — 2026-09-25

### Fixed

- Uptime Kuma's critical monitors are re-asserted by the periodic exposure sweep, so a changed probe URL reaches a Kuma that was not restarted

## [0.150.3] — 2026-09-25

### Fixed

- NetBird management health probe now uses the unauthenticated /api/instance instead of /api/networks, which answered 401 every 30 s

## [0.150.2] — 2026-09-24

### Fixed

- Updating an app now rebuilds images built from source (tally, hotel, ...): the update only pulled and recreated, so their new code was deployed but never built

## [0.150.1] — 2026-09-24

### Fixed

- No error toasts while the backend restarts during an update: the status poll and resource strip no longer toast their own failures

## [0.150.0] — 2026-09-24

### Removed

- BookStack — Outline is the wiki now

## [0.149.0] — 2026-09-24

### Added

- Outline (team wiki) as a new app, signing in through Authelia OIDC

## [0.148.2] — 2026-09-24

### Fixed

- BookStack OIDC login: token endpoint now uses client_secret_basic, matching what its league/oauth2-client provider actually sends (Authelia was rejecting the callback with invalid_client)

## [0.148.1] — 2026-09-24

### Fixed

- Mobile-app badges now use real Android/Apple glyphs instead of emoji

## [0.148.0] — 2026-09-24

### Added

- Android/iPhone mobile-app badges on the Apps page, for the 11 registered apps that actually publish one

## [0.147.0] — 2026-09-24

### Changed

- "Claude API key" generalized into multi-provider "AI API Keys" (Anthropic, Google Gemini, Groq)

## [0.146.0] — 2026-09-24

### Added

- Social-drafts publish path: sends the draft as an email advert to every active subscriber

## [0.145.0] — 2026-09-24

### Added

- Self-update panel: richer progress detail — which image is building, which app is being recreated, and a real visible checking phase before a slow git fetch

## [0.144.0] — 2026-09-24

### Hotel

- Add the one-time legacy data import (apps/hotel/import/): check-in history and feedback responses, matched by Wintouch code and exact question text

## [0.143.0] — 2026-09-24

### Hotel

- Add check-out billing-account assignment: hotel-core computes a bill from Wintouch on check-out, an admin settles it, and the agent moves the reservation's account to the chosen entity

## [0.142.1] — 2026-09-24

### Tally

- Add install.ps1 for the tally shop agent, collapsing the four manual install steps into one prompt-driven script

## [0.142.0] — 2026-09-24

### Hotel

- Add the hotel property agent (apps/hotel/agent/): syncs units, guests and reservations out of Wintouch, writes completed online check-ins back in

## [0.141.1] — 2026-09-24

### Hotel

- Birthday and post-checkin-begin promo guest emails send on the same per-unit flags as check-in/quiz

## [0.141.0] — 2026-09-24

### Added

- Hotel: check-in and post-stay quiz guest emails send on a per-unit schedule

## [0.140.1] — 2026-09-24

### Apps

- Group hotel and tally under a new "Wintouch Interop" dashboard category

## [0.140.0] — 2026-09-24

### Added

- Hotel's pulse app gets a guest frontend and public secondary exposure

## [0.139.0] — 2026-09-24

### Added

- Hotel's check-in app gets a public secondary exposure

## [0.138.0] — 2026-09-24

### Added

- Hotel admin UI as its own container, proxying /api to hotel-core (plan.md §640)

## [0.137.0] — 2026-09-24

### Added

- Hotel app: hotel-core with the shared schema, agent enrolment and per-unit access (plan.md §638)

## [0.136.0] — 2026-09-23

### Added

- Per-exposure Authelia policy: a secondary hostname can opt into the gate (plan.md §637)

## [0.135.0] — 2026-09-23

### Added

- Tally app: registry entry, compose with bundled Postgres, and its schema (plan.md §630)

## [0.134.0] — 2026-09-23

### Feature

- Add advert_subscribers table plus public subscribe/unsubscribe endpoints and an unsubscribe page

## [0.133.0] — 2026-09-23

### Changed

- ntfy alerts: one grouped row per category (switch + topic + Test), no shared default topic, CrowdSec bans always enforced at NPM

## [0.132.10] — 2026-09-23

### Added

- Index audit_logs.created_at so the Audit Logs page and CSV export stop full-scanning the table

## [0.132.9] — 2026-09-23

### Apps

- Show the Vikunja mobile/desktop app's server URL (/api/v1) on its card

## [0.132.8] — 2026-09-23

### Multi-language UI

- Translate the shared components (service-card, resource-strip, toast-container, confirm-dialog) to English/pt-PT

## [0.132.7] — 2026-09-23

### Multi-language UI

- Translate the Content, Utils, Access-denied and Set-password pages to English/pt-PT

## [0.132.6] — 2026-09-23

### Multi-language UI

- Translate the Settings, Self-update, Recovery and Setup pages to English/pt-PT

## [0.132.5] — 2026-09-23

### Multi-language UI

- Translate the Users, Account and Audit logs pages to English/pt-PT

## [0.132.4] — 2026-09-23

### Multi-language UI

- Translate the Backups page to English/pt-PT

## [0.132.3] — 2026-09-23

### Frontend

- Translate the Apps and Home menu pages to English/pt-PT

## [0.132.2] — 2026-09-23

### Frontend

- Add a top-bar language selector with English/Portuguese (pt-PT) UI translations, starting with the shell nav and Login page

## [0.132.1] — 2026-09-23

### Fixed

- A `$` in an app credential or backup password is no longer eaten by Compose's `.env` interpolation

## [0.132.0] — 2026-09-22

### Backups

- Backups page: each Full Backup now has a Restore an app button — pick one application and its data is put back from that snapshot

## [0.131.0] — 2026-09-22

### Backups

- Restore a single app's data from an offsite Kopia snapshot — new POST /api/backups/remote/restore stages the app's subtree out of the snapshot and hands it to the existing per-app restore

## [0.130.0] — 2026-09-22

### Changed

- Collapsed nine per-service child-process wrappers into one `utils/run.ts`, fixing a timeout that never fired and a `docker exec` path with no timeout at all

## [0.129.5] — 2026-09-22

### Fixed

- A `$` in a WebDAV/S3/SMB backup-destination password was silently corrupted when written to Kopia's `.env`

## [0.129.4] — 2026-09-22

### Backups

- Rename the Backups page's two lists to match: "Local backups" is now "Settings Backups", "Remote backups" is now "Full Backups"

## [0.129.3] — 2026-09-22

### Backups

- Rename the Backups page buttons for clarity: "Back up now" is now "Full Backup" (all managed apps, via Kopia) and "Create backup" is now "Backup Settings" (the dashboard's own database/settings/users)

## [0.129.2] — 2026-09-22

### Backups

- Auto-start Kopia when a backup destination is saved while it was stopped, and show a modal that waits for it to actually reconnect (or fail) instead of a fire-and-forget save

## [0.129.1] — 2026-09-22

### Backups

- Auto-create the target directory when applying a WebDAV backup destination, so a fresh subpath (the recommended way to keep Kopia's repository out of a general-purpose WebDAV share) doesn't silently fail with PROPFIND 404

## [0.129.0] — 2026-09-21

### Backups

- Sync Kopia's remote retention policy to the schedule's "keep last" count on every app-data backup

## [0.128.0] — 2026-09-21

### Backups

- Label the local archive list and add a read-only list of remote (Kopia) backups

## [0.127.0] — 2026-09-21

### Backups

- Move the backup destination card from Settings to the Backups page, where the rest of backup configuration lives

## [0.126.0] — 2026-09-21

### Backups

- Add a time-of-day field to the backup schedule, so automatic backups run at a chosen hour instead of whenever the hourly check happens to land

## [0.125.0] — 2026-09-21

### Backup

- Add a native `webdav` Kopia backup destination alongside disk/SMB/NFS/S3/FTP/SFTP

## [0.124.0] — 2026-09-21

### Apps

- Add a config-panel checkbox to hide ITFlow's billing nav link and dashboard widget (plan.md $560/$573)

## [0.123.0] — 2026-09-21

### Exposure

- Add a silent-SSO redirect for Vikunja: a bare visit with a live Authelia session skips its own login button (plan.md §555/§572)

## [0.122.1] — 2026-09-21

### Exposure

- Bypass Authelia's outer gate on Vikunja's /api path so its mobile/desktop clients can authenticate directly (plan.md §554/§571)

## [0.122.0] — 2026-09-21

### Alerts

- Add a per-category ntfy channel override, so CrowdSec, critical-service, NetBird and backup alerts can each use their own topic

## [0.121.0] — 2026-09-21

### Backups

- Push an ntfy alert when a scheduled backup fails, not just an audit-log row

## [0.120.1] — 2026-09-21

### Config

- Nextcloud declares its OnlyOffice dependency as a requires tier

## [0.120.0] — 2026-09-21

### Added

- App cards show a tag for each additional exposure URL (e.g. NetBird's Management API), when it differs from the app's main URL

## [0.119.11] — 2026-09-21

### Removed

- Drop the redundant nav-bar Menu link (the brand link already goes to /home)

## [0.119.10] — 2026-09-21

### Fixed

- Self-update panel showed the stale commit/status badge after a run finished until the next 6h check or a manual "Check now"

## [0.119.9] — 2026-09-19

### Changed

- Every Uptime Kuma critical-service alert goes to ntfy only; ntfy's own monitor still emails, since ntfy can't report its own outage

## [0.119.8] — 2026-09-19

### Changed

- Tailscale Funnel alerts go to ntfy only, no longer also by email

## [0.119.7] — 2026-09-19

### Changed

- Uptime Kuma waits ~7 min before alerting that the Tailscale Funnel is down, so the daily 5-minute DNS blip on its name no longer sends a push

## [0.119.6] — 2026-09-19

### Changed

- CrowdSec's banned IPs moved to their own panel on the Security page, from inside Settings' ntfy panel (§546).

## [0.119.5] — 2026-09-19

### Fixed

- CrowdSec pushes report each IP's longest ban in the batch — an escalated ban no longer shows as the first alert's 4 h (§545).

## [0.119.4] — 2026-09-19

### Fixed

- Backend log files are written again — /app/logs was root-owned, so every append from the appuser process failed silently (§544).

## [0.119.3] — 2026-09-19

### Fixed

- Tailscale no longer drops daily: the auto-restart waits 16 min, not 6, when the Funnel name fails to resolve — ts.net's 5-min negative DNS cache clears on its own (§544).

## [0.119.2] — 2026-09-19

### Changed

- CrowdSec batches alert pushes over 2 minutes instead of 30 s, so one scan that trips several scenarios is one push, not three (§542).

## [0.119.1] — 2026-09-19

### Fixed

- Correct the CrowdSec escalation comment: an unban expires decisions, it doesn't reset the repeat-offender count (§541).

## [0.119.0] — 2026-09-19

### Changed

- CrowdSec bans escalate for repeat offenders — 4 h, then 8 h, 12 h… capped at a week — instead of a flat 4 h (§541).

## [0.118.0] — 2026-09-19

### Added

- Settings lists CrowdSec's active bans and unbans an IP — no `cscli` on the host when a false positive catches the operator (§540).

## [0.117.22] — 2026-09-18

### Added

- Uptime Kuma now also watches the security-alert pipeline (CrowdSec, the n8n relay and ntfy), alerting by email as well as push, so a dead alert path no longer goes unnoticed.

## [0.117.21] — 2026-09-18

### Fixed

- Saving CrowdSec alert, ban-enforcement or topic settings now applies them straight away (restarting CrowdSec, n8n, Uptime Kuma or Nginx Proxy Manager as needed) instead of waiting for a manual restart that never happened.

## [0.117.20] — 2026-09-18

### Fixed

- An app's very first start with exposure now boots with its public-hostname settings (and, for SSO apps, its Authelia client) already in place, instead of needing a second start.

## [0.117.19] — 2026-09-18

### Changed

- The 6-hourly exposure check now reports exposed apps that aren't running, instead of calling every provisioned hostname healthy.

## [0.117.18] — 2026-09-18

### Fixed

- The "isn't running" page now actually reaches visitors through Cloudflare (it was sent as a 502, which Cloudflare replaced).

## [0.117.17] — 2026-09-18

### Changed

- A stopped (or crashed, or still-starting) app's public address now shows a short "isn't running right now" page instead of a bare 502.

## [0.117.16] — 2026-09-18

### Fixed

- Expired and revoked dashboard sessions are now cleaned out of the database every 6 hours instead of piling up forever.

## [0.117.15] — 2026-09-18

### Added

- The dashboard page now sends HSTS, a Content-Security-Policy and a Referrer-Policy; the service worker script gets the security headers it used to miss.

## [0.117.14] — 2026-09-18

### Fixed

- Dashboard login no longer reveals which usernames exist (by status or timing), refuses a 2FA code already used, and allows at most 5 wrong 2FA codes per account per 15 minutes.

## [0.117.13] — 2026-09-18

### Added

- Audit Logs now show the client IP for dashboard logins, and the username a failed login tried; both are in the CSV export too.

## [0.117.12] — 2026-09-18

### Fixed

- NocoDB's public signup is now closed on every start (it was open to anyone, and its NC_INVITE_ONLY_SIGNUP switch had no effect).

## [0.117.11] — 2026-09-18

### Fixed

- NetBird peers no longer lose their management connection every ~2 minutes: the Job stream, which can't work through Cloudflare, is now declined up front instead of timing out and taking every peer's sync down with it.

## [0.117.10] — 2026-09-18

### Fixed

- NetBird's management Job stream is no longer cut by the proxy every 60 seconds (it reconnected ~68 times an hour).

## [0.117.9] — 2026-09-18

### Fixed

- A LAN or VPN client can no longer claim to be localhost to the dashboard backend by sending its own X-Forwarded-For header (it bypassed the login rate limit and recovery mode's localhost-only check).

## [0.117.8] — 2026-09-18

### Fixed

- A failed audit-log write can no longer turn a successful login into an error.

## [0.117.7] — 2026-09-18

### Fixed

- Resetting a user's password (or the admin's, in recovery mode) now signs out that user's existing sessions.

## [0.117.6] — 2026-09-18

### Fixed

- MeshCentral's admin bootstrap now reaches the server once it's exposed (it tried HTTPS against the plain-HTTP port and gave up).

## [0.117.5] — 2026-09-18

### Fixed

- MeshCentral's site-admin account is created by the dashboard on start, so its public create-account form can no longer be claimed by a visitor; its healthcheck no longer fails while exposed.

## [0.117.4] — 2026-09-18

### Fixed

- A scheduled backup that crashes the backend no longer re-runs on every boot — the run is recorded as failed before it starts, so a crash waits out the retry back-off

## [0.117.3] — 2026-09-18

### Fixed

- App database dumps stream to disk instead of being buffered in memory — a 723 MB Nextcloud dump OOM-killed the backend on every boot

## [0.117.2] — 2026-09-17

### Fixed

- NetBird stale-peer pruning now keys on last_seen alone — management reports a long-dead routing peer as `connected: true`, so gating on that flag skipped the very zombies it was meant to remove

## [0.117.1] — 2026-09-17

### Fixed

- NetBird auto-provisioning now deletes stale netbird-router-* peer registrations left over by the pre-§411.1 mount bug — they never reconnect, sit in the router group, and show as permanently "Connecting" on every client

## [0.117.0] — 2026-09-16

### Added

- MeshCentral re-added for endpoints that can't join the NetBird/Tailscale overlay — Guacamole covers the overlay case, this covers the rest, exposed directly with its own login (no Authelia double-gate)

## [0.116.2] — 2026-09-16

### Added

- Jellyfin joins the no-SSO credential fan-out (§480): grant it in Users & Roles and a matching account is created/updated via Jellyfin's own REST API

## [0.116.1] — 2026-09-16

### Fixed

- Kimai admin email/password now re-syncs after first boot, not just at create time

## [0.116.0] — 2026-09-16

### Added

- Home Assistant joins the §480 no-SSO credential fan-out — HA's own OAuth2 login flow + WebSocket admin commands

## [0.115.0] — 2026-09-16

### Added

- Kimai joins the §480 no-SSO credential fan-out — direct DB write, no live session needed

## [0.114.0] — 2026-09-16

### Added

- DocuSeal admin password drift reconciliation (§495): re-syncs the tracked admin password on every start via rails runner's valid_password? check, closing the same gap syncAdminEmail already fixed for a drifted email

## [0.113.0] — 2026-09-16

### Added

- No-SSO app access now provisions/deprovisions for real (§493): granting an already-passworded user a DocuSeal/NocoDB/ITFlow account queues a fan-out for their next login, and revoking access locks the app account instead of leaving it untouched

## [0.112.1] — 2026-09-16

### Fixed

- ITFlow fan-out couldn't read the CSRF token off a modal page — its response body is JSON-wrapped ({"content":...}) even for a plain GET, not raw HTML

## [0.112.0] — 2026-09-16

### Added

- ITFlow credential fan-out (§480): signs in as ITFlow's own admin and drives its user-management forms (its own session-bound credential-encryption key has no cold-script equivalent), giving fanned-out users a Technician account

## [0.111.2] — 2026-09-16

### Fixed

- NocoDB fan-out invite sent the wrong org-role string (viewer instead of nocodb-sdk's org-level-viewer), 400ing on every invite

## [0.111.1] — 2026-09-16

### Fixed

- NocoDB fan-out signed in with the wrong admin email — adminSeedEnv.ts never persists NOCODB_ADMIN_EMAIL to .env, so it now reads the live Authelia admin email directly, like the other no-SSO bootstraps

## [0.111.0] — 2026-09-16

### Added

- NocoDB credential fan-out (§480): mirrors a dashboard user's real email/password into a NocoDB account via its own org-user REST API (invite + reset-token password set), no Enterprise gate on that path

## [0.110.2] — 2026-09-16

### Changed

- DocuSeal no-SSO fan-out now updates an existing account's password (rails runner in its own container), not just creates new ones

## [0.110.1] — 2026-09-16

### Changed

- Moved DocuSeal from Productivity to the same Files grouping as Stirling-PDF/Samba, on the Home Page and the dashboard

## [0.110.0] — 2026-09-16

### Added

- Core mechanism for §480's credential fan-out: app-access grants now include no-SSO apps, and password-set/reset now pushes matching credentials into them

## [0.109.0] — 2026-09-16

### Added

- DocuSeal team-member provisioning: create a real per-user account matching a dashboard user's own credentials (§480, not yet wired to the dashboard)

## [0.108.1] — 2026-09-16

### Fixed

- DocuSeal admin email sync: carry the session cookie Rails refreshes on GET, not the stale sign-in one, into the profile PATCH

## [0.108.0] — 2026-09-16

### Added

- DocuSeal's admin bootstrap now re-syncs the account's login email if it drifts from the Authelia admin's own email

## [0.107.2] — 2026-09-16

### Fixed

- DocuSeal's Home Page tile now links straight to /sign_in instead of the marketing splash at bare root

## [0.107.1] — 2026-09-16

### Changed

- WebDAV no longer gets a Home Page tile — it's a native-client backup destination, not something a person browses to

## [0.107.0] — 2026-09-16

### Added

- WebDAV storage can point at a NAS SMB share (WEBDAV_NAS_SERVER/SHARE/USERNAME/PASSWORD) instead of local disk, same Docker local-driver mount trick as Kopia's backup destination

## [0.106.2] — 2026-09-16

### Fixed

- WebDAV config-panel comment created a phantom required VAR field (the scanner can't tell a comment from a real reference); found and fixed the same landmine pre-existing in Vaultwarden's compose file

## [0.106.1] — 2026-09-16

### Fixed

- WebDAV username/password now show in the config panel (were generated correctly but invisible — not referenced in the compose file)

## [0.106.0] — 2026-09-16

### Added

- WebDAV app — a native-client backup/sync destination behind the Cloudflare Tunnel, picked over MinIO (dead upstream, licences.md)

## [0.105.2] — 2026-09-16

### Improved

- Access-request email now names the app (label + hostname), not just the raw hostname

## [0.105.1] — 2026-09-16

### Fixed

- Access-denied redirect now points at the dashboard's own subdomain, not the bare exposure domain (which serves the Home Page)

## [0.105.0] — 2026-09-16

### Access

- Themed access-denied page for a group-denied app, with a request-access email form

## [0.104.7] — 2026-09-16

### Fixed

- NetBird auto-approval log line: fall back through email/name/id instead of just email

## [0.104.6] — 2026-09-16

### Fixed

- NetBird: auto-approve new users instead of requiring a manual click in NetBird's own dashboard

## [0.104.5] — 2026-09-16

### Fixed

- Give the header's 5s health poll its own rate limit so it stops crowding out real requests with 429s

## [0.104.4] — 2026-09-16

### Fixed

- Invite/set-password email links guessed the wrong dashboard subdomain (`dashboard.<domain>`, unprovisioned) instead of the one start.sh actually publishes (`businesslab.<domain>` by default, or `DASHBOARD_SUBDOMAIN`)

## [0.104.3] — 2026-09-16

### Frontend

- Replace the resource strip's emoji icons with plain white line-art SVGs, matching gethomepage's style

## [0.104.2] — 2026-09-16

### Frontend

- Match the header's resource strip to gethomepage's own widget: icons, free-space figures, 5s polling

## [0.104.1] — 2026-09-16

### Backend

- Use the Docker host's real LAN IP for lanOnly/overlayOnly access links, not the dashboard's own possibly-public hostname

## [0.104.0] — 2026-09-16

### Frontend

- Show a LAN/overlay access link, tagged lanOnly or overlayOnly, for apps kept off the public tunnel

## [0.103.0] — 2026-09-16

### Frontend

- Replace the pinned/version-pinned badges and Unpin button with a single hover version-info badge; drop the unpin capability entirely

## [0.102.3] — 2026-09-16

### Frontend

- Show a version-pinned badge for apps whose base compose tag isn't latest

## [0.102.2] — 2026-09-16

### Backend

- Purge audit_logs rows older than 30 days on a 6h sweep

## [0.102.1] — 2026-09-15

### Fixed

- Stop the Tailscale/NetBird auto-restart reconciler restarting healthy services every 16 minutes: restarts now need Uptime Kuma to agree and happen at most once per outage

## [0.102.0] — 2026-09-15

### Reliability

- Auto-provision Uptime Kuma monitors + ntfy alerts and add an auto-restart reconciler for NPM/Authelia/Tailscale/NetBird external reachability

## [0.101.2] — 2026-09-15

### NetBird

- Disable account-wide peer login expiration so interactively-authenticated peers (Windows, phone) stop needing a manual re-login every 24h

## [0.101.1] — 2026-09-15

### Fixed

- Stop the exposure reconciler, orphan-service cleanup and unattended self-update from silently dropping their audit-log entries: each used `user_id=0` as a "system" sentinel, which doesn't reference a real row and always failed the `audit_logs` foreign-key check. They now pass `null`, which the column already allows.

## [0.101.0] — 2026-09-14

### Added

- Filter box for the SSO app access grid on the Users page

## [0.100.2] — 2026-09-14

### Fixed

- SSO app access chips: long hostnames no longer overflow into neighboring columns

## [0.100.1] — 2026-09-14

### Fixed

- Twenty admin bootstrap: auth mutations live at /metadata, not /graphql

## [0.100.0] — 2026-09-14

### Added

- Twenty's workspace owner is claimed automatically on start, closing the first-visitor-claims-it race (§421)

## [0.99.2] — 2026-09-14

### Changed

- Users page: SSO app access gets select-all/clear, a selected count, chip-style checkboxes, and column-aligned layout

## [0.99.1] — 2026-09-14

### Changed

- Users page: SSO app access checkboxes now lay out in a grid instead of ragged flex-wrap

## [0.99.0] — 2026-09-14

### Added

- Ping Kopia's rclone bridge every 30 minutes so it can't go stale from sitting idle

## [0.98.0] — 2026-09-14

### Added

- Show real step-by-step progress in a modal for the manual "Back up now" run

## [0.97.5] — 2026-09-14

### Fixes

- Fix scheduled backups silently dropping the itflow/kimai database dumps — mariadb-dump replaces the removed mysqldump compat symlink

## [0.97.4] — 2026-09-12

### Fixed

- the ntfy phone app could not authenticate because Authelia was redirecting its `/<topic>/auth` credential check to the login portal

## [0.97.3] — 2026-09-12

### Fixed

- ntfy's subscriber credential is re-issued if the stored password isn't one the dashboard generated, and the write is now verified by reading it back

## [0.97.2] — 2026-09-12

### Fixed

- ntfy's subscriber credentials are now shown in its config panel instead of masked — they exist to be copied into the phone app

## [0.97.1] — 2026-09-12

### Fixed

- ntfy's subscriber password is now stored as well as its token — the phone app asks for a username and password, so a token alone left it with nothing to enter and ntfy returned 403

## [0.97.0] — 2026-09-12

### Added

- Uptime Kuma's email notification is now created from the global mail settings, the last app that needed its SMTP details entered by hand

## [0.96.0] — 2026-09-12

### Added

- the generated Authelia config is now validated with Authelia's own validate-config before it replaces the live one, so an unloadable rule can no longer take the login gate down

## [0.95.2] — 2026-09-12

### Fixed

- a lost backslash in the Authelia bypass patterns made Authelia refuse to start; the patterns are now checked for validity and behaviour in tests

## [0.95.1] — 2026-09-12

### Fixed

- Authelia bypass paths now tolerate a query string, so the ntfy app's `/json?poll=1` subscription is actually admitted

## [0.95.0] — 2026-09-12

### Added

- ntfy now denies anonymous reads and mints a read-only subscriber token for the phone app, so the alert stream can be subscribed to without exposing it

## [0.94.0] — 2026-09-12

### Added

- an ntfy alert when NetBird rejects the dashboard's API token, instead of VPN auto-provisioning stopping silently

## [0.93.1] — 2026-09-12

### Fixed

- a generated Authelia config block containing a `$` could splice part of the file into itself, producing a config Authelia refused to load

## [0.93.0] — 2026-09-12

### Added

- Authelia can now bypass specific API paths per app, so Bitwarden's own clients can reach Vaultwarden's token and sync endpoints instead of retrying a login redirect forever

## [0.92.1] — 2026-09-12

### Added

- setup_server.sh's port-53 and passwordless-sudo prompts can now be pre-answered from start.config for an unattended install

## [0.92.0] — 2026-09-12

### Added

- Kimai's SMTP settings are now injected from the global mail config as a composed Symfony DSN, instead of being the one app you had to configure by hand

## [0.91.0] — 2026-09-12

### Added

- Uptime Kuma's admin account is now created automatically, clearing its first-run setup wizard

## [0.90.0] — 2026-09-12

### Added

- Navidrome's admin account is now created automatically on first start, so its create-admin form can't be claimed by a visitor

## [0.89.0] — 2026-09-12

### Added

- Jellyfin's first-run startup wizard is now completed automatically, so a LAN visitor gets a login instead of an unclaimed server

## [0.88.1] — 2026-09-12

### Fixed

- n8n's owner bootstrap no longer gates on exposure — n8n is deliberately overlay-only, so the gate meant it never ran

## [0.88.0] — 2026-09-12

### Added

- n8n's owner account is now claimed automatically on start, so an exposed n8n shows a login instead of a setup wizard

## [0.87.3] — 2026-09-12

### Fixed

- start.sh now offers Tailscale's non-expiring OAuth client before the 90-day auth key, and no longer skips seeding a key whose value is still the `change-me` placeholder on a fresh clone

## [0.87.2] — 2026-09-12

### Fixed

- NetBird routing-peer provisioning now runs after `docker compose up` and polls until management is serving, so one restart is enough instead of racing and deferring to the next one

## [0.87.1] — 2026-09-12

### Fixed

- NetBird: mobile login no longer dead-ends on `localhost:53000` — native clients use the OIDC device-code flow, which needs no loopback listener

## [0.87.0] — 2026-09-12

### Added

- NetBird: reach the box's LAN from a client whose own network uses the same range, via a NETMAPed `10.177.1.x` alias range that needs nothing configured client-side

## [0.86.0] — 2026-09-12

### Removed

- NetBird's NETBIRD_SECONDARY_LAN_ADDRESS workaround — the routing peer's own overlay IP reaches every host service and cannot collide with a client's home network

## [0.85.0] — 2026-09-11

### Added

- NetBird routing peer can advertise a second, fixed address (NETBIRD_SECONDARY_LAN_ADDRESS) alongside the real LAN subnet, for a remote client whose own network collides with it

## [0.84.0] — 2026-09-11

### Added

- Hide fields from app config panels that a human never needs to see or touch: two admin-email fields silently overridden every start, and DB username/database-name pairs across 12 apps that could break the DB connection if edited

## [0.83.1] — 2026-09-11

### Fixed

- Tailscale auto-mint key description rejected parentheses (its API only allows alphanumeric/hyphen/space)

## [0.83.0] — 2026-09-11

### Added

- Automate Tailscale's own setup via an OAuth client: mint/refresh the auth key and enable Funnel through Tailscale's own API instead of manual UI steps, same pattern as NetBird's PAT (§408)

## [0.82.2] — 2026-09-11

### Fixed

- NetBird's list GETs can also 200 with a null body for an empty collection, not just 404 — normalized alongside the earlier 404 fix

## [0.82.1] — 2026-09-11

### Fixed

- NetBird's GET /api/groups?name=X 404s instead of 200 [] when nothing matches — the routing-peer auto-provisioner's group lookup now treats a 404 on any GET as empty rather than throwing

## [0.82.0] — 2026-09-11

### Added

- Configurable Update-page branch (Settings → General → Update branch), so a deployment can track something other than main — e.g. a beta staging host

## [0.81.0] — 2026-09-11

### Added

- Auto-provision NetBird's routing peer (network/resource/router/policy/setup key) via its management API once a Personal Access Token is set, closing the wizard click-through §404 left manual

## [0.80.0] — 2026-09-11

### Exposure

- Give every plain (non-Authelia, non-gRPC) proxy host its own advanced_config so HSTS reaches it too, instead of relying on NPM's own stock template which was silently shadowing the header (§402.1)

## [0.79.0] — 2026-09-11

### Nextcloud

- Fix Nextcloud's four admin-panel warnings: HSTS at NPM (all proxied hosts), dashboard mail settings wired into occ, a maintenance-window hour, and a one-time mimetype repair pass (§402)

## [0.78.0] — 2026-09-11

### Changed

- Unpin is now webmaster-only and asks for confirmation before clearing an image pin — it can silently trigger an unvetted docker pull on the app's next restart, outside the self-update batch's own review, which every account with ordinary apps:control could previously trigger with one unconfirmed click

## [0.77.5] — 2026-09-11

### Fixed

- Saving a new Kopia backup destination while Kopia was stopped left the old destination's Docker volume in place, silently reused on the next Start — the volume cleanup now runs regardless of whether Kopia happens to be running at save time

## [0.77.4] — 2026-09-11

### Changed

- Internal identifiers rebranded homelab-* -> business-lab-* (npm package names, Docker image tags, the compose network, and the compose project name itself — the last pinned via a new top-level 'name:' key, with each stateful volume pinned to its existing literal name so the rename touches zero data) — P8/rebrand tier 2, §84.2/§390

## [0.77.3] — 2026-09-11

### Fixed

- A changed ITFlow admin password in the config panel now actually takes effect on restart — the login password also wraps ITFlow's own internal credential-encryption key, so the reconciler re-derives that too, not just the hash, only when password_verify() finds a real mismatch (§382)

## [0.77.2] — 2026-09-11

### Fixed

- A generated *_ADMIN_PASSWORD (ITFlow, DocuSeal, NocoDB, Kimai, Home Assistant) is now actually readable in the config panel, not silently masked like every other secret — app-credentials.md documented this but the code never did it

## [0.77.1] — 2026-09-11

### Fixed

- ITFlow's wizard-created admin account no longer gets stuck on a stale email — its identity now re-syncs to the current Authelia admin on every start, not just the first (§350 follow-up)

## [0.77.0] — 2026-09-11

### Added

- ITFlow's mail settings + cron master switch are now provisioned automatically from the dashboard's global mail config, via a prepared-statement PHP script run through ITFlow's own container (§62.1) — no more by-hand copy into its Settings UI

## [0.76.0] — 2026-09-11

### Added

- Nextcloud's /shared external mount and the Authelia admin's Nextcloud admin-group membership are now provisioned automatically via occ (§369) — no more by-hand External Storage click-through

## [0.75.1] — 2026-09-11

### Fixed

- Startup log popup no longer freezes the UI on a chatty first boot — SSE log lines are batched outside Angular's zone and flushed a few times a second instead of triggering a change-detection pass per line (§371)

## [0.75.0] — 2026-09-10

### Removed

- Homebox — ITFlow is now the single asset/warranty tracker (§301e)

## [0.74.1] — 2026-09-10

### Fixed

- Twenty: create its .local-storage bind dir writable before start, so the first workspace signup no longer 500s on EACCES

## [0.74.0] — 2026-09-10

### Added

- Twenty — open-source CRM (people, companies, pipelines); Postgres + Valkey, exposed direct behind its own login

## [0.73.0] — 2026-09-10

### Added

- Cloudflare account model (self-controlled vs contracted) recorded in Networking settings; the token Test connection now warns when the token can see more than one zone (P9b)

## [0.72.0] — 2026-09-10

### Added

- Settings → Deployment checklist: a read-only per-client provisioning status view (base domain, Cloudflare token, tunnel, proxy credentials, email, backup destination, admin account)

## [0.71.1] — 2026-09-10

### Fixed

- Self-update: --no-deps on the restart steps so 'up -d frontend' can't recreate the backend mid-deploy (the frontend image now actually gets adopted)

## [0.71.0] — 2026-09-10

### Added

- SFTP as a Kopia backup destination (Settings → Backup destination)

## [0.70.1] — 2026-09-10

### Fixed

- Kimai TRUSTED_HOSTS pipe-separated; self-update forces container recreate so a rebuilt image is actually adopted

## [0.70.0] — 2026-09-10

### Added

- Kimai — time tracking with rates and exports, exposed with its own login (§355)

## [0.69.4] — 2026-09-10

### Fixed

- Self-update now logs the resolved diff + deploy scope and writes a durable pre-build audit breadcrumb, so an under-scoped deploy is diagnosable

## [0.69.3] — 2026-09-10

### Added

- Updates page now flags a failed or stale update check instead of silently showing the last cached result

## [0.69.2] — 2026-09-10

### Fixed

- Self-update now runs git with umask 002 so a deploy can't leave .git non-group-writable and freeze the update check

## [0.69.1] — 2026-09-10

### Changed

- "Update now" on the Updates page now forces a fresh git fetch before it asks, so a stale cached check can't hide an available update

## [0.69.0] — 2026-09-10

### ITFlow

- Run ITFlow's setup-wizard database step on first start so it can be exposed with only its own login

## [0.68.0] — 2026-09-09

### Changed

- ITFlow setup-wizard bootstrap (§348) — reverted in 0.68.1; see below

## [0.67.3] — 2026-09-09

### Fixed

- HA http config: keep the .storage/http pending key (set to null), never delete it — removing it crashed HA's http integration on boot (§347)

## [0.67.2] — 2026-09-09

### Fixed

- Home Assistant reverse-proxy + ip_ban config now merges directly into .storage/http (§347) — an established HA no longer re-migrates the yaml http: block, so deleting the store left it on defaults (400 via the proxy)

## [0.67.1] — 2026-09-09

### Fixed

- Home Assistant ip_ban_enabled now actually applies (§347) — the managed http: block is reconciled (stale versions replaced) and .storage/http reset unless it carries both use_x_forwarded_for and ip_ban_enabled

## [0.67.0] — 2026-09-09

### Changed

- Home Assistant is exposed directly with its own login (§344/§347) — the dashboard runs HA's onboarding on start (Authelia admin username + generated HOMEASSISTANT_ADMIN_PASSWORD) and forces ip_ban_enabled in its managed http: block

## [0.66.1] — 2026-09-09

### Changed

- Park ITFlow's auto-run setup wizard (§346) — it fired before the itfloworg image finished its first-boot DB migration and locked setup with no schema; ITFlow stays behind Authelia

## [0.66.0] — 2026-09-09

### Changed

- ITFlow is exposed directly with its own login (§344/§346) — the dashboard runs its 4-step setup wizard on start with the Authelia admin email + a generated ITFLOW_ADMIN_PASSWORD

## [0.65.1] — 2026-09-09

### Changed

- Jellyfin is now lanOnly (§344) — media stays on-premises; off the tunnel and the overlay, its own login on the LAN

## [0.65.0] — 2026-09-09

### Changed

- NocoDB is exposed directly with its own login (§344) — community NocoDB has no OIDC; the dashboard seeds its super admin from NC_ADMIN_EMAIL (Authelia admin) + a generated complex NC_ADMIN_PASSWORD on boot

## [0.64.0] — 2026-09-09

### Changed

- BookStack now logs in through Authelia OIDC with its own form hidden (§344) — AUTH_METHOD=oidc + auto-initiate, admins group maps to BookStack Admin; break-glass at /login?prevent_auto_init=true

## [0.63.7] — 2026-09-09

### Changed

- ITFlow stays publicly exposed after all (§344) — its client portal needs public access; only Kopia and n8n go overlayOnly

## [0.63.6] — 2026-09-09

### Changed

- Kopia, n8n and ITFlow are now overlayOnly (§344 batch 1) — off the public tunnel, reached over the overlay with their own login, no Authelia stacked in front (§342)

## [0.63.5] — 2026-09-09

### Changed

- Verify §343 C: this bump touches only VERSION / CHANGELOG / README, so its deploy must be a bare git pull with no build, app sweep or restart

## [0.63.4] — 2026-09-09

### Changed

- Self-update only rebuilds and recreates what the git diff touched (§343 C) — a version/docs-only deploy is now a bare git pull; backend restarts only if backend code changed, apps recreate only if their own files did

## [0.63.3] — 2026-09-09

### Changed

- Version now lives in a repo-root VERSION file read live by the API (§343) — a version-only deploy needs no rebuild; bump-version.sh and the version-bump hook stop touching package.json

## [0.63.2] — 2026-09-09

### Apps

- DocuSeal: expose directly with only its own login instead of stacking Authelia in front (§342) — no app should present two login screens

## [0.63.1] — 2026-09-09

### Apps

- DocuSeal: run its first-run /setup wizard automatically on start (§341) — community edition has no SSO, so Authelia gates the hostname and the generated DOCUSEAL_ADMIN_PASSWORD account is created for you

## [0.63.0] — 2026-09-09

### Apps

- Add DocuSeal — document signing and fillable PDF forms (§22.3), single container on SQLite, auto-exposed behind Authelia

## [0.62.5] — 2026-09-09

### Fixed

- Auto-exposure now regenerates Authelia's access-control rules + OIDC clients — a newly auto-exposed app was getting an NPM host + DNS but no Authelia rule, so default-deny 403'd everyone (§331 follow-up)

## [0.62.4] — 2026-09-09

### Fixed

- Flag ClamAV `lanOnly` so auto-exposure (§331) doesn't publish a `clamav.<domain>` hostname that would proxy HTTP at the clamd protocol socket

## [0.62.3] — 2026-09-09

### Changed

- The Cloudflare token + tunnel-provisioning forms moved from the standalone /exposure page onto the Settings page (`<app-network-settings>`); the /exposure route and nav link are gone (§331 slice 4)

## [0.62.2] — 2026-09-09

### Removed

- The per-app 'Publicly expose this service' toggle from the service-card modal, the `GET /api/services/:name/exposure` endpoint, and the `apps:expose` capability — exposure is automatic (§331 slice 3)

## [0.62.1] — 2026-09-09

### Removed

- The per-app exposure API (PUT/POST `/api/services/:name/exposure`, `upsertServiceExposureConfig`) — exposure is automatic now, there is nothing to toggle (§331 slice 2)

## [0.62.0] — 2026-09-09

### Changed

- Exposure is now automatic: every app that can be exposed is exposed behind Authelia on each start and by the reconciler sweep, with no per-app opt-in (§331 slice 1)

## [0.61.1] — 2026-09-09

### Fixed

- Nextcloud header-trust: write the user_saml attribute mappings to the provider config (`occ saml:config:set 1`), not appconfig — user_saml 6.x moved them and the env-mode login failed with "IDP parameter for the UID not found"

## [0.61.0] — 2026-09-09

### Added

- Immich's first (admin) account is created automatically on an exposed start, using the Authelia admin's email, so single sign-on links to it instead of failing with "the first registered account must be the administrator"

## [0.60.1] — 2026-09-09

### Fixed

- Mealie's seed admin is auto-renamed off username `admin` on start, so an Authelia user named `admin` can sign in via OIDC without a `users.username` collision

## [0.60.0] — 2026-09-09

### Added

- First-run setup collects the webmaster's email and syncs it straight into Authelia, so the initial admin is a usable single-sign-on identity for the managed apps with no separate invite step

## [0.59.5] — 2026-09-09

### Fixed

- SSO app-access list no longer offers secondary exposure legs (`netbird-vpn:api`, `homepage:apex`); creating or editing a user with those exposed no longer 400s on the `appAccess` pattern check

## [0.59.4] — 2026-09-09

### Removed

- Beszel dropped — Uptime-Kuma kept for the status-page + alerting overlap; its user-sync path removed from the auth/users/services routes (§301e, §323)

## [0.59.3] — 2026-09-09

### Removed

- Syncthing dropped — Nextcloud already covers file sync for this roster (§301e, §322)

## [0.59.2] — 2026-09-09

### Removed

- kitchen-switcher dropped — a UI shim for a bookmark, not an app (§301e, §321)

## [0.59.1] — 2026-09-09

### Removed

- MeshCentral dropped — redundant once Guacamole reaches endpoints over the NetBird overlay (§301e, §320)

## [0.59.0] — 2026-09-09

### Changed

- Guacamole is reached directly over the overlay with its own login (like NPM admin / Pi-hole); removed the unreachable header-auth wiring and the guacamoleSync account provisioning (§318)

## [0.58.1] — 2026-09-09

### Fixed

- removedAppCleanup: delete root-owned app data via a root helper container (backend runs non-root), and match dirs by project-dir name not registry key (home-page vs homepage)

## [0.58.0] — 2026-09-09

### Added

- Removed apps are now cleaned up on boot — containers torn down (docker compose down) and the orphaned apps/<name>/ dir deleted (removedAppCleanup.ts)

## [0.57.0] — 2026-09-09

### Removed

- Forgejo removed from the project (apps/forgejo, registry entry, docs rows; ports 10560/10561 freed)

## [0.56.0] — 2026-09-09

### Added

- Navidrome — Subsonic-compatible music streaming server (apps/navidrome, port 10570)

## [0.55.0] — 2026-09-09

### Removed

- File Browser removed — upstream `filebrowser/filebrowser` was archived 2026-09-01 with no further security fixes, while holding the repo's most dangerous bind mount (host `~` read-write); the shared tree it seeded moved to `apps/nextcloud/data/shared/`, still served over SMB by Samba and watched by Paperless

## [0.54.0] — 2026-09-09

### Changed

- Stirling-PDF runs the ultra-lite image — every core PDF operation, but no bundled LibreOffice/OCR/Python runtime (~960 MiB RSS and 3.4 GB on disk down to ~200 MiB / 0.9 GB); switch back to :latest if Office-doc conversion or OCR is needed

## [0.53.0] — 2026-09-09

### Removed

- Metabase (BI dashboards over the apps' databases) removed — a speculative value-add with no wired consumer, ~1.34 GiB uncapped JVM, AGPL

## [0.52.0] — 2026-09-09

### Removed

- SQL Server (mssql) removed — the only proprietary-EULA app, carrying a large special-case surface (licence gate, x86Only guard, bespoke mssql backup engine, MSSQL_ secret branch) for one LAN-only database no client used

## [0.51.0] — 2026-09-09

### Removed

- WAHA (WhatsApp HTTP API) removed — automating WhatsApp Web breaches Meta's ToS (a non-software-terms flag in docs/licences.md), a headless-Chromium container at ~277 MiB, and nothing in the stack consumed it

## [0.50.0] — 2026-09-09

### Removed

- Postiz (social scheduling) removed from the registry and repo — heaviest stack on the host (~1.7 GiB across 5 containers), AGPL, and the §84 P4 glue it existed for was never built

## [0.49.8] — 2026-09-08

### Fixed

- Self-update panel: drop the redundant --build from the frontend/backend restart steps — the images were already built in the earlier building phase, so this cut real rebuild work at the exact point most exposed to memory pressure

## [0.49.7] — 2026-09-08

### Fixed

- Self-update panel: prune dangling images and build cache after the dashboard build and after updating every app, instead of letting reclaimable Docker cruft accumulate silently across runs

## [0.49.6] — 2026-09-08

### Features & architecture

- Fix reconcileDanglingSelfUpdateRun only recognizing a run stuck in restarting_backend: now compares the actually-running commit against any dangling run's target, closing the coverage gap that left an interrupted-earlier run stuck 'in progress' forever

## [0.49.5] — 2026-09-08

### Features & architecture

- Fix the self-update panel's build step: force the classic Docker builder instead of buildx's container-based one, which needs EXEC permission on docker-socket-proxy that's deliberately disabled

## [0.49.4] — 2026-09-08

### Exposure

- Fix the Exposure settings form's fields having no label association at all (missing for/id) — a real accessibility gap, found because it also made the fields unfindable by the E2E live-stack spec

## [0.49.3] — 2026-09-08

### Security

- Fix CORS rejecting the dashboard's own same-origin requests: recognize same-origin dynamically instead of a static allowlist that can never cover every valid hostname (LAN IP, public hostname, localhost)

## [0.49.2] — 2026-09-08

### Exposure

- Fix Authelia crash-looping when the first app's exposure is enabled on a fresh deploy: the access_control generator could emit default_policy: deny with zero rules, which Authelia itself refuses to load

## [0.49.1] — 2026-09-08

### Exposure

- Correct NPM's admin bootstrap for current releases: no fixed default account exists any more, it needs POST /api/users while GET /api/ reports setup:false — confirmed live on a throwaway NPM instance

## [0.49.0] — 2026-09-08

### Exposure

- Automate NPM's default-admin bootstrap: rotating off admin@example.com/changeme, and seeding the dashboard's Exposure settings, needs no manual step anymore

## [0.48.6] — 2026-09-08

### Security

- Authelia managed OIDC client secrets are written to configuration.yml as $pbkdf2-sha512$ digests, not plaintext (pre-empts Authelia's deprecation removal)

## [0.48.5] — 2026-09-08

### Fixed

- ensurePaperlessDropbox: tolerate a chmod EPERM when the shared drop box already exists world-writable but is owned by another container's uid — it was aborting every Paperless start

## [0.48.4] — 2026-09-08

### Changed

- Authelia OIDC: managed clients now use consent_mode implicit, so first-party apps skip the OAuth accept screen (§280)

## [0.48.3] — 2026-09-08

### Fixed

- Vikunja OIDC: register its Authelia client with token_endpoint_auth_method client_secret_basic — Vikunja authenticates to the token endpoint with HTTP Basic and has no knob to switch to POST, so the default client_secret_post gave invalid_client on the callback (proven live, §280)

## [0.48.2] — 2026-09-08

### Security

- Bind Nginx Proxy Manager's :80/:443 to loopback and point the tunnel origin at 127.0.0.1, so a LAN client can no longer send a spoofed Host header straight to NPM and skip Cloudflare (plan.md §279)

## [0.48.1] — 2026-09-07

### Fixed

- Vikunja OIDC: deliver Authelia's provider block via a managed config.yml — Vikunja won't surface a provider configured only through environment variables, so the login page showed no Authelia button (plan.md §271)

## [0.48.0] — 2026-09-07

### Apps

- Forgejo added — self-hosted Git forge with CI (apps/forgejo, port 10560, SSH git on 10561); proven live: image pulls, healthy in ~10s, /api/healthz passes

## [0.47.0] — 2026-09-07

### Apps

- Nextcloud can trust Authelia's forward-auth header (user_saml environment-variable mode), gated behind NEXTCLOUD_PROXY_HEADER_AUTH + exposure

## [0.46.0] — 2026-09-07

### Apps

- Immich logs in via Authelia OIDC — a managed immich.json config file (Immich has no OIDC env vars), written only while Immich is exposed; IMMICH_PASSWORD_LOGIN_ENABLED toggle drops the local form

## [0.45.0] — 2026-09-07

### Apps

- Mealie logs in via Authelia OIDC — first managed OIDC client to use PKCE + client_secret_basic; ALLOW_PASSWORD_LOGIN toggle drops the local form

## [0.44.0] — 2026-09-07

### Apps

- Homebox logs in via Authelia OIDC — client auto-registered on exposure, HBOX_OPTIONS_ALLOW_LOCAL_LOGIN toggle to drop the local form

## [0.43.2] — 2026-09-07

### Added

- Vikunja logs in via Authelia's OIDC provider: the dashboard registers the client and injects Vikunja's VIKUNJA_AUTH_OPENID_* config at start when it's exposed; toggle VIKUNJA_AUTH_LOCAL_ENABLED off after a first sign-in to drop Vikunja's own form (plan.md §271). Unproven against the live proxy.

## [0.43.1] — 2026-09-07

### Added

- Authelia OIDC-client plumbing: apps can declare an `oidcClient` in the registry and the dashboard registers a matching confidential client in Authelia's config on every exposure change, so they log in via Authelia instead of showing a second form (plan.md §270). No app wired yet.

## [0.43.0] — 2026-09-07

### Added

- Backup destinations: ftp/ftps kind driven by the rclone bundled in the Kopia image (Kopia has no native FTP backend) — new Settings fieldset, rclone.conf generated at start with the password obscured and FTP concurrency capped, test-connection via rclone lsd. Live proof against the test NAS blocked the same way SMB is (§267, §268); disk kind stays the proven external path.

## [0.42.1] — 2026-09-07

### Fixed

- Kopia backup source now ignores /kopia/data (its own local repository and cache) so an app-data snapshot no longer recursively swallows the repository — proven live: a snapshot dropped from a runaway 60+ GB to 3.1 GB / 50553 files, and restored byte-for-byte from a real external mount (§265, §266).

## [0.42.0] — 2026-09-07

### Added

- MeshCentral (apps/meshcentral): remote endpoint management, published as mesh.<domain>. Config is env-driven at start (image DYNAMIC_CONFIG); exposure injects the public hostname, the Docker bridge gateway into settings.tlsOffload (new exposureEnvKeys.gatewayOnExposure), and certUrl so agents pin the real public cert behind Cloudflare (§62.2).

## [0.41.1] — 2026-09-07

### Fixed

- mssql backup: the _dump dir is created by a root busybox container (the backend can't mkdir inside the uid-10001-owned data dir mssql-init sets up), and the .bak files are made world-readable so the file backup can archive them (§263f live proof).

## [0.41.0] — 2026-09-07

### Added

- SQL Server licence acceptance gate: a Settings panel shows the Microsoft EULA terms and a tick-to-accept; until accepted the backend refuses to start mssql and never writes ACCEPT_EULA=Y (§121.5, §263d).

## [0.40.2] — 2026-09-07

### Added

- SQL Server (mssql) backup engine: server-side BACKUP DATABASE writes a .bak per user database into apps/mssql/data/_dump/ for the file backup to capture, with a matching RESTORE path (§263c).

## [0.40.1] — 2026-09-07

### Changed

- Generate SQL-Server-policy-compliant SA passwords: consolidate the three secret-generation sites in appEnv.ts into one generateSecretFor() and add an MSSQL_ branch (3-of-4 char classes); also fixes APP_KEY only being special-cased on one of the three paths (§263b).

## [0.40.0] — 2026-09-07

### Added

- SQL Server Express (LAN-only) app skeleton and registry entry — x86-64-only guard in the start path, generated SA password, EULA acceptance still pending (§263a).

## [0.39.2] — 2026-09-07

### Added

- Wire Mealie's AI recipe parsing to the Settings Claude API key: the dashboard rotates Mealie's shipped admin default and configures an AI provider pointed at Anthropic's OpenAI-compat endpoint (§238).

## [0.39.1] — 2026-09-07

### Changed

- Rebrand tier 1 leftovers: the iOS home-screen title and the Apps page subtitle no longer say "Homelab" (§84.2 / §254 P7)

## [0.39.0] — 2026-09-07

### Added

- Postiz (social media scheduling) as a managed app — trimmed 5-container stack (Postiz + Postgres + Valkey + Temporal + Temporal's Postgres), AGPL-3.0 run unmodified; the §257 Temporal search-attribute blocker fixed via SKIP_ADD_CUSTOM_SEARCH_ATTRIBUTES + a health-gated depends_on (§254 P3)

## [0.38.0] — 2026-09-07

### Added

- Content page: generate a social-media post draft from a brief with the stored Claude key, then edit or delete stored drafts (§84.3 / §254 P2)

## [0.37.0] — 2026-09-07

### Added

- Settings: a Claude (Anthropic) API key field — stored once, masked on read, with a free "Test key" check against the Anthropic API; consumed by the coming content-generation and Mealie AI features (§84.3 / §254 P1)

## [0.36.2] — 2026-09-07

### Changed

- Exposure config: NPM admin API URL is now derived from the Docker bridge gateway + NPM_ADMIN_PORT on every read, not stored as hand-editable free text — a stale LAN/DHCP IP can no longer be seeded or typed in and 502 the whole tunnel (§252)

## [0.36.1] — 2026-09-06

### Changed

- Backup destination form: note that Backblaze B2 works through the existing S3-compatible kind (its S3 endpoint + key ID + application key) — no separate B2 destination type (§246)

## [0.36.0] — 2026-09-06

### Added

- Miniflux (`miniflux/miniflux`) — minimalist RSS/Atom feed reader over a companion Postgres; schema self-migrates on boot, admin created from env, no wizard (§22.8)

## [0.35.0] — 2026-09-06

### Added

- Metabase (`metabase/metabase`) — BI dashboards and questions over the stack's existing Postgres databases; own companion Postgres for app state (§22.4)

## [0.34.0] — 2026-09-06

### Added

- Syncthing (`syncthing/syncthing`) — continuous peer-to-peer folder sync; GUI via tunnel behind Authelia, sync over LAN-direct + relay pool, no router changes (§22.5)

## [0.33.0] — 2026-09-06

### Added

- IT Tools (`corentinth/it-tools`) — static offline box of developer/IT utilities, no backend or config (§22.7)

## [0.32.0] — 2026-09-06

### Added

- Scrutiny (`ghcr.io/analogj/scrutiny` omnibus) — hard-drive SMART health and failure prediction, a monitoring gap Beszel doesn't cover (§22.6); runs privileged for host-agnostic disk access

## [0.31.2] — 2026-09-06

### Security

- Tag nginx-proxy-manager `overlayOnly`: its admin UI controls all ingress + holds the TLS certs, so it's reachable over the overlay only, not the public tunnel (§210.3)

## [0.31.1] — 2026-09-06

### Added

- `overlayOnly` service flag: refuses public tunnel exposure for sensitive gateways (Guacamole, Pi-hole), which must be reached over the NetBird/Tailscale overlay (§210.3)

## [0.31.0] — 2026-09-06

### Added

- Beszel SSO account sync: dashboard users granted Beszel access are provisioned as Beszel accounts over its PocketBase API, so its TRUSTED_AUTH_HEADER path has an account to resolve (§229)

## [0.30.1] — 2026-09-04

### Roster

- Paperless's document intake now watches a shared-tree drop box instead of its own isolated consume folder

## [0.30.0] — 2026-09-04

### Added

- A Kopia-native S3-compatible backup destination (AWS S3, MinIO, B2, Wasabi, …), alongside disk/SMB/NFS

## [0.29.0] — 2026-09-04

### Changed

- **Removed the per-app "Update" button** — managed-app images no longer
  update independently per app. The only way any app's image moves now is
  as a batch step of a Business Lab self-update (`/updates`, "Update now"):
  after the dashboard's own rebuild, every installed app is pulled and
  recreated against whatever tag its compose file carries in the commit
  that `git pull` just landed, one at a time, tolerating any single app's
  failure without blocking the rest. This ties the whole stack's image
  versions to one commit of the repository instead of letting any one app
  drift ahead independently — the dev controls what "current" means by
  advancing a pin and pushing, not by clicking a per-app button.
- Removed the daily per-app "image update available" check and its
  `service_image_updates` table along with it — there is no longer a
  per-app action for it to inform, and the outdated/unknown badge is gone
  from the service card. `docker-compose.override.yml`'s image pins are
  still written and still shown ("📌 pinned"), now by the self-update batch
  instead of the old button; "Unpin" still works the same way.



### Added

- **Dashboard users are now auto-provisioned into Guacamole** (§200 slice
  3): every active account with `app-guacamole` granted (or the webmaster
  role) gets a Guacamole account, created and enabled automatically; an
  account that loses that access gets disabled, never deleted, so any
  connections/permissions set up for it by hand in Guacamole's own UI
  aren't lost. Runs on the same triggers as the existing Authelia sync
  (invitation accepted, roles/access changed, account deleted) plus
  Guacamole's own exposure changing. `guacadmin` is never touched. Note:
  this doesn't skip Guacamole's own login screen yet — that's slice 4.

## [0.27.1] — 2026-09-04

### Changed

- **Internal: `guacamoleClient.ts` gained user create/get/enable-disable**
  (§200 slice 2) — no user-facing effect yet, nothing calls it until slice 3
  wires it into an actual sync.

## [0.27.0] — 2026-09-04

### Added

- **Guacamole's shipped `guacadmin`/`guacadmin` default admin password now
  auto-rotates**, closing the gap left once it was exposed at a real
  hostname (§199): on the first successful login with the default
  credentials after a start, the backend generates a random password and
  sets it over Guacamole's own REST API — no human step, and idempotent by
  construction (a rejected default-credential login just means it already
  happened). `guacamole/guacamole` and `guacamole/guacd` are pinned to
  `1.6.0` rather than `:latest`, needed so a later SSO extension can be
  version-matched to the webapp build.

## [0.26.0] — 2026-09-04

### Changed

- **Authelia login is now mandatory by default for every exposed app**,
  instead of a per-app "Require Authelia login" toggle that defaulted off.
  The toggle is removed from the UI; the policy is now fixed (and no longer
  stored per app) via a `skipAutheliaProtection` registry flag, set only on
  the Home Page (deliberately the public front door) and Authelia itself (it
  can't forward-auth-gate its own login). The now-unused
  `service_exposure.authelia_protected` column is dropped by a startup
  migration.

## [0.25.0] — 2026-09-04

### Added

- **Dashboard self-update panel** (`plan.md` §131.4), gated to a new
  `system:update` capability (webmaster/admin only, same role model as every
  other capability). A new `/updates` page shows the running version, the
  current commit vs. `origin/main`, and how many commits behind; "Check now"
  re-fetches, "Update now" (confirm-gated) runs `git pull --ff-only` +
  `docker compose build` + `up -d --build` for `frontend` then `backend` —
  never `docker compose down`. The run survives the backend's own restart via
  a `self_update_runs` Postgres row (`state`: `checking` → `pulling` →
  `building` → `restarting_frontend` → `restarting_backend` → `done`/`error`);
  a boot-time reconciler closes out a dangling row as proof the new process
  came up. A build failure stops before anything is restarted, leaving the
  old containers running on the old code. Needs a new `REPO_ROOT`-mounted
  bind (auto-set by `start.sh`, same as `APPS_DIR`), `git` in the backend
  image, and `BUILD: 1` on `docker-socket-proxy` (the one exception to it
  never building images — every managed-app update still only pulls a
  prebuilt registry image).

## [0.24.0] — 2026-09-04

### Removed

- **Duplicati is gone; Kopia is the sole backup engine** (`plan.md` §81.5,
  §197). `apps/duplicati/`, `duplicatiClient.ts`, `backupTargetApply.ts` and
  every route/service/frontend reference are deleted. `backupScheduler` now
  gates the app-data run on Kopia directly instead of running it "alongside
  Duplicati". `GET /api/backups/status` now returns Kopia's status shape
  (`repositoryDescription`/`storageType`/`snapshotCount`/`lastSnapshotAt`/…)
  instead of Duplicati's. `POST /api/settings/backup-target/provision-job` is
  removed — Kopia registers its snapshot source itself, with no separate
  provisioning step.
- **`googledrive`/`ftp`/`ftps` backup destinations are removed** — Duplicati
  spoke those protocols directly; Kopia has no plain-FTP backend and its
  `gdrive` backend needs different credentials (a GCP service-account JSON,
  not an OAuth AuthID). Only `disk`/`smb`/`nfs` remain. A Kopia-native remote
  (S3/B2/SFTP/`gdrive`) is tracked separately in the README TODO.

## [0.23.0] — 2026-09-04

### Changed

- **The backup scheduler now snapshots Kopia alongside Duplicati**
  (`plan.md` §81.5). After the per-app database dumps, `backupScheduler`
  triggers a Kopia snapshot of `/source/apps` via a new
  `kopiaClient.snapshotAppData` (provision-if-needed + snapshot, one call,
  never throws). Runs on both the scheduled cycle and the manual "Back up
  now" button. Kopia's outcome is recorded in the `app-data` audit row's
  `kopia` metadata but does **not** gate the run — Duplicati stays the source
  of truth until it is removed. Kopia is skipped quietly when it has no
  password, and a Kopia failure never disturbs the Duplicati-gated result.

## [0.22.0] — 2026-09-04

### Changed

- **Saving a backup destination now reconfigures Kopia too**, alongside
  Duplicati (`plan.md` §81.5). `services/kopiaTargetApply.ts` translates the
  chosen destination into `apps/kopia/`'s `backup-target` volume: a mounted
  destination (disk/SMB/NFS) is used exactly as Duplicati uses it — Kopia's
  filesystem repository just sees a directory. Google Drive / FTP have no
  Kopia-native equivalent for the credentials stored here, so those leave
  Kopia on a local repository and the save response says so. `apps/kopia`'s
  `/repository` mount changed from a fixed bind to the same three-option
  templated volume Duplicati uses. `PUT /api/settings/backup-target` gains
  `kopiaRestarted` and `kopiaRepository` in its response and appends a
  `(Kopia: …)` note to `message`.

## [0.21.1] — 2026-09-04

### Added

- **`services/kopiaClient.ts`** — the client that drives the Kopia server's
  REST API, mirroring `duplicatiClient.ts` (`plan.md` §81.5, slice 2):
  `checkKopiaConnection`, `setRetentionPolicy`, `provisionBackupSource`,
  `runSnapshotNow`, `listSnapshots`, `restoreSnapshot` +
  `getRestoreTaskStatus`, and a never-throwing `getBackupSourceStatus` for a
  future schedule card. Handles Kopia's basic-auth + per-request CSRF-token
  dance (fetch `/`, scrape the `<meta>` token, replay it with the session
  cookies). Not wired into any route or the scheduler yet — that is a later
  slice; Duplicati still runs in parallel.

### Changed

- `apps/kopia/docker-compose.yml` pins `hostname: kopia` so a container
  recreate (an image update) does not orphan existing snapshots — Kopia keys
  every source by `(user, host, path)` and the host otherwise defaults to the
  container id.

## [0.21.0] — 2026-09-04

### Added

- **Kopia added as a self-configuring backup app** (`apps/kopia/`, port
  `10470`) — first slice of the Duplicati → Kopia migration (`plan.md` §81.5).
  An `entrypoint.sh` wrapper connects to the filesystem repository under
  `/repository` on start, creating it on the very first run (Kopia has no
  create-if-missing server mode), then runs `kopia server start` with `--ui`
  over plain HTTP behind basic auth. `KOPIA_PASSWORD` (repository encryption)
  and the two server passwords are generated by the dashboard via
  `autoGeneratedSecrets` — nothing typed. Registered in `services.ts` with a
  container-driven health state (the server's own basic auth 401s an
  unauthenticated probe; the compose healthcheck checks with the generated
  credentials). Not yet wired to the dashboard's backup destination or
  scheduler — those are later slices; Duplicati still runs in parallel.

## [0.20.0] — 2026-09-04

### Added

- **Periodic exposure drift reconciliation** — the backend now re-asserts
  every enabled public hostname against the live NPM + Cloudflare state on a
  ~6 h cadence (`services/exposureReconciler.ts`), the same idempotent path
  `POST /exposure/verify` runs for one app on demand. A hand-edit in NPM or a
  change made in the Cloudflare dashboard is reverted automatically; a
  hostname that can't be brought back to `provisioned` writes an
  `exposure_reconcile` failure to the audit log (the card already shows the
  `last_error`). No settings toggle — it no-ops when nothing is exposed or
  global exposure config is missing, and the first pass is delayed 10 min past
  boot to skip cold-start noise. Proven on the live stack: a clean pass over
  33 hostnames, and NPM drift on one host (wrong forward port) corrected on
  the next reconcile.

## [0.19.0] — 2026-09-04

### Added

- **Per-app backups in the dashboard** (§185 slice 4) — a "Backups" section on
  every app's Settings modal: **Back up now**, and a list of that app's local
  snapshots (timestamp, size, DB engine, any failed dumps) each with
  **Download**, **Restore** and **Delete**. Restore and Delete confirm through
  the app's in-page modal (`ConfirmService`) — no browser dialog — and Restore
  reports any warnings and refreshes the card since the app is bounced. Drives
  the slice 2–3 API; `OperationsService` gains the five calls.

## [0.18.0] — 2026-09-04

### Added

- **Per-app restore** (§185 slice 3) — `POST /api/services/:name/backup/restore`
  `{ file }`, behind `backups:manage`: stop the app, replace its `data/` from
  the archive (the live `data/db` server-DB dir is kept), replay the SQL dump
  into a freshly-started DB container (§183's `psql` / `mariadb` path), then
  bring the whole app back up. `appDumps.ts` gains `restoreServerDatabase`.
  Warnings (e.g. a failed replay) don't stop the app coming back. Proven end
  to end through the API on the live stack: n8n (Postgres) — 22 execution rows
  and the workflow name rolled back, a sentinel file gone, app healthy after;
  Vaultwarden (SQLite) — the wiped table restored from the `.sqlite` snapshot,
  sentinel gone, app healthy.

## [0.17.0] — 2026-09-04

### Added

- **Per-app backup API** (§185 slice 2) — four routes on the service resource,
  behind `backups:manage`: `POST /api/services/:name/backup` (dump + archive
  now), `GET …/backups` (list, newest first, with the manifest), `GET
  …/backups/:file` (download), `DELETE …/backups/:file`. The archive step now
  runs `tar` as **root in a throwaway alpine container** rather than in the
  backend process — the backend runs unprivileged and cannot read every app's
  data files (e.g. `valkey/dump.rdb`, Paperless index files, mode 0600), which
  a first live test against Paperless surfaced immediately. Proven through the
  authenticated API on the live stack: Postgres (Paperless) and SQLite
  (Vaultwarden) archives, download, delete, `user`-role → 403, unknown app →
  400, missing file → 404, traversal name → 422.

## [0.16.1] — 2026-09-04

### Added

- **Per-app backup foundation** (§185 slice 1, internal) — `services/appBackup.ts`:
  `backupOneApp` writes a self-contained `backups/apps/<name>/<name>-<ts>.tar.gz`
  (that app's fresh DB dump(s) + SQLite snapshot(s) + `data/`, live-DB dirs
  excluded the same way the Duplicati job excludes them) plus a manifest
  sidecar, then prunes to a per-app retention count; `listAppBackups`,
  `deleteAppBackup`, `pruneAppBackups`, path-traversal guard. `appDumps.ts`
  gains `dumpOneApp`. No routes or UI yet (slices 2–4). Proven on the live
  stack against a Postgres app (Paperless) and a SQLite app (Vaultwarden).

## [0.16.0] — 2026-09-04

### Added

- **Paperless document intake is virus-scanned against ClamAV** (§81.7) — the
  Paperless half of the roster wiring §179 started for Nextcloud. Paperless has
  no native antivirus, so the backend renders a `PAPERLESS_PRE_CONSUME_SCRIPT`
  (Python, in the image already) that streams each document to clamd's
  `INSTREAM` over TCP and aborts consumption on a `FOUND` verdict; an
  unreachable clamd fails open (exit 0), matching Nextcloud's
  `av_block_unreachable=false`. Since the base compose file can't carry that
  env var, a second dashboard-managed compose file
  (`docker-compose.managed.yml`) was added — separate from the Update button's
  image-pin override so an update can't wipe it. `clamav` added to Paperless's
  `requires`. Proven end to end on the live stack: an EICAR file is rejected
  (left in the consume dir, never imported), a clean file consumes normally,
  and with ClamAV stopped both pass.

## [0.15.1] — 2026-09-04

### Fixed

- **OnlyOffice wiring: the LAN-only fallback produced a broken config**
  (§180). §178 set `DocumentServerUrl` to the plain-HTTP gateway URL whenever
  OnlyOffice wasn't exposed — but the Nextcloud connector rejects a `http://`
  document server on an `https://` page ("HTTPS address for ONLYOFFICE Docs is
  required"). Now the gateway URL is only used when Nextcloud is *also*
  LAN-only; a public Nextcloud with an unexposed OnlyOffice wires the internal
  legs + secret, leaves `DocumentServerUrl` unset, and logs that OnlyOffice
  must be exposed. New "OnlyOffice: expose it, or keep Nextcloud LAN-only too"
  section in the webmaster runbook — including why a Cloudflare-Tunnel setup
  has no "Cloudflare IP ranges" to restrict NPM to.

## [0.15.0] — 2026-09-04

### Added

- **Nextcloud's antivirus is wired to ClamAV automatically** (§81.7, §179). On
  every Nextcloud start the backend installs + enables the `files_antivirus`
  app and points it at the ClamAV daemon (`daemon` mode, host-gateway IP +
  `CLAMAV_PORT`), via `occ` — the same throwaway-container pattern as the
  OnlyOffice connector, now factored into a shared `nextcloudOcc` helper.
  `av_infected_action=delete`; `av_block_unreachable=false` so a stopped
  ClamAV can't block all uploads (the background scan catches up), with
  `clamav` added to Nextcloud's `requires` so the dashboard still warns when
  it's down. Proven end to end — `occ files_antivirus:test` detects the EICAR
  test signature and passes a clean file.

## [0.14.0] — 2026-09-04

### Added

- **Nextcloud is wired to OnlyOffice automatically** (§81.4, §178). On every
  Nextcloud start the backend installs and enables the `onlyoffice` connector
  and points it at the document server via `occ` inside a throwaway
  `docker compose run` container — the same no-console-step pattern HACS uses.
  It sets the browser-facing URL (OnlyOffice's public hostname when exposed,
  else the host-gateway URL), the internal server-to-server URL
  (`http://<gateway>:<port>/`), the callback/storage URL, and the shared JWT
  secret (read from OnlyOffice's generated `.env`, passed through the
  environment so it never hits `ps` or the log). Idempotent; never blocks the
  start. Proven end to end — `occ onlyoffice:documentserver --check` reports
  the document server successfully connected.

## [0.13.0] — 2026-09-04

### Changed

- **The Update button now does the full job** (§131.4, §176). It still pulls
  and recreates, but the pull now runs under a shared maintenance lock so it
  can never land mid-backup-dump (and vice-versa — a scheduled dump waits for
  a running update), and afterwards it records the exact digest of every image
  it pulled into a dashboard-managed `apps/<name>/docker-compose.override.yml`.
  A fresh clone then recreates the same containers instead of whatever the
  tags point at that day. Every `docker compose` invocation now passes that
  override as a second `-f`. A **📌 pinned** marker and an **Unpin** button on
  the app card clear the pins (`POST /api/services/:name/update/unpin`) and
  drop the app back to its compose-file tags. Compose files stay read-only to
  the backend — the override is a generated file, like `.env`.

## [0.12.0] — 2026-09-03

### Added

- **FTP / FTPS backup destinations** (§131.4) — pick FTP or FTPS on the
  Settings page alongside disk/SMB/NFS/Google Drive. Like Google Drive it is
  a Duplicati-backend destination (no mount): the dashboard builds an
  `aftp://` target URL and **Test destination** verifies it through Duplicati
  itself. Reuses the SMB/NFS fields — server (`host` or `host:port`), remote
  directory, username, password. Verified against a real Duplicati that the
  URL is parsed, connects and authenticates; a completed transfer still needs
  a production-like FTP server (the "prove a non-Drive destination" item).

## [0.11.1] — 2026-09-03

### Fixed

- **Health checks** — a running service that publishes no host port and
  declares no `hostNetworkPort` is no longer probed at an address nothing
  listens on and marked unhealthy; the check is skipped (with a warning) and
  the service keeps its running-is-healthy default. No registry app hits this
  today — it guards a future portless one (§170).

## [0.11.0] — 2026-09-03

### Added

- **Samba** — a LAN-only SMB file share as a managed app (`apps/samba/`,
  §131.5). Windows-reachable on port 445 (a documented sub-10000 pin, like
  Pi-hole's 53); the dashboard generates the account password and renders the
  share definition to `data/smb.conf` before every start
  (`backend/src/services/sambaConfig.ts`), so there is no hand-edited config.
  A new `lanOnly` flag on the service registry keeps a non-HTTP app that
  publishes a port from being offered for public exposure — SMB never goes
  through the Cloudflare Tunnel. No Home Page tile (it is never "running and
  exposed"). Rows added to `docs/ports.md`, `docs/app-credentials.md` and
  `docs/licences.md` (Samba GPL-3.0, `dockurr/samba` wrapper MIT).

## [0.10.1] — 2026-09-03

### Added

- The invite flow's UI (§158, slice 158b — frontend). The Add-user form drops
  the password field, warns (with a link to Settings) when the mailbox isn't
  configured, and its button now reads "Create user & send invite". A new
  public **`/set-password?token=…`** page validates the link, takes a
  password, activates the account and signs in. The Users list shows a
  **"Pending invite"** badge on inactive rows with a **"Resend invite"**
  action (and hides "Reset password" until the account is active). Settings →
  General gains a **Dashboard URL** field (shows the effective value, blank
  falls back to the derived guess).

## [0.10.0] — 2026-09-03

### Changed

- Dashboard-created accounts are now **invited by email**, not given a
  password by their creator (§158, slice 158a — backend). `POST /api/users`
  drops the `password` field and now requires `email`, a configured mailbox
  and a dashboard URL; it creates the account **inactive** (`password_hash`
  is now nullable) and emails a single-use, 72-hour set-password link. New
  public `GET`/`POST /api/auth/invitation/:token` (view / redeem — redeeming
  activates the account and returns a session) and
  `POST /api/users/:id/invitation/resend`. The users list reports `active`.
  Login refuses an un-activated account with a clear message. `/setup` and
  `./start.sh recover` still set a password directly. New `nodemailer`
  dependency (the repo had only a connection tester); a **Dashboard URL**
  setting feeds the link, pre-filled from the exposure base domain.

## [0.9.5] — 2026-09-03

### Added

- Authelia `access_control` generation (§151, slice 2d — closes slice 2).
  The dashboard now writes a marker-delimited block into
  `apps/authelia/config/configuration.yml`: `default_policy: deny` plus one
  `one_factor` rule per exposed + Authelia-protected app, each admitting
  `group:admins` (a webmaster) or `group:app-<name>` (a granted user), and a
  `bypass` for Authelia's own portal. An app with no rule is unreachable. It
  regenerates whenever exposure or the Authelia flag changes (the
  `PUT /services/:name/exposure` path) and restarts Authelia when the block
  moved. `configuration.yml` is now gitignored and seeded from a fail-closed
  `configuration.yml.example` by `start.sh`, like `users_database.yml`.

## [0.9.4] — 2026-09-03

### Added

- Authelia users-file sync (§151, slice 2c). The dashboard now owns
  `apps/authelia/config/users_database.yml`: every managed account with an
  email is written as an Authelia user, its bcrypt password hash copied from
  the dashboard account verbatim, and its groups derived from the SSO
  app-access list — `admins` + every `app-<name>` for a webmaster, the granted
  `app-<name>` groups (plus any the app declares) for everyone else. The sync
  runs best-effort after every create / access change / password reset / role
  change / delete and from `./start.sh recover`; a failure is surfaced as a
  `warning` on the response, never rolled back. Authelia's file backend is now
  configured with `watch: true`, so it reloads the file with no restart. The
  rebuild never writes an empty user list (that would lock every gated app
  out). Access-control rules per app are still to come (slice 2d).

## [0.9.3] — 2026-09-03

### Added

- The Access UI on the Users & roles page (§151, slice 2b). The create form
  gains a required **Email** field and an **SSO app access** checkbox list
  built from `GET /api/users/app-access-options` — each app shows its
  hostname and a badge for any Authelia group the grant implies. Each account
  row gains an **Email** column and an **Edit access** action that expands to
  an email field + the same app checkboxes, saved via `PUT
  /api/users/:id/access`. Still no Authelia write — that is slices 2c/2d.

## [0.9.2] — 2026-09-03

### Added

- Data model + API for per-user email and the SSO app-access list (§151,
  slice 2a). New `users.email` column and `user_app_access` allowlist table;
  an optional `autheliaGroups` field on the service registry. `GET
  /api/users/app-access-options` lists the apps an account can be granted —
  those currently exposed and Authelia-protected, Authelia excluded. `POST
  /api/users` accepts `email` and `appAccess`; new `PUT /api/users/:id/access`
  replaces an account's email + app list. The users list now carries both.
  Nothing is written into Authelia yet — that is slices 2c/2d.

## [0.9.1] — 2026-09-03

### Added

- The per-admin **Features** editor on the Users & roles page (§152, slice
  152b). When an account is an admin (and not a webmaster), the create form
  and its row show a checkbox per dashboard capability — start/stop apps, app
  config, exposure toggle, exposure settings, backups, settings, audit log,
  users & roles — pre-ticked from what the account currently holds, with an
  inline "Save features" that appears when the set changes. All on by default;
  an admin must keep at least one.

## [0.9.0] — 2026-09-03

### Changed

- Reshaped the role model to **webmaster / admin / user** (§152, backend
  slice 152a). `/setup` and `./start.sh recover` now create/restore a
  **webmaster** — every capability, always, never restrictable. **admin** is
  full by default but a webmaster can switch individual dashboard features off
  per account (new `user_capabilities` grant table; no rows means all-on).
  **user** is unchanged. `owner` and `it_admin` are gone: a startup migration
  renames `owner` → `webmaster` and `it_admin` → `admin` (seeding the six
  features the old it_admin role granted so migrated admins keep exactly their
  reach). New `PUT /api/users/:id/capabilities`; `/api/users` and the auth
  responses now carry each account's effective capability set. The "last
  owner" guards are now "last webmaster".

## [0.8.0] — 2026-09-03

### Added

- Named roles that gate the dashboard (§131.3 / §150). Four roles —
  **owner**, **it_admin**, **webmaster**, **user** — held in a new `user_roles`
  join table (a user may hold several; capabilities are the union). Every
  existing account is migrated to `owner`. The API enforces a capability per
  route (`requireCapability`); the frontend hides nav entries and the menu
  tiles a role can't reach, and route guards bounce a typed-in URL. The Users
  page gains a role column and a per-account role editor, and the create form
  now requires picking at least one role. `GET /api/auth/me` returns the
  caller's roles and capabilities; `./start.sh recover` restores the `owner`
  role alongside the password.

## [0.7.0] — 2026-09-03

### Added

- A CPU / RAM / disk read-out in the shell header (§147.2), polling
  `GET /api/health` every 30s and colour-coding each meter on the thresholds
  the API reports. `GET /api/health` now also returns `cpu.percentUsed` —
  non-idle CPU time since the previous poll (or a short inline sample when
  polls are close together); it does not feed the `status` field.

### Changed

- The dark theme is now Tailwind's `slate` ramp (§147.1) — the same palette
  gethomepage runs on the Home Page — so the dashboard and the Home Page read
  as one product. The page background matches gethomepage's exactly
  (`#1e293b`), with card panels lifted one step above it; a blue accent stays
  for buttons and active states.

## [0.6.0] — 2026-09-03

### Changed

- Utils moved onto its own `/utils` route (§131.1 slice 6), taking the Health
  checks panel with it — both are stack-wide operational tools. This was the
  last content on `/dashboard`, so the Dashboard route, its nav button and
  `DashboardComponent` are **removed**. Every dashboard area is now its own
  route; the post-login menu is the only landing page.

## [0.5.0] — 2026-09-03

### Changed

- Settings moved off the Dashboard onto its own `/settings` route (§131.1
  slice 5). The `settings-panel` component became the `SettingsComponent` page
  (`pages/settings/`), with a "Settings" nav button and the Home menu tile
  repointed. Same four panels (General, ntfy alerts, email, backup
  destination), no API change. The Dashboard route now holds only Health
  checks and Utils.

## [0.4.0] — 2026-09-03

### Changed

- Exposure & networking moved off the Settings stack onto its own `/exposure`
  route (§131.1 slice 4). The Cloudflare Tunnel token and the first-start
  exposure-provisioning form (base domain, tunnel/zone IDs, Nginx Proxy
  Manager credentials) are now an `ExposureComponent`, with an "Exposure" nav
  button and the Home menu tile repointed at it. Same forms, no API change.
  Settings keeps General, ntfy alerts, email and the backup destination.

## [0.3.1] — 2026-09-03

### Changed

- Dark-theme polish pass (§141). `--bs-secondary-color` lifted from `#9aa4b4`
  into the slate-200/300 range so `.text-body-secondary` (card subtitles, menu
  descriptions, the header's "Signed in as …") reads against the near-black
  canvas; headings and panel titles now resolve to pure white.
- The post-login menu is a bento grid — Apps, Backups and Account security span
  two columns, on a fixed row height so every card body lines up. The
  "Opens in …" badge moved to each tile's top-right corner instead of a
  bottom-aligned slot that left a void on short tiles.
- The shell nav is plain text links with a solid borderless pill on the active
  route, replacing the row of fixed-width outlined buttons.

## [0.3.0] — 2026-09-03

### Changed

- Backups & restore moved off the one-page dashboard onto its own `/backups`
  route (§131.1 slice 3), with a "Backups" nav button in the shell header and
  the Home menu tile repointed at it. The schedule, "Back up now", the
  Duplicati status line and the archive list are unchanged — same components,
  no API change. The dashboard now carries only Settings, Health checks and
  Utils.

## [0.2.1] — 2026-09-03

### Changed

- OnlyOffice no longer gets a Home Page tile. Its public exposure exists only
  so a remote browser can load the editor Nextcloud embeds — it is
  infrastructure, not a destination. A `hideFromHomePage` registry flag
  (`services.ts`) suppresses the tile while keeping the app running and
  exposed; the mandatory `homepage.*` labels are unaffected (plan.md §131.2).

## [0.2.0] — 2026-09-03

### Added

- **Apps** is now its own route (`/apps`), split off the single-page
  dashboard: service summary, the running-apps table, and the full
  start/stop/configure list. What remains at `/dashboard` is the stack-wide
  areas (plan.md §131.1).
- A reusable collapsible **panel** (`<app-panel>`): title, one-line subtitle,
  and a body that starts collapsed. Every data section on every page —
  Apps, Dashboard (Backups / Health / Utils), the six Settings sections,
  Users, Audit logs, Account security — is now one of these.
- An in-app **confirm dialog** (`ConfirmService`) replacing the browser's
  `window.confirm()` for the restore-backup and delete-user actions.
- A dark theme (Bootstrap 5.3 `data-bs-theme`) with a project palette and
  `--app-*` surface tokens; every card shares one background and a raised
  shadow.
- A `.table-stack` utility that collapses wide tables to a card per row below
  the `md` breakpoint, so no table scrolls sideways on a phone.

### Changed

- Dates render as `dd/MM/yyyy` (with `HH:mm` where the time matters).
- The post-login menu uses a fixed 3-column grid; header nav buttons are all
  one width.
- `setup` and `recovery` now return to `/home` rather than the (now partial)
  `/dashboard`.

## [0.1.0] — 2026-09-03

### Added

- A post-login menu page and a shared app shell (one header and footer around
  every signed-in page). Signing in now lands on the menu; each area is
  reachable from the header nav or a menu tile (plan.md §131.1).

### Changed

- The dashboard's own header and footer moved into the shared shell, so the
  version string and navigation are the same on every page. The per-page
  "Back to dashboard" buttons are gone — the header nav replaces them.

## [0.0.1] — 2026-09-03

### Added

- A version string in the dashboard footer (`Business Lab v0.0.1`), served
  from the backend at `GET /version` so it reflects what is actually running
  rather than what the frontend was built with (plan.md §131.4).
- This changelog. Earlier history lives in `plan.md`'s numbered sections and
  `git log`; `0.0.1` is the first tagged point, not the first change.
