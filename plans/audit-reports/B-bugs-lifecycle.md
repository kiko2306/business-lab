# Audit B: lifecycle / data-safety bug hunt (read-only)
Paths relative to /home/mat/batcave/business-lab. Not covered in depth: status.ts (only the docker ps call), settings routes other than backupTarget, exposure and the other reconcilers.

## Findings (ranked)

### Important

1. **Control-plane restore double-seals the Cloudflare token** (important, high)
   - backup.ts:119-124 dumps `cloudflare_%` settings raw. On disk they are already sealed (`v1:...`, settingsStore.ts SEALED_SHAPE).
   - routes/backup.ts:300-307 restores them via `setSettings`, which calls `sealForStorage` (settingsStore.ts:60-62,75) and seals the already-sealed string again.
   - `openSettingValue` then returns the inner `v1:...` string as the token. Cloudflare auth fails, yet the route answers "Backup restored successfully".
   - Fix: skip sealing when the value already matches SEALED_SHAPE, or open before dump and re-seal on restore.

2. **Control-plane DB restore is a silent no-op/partial on a populated DB** (important, high)
   - backup.ts:115 pg_dump has no `--clean/--if-exists`. routes/backup.ts:294 `psql -f` has no `ON_ERROR_STOP`, so errors (already exists, PK conflict) still exit 0.
   - Scenario: operator restores a backup on a live dashboard. CREATE TABLE and COPY fail, the exit code is 0, the UI says success. Only settings.json is applied.
   - Fix: dump with `--clean --if-exists`; restore with `-v ON_ERROR_STOP=1 --single-transaction` and capture stderr.

3. **Sealed secrets are not portable; the backup has no JWT_SECRET** (important, high; needs owner decision)
   - totpSecret.ts:21 derives the key from JWT_SECRET. `openSettingValue` returns '' on failure (settingsStore.ts:40-47).
   - start.sh generates a fresh JWT_SECRET on a new host. A restored DB then has every sealed credential (NPM, mail, backup target, API keys) read as "not configured", with no warning. See Q1.

4. **Per-app restore leaves the app stopped and data/ half-wiped on failure; no safety copy** (important, high)
   - appBackup.ts:456-489: `stopService`, then FILE_RESTORE_SCRIPT, with no try/catch/finally. `rm -rf` of everything except `db` (script line 373) runs before `cp -a` (line 374). A failed cp (disk full, EIO) or the 10-minute timeout means current data is gone, the app is down, and the route returns 500.
   - No archive of the current state is taken first.
   - Fix: archive current data first (or move it aside, then swap); wrap in try/finally that restarts the app and reports.

5. **Postgres replay always "succeeds"** (important, high)
   - appDumps.ts:514 `-v ON_ERROR_STOP=0`; psql exits 0 on SQL errors; appDumps.ts:538 checks only the exit code.
   - A restore that failed half its statements is reported `ok`. MariaDB is stricter (stops on first error).
   - Fix: capture stderr, count `ERROR:` lines (ignoring the expected "does not exist" DROP noise), or replay in a transaction.

6. **Self-update can silently skip deferred apps** (important, medium)
   - reconcileDanglingSelfUpdateRun clears `pendingApps` and sets `updating_apps` before `finishDeferredApps` (selfUpdate.ts, reconcile block ~line 780). If the backend restarts again mid-batch, the dangling run is closed as `done` with `appsFailed` empty.
   - The retry path keys off `appsFailed` (~line 436), and later deploys only touch apps whose files changed, so those apps stay on old images until their compose file changes again.
   - Fix: keep `pendingApps` until the batch finishes, or record the unfinished apps as `appsFailed` when closing a dangling `updating_apps` run.

7. **Self-update recreates stopped apps** (important, medium)
   - executor.ts `updateAllInstalledApps` (~line 700) targets every installed app. `pullAndRecreateService` has no running check, and `composeUpWithManagedConfig(..., forceRecreate:true)` is `up -d --force-recreate`, which starts an app the operator stopped on purpose. `restartService` does check (~line 960).
   - Fix: skip apps that are not running (pull only).

