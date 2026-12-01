# TODO

**This list is the single place open work is tracked.** An item is deleted when
it is done — not ticked off and left behind. Section references point at
`plan.md`.

### 🔴 URGENT — review remainder (plan.md §889)

The fourteen findings of the 2026-10-08 review that have not landed, all marked urgent by the
owner. Listed most-severe first, which is the order to take them in. Each was re-verified
against the tree at `0.167.1`. Test first, own commit and version bump each; delete an item when
its fix lands (a fix still needing a `beta` look leaves its own beta item behind).

- [ ] **Beta-test nodemailer 10 (plan.md §892)** — *2026-10-14 at 0.173.30 (plan.md §955): Settings → Email → Test connection: "Sending and receiving both verified." Left: backup and alert mails.* *2026-10-13 at 0.173.4: an invite reached
      Gmail with its set-password link, and the link worked. Left: Settings test email, backup/alert
      mails.* On `beta`, after the update rebuilds the backend:
      send a test email from Settings, invite a user and confirm the set-password link arrives,
      and check the backup/alert mails still send.
- [ ] **Beta-test the app workspaces on Angular 21 (plan.md §906)** — *2026-10-14 at 0.173.30 (plan.md §955): Hotel admin signs in through Authelia and loads ("No properties yet" for `claude-test`), Check-in and Feedback load and explain a missing code; no console errors.* *2026-10-14 at 0.173.4: Hotel
      admin loads with its data, Tally lists the shop and its day view loads, the language select flips
      it to English and back; no console errors. Left: Check-in submit and Pulse (guest links), Hotel
      sign-in.* On `beta`, after the update
      rebuilds Hotel and Tally: open Check-in (guest form submits), Pulse and Hotel admin (each
      loads, signs in, shows data), and the Tally web app (day view, language switch). No console
      errors; the pages look unchanged.
### Review batch 3, 2026-10-08 (plan.md §884)

Infrastructure robustness, five items. Three touch Docker or nginx, so they need a real look.

- [ ] **Beta-test that daily backups run every day (plan.md §918)** — on `beta`, after the update
      restarts the backend: Backups lists one new archive on each of the next two mornings (the run
      at the scheduled hour), not every other one.

### Review batch 2, 2026-10-08 (plan.md §879)

The security remainder of the same review, four items, each its own commit and version bump.

- [ ] **Beta-test the access-token purpose claim (plan.md §879 item 1)** — *2026-10-14 at 0.173.30 (plan.md §955): a tab whose access token the server rejects (bad signature) got two 401s, one `/auth/refresh` 200, stayed signed in, no toast; Logout then a reload lands on the password form. Left: a tab kept open across a real update, and one left open over an hour.* on `beta`, keep a
      tab signed in *across* the update, then click around: every access token issued before
      the change is now rejected, so the first request 401s and the app spends its refresh token
      for a new one behind the scenes. You should **not** be signed out and should see no error —
      if you land on the sign-in screen, that silent refresh is broken. Then leave a tab open for
      over an hour and confirm it still works (the same refresh, on the normal hourly schedule),
      sign in once with 2FA, and use **Sign out** and confirm the next page load asks for a
      password.
- [ ] **Beta-test that recovery mode still works (plan.md §879 item 4)** — *2026-10-13: over the
      public hostname `/api/recovery/status` is `available:false`.* Left: on the host,
      `./start.sh recover reset-password <user>` still resets a password (Claude's run was refused
      by its own permission classifier), and `/recovery` in a browser over the public hostname says
      recovery is not available there.

### Review batch, 2026-10-08 (plan.md §873)

Four items from a whole-repo review, run in this order, each its own commit and version bump.

- [ ] **Beta-test that an admin cannot promote itself to webmaster (plan.md §873 item 1)** — *2026-10-13,
      over the API as an `admin`: granting `webmaster` is 403; making an account `admin`, resetting an
      ordinary password and deleting all work. 2026-10-14 at 0.173.30 (§954): as `claude-test` (admin),
      `PUT /api/users/1/password` on `mat` (webmaster) is 403 "Only a webmaster can change a webmaster
      account." and the password is unchanged; the Users page shows only Edit access on `mat`'s row.*
      Left, as the webmaster: Edit roles and Reset password on an admin's row still work.
- [ ] **Beta-test the cached status and health polls (plan.md §873 item 3)** — *2026-10-13 at
      0.173.4, two Chrome tabs: a Samba stop showed in 2.5 s and 14.1 s, a start in ~3 s, CPU moves
      in both. Left: disk alert. The port-change step no longer applies — `*_PORT` keys are hidden
      from the settings form (`service-card.component.ts` `visibleEnvFields`).* On `beta`, open the
      Apps page in two tabs for a few minutes: the cards still flip to Running within ~15 s of a
      start and back on a stop, the header's CPU/disk/memory figures still move and agree between
      tabs, and a disk alert still appears when a threshold is crossed. Change an app's port in its
      config panel and confirm the Running panel shows the new port after a restart (that value is
      the one now cached per cycle).

### Critique round 2 (plan.md §812)

Surfaces never critiqued. Per item: `/impeccable critique` against a real render, log the
score in a new plan section, then fix one page at a time, test first, own commit and version
bump. Delete the item when its fixes land (a fix still needing a `beta` look gets its own item).

- [ ] **Beta-test that an update applies new app settings without a restart (plan.md §944)** — *2026-10-14,
      run 151 (0.173.30 → 0.173.31, plan.md §958): classified `apps: [tally]`, `build: [backend]`; the
      trigger audit row says `appsDeferred: ["tally"]`; the new backend (created 15:17:31) recreated
      `tally-tally-1` at 15:20:51 and the run closed with `self_update_complete`, `appsUpdated: 1`,
      `pendingApps: []` — the mechanism is proven.* Left: on a release that adds a dashboard-rendered
      setting, see it in the app's env with no Parar/Iniciar, and watch the Update page show "Updating
      apps" (step 5 of 5) after the dashboard comes back.
- [ ] **Beta-test the translated rate-limit message (plan.md §933)** — hard to provoke by hand (200 API
      calls per 15 min); if a 429 shows up in pt-PT it reads "Demasiados pedidos em pouco tempo…".
- [ ] **Beta-test the Utils critique fixes (plan.md §841)** — *2026-10-14 at 0.173.30 (plan.md §955): Home and Settings in pt-PT at 390px: no English, no sideways scroll.* *pt-PT laptop passed (2026-10-14 at
      0.173.4); EN on a phone passed (2026-10-14 at 0.173.26, plan.md §947): Server health rows, Try again
      when the health read fails and recovery after it, Find devices by keyboard and click with focus
      kept, "Scanning your network…" then "Found 10 devices." announced, This server first, Not
      recognised group, no sideways scroll.* Left: an account with `apps:control` but not
      `settings:manage` sees no Find devices panel and gets 403 from `POST /api/network/scan`; with the
      box's network unplugged, a scan's failure shows beside the button; Home and Settings in pt-PT on a
      phone.
- [ ] **Beta-test the Content critique fixes (plan.md §845, §847, §950)** — *2026-10-14 at 0.173.4, pt-PT:
      (2) adding an address with Enter announces "… adicionado." and keeps focus in the box; Remover
      asks first, names the address, and the row goes. 2026-10-14 at 0.173.29 (§950), EN laptop and
      pt-PT phone: first visit opens "What should the post say?", no "Brief"/"Claude"; "3600 / 4000
      characters" appears, typing stops at 4000; the wait line shows while generating; a failed
      generate (Gemini "high demand", 502) says "The draft could not be written. Try again in a moment.",
      keeps the text and the focus; Delete asks first and announces "Draft deleted."; pt-PT phone has no
      English and no sideways scroll. Retried 14:19 (§952) and 15:24 (§959): Gemini still "high demand". Left: after a successful generate — Drafts opens with the cursor
      in the new draft; Copy, Save (cursor stays), Email to subscribers' dialog; Delete puts the cursor
      in the request box; the public form.* 16/40, all six done. Decided 2026-10-06:
      Content is a **post generator**, and **subscribers are managed on the same page**. In order,
      test first, one commit and version bump each: (1) done (§846) — on `beta`, edit a draft and
      press Email to subscribers without Save: the dialog says your changes are saved first, and the email that
      arrives has the edited text; clear the box and press it: refused, nothing sent; (2) done (§848) — on `beta`, Content has a Subscribers panel: add an address with the keyboard
      ("Added …" is read out, the box keeps focus), it appears in the list; subscribe through the
      public form, then use the unsubscribe link in a sent email, and the row reads Unsubscribed with
      a date; typing that address in the box again is refused ("Only they can sign up again"); Remove
      asks first and names the address; on a phone the rows stack with no sideways scroll; an
      account without `settings:manage` cannot reach it (403);
      (3) done (§849, §850) — on `beta`, a draft shows Copy, Save, Email to subscribers, Delete;
      Copy puts the text on the clipboard (try it over plain http on the LAN too) and says so;
      Email to subscribers opens a dialog naming how many people, the subject and the text, and with
      no subscribers it refuses with a pointer to the Subscribers panel; after a real send (needs the
      shared mailbox set) the draft reads "Sent <date> to N subscribers", and sending it again warns
      "You already sent this post"; (4) done (§851) — on `beta`, a send where some addresses bounce (e.g. add one at a dead domain
      next to a good one) is a yellow warning "Sent to 1 of 2 subscribers. 1 did not get it.", and the
      draft keeps the line "1 of 2 subscribers did not get it. Sending again emails everyone…" in
      readable colour on both themes; (5) done (§852) — on `beta`, with no AI key set, Generate (Enter on the button) says "No AI key is set
      up yet… Add one in Settings." beside the button with a working link, the brief is kept, no toast;
      with a key, the wait line reads "Writing your draft…", the Drafts panel opens and the cursor is in
      the new draft; Save leaves the cursor in that draft, Delete announces "Draft deleted." and
      leaves it in the brief box; stop the backend and reload: the drafts area offers Try again; in
      pt-PT no English error text appears anywhere on the page; (6) done (§853) — on `beta`, a first visit lands on the open "Generate a draft" box asking "What
      should the post say?", with Drafts open too once there are drafts, and no "Brief" or "Claude"
      anywhere, in pt-PT too. All six are done (plus two minor findings, §908: trailing-whitespace dirty check, brief counter — on `beta`, paste 3600+ characters into the brief box: a "N / 4000 characters" line appears, typing stops at 4000); this item is now only the `beta` looks. On `beta`, after each: open Content on a phone and
      a laptop, EN and pt-PT.
- [ ] **Beta-test the busy-provider fallback (plan.md §953)** — *2026-10-14 at 0.173.31 (plan.md §959): the one-key path is proven live — Gemini busy at 15:24:35 ("next": "google"), retried 4.4 s later, busy again ("next": null), then the usual 502 and message. Left: the switch to a second provider, which needs a second key (Groq has a free tier).* on `beta`, with keys for two providers
      in Settings → AI API Keys, generate a draft while the chosen one is overloaded (Gemini's "high
      demand" spells come on their own; there is no way to force one): the draft still arrives, and the
      backend log shows "AI provider busy while generating a social draft" with `next` naming the
      provider that wrote it. With only one key, a busy spell costs one quiet retry (about 1.5 s) before
      the usual message.
- [ ] **Beta-test the small pages' fixes (plan.md §855-§862)** — *2026-10-13 at 0.173.4, Audit
      logs in Chrome: Result first, actions as sentences with the code on hover, "21–40 of 9735",
      the 30-day/Europe/Lisbon line, Enter on a no-match filter gives Clear filters, a long probe
      resource wraps, Export CSV keeps raw codes, a "from" time filters in Lisbon time, backend
      stopped gives the Retry alert (below the stale rows, off-screen on a full page). (6) passed
      as `claude-noaccess`: "signed in as", empty Request access names the missing email, focus
      lands on "Request sent", "Sign in with a different account" signs out and Authelia's
      session stays. (5) failed: a 502 showed the generic text, fixed in §925 — 2026-10-14 at 0.173.21 with the backend
      stopped it reads "Não foi possível contactar o servidor…" and Tentar de novo. Left: (1-2) unsubscribe from a real advert email.* All seven §854 findings are in; on
      `beta`, EN and pt-PT, phone and laptop: (1-2) open an unsubscribe link from a real advert
      email: one button, nothing happens until the tap, reload does not unsubscribe, a second tap is
      harmless; the email ends "You are receiving this because you subscribed to <dashboard host>."
      above the link, its headers include `List-Unsubscribe` and `List-Unsubscribe-Post`, the mail
      app's own unsubscribe button works in one tap (that also proves `/api/subscribers/*` is
      reachable at the public URL), "Subscribe again" brings you back, no "Go to sign in";
      (5) with the backend stopped the page says it could not reach the server and the button reads
      Try again (the 429 text needs 20 taps in 15 min); (3-4, 7) Audit logs: Result is the first column,
      actions read as sentences (hover shows the code), a long probe resource wraps, Export CSV keeps
      raw codes; stopping the backend gives an alert with Retry, a filter with no match gives Clear
      filters, Enter in a filter searches, paging reads "21-40 of 200", the retention/time-zone line
      shows, a "from" time filters in your own zone; (6) open a denied app signed in without access:
      "signed in as", Request access pressable when empty and names what is missing, focus on the
      confirmation after sending, "Sign in with a different account" signs out (Authelia's own
      session stays).
- [ ] **Beta-test the sign-in flow critique fixes (plan.md §827)** — *2026-10-14 at 0.173.26, EN and
      pt-PT, 390px and 1280px (plan.md §945): login, the code step, a used invite link and `/recovery`
      all pass. Left: the two pages a live box cannot show.* Setup (only on a box with no admin yet:
      mismatch under the confirm field, "At least 8 characters.", Show on both fields, cursor in the
      first field) and set-password from a fresh invite (cursor in the password, a refused password
      shown inside the card, Show on both fields), each on a phone in EN and pt-PT.