8. **.env write is non-atomic; secret regeneration can orphan databases** (important, medium)
   - appEnv.ts:370 `writeFileSync` truncates in place. ENOSPC or a crash mid-write leaves an empty or partial file.
   - `ensureGeneratedSecrets` (appEnv.ts:409) treats empty values as placeholders and generates new DB passwords. The Postgres/MariaDB volume still holds the old password, so the app can never reconnect.
   - Fix: write to temp then rename; refuse to regenerate DB-credential secrets when `data/db` already exists.

9. **/dump-apps runs unlocked, concurrently with scheduler dumps** (important, medium)
   - routes/backup.ts:191 calls `dumpAllAppDatabases` outside `withMaintenanceLock`. Both writers use the same `<final>.part` (appDumps.ts:127) with a truncating `createWriteStream`, so interleaved writes can produce a corrupt dump that is renamed over the last good one. It also races image recreation.
   - Fix: route it through the lock.

10. **Backup "success" means "Kopia upload triggered"** (important, medium)
    - kopiaClient.ts `runSnapshotNow` returns started:true after `POST /sources/upload` (asynchronous). backupScheduler.ts:185-187 then stamps `lastSuccessAt`.
    - An offsite failure after the trigger (revoked S3 key, full disk) leaves `lastSuccessAt` fresh: the same failure class as §86.2.
    - Fix: poll the task or last-snapshot endTime and error count before stamping success, or alert on a stale last snapshot.

11. **WebSocket has no `error` handler; no global unhandledRejection handler** (important, medium)
    - realtime.ts:138-153 has no `socket.on('error')`; an ws error with no listener is an uncaught exception that kills the backend (mid-backup or mid-update).
    - grep finds no `uncaughtException`/`unhandledRejection` handler, and Express 4 does not catch async handler rejections. Example: routes/settings/backupTarget.ts:~53 `await getBackupTarget()` sits outside the try, so a DB hiccup becomes a process crash.
    - Fix: add the socket error handler, move the await into the try, add process-level logging.

12. **.env value injection via newline** (important, medium-low)
    - validation.ts:197 allows any `Joi.string()` up to 2000 chars, including newlines. appEnv.ts:366 appends `KEY=value` raw.
    - A user holding only `apps:config` can inject extra lines (locked port keys, managed keys, `COMPOSE_FILE`), bypassing the checks at appEnv.ts:296 and :329.
    - Fix: reject `\r`/`\n` in values.

### Minor