- [ ] **Beta-test the Updates page critique fixes (plan.md §834)** — *2026-10-13 at 0.173.4, EN
      and pt-PT laptop: panel open, one "Up to date"/"Atualizado" badge at 13px, Update now blue. 2026-10-14,
      6 behind: the confirm (pt-PT at 1280/390px, EN at 1280px) has a blue Atualizar/Update, says
      changed apps update too and no backup is made first, naming the Backups page — (2) and (5) pass.
      Left: (1), (3), (4) — offline box, failed check, a real update.* All five done; this item is now
      only the `beta` look, on a phone and a laptop, EN and pt-PT. (5) §839 — the page opens with the
      panel open and leads with one badge: "Up to date" / "N updates available" / "Updating…" /
      "Last update failed" (red) / "Updated, N apps need attention"; badges are 13px; the confirm's
      Update button is blue, not red. The other four: (1) §835 — with the box offline press Update now:
      the red headline says nothing changed, the git error is behind a closed "Technical details";
      reconnect and press again: it updates (a real failed build cannot be provoked from the page; the
      retry that rebuilds is unit-tested only); (2) §836 — the confirm says changed apps update too and
      no backup is made first, naming the Backups page; (3) §837 — in pt-PT a failed Check now shows
      a Portuguese toast and the check-failed line keeps the git message behind "Detalhes técnicos",
      and the progress line says "os ecrãs do painel" / "o motor do painel"; (4) §838 — during a real
      update the line reads "Step 2 of 5. Getting the update ready…" with "You can leave this page
      open…", Tab lands on it after you confirm, and when the run ends focus lands on the result.
- [ ] **Beta-test that Update now retries failed apps (plan.md §863)** — on `beta`, break one app's
      pull (e.g. point its image at a missing tag in a throwaway state, or stop the registry reach),
      press Update now after a pull that touches that app: the run lands with a warning naming it; fix
      the cause and press Update now again: the box says nothing is behind but runs, only that app
      updates, the warning goes away, and a third press says "Already up to date". Also after a build
      failure (§835) pressing Update now rebuilds instead of saying up to date.
- [ ] **Beta-test Tally: web app on a phone, then the Windows agent (plan.md §669–§810)**
      Web app, on `beta`, on a phone (390px, pt-PT), shop day view:
      - Hero: today's takings is the largest thing on the page, readable at arm's length.
      - Under the hero: "▲ €X acima de <weekday> da semana passada até às HH:00". Mid-afternoon it reads "…by HH:00" with a complete hour. A running day says "a esta hora" ("by this hour"); a closed day has no hour.
      - A day with no last-week data degrades the sentence instead of lying.
      - A closed (archive) day names its date ("Taken on dd/MM") in the hero, including a past day. A closed day with no sales says "No takings that day", not "yet" or "today".
      - Before the first sale of a running day, only the one-sentence card, Tables in use and Here now show. No hourly card, no empty staff or payment charts; the Tables/Items bar stays.
      - Clarity wording: "Taken plus open tabs", "Not paid yet", "Faturado mais contas abertas", "Ainda por pagar".
      - Saturday and Monday read "… da semana passada" in pt-PT.
      - A typed day outside the picker's range, and a typed 2030 date, are refused.
      - The six Wintouch counters are collapsed by default; opening them is one tap.
      - "Last seen": with the till PC offline, it shows the real time (and the date if it was yesterday), not the time the page opened.
      - A €10,000+ open-tabs figure at 360px does not spill out of its tile.
      - Switch away for a few minutes and back: figures refresh on return, not on the next 30 s tick, also on a past day.
      - Tap an hourly column: it reads "14:00 · 434,00 €".
      - Items table shows ten rows and "Mostrar todos (101)".
      - A shop with no tables opens on Items, with no empty Tables tab.
      - Till PC switched off: the panel says to check it and recovers on its own, also on a past day.
      - Touch emulated (`pointer: coarse`): the day-counters heading, a table's number and the back link are 44px.
      - Tab title reads "<shop> · Tally".
      - With tables awaiting payment, "Tables in use" counts them (6 seated + 4 waiting shows 10, "4 waiting to pay").
      - Sole-shop viewer (non-admin granted exactly one shop): lands on the shop directly, no flash of the list, no "← All shops" link, browser Back does not bounce. Then an admin with one shop and a non-admin with two still see the list and the link.
      - Language switch: navbar select flips English ⇄ Português, the choice survives a reload. In Português the Shops list, a shop page (stat cards, chart, Tables and Items sold tabs) and the Manage panel (access list, Issue enrolment code) have no English left, dates are dd/MM, money is `4 582,18 €`.
      - Update rebuilds Tally (after pulling `beta`): `docker images tally-tally` shows a new timestamp; the update result names `tally-tally:latest`, not just recreated. A buildx/403 error is §290 again.
      - Update rebuild, admin view: the Tally page's **Download setup** card appears; the shops page no longer shows "Email settings"; `tally-db` has no `smtp_settings` table; if `hotel` is installed, `hotel-core` is rebuilt too.
      - Agent after an update: shows Offline only while the container is down and returns to Online within ~10 s of it being healthy. Event log shows short retries ("retrying in 00:00:02/04/08"), never "token may have been revoked" for a 503.

      Windows agent, on the Wintouch box, against the real Wintouch data:
      - Installed agent serves live reads: the shop dashboard on `https://tally.tx-home-utils.com/` shows live tables, guests and open tabs, not an offline or error state; one number (free tables or open tabs) matches Wintouch. If it misbehaves, stop the service and run `Wintouch.Tally.Agent.exe run` from an elevated console to read its log.
      - Running day figures, after installing the new setup exe: shop page says "Business day 27/07/2026"; invoiced €9,640.16; Items sold tab shows 107 items / 434 units with article code and family (top: Cerveja Barona Lagger P0316 ×33); no "Pode Sair Mesa".
      - Older days via the Day picker: 03/06/2026 reads "Closed day 03/06/2026", invoiced €9,494.45, staff led by Philipe Santos, payments Cartao €7,950.53 / Dinheiro €1,154.92 / On Line €500.00 (sales only), Couvert topping the items, and no open-tab, table or guest cards and no Tables tab. A group menu priced on its header: 14/05/2026 "Menu Grupo 50" ×16 = €960.00. Running day returns to 27/07/2026 with €9,640.16 and the live panels.
      - Refund on a running day (next one issued): invoiced, staff line, payment method and item all drop by the refund, and match Wintouch's own dashboard.
      - Closed-day counters: at the end of a working day, running-day cards match Wintouch's dashboard. The next day, open that date on the Day picker; archive Customers and Consumptions equal the running-day values. (23/06 already matched invoiced, transactions and discounts.)
      - Live vs archived comparison for one real day: average ticket, discounts, customers and consumptions (defined differently live and archived), hour buckets (line `EntryDate` live vs header `entrydate` archived), and whether stale `wsir_vnd_pedidos` rows inflate Forecast. Any disagreement is a defect.
      - Day-close premise, on a real shop (not the dev host): read the overview just before and just after a day close. If the live table is empty and the archive has documents for that day, the archive overview must be returned with `archive: true`, plus a "closed before midnight" fixture. Needs `dotnet`, which the dev host lacks; do not edit blind.
      - Crash restart: run the new setup exe (applies recovery settings); `sc.exe qfailure Wintouch.Tally.Agent` lists restart actions; `Stop-Process -Name Wintouch.Tally.Agent -Force` from an elevated PowerShell; Running again within ~5 s under a new PID and reconnects. Also while unenrolled or the server is unreachable: stays Running and retries.
      - Single-file setup, elevated: as an admin, **Download setup** on the Tally page (`Wintouch.Tally.Agent-Setup-1.0.0-<hash>.exe`); UAC; prompts; service Running; shop shows connected. Run it again over the installed agent with a fresh code: stops the service, replaces the exe, restarts on the new token, reconnects. It must not ask for the URL, the Wintouch folder or a code, only "Keeping the installed settings…". After a rebuild the version hash differs.
      - Version visibility: once connected, the shops list (Version column), the shop page and Manage → Agent show the version, still after stopping the service; the Manage panel flags a mismatch with the downloadable version.

      Stop here if any of the above is not met; each part is separately testable.