13. appBackup.ts:146-161 `backupsVolumeName` caches `null` after a transient `docker inspect` failure. Later restores use the host-path fallback (`-v ${archivePath}:/archive.tar.gz`); that path is container-internal, so Docker creates a directory at it and the restore fails after `stopService`. Fix: do not cache failures.
14. appBackup.ts:177-213 a failed or killed tar leaves a partial `.tar.gz` that is listed and counts toward retention (prune can evict good archives). Fix: write `.part`, then rename.
15. appDumps.ts:309,338 SQLite snapshot name collision: output is `_dump/<basename>.sqlite`. Two same-named files in one app overwrite each other, and the restore `find ... | head -n1` (appBackup.ts:379) maps a snapshot to one arbitrary file. Fix: include the relative path in the name.
16. appDumps.ts:174 a stopped DB container counts as `ok` ("skipped"). A run where nothing dumped is not detected (backupScheduler.ts:327), and a stale `_dump/*.sql` rides into the new archive/snapshot as current.
17. appDumps.ts:49,131 timeouts SIGKILL only the `docker run` client; the throwaway pg_dump container keeps running and holds a DB connection. Fix: `docker run --name` plus `docker rm -f` on timeout.
18. backupScheduler.ts:249-333 has no try/finally around progress. If the dump, audit write or Kopia call throws, `running:true` stays forever. The "never throws" doc comment is wrong for audit/DB failures. While queued for the lock, the progress endpoint shows the previous run.
19. backup.ts:73 `runCommand` buffers pg_dump stdout (maxBuffer 50 MB, timeout 120 s). A dashboard DB above that (audit_logs growth) fails every control-plane backup. The archive is written with the default umask (0644) and holds credential-bearing rows.
20. composeOverride.ts:233-240 `clearImagePins` deletes the whole override file before the pull (executor.ts ~line 600). A failed pull leaves the app unpinned, and any hand-made override the header says is honoured is deleted.
21. realtime.ts:182-186 SSE `req.on('close')` is registered after `await getAllServiceStatus()`. A client that disconnects during that await leaks a subscriber and the 15 s ticker forever.
22. status.ts:244 `exec('docker ps ...')` has no timeout and the default 1 MB buffer. A wedged daemon piles up processes every 15 s tick.
23. removedAppCleanup.ts:155-178 deletes `apps/<name>/` (data and secrets) on boot for any directory without a compose file. No archive, no confirmation (see Q3).
24. backupTargetTest.ts ~292-306 `testRcloneTarget` builds `sh -c` from unquoted host/user/path/port/options. Shell injection inside a throwaway container on the host's docker network (not the host). Fix: quote or pass via env.
25. routes/settings/backupTarget.ts:~58 `password: req.body.password || existing?.password` reuses the old kind's password as the new kind's secret when the field is blank.
26. start.sh `set_env_var` (~lines 32-40) uses `sed s|..|value|`; a value containing `&`, `|` or `\` (prompted tokens, APPS_DIR) is corrupted. `seed_setting` interpolates `'$2'` into SQL unescaped.
27. start.sh ~515-527 every run does `chgrp -R` and `chmod -R g+rwX` over every `apps/*/` including data dirs, plus the whole repo. This loosens permissions of app-private files (keys, DB dirs; official Postgres images self-heal the top dir, others may not).
28. start.sh ~612 defaults FRONTEND_PORT to 80 when unset; docker-compose.yml defaults 10001. It polls and reports the wrong port if the key is absent.
29. scripts/recover-admin.sh:65 `docker compose run --no-deps` is advertised for "stack is down" but cannot start the database, so recovery fails if Postgres is down.
30. selfUpdate.ts ~597 `spawn` of the detached backend recreate has no `child.on('error')` (spawn failure is an uncaught exception). `triggerSelfUpdate` check-then-insert (~355) is not atomic, so a double click can start two runs.
31. scripts/self-update-watchdog.sh acts only when the backend is not running for about 2 min. A crash-looping new backend flaps and resets the counter. There is no rollback to the previous image.
32. appDumps.ts:64 `findContainer(app, service)` uses the registry key as compose project. Equal to the dir name for all current backup apps (verified), but latent.
33. appBackup.ts header says Kopia excludes live DB dirs, but `SOURCE_IGNORE_RULES` (kopiaClient.ts:38) only ignores `/kopia/data`. Kopia snapshots torn `data/db` beside `_dump`.
34. routes/services.ts:67 `stream-ticket` needs no capability, so any authenticated role can stream any app's startup logs (serviceLogs.ts).

Verified OK (no bug found): maintenanceLock (no nested acquisition: restoreOneApp's start/stop are not locked, so no deadlock; a failed holder does not wedge the queue); `resolveAppBackupPath` (traversal blocked by the allowlist middleware on `:name`); recovery routes use the socket address; refreshRotation uses a single-UPDATE claim; composeRun base64 piping; update-branch name validated before git argv.

## Questions for owner

Q1. Should a control-plane backup be restorable on a fresh host? That needs JWT_SECRET, or an unsealed export, in or beside the archive. Recommended: export secrets inside an encrypted archive, and warn in the UI.
Q2. Should self-update ever start apps the operator stopped? Recommended: no, skip them.
Q3. Is irreversible deletion of `apps/<name>/` on boot (removedAppCleanup) acceptable for production client deployments? Recommended: archive it first or require confirmation.
Q4. Should Kopia ignore live DB dirs (`/*/data/db`) so snapshots hold only dumps? Recommended: yes.
Q5. Should `lastSuccessAt` be stamped only after the Kopia snapshot finishes with 0 errors? Recommended: yes.
Q6. Should a crash-looping self-updated backend roll back to the previous image? Recommended: yes.
Q7. Should per-app restore take an automatic pre-restore archive? Recommended: yes.
Q8. Should the startup-logs stream be gated by `apps:control`? Recommended: yes.