- [ ] **Beta-test the shared theme's semantic colours (plan.md §807)** — *2026-10-14 at 0.173.30 (plan.md §955): Check-in and Feedback (no-code pages) pass in both modes; a real guest link is still unseen.* *2026-10-14 at 0.173.4:
      every text-warning/danger/success/info, button, badge and alert on Home, Apps (all categories
      open, 231), Backups and Settings meets 4.5:1 (3:1 large) in light and dark; a hovered outline
      button is white on rgb(10,88,202). Hotel admin and a Tally shop view: every text node passes in
      both modes. Left: Check-in and Pulse (guest links).* On `beta`,
      look at the dashboard in both light and dark: the Start/Stop/Settings
      buttons on Apps, the red failure text on Backups and Settings, the green
      "OK" states, and any outline button must all be clearly readable — the
      light-mode warning (yellow) text especially, which was 1.5:1 before. Hover an
      outline button and confirm its label stays readable on the filled hover.
      The hotel apps (admin, check-in, pulse) share this theme; open one in
      each mode and confirm nothing reads washed out or too dark.
- [ ] **Beta-test the single settings writer (plan.md §799)** — *2026-10-14 at 0.173.30 (plan.md §956): the sample day has no table awaiting payment ("0 a aguardar pagamento"), so the count with some waiting is still unseen.* *2026-10-14 at 0.173.30 (plan.md §955): through the UI, exposure (blank NPM password, then Test passes for NPM and Cloudflare), General (timezone, update branch) and Email (then Test) saved unchanged and re-opened identical; Cloudflare token, AI key and backup destination Tests pass. Left: saving the Cloudflare token and an AI key, health thresholds, a restore.* *2026-10-07, over the API on
      the box: general (timezone, update branch), backup schedule, backup target, mail (+ its
      Test), alerts and exposure (blank password; Test passes for NPM and Cloudflare) all come back
      byte-identical after a save. Still to do: Cloudflare token, AI API keys, health thresholds,
      the restore-a-backup step, and the same forms through the UI.* Every save
      into the `settings` table now goes through one batched upsert, so a
      mistake would hit every settings form at once. On `beta`, save and
      re-open each of: Settings → exposure (base domain / NPM email, leaving
      the password blank — confirm the stored password still works, i.e. the
      "Test" button still passes), Settings → mail (then "Test"), Backups →
      destination, Backups → schedule, Settings → Cloudflare token, the AI API
      keys panel, the health thresholds, the timezone and the update branch.
      Each should come back with exactly what was typed and nothing else
      reset. Then restore a backup and confirm the settings it carried came
      back (Backups → restore, then re-check the exposure panel).
- [ ] **Beta-test the rebuilt status poll (plan.md §798)** — *2026-10-07, API vs `docker ps`:
      states match for all 44 apps; Pi-hole lists 53/tcp and 53/udp, netbird-vpn its four ports,
      Home Assistant 8123. Still to do: public and secondary URLs on the card, two tabs open at
      once, the pin badge clearing.* *2026-10-13 at 0.173.4, Chrome: Pi-hole's Settings lists 53, 53,
      10320; netbird-vpn's its four ports plus Management API and Relay hostnames; a stop showed in
      both tabs within one tick. 2026-10-14: there is no Unpin button any more — only a per-app
      update clears pins (`executor.ts` `clearImagePins`). Left: after the next self-update re-pins,
      a card's pin badge shows the new tag, not the old one.* The whole status
      payload now comes from one `docker ps -a` and one `service_exposure`
      read, so a mistake here shows up as *every* app reading wrong at once.
      On `beta`: open Apps and confirm each app's state matches
      `docker ps` on the host (running/stopped/error), that a running
      multi-container app still lists **all** its published host ports (check
      Pi-hole, which publishes 53/tcp *and* 53/udp on the same host port, and
      netbird-vpn), that a stopped app lists none, and that the public URL and
      any secondary URLs (netbird-vpn's Management API) still appear on the
      card. Start and stop an app and confirm the card follows within one
      15 s tick. Then open the dashboard in **two** tabs at once and confirm
      both update — they now share one build rather than each running their
      own. Finally check an app with a pinned image still shows its pin badge
      after the pin is cleared from the Updates page (the compose YAML is now
      memoised on mtime, so a stale badge would be the bug).
- [ ] **Beta-test "Show details" and Try again after a real failed start (plan.md §774, §921)** —
      *2026-10-13 at 0.173.4, over the API: a start on a held 10490 fails with the compose text and
      leaves no container; after freeing it, Start → running, healthy, 10490 published and serving.*
      Left, in the browser: the row's "Couldn't start X. Try again" + "Show details", and the
      "Starting…" Start button.

- [ ] **Beta-test the "Local network" row link (plan.md §772, §773)** — the Running panel is
      gone, the Running tile filters, public links and Settings ports passed. Still unseen:
      the fallback link, which needs a running app with no public hostname (every app on the
      box is exposed or LAN/VPN-only). Delete once seen.

- [ ] **Beta-test the Apps page scale tools, remainder (plan.md §767, §773)** — headline
      "All N apps are fine." and the tile filters passed in en and pt-PT. Still unseen: the
      "N of M apps need you." wording and a category with a failed app being open on load —
      needs an app left in `error` while the page loads. Delete once seen.

### Exposure and platform

- [ ] **Beta: encrypted control-plane backup round trip (plan.md §985, #26).**
      On `beta`, with Kopia installed: Backups page → Backup Settings. Check
      that only a `backup-*.tar.gz.enc` file appears in the backups list (no
      plain `.tar.gz`), and that the file does not start with gzip bytes
      (`head -c 5` shows `BLCP1`). Restore it from the same page: the restore
      succeeds, 2FA login still works for an enrolled user, and the tunnel and
      mail settings still show as configured. Then the fresh-host half: on a
      second clone with a new `JWT_SECRET` and the same `KOPIA_PASSWORD`, copy
      the `.enc` file into `backups/`, restore, and check the same three
      things. Also check the backend log for the restore lines: no key or
      settings value may appear. With Kopia removed, Backup Settings must fail
      with the "Kopia must be installed first" message.
- [ ] **Fresh-host control-plane restore from the dashboard (#26 follow-up).**
      Today a restore only takes a file already in `backups/`, behind login.
      A new host needs a way to upload a `.tar.gz.enc` archive and restore it
      in the UI (principle 2: no copying files by hand), ideally from the
      first-run setup screen before an admin exists, and to enter the Kopia
      password there when Kopia is not yet installed. Needs a grill first:
      where the entry point lives, and how it is protected before first login.

- [ ] **Beta-test the edge check before a NetBird restart (plan.md §961)** — on
      `beta`, after the update restarts the backend. During an evening
      Cloudflare slowdown (Kuma Down/Up for the public monitors, or `curl -w
      '%{time_total}' https://netbird-vpn-api.<domain>/api/instance` > 5 s):
      Audit log shows **no** new `critical-service.probe-failed` rows for
      NetBird, and `docker logs business-lab-backend-1 | grep "through the
      edge"` shows the skip lines. NetBird containers' uptime does not reset.

- [ ] **Beta-test quieter public-monitor alerts (plan.md §960)** — on `beta`, after
      the update restarts the backend (the exposure reconcile runs at boot).
      Uptime Kuma → each of *Nginx Proxy Manager (public)*, *Authelia (public)*,
      *NetBird management (public)*, *NetBird relay (public)* → Edit shows
      **Retries 5** (*Tailscale Funnel* stays 7). Over the next evening peak
      (~20:00–22:00 WEST), ntfy `homelab-alerts` should get no Down/Up pairs
      for those four; Kuma's own history may still show yellow PENDING beats.

- [ ] **Beta-test the Cloudflare edge WAF rule (plan.md §915)** — on `beta`, after the
      update restarts the backend (the exposure check runs at boot). Settings →
      Deployment checklist → "Edge firewall rule": either *Set*, or it names the
      missing **Zone → Zone WAF: Edit** permission — then add that to the existing
      token in Cloudflare (My Profile → API Tokens → Edit) and restart the backend.
      Once *Set*: Cloudflare dashboard → Security → WAF → Custom rules lists
      "Business Lab: secret-file and PHP exploit probes"; `curl -sI
      https://<domain>/.env.example | head -1` and `curl -sI
      https://nextcloud.<domain>/.git/config | head -1` both return `403` from
      Cloudflare; `https://nextcloud.<domain>/index.php` still works (PHP is
      blocked on the bare domain only). Disable the rule by hand; it is back
      within 6 hours or on the next backend restart.
- [ ] **Beta-test the longer ban for exploit attempts (plan.md §912)** — *2026-10-13: CrowdSec
      restarted from the dashboard comes back healthy.* Left: on the next CVE alert
      (`crowdsecurity/CVE-*`, `http-cve-probing`), Settings → CrowdSec bans shows ~24h left for
      that IP, not ~4h; crawl/probe bans still 4h.
- [ ] **Beta-test 7-day ntfy history (plan.md §912)** — *2026-10-13: `ntfy-ntfy-1` has
      `NTFY_CACHE_DURATION=168h`.* Left: a day later, yesterday's CrowdSec/backup notifications
      are still in the ntfy app history.
- [ ] **Beta-test the backup and container-command changes (plan.md §911)** — *2026-10-13:
      Nextcloud's `occ` reconcilers all ran `ok:true` on a restart and CrowdSec bans load, with no
      `docker compose … run` error.* Left: after the next scheduled run, the Audit log has exactly
      one `backup_create` for it and the archive list gains one file (the run is due ~03:00 Lisbon
      on 2026-10-14; see the "Daily backup skips" item for why 10-13 had none); and saving a Samba
      user's password still works.
- [ ] **Beta-test media apps reading the Samba share (plan.md §870)** — on `beta`, start
      Jellyfin, Navidrome and Immich. Over SMB, drop a video in `media/`, a song in `music/`,
      a photo in `photos/` of the share. Add the Jellyfin library `/media` and rescan: the
      video shows. Navidrome shows the song after its scan. Immich → Administration →
      External Libraries lists "Shared photos" and the photo appears. Check the three
      folders exist and an SMB user can write them (no "access denied").
- [ ] **Beta-test Paperless and Stirling-PDF on the Samba share (plan.md §907)** — on `beta`, after
      the update recreates both. **Paperless:** consume one scan; within seconds
      `<id>-<name>.pdf` appears in `paperless-archive/` over SMB, and the Paperless container log
      shows no "post-consume" error; existing documents are not copied (by design). **Stirling:**
      the share has `to-stirling-compress/compress.json` and `from-stirling/`; drop a PDF into
      the first, wait ~1-2 min, a compressed `<name>-compress.pdf` lands in `from-stirling/`.
      If nothing happens, the pipeline JSON key names are the suspect (written from memory,
      no live Stirling to check) or folder scanning needs `system.enableAlphaFunctionality: true`
      in `data/configs/settings.yml`; check `docker logs` for "pipeline".
- [ ] **Beta-test DocuSeal signed-PDF copy (plan.md §872)** — on `beta`, start DocuSeal,
      sign one submission to the end, then wait for the next start or the hourly sweep.
      A PDF named `<submission>-<submitter>-<file>.pdf` appears in `signed/` of the share
      over SMB; a second run copies nothing new (backend log "Copied N signed DocuSeal
      document(s)"). If the log says "signed-document copy failed", the rails script's
      model calls (`Submitter#documents`) need correcting; they were written without a
      live DocuSeal to check.
- [ ] **One-off: move the live ITFlow data onto the dev box (plan.md §865)** — planned,
      not run. **Blocked: owner must decide how the 3 live users merge with the 2 dev users
      before the import (step 5).** Then run §865 steps 1–8 and delete this item once the
      counts (54 clients, 322 tickets, 3 users), an attachment and a vault password check out.

- [ ] **Beta-test that a bumped image-check date moves exactly one app (plan.md §750, §751)**
      — the code-only half is **confirmed** (§751: run 113, 1m47s, zero
      `SERVICE_UPDATE` audit rows). What is left is the positive case: bump one
      app's image-check date comment on `dev` (a `:latest` app with a real newer
      image, as §744 did for `wetty`), merge to `beta`, press Update, and confirm
      only that app is pulled and recreated (`docker inspect` `Created` moves for
      it and for no other app) and the run takes minutes, not a sweep. Best done
      the next time a real "check if X can update" comes up.


- [ ] **Beta-test Paperless user provisioning (plan.md §692, §693)** — *2026-10-14 at 0.173.30 (plan.md §955): as an Authelia admin (`claude-test`) the dashboard loads with no permission toast. Left: a non-admin, and the fresh-clone check.* the
      database half is **confirmed** (2026-09-28, over SSH at 0.151.5, and
      the same half §706 reached): `mat` — the Authelia admin, checked
      against `users_database.yml` — is `is_superuser=True, is_staff=True`,
      and the two non-admin Authelia users (`frias`, `miguel`) are both in
      the `Authelia users` group, which carries 56 permissions. (`admin` is
      Paperless's own seeded superuser, expected.) That is the provisioning
      working; it is **not** the item, because the bug §692 fixed was a UI
      symptom. What is left needs a browser: open `paperless.<domain>` as the
      Authelia admin and confirm the dashboard loads with no "You do not have
      permission" toast; sign in as a non-admin and confirm the app loads,
      that it can upload and tag a document, and that it sees none of the
      admin's owned documents. For a fresh-clone check, stop Paperless,
      delete the Authelia admin's row from its `auth_user` (or wipe
      `apps/paperless/data`) and start again — the login must come back as a
      superuser.
- [ ] **Beta-test the restart-noise fix (plan.md §668)** — on `beta`, trigger
      an update from the Update page and watch through "Restarting the
      backend": no red "Something went wrong" / "Unable to reach the backend"
      toasts should appear (from the status poll or the resource strip), and
      the panel should end on the "up to date" success toast.
- [ ] **Beta-test the self-update panel's richer progress detail (plan.md
      §659)** — on `beta`, trigger a real self-update while a commit is
      pending and confirm: the progress alert shows a `detail` suffix naming
      which image is building (`frontend`/`backend`) one at a time rather
      than a single flat "Building…" line; while apps are updating, the
      detail shows `<app> (n/total)` and advances as each app is pulled and
      recreated; and if `origin` is briefly unreachable when a run starts,
      the run shows `checking` for the duration of that fetch and lands as
      an `error` row (visible in run history) rather than the trigger
      request hanging with no row at all.
- [ ] **NetBird Android client blocks all non-NetBird traffic once connected**
      — matches upstream
      [netbirdio/android-client#96](https://github.com/netbirdio/android-client/issues/96),
      open/unfixed. Our server-side routes are correctly scoped (two `/24` LAN
      resources, no exit node), so this is the mobile app itself, not this
      repo's config. Check that issue periodically; delete this item once it's
      closed upstream (or once an app update fixes it for us, whichever comes
      first). Last checked 2026-10-09: still open (no upstream activity since
      2025-11-05). Rechecked 2026-10-13 and 2026-10-14: unchanged.
- [ ] **Re-enable the CrowdSec Cloudflare Worker bouncer once its token bug is
      fixed** — the edge-level bouncer (`cloudflare-worker-bouncer` in
      `apps/crowdsec/docker-compose.yml`, behind the `edge-bouncer` compose
      profile) would drop flagged IPs at the Cloudflare edge, further
      upstream than the NPM Lua bouncer currently enforcing bans (plan.md
      §567's #3, §23.17) — but as of v0.0.18 it crash-loops
      ("Authentication error (10000)") against Cloudflare API tokens with the
      newer `cfut_` prefix, even with full Workers/KV/Routes scope (verified
      via curl). Its config is already rendered on every start
      (`services/crowdsecConfig.ts`), so re-enabling it is just
      `docker compose --profile edge-bouncer up -d` once a classic token
      works or upstream fixes the auth path. Check periodically; delete this
      item once it's fixed and the bouncer is confirmed enforcing live. Last
      checked 2026-10-09: latest release is still v0.0.18 (2026-06-02), and no
      upstream issue names the 10000 auth error. Rechecked 2026-10-13 and 2026-10-14: unchanged.
- [ ] **Prove MeshCentral agent enrolment through the public tunnel**
      — the app is up, reachable at its own hostname with no Authelia gate,
      and its own login page confirmed live (§505/§506), but the actual
      point of re-adding it is agents on machines that aren't ours, dialing
      in over Cloudflare + NPM rather than the overlay. Needs a real second
      device (VM or spare machine) to install the agent on and confirm: the
      cert path holds (`REVERSE_PROXY`/`certUrl` — MeshCentral's documented
      fix for "Agent bad web cert hash" behind a proxy that isn't
      MeshCentral's own TLS) and a KVM/terminal session actually relays over
      WebSocket without WebRTC. Nothing here can be proven from the
      dashboard host alone.


- [ ] **Beta-test the Hotel apps' no-cache index.html (plan.md §701)** — the
      `curl` half is **confirmed** (2026-09-29, at 0.153.8): admin, check-in
      and pulse each return `Cache-Control: no-cache` on `/` and on a deep
      link. What is left is a phone: push a visible change and confirm a phone
      that already opened the guest link shows it on the next open.

- [ ] **Beta-test the ntfy panel regrouping (§609/§615)** — *2026-10-14 at 0.173.4: all four rows
      show `homelab-alerts` (the default, but reads need a token: anonymous `GET` is 403). Turning a
      switch off saves and survives a reload. Test stayed enabled on the off row for the
      ~30 s save; fixed in §933 and at 0.173.21 Test greys at once with "A guardar…". Left: CrowdSec
      bans still 403 at NPM.* One grouped row
      per category (switch + topic + Test) replaced the old shared-default-topic
      + single CrowdSec switch + separate Enforcement switch. On `beta`: open
      Settings → ntfy alerts and confirm all four rows show a real topic (the
      one-time migration should have backfilled any category that was
      relying on the old shared default, not silently reset it to
      `homelab-alerts`); toggle a switch and confirm Test greys out when off;
      confirm CrowdSec bans are still enforced at Nginx Proxy Manager (a
      banned IP still gets a 403) even though its switch is gone from
      Settings.

- [ ] **Beta-test the social-drafts publish path (plan.md §660)** — on
      `beta`: configure the shared mailbox and Dashboard URL in Settings,
      subscribe a real address via `POST /api/subscribers`, generate a
      draft on the Content page, click Publish, and confirm a real email
      arrives with the draft's content and a working
      `{baseUrl}/unsubscribe/{token}` link; confirm Publish is blocked with
      a clear error when the mailbox or Dashboard URL isn't set yet, and
      that an unsubscribed address stops receiving further publishes.
      Slice 2 (social-platform posting) still needs a per-platform
      token/OAuth setup and is scoped only once a specific platform is
      named.

- [ ] **Beta-test the multi-provider AI API Keys panel (plan.md §662)** —
      built: Settings → AI API Keys now has one grouped key+Test row each
      for Anthropic, Google Gemini and Groq, plus which provider powers
      social-post generation and Mealie AI recipe parsing. Nothing off a
      dev checkout can prove a real key against each provider's live API,
      or that Mealie's own AI-provider row actually gets re-pointed there.
      On `beta`: save a real key for at least one non-Anthropic provider
      (Gemini or Groq — both have real free tiers) and confirm Test
      succeeds; switch social-post generation to it and generate a real
      draft on the Content page; switch Mealie AI recipe parsing to it and
      confirm Mealie's own AI settings page shows the "AI Provider
      (dashboard-managed)" row pointed at that provider's endpoint; import
      a recipe by URL and confirm it still parses. Also confirm an
      existing Anthropic key from before this change (the old `claude_api_key`
      row) came through as the Anthropic row's already-configured key with
      no re-entry needed.

- [ ] **Beta-test the secondary-hostname rename teardown (plan.md §716)** —
      the same exercise §714 passed for a primary hostname (plan.md §724), but
      for an `additionalExposures` entry.

      **Use `exposureSubdomain`, not the `suffix`.** Changing a suffix renames
      the exposure *key* (`netbird-vpn:api` → `:mgmt`), which takes the
      pre-existing "secondary no longer declared" cleanup path — not §716's
      fix, which fires when the key stays put and only the hostname moves.
      `buildExposureHostname` stems secondaries from
      `exposureSubdomain ?? serviceName`, so adding
      `exposureSubdomain: 'nb'` to `netbird-vpn` moves all three hostnames
      (`netbird-vpn.<domain>` → `nb.<domain>`, `netbird-vpn-api` → `nb-api`,
      `netbird-vpn-relay` → `nb-relay`) while every key is unchanged. That is
      the §716 path, and it covers §714's primary path in the same pass.

      Add it, rebuild, wait for the sweep, then confirm: each old hostname
      stops resolving with its NPM proxy host gone (`docker exec
      nginx-proxy-manager grep -l server_name /data/nginx/proxy_host/*.conf`)
      and its Cloudflare DNS record gone; each new hostname answers; the
      `netbird-vpn:api` and `:relay` rows still **exist** (keys unchanged)
      carrying the new hostnames and fresh `npm_host_id`s. Then remove
      `exposureSubdomain`, rebuild, and confirm it swaps back leaving exactly
      one proxy host per hostname. The **no-op path is already confirmed** (2026-09-28, at
      0.151.13): across a full 34-service reconciler sweep all six secondary
      rows kept their exact `npm_host_id` and `cf_hostname_id`
      (`netbird-vpn:api` 3, `:relay` 4, `hotel:core` 43, `:checkin` 44,
      `:pulse` 45, `homepage:apex` 11) — nothing torn down and recreated. What
      is left is the rename half. Practicalities, learned on a 2026-09-28
      attempt that got as far as the edit before being interrupted:
      - It needs **two** backend rebuilds, one each way —
        `docker compose -f docker-compose.yml build backend` then
        `up -d --no-deps --force-recreate --no-build backend`. `/app/dist` is
        baked into the image, so editing `services.ts` alone changes nothing
        (`VERSION` is bind-mounted and misleads here).
      - A backend restart resets the reconciler's initial delay, so the sweep
        that applies the rename lands ~10 min later — no dashboard click needed.
      - The `api` entry carries `grpc: true`, so each rename also mints an NPM
        **certificate** for the new hostname via `ensureGrpcCertificate`. Those
        are self-signed, not Let's Encrypt, so there is no rate-limit risk — but
        check for and clean up a leftover `netbird-vpn-mgmt` cert object after
        reverting.
      - Leave the checkout clean afterwards (`git checkout --
        backend/src/config/services.ts`, then `git status --porcelain` empty) or
        the next self-update pull conflicts.


- [ ] **Beta-test the backup schedule's timezone (plan.md §718)** — *2026-10-13: the 2026-10-12
      run fired at 02:54 UTC with the schedule at 03:00 and the zone Europe/Lisbon (UTC+1), so the
      hour follows the zone, not UTC.* Left: a schedule set to `00:00` still runs (the
      midnight/hour-24 path).

- [ ] **Beta-test the post-start reconciler refactor (plan.md §719)** — *2026-10-14 at 0.173.30 (plan.md §955): a Nextcloud document (Templates/Business model canvas.ods) opens in the OnlyOffice editor from `onlyoffice.<domain>` and loads. Left: the master cron switch in ITFlow's own admin (needs an ITFlow login).* on
      `beta`, this touches every app's start path, so check a few apps whose
      post-`up` wiring is visible: start **Nextcloud** (its OnlyOffice/SAML
      `occ` wiring still applies — open a document, confirm the editor
      loads), **ITFlow** (its mail/cron settings still get written — the
      master cron switch is still on in its admin), and one ordinary app
      like **Paperless**. The backend half is **confirmed** (2026-09-28 at
      0.151.13): all three started, zero `Post-start reconciler … failed`
      lines, and — the check that actually matters, since a silently *skipped*
      reconciler would also produce zero failures — every reconciler logged
      `ok:true`. Nextcloud ran all six (OnlyOffice connector, ClamAV,
      `user_saml` incl. promoting `mat`, `/shared`, mail, maintenance window);
      ITFlow ran admin identity → password → **mail/cron (`hlm: cron enabled`)**
      → billing, i.e. in the order §719 flagged as load-bearing; Paperless
      logged `Authelia users provisioned`. What is left is the two browser
      confirmations: open a Nextcloud document and see the OnlyOffice editor
      load, and see the master cron switch on in ITFlow's own admin UI.


- [ ] **Beta-test the memoised OIDC client-secret digest (plan.md §731)** —
      the cache sits in the exposure sync path, which rewrites Authelia's
      managed `clients:` block and restarts Authelia when the block moves. A
      wrong digest would not fail loudly; it would reject every OIDC login.
      On `beta`, after pulling: toggle one OIDC app's exposure off and on
      (Vikunja, Mealie or Immich), confirm Authelia restarts at most once and
      that `apps/authelia/config/configuration.yml`'s managed block still
      carries a `$pbkdf2-sha512$` digest per client, then complete one real
      sign-in through that app's "Login with Authelia" button. Toggle a second
      app and confirm the first app's digest is byte-identical afterwards —
      that is the property the cache must preserve.

### Wintouch rebuilds — `check-in`, `pulse`, `tally`

Names are settled (plan.md §625): **`check-in`** (guest online check-in),
**`pulse`** (post-stay guest feedback, the old "quiz"), and **`tally`**
(invoices, employees and payments control, the old PBordo).

Target architecture is agreed and recorded in plan.md §623: Angular frontends,
Node/TypeScript/Express APIs, and .NET Windows services for the on-premise
agents only. The hotel side is `hotel-core` (owns units, guests and
reservations, and is the only service its agent talks to), `check-in`, `pulse`,
one `hotel-admin` Angular shell over all three, and a shared database
container. `tally` is an agent plus a single API + frontend. All of them land
as dashboard-managed apps under `apps/`.

**One box, one client is a requirement, not a side effect.** Every multi-client
construct in these projects is removed; plan.md §624 is the inventory. Hotel
Utils has no tenancy inside the app at all, so removal there is simply not
porting the deploy scripts. PBordo threads a `domain` layer through its store,
every API route, the SPA's landing page and the agent's config — removing that
is real design work. Multiplicity *within* a client stays: hotel `units` and
PBordo `stores` remain ordinary rows.

Remaining decisions were taken in plan.md §629: Authelia is the admin identity,
the agents read Wintouch over SQL but write through its own assemblies, only
feedback responses and check-in history migrate (everything else re-syncs), all
three half-built legacy features are in scope, each app owns its SMTP sender,
guest text stays per-client editable, and **`tally` is built first** — it is
smaller and proves agent enrolment and the tunnel WebSocket on a cheap surface.
App code follows `apps/price-compare/app/`: one source dir per service with its
own Dockerfile, tests and CI job.

The `sample/` copies stay reference-only. Per-slice scope is still proposed
before anything is built.

- [ ] **Prove the agent WebSocket survives the Cloudflare Tunnel** — the
      server side is built and works end to end through real containers
      (plan.md §634): an agent dials out to `/agent/connect`, authenticates
      with its enrolment token, and browser reads relay to it live. What is
      **not** proven is the one hop that cannot be tested here — a long-lived
      WebSocket through Cloudflare Tunnel → NPM → the container. Check on
      `beta`: the socket establishes through the public hostname (the Windows agent from §669 did), survives
      longer than the tunnel's idle timeout (the 30 s ping/pong should carry
      it), and reconnects by itself after the tunnel restarts. If it does not
      hold, §627 records the fallback — timer-pushed snapshots with a cached
      API — and that is a design change, not a patch.
- [ ] **First real build and a live run of the hotel agent, on the Windows
      machine with Wintouch installed** — `apps/hotel/agent/` (plan.md §653)
      is a close, call-by-call port of the legacy's own DAO classes, and it
      builds clean against the real Wintouch assemblies (checked from WSL by
      pointing the project's `HintPath`s at the mounted DLLs and building
      with `dotnet build`) — but nothing in that session could run it. There
      is no CI job for this project either (unlike `tally-agent`'s): the
      Wintouch DLLs it references are proprietary and per-install, so they
      can never be vendored into this public repo or fetched by CI. On the
      real machine: build it (`dotnet build -c Release`, into
      `C:\wintouch\sgw` so the assemblies are on the search path), issue an
      enrolment code from hotel-core, run `Hotel.Agent.exe enrol <CODE>`,
      install the service, and confirm a tick actually completes —
      `SetCurrentUser`/`SetDatabase`/`SwitchContext` succeed, units/guests/
      reservations land in hotel-core, and a real online check-in writes
      back into Wintouch (the `observacoes` stamp shows up on the
      reservation, and `AvisarObservacoes` flags it for reception). Also
      confirm check-out billing (plan.md §656) on the same machine: flip a
      unit's check-out billing switch on, let a reservation check out so the
      agent computes its bill, settle it in hotel-admin (to the guest on
      file, and separately to an overridden entity code), and confirm the
      agent's next tick actually moves the reservation's Wintouch account —
      `Contas.GetListContasAbertas` shows the charges under the chosen
      entity, not the guest's own account, when an override was used.
- [ ] **Confirm `estado` semantics with a second Wintouch install** — §636
      reads `wsir_mst_mesas.estado` as 0 free, 1 awaiting payment, 2 occupied,
      from the labels on the legacy SQL files plus the live `vallado` data
      (161 at 0, 4 at 2). The legacy Angular read it the other way round. No
      row with `estado = 1` has been seen yet, so the awaiting-payment case is
      inferred rather than observed — worth confirming on a shop that has a
      table with the bill requested.
- [ ] **Verify `hotel-core`'s guest-email scheduler on the live stack** —
      plan.md §651, §652. Everything is proven against a real database in CI:
      the offset math, the flow/active-flag gating, and "a failed send
      leaves the row unmarked so the next tick retries" — but nothing off
      the live stack can prove the one piece that only exists when the app
      is actually exposed: that `HOTEL_CHECKIN_URL` / `HOTEL_PULSE_URL`
      resolve to the real `hotel-checkin`/`hotel-pulse` hostnames (the new
      `additionalExposures.urlEnvKey` mechanism) rather than the
      `localhost:<port>` compose default, and that a real SMTP send through
      them lands a usable link in an inbox. Check on `beta`: set a unit's
      `checkin_is_active` + a real SMTP sender, seed (or wait for the agent
      to sync) a reservation whose check-in date is within the offset, and
      confirm the email arrives with a working `https://hotel-checkin.…`
      link — then the same for a post-checkout quiz email and the
      15-minute agent-down alert. Also confirm the birthday and promo
      flows (§652, no guest link/page, so no exposure dependency): flip a
      unit's `birthday_is_active` + `promo_is_active` on, seed a reservation
      spanning today with a guest whose `birth_date` matches today, and
      confirm both the birthday email and the promo email arrive.
- [ ] **Beta-test the pinned Nextcloud and ITFlow MariaDB images (audit Q40, issue #34)**
      Nextcloud moved from `nextcloud:latest` to `nextcloud:35` (app and
      cron) and ITFlow's database from `mariadb:latest` to `mariadb:12.3`.
      After updating `beta`: confirm both apps were recreated, Nextcloud
      logs in and its admin page shows version 35, `docker exec` is not
      needed, and ITFlow logs in with its existing data (the DB container
      log shows MariaDB 12.3.x and no upgrade or crash-recovery errors).

- [ ] **Move login tokens to httpOnly cookies**
      Tokens in localStorage are an accepted trade-off for now, given the CSP (audit Q7). Revisit with httpOnly, SameSite cookies and CSRF protection.

- [ ] **Beta-test re-granting DocuSeal after a revoke (audit Q17)**
      On beta, revoke a user's DocuSeal access, re-grant it, and confirm they can log in to DocuSeal with the new password the dashboard shows.
- [ ] **Beta-test the NPM and Paperless compose-file rename (audit Q41, issue #35)**
      Both apps' compose files were renamed from `compose.yaml` to
      `docker-compose.yml`. After updating `beta`: confirm the update
      recreated (or left running) NPM and Paperless under the same compose
      project names, no duplicate or orphaned containers appear in
      `docker ps -a`, every proxied hostname still answers, and a document
      dropped into Paperless's drop box is still consumed and virus-scanned.
- [ ] **Consider publishing no host ports for proxied apps**
      Today NPM reaches each app through the Docker bridge gateway and the
      app's published port; #14 and #16 bind four no-login apps to the
      gateway IP so the LAN cannot reach them. The cleaner end state would
      put each exposed app on NPM's Docker network and forward to the
      container name, publishing no host port at all. That changes the
      exposure code for every app, so weigh it on its own (audit Q4/Q6
      follow-up, 2026-12-01).
- [ ] **Beta-test gateway-bound ports for scrutiny, stirling-pdf and it-tools (issue #16)**
      On beta: start scrutiny, stirling-pdf and it-tools from the dashboard
      and confirm their public URLs still load after the Authelia login.
      Then, from another machine on the LAN, open `http://<host LAN IP>:<port>`
      for each (ports in `docs/ports.md`); it must no longer answer. Also
      confirm scrutiny still shows disk health.
- [ ] **Beta-test Wetty behind the bridge gateway with a restricted key (audit Q4, issue #14)**
      On beta re-run nothing by hand. After the update, confirm
      `http://<host LAN IP>:<wetty port>` from another LAN machine no longer
      answers, the terminal still works through its NPM+Authelia URL, and the
      Wetty line in the host user's authorized_keys starts with `from=` and
      the `no-*` options.
- [ ] **Beta-test dotenv permissions and Docker log rotation (audit Q8, Q37, issue #17)**
      After the update and re-running setup on beta, confirm the root and app
      dotenv files show mode 660 (`stat -c %a`), Docker's daemon.json has
      log-opts of 10m x 3, a newly recreated container shows max-size in
      `docker inspect`, and the dashboard can still save an app's config.
- [ ] **Beta-test Dozzle and Home Page without the raw Docker socket (audit Q5, issue #15)**
      On beta, confirm Dozzle lists containers and streams logs through its
      docker-proxy sidecar, Dozzle has no tunnel hostname (LAN only), Home
      Page still shows its tiles, and neither the Dozzle nor the Home Page
      container has /var/run/docker.sock in its Mounts (`docker inspect`).
- [ ] **Decide whether to upgrade the backend to Express 5**
      The backend is on express ^4.19.2 (backend/package.json:18). Weigh what
      Express 5 brings (async error propagation, path-to-regexp v8 route
      syntax, removed deprecated APIs) against the work: route patterns and
      error middleware to review, and the OpenAPI generator
      (backend/src/openapi/generate.ts) reads Express 4 internals
      (app._router, layer.regexp, layer.keys) and would need its walker
      rewritten. Outcome: a yes/no decision recorded in plan.md; if yes, a
      spec and tickets.
- [ ] **Regenerate docs/openapi.yaml from the backend routes**
      The spec documents only part of the API (pruned of dead paths 2026-12-01, audit Q53). Generate it from the Express routes and validation schemas so it cannot drift, and check it in CI.
- [ ] **Beta-test subscriber double opt-in (audit Q16, issue #21)**
      On beta, subscribe a new address through the public form: the mail
      with the confirm link arrives, and the address is not yet active in the
      Subscribers admin list. Open the link (nothing changes), press the
      button on its page, and confirm the address becomes active. Then
      subscribe an opted-out address and confirm nothing is sent and it stays
      opted out.
- [ ] **Beta-test exposure teardown retry and the tunnel-config lock (audit Q30/Q31, issue #30)**
      On beta, stop an exposed app while Cloudflare is unreachable (or with
      a temporarily wrong API token in the dashboard), confirm the Exposure
      page still lists its hostname, restore access, wait for or trigger the
      sweep, and confirm the hostname and its ingress rule are gone. Then
      start two apps at once and confirm both hostnames end up in the
      tunnel's ingress.
- [ ] **Beta-test immediate exposure teardown on stop (audit Q35/Q36, issue #44)**
      On beta, stop an exposed app, confirm within a minute its public
      hostname no longer answers and its ingress rule is gone from the
      tunnel. Start it again and confirm the hostname works again. Also
      confirm the next reconcile log line lists any secondary hostnames.

- [ ] **Beta: check the Proxy log action on a real exposed app (#37).** On the box, open an exposed app's service card as a Webmaster (or an admin holding audit:view), press Proxy log, and confirm the last lines of that host's NPM access log appear and match `apps/nginx-proxy-manager/data/app/log/proxy-host-<id>_access.log`. Then check that a user without audit:view does not see the button and gets 403 from `GET /api/services/<name>/proxy-log`.
