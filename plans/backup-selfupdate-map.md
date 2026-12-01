# Backup, restore, self-update: where the behaviour lives today

Read-only map for issues #26, #27, #28, #29, #42 and #43. Line numbers are from the `dev` checkout at the time of writing. Nothing here has been changed.

## #26 Control-plane backup carries sealing key

- **Function to change:** `createBackupArchive()` in `backend/src/services/backup.ts:104-143`. It writes `database.sql` (pg_dump), `settings.json` (only `cloudflare_%`, `health_%`, `backup_schedule_%`, `recovery_mode_enabled`) and `users.json`, then tars them. It never touches `JWT_SECRET`.
- **Sealing key:** `JWT_SECRET` is read in `backend/src/utils/jwt.ts:31-48` (access, refresh and MFA keys) and in `backend/src/utils/totpSecret.ts:22`, which seals TOTP secrets and, through `settingsStore.ts:35-50`, the stored settings values. Rotating it makes sealed rows unreadable.
- **Tests beside the code:** `backend/src/services/backup.test.ts`, `backend/src/utils/jwt.test.ts`, `backend/src/utils/totpSecret.test.ts`, `backend/src/utils/settingsStore.test.ts`.
- **What it does now:** the archive holds sealed rows but not the key that opens them, so a restore on a fresh host cannot decrypt stored secrets.

## #27 Kopia skips live DB dirs; success only on zero errors

- **Exclude rules:** `backend/src/services/kopiaClient.ts` `SOURCE_IGNORE_RULES = ['/kopia/data']` (about line 41). Only Kopia's own repository is excluded. Live database directories are not excluded in code.
- **Snapshot trigger:** `snapshotAppData()` (`kopiaClient.ts:456`), which calls `provisionBackupSource` and `runSnapshotNow` (`kopiaClient.ts:415`). `runSnapshotNow` returns `started:false` on refusal but does not inspect file-level errors.
- **Error count:** `getBackupSourceStatus()` (`kopiaClient.ts:670`) reads the snapshot list. The file-error field is declared around `kopiaClient.ts:651` and is only a warning.
- **Success stamp:** `backupScheduler.ts:157` claims the run as `failed` before work starts. `backupScheduler.ts:180-186` stamps `success` when `appData.ok` is true. `appData` comes from `runAppDataBackup()` and does not check the snapshot's error count.
- **Stamp writer:** `recordBackupScheduleRun()` in `backend/src/services/backup.ts:232`.
- **Tests beside the code:** `backend/src/services/kopiaClient.test.ts`, `backend/src/services/backupScheduler.test.ts`, `backend/src/services/backup.test.ts`.
- **What it does now:** the stamp depends on the app-data step succeeding, not on the snapshot finishing with 0 errors. Live DB dirs are not excluded.

## #28 Archive before per-app restore

- **Function to change:** `restoreOneApp()` in `backend/src/services/appBackup.ts:439`. It stops the app first (step 1, `stopService`), then restores files as root.
- **No pre-restore archive:** nothing in the function archives current state before the stop. `writeArchive()` (`appBackup.ts:177`) and `backupOneApp()` (`appBackup.ts:226`) exist and could be reused.
- **Snapshot restore path:** `restoreAppFromSnapshot()` in `backend/src/services/snapshotRestore.ts:109` has the same gap. It has no archive step either.
- **Tests beside the code:** `backend/src/services/appBackup.test.ts`, `backend/src/services/snapshotRestore.test.ts`.
- **What it does now:** a bad restore overwrites the app's data with no archive of the state it replaced.

## #29 Self-update keeps stopped apps stopped

- **Loop that starts apps:** `updateAllInstalledApps()` in `backend/src/services/executor.ts:725`. It iterates every service with a compose file, optionally filtered by `only`, and calls `pullAndRecreateService` for each.
- **Recreate:** `pullAndRecreateService()` (`executor.ts:569`). It runs `pull`, optional `build`, then `composeUpWithManagedConfig(..., { forceRecreate: true })` (around `executor.ts:625`). There is no check of whether the app was running. `up -d` starts stopped containers, so stopped apps come up.
- **Caller:** `runSelfUpdateSequence()` in `backend/src/services/selfUpdate.ts:484`. The app step is around lines 660-690, where `scope.apps` decides which apps run.
- **Tests beside the code:** `backend/src/services/selfUpdate.test.ts`. No test in `executor.ts` covers the stopped-app case.
- **What it does now:** every installed app is recreated and started, including ones the operator stopped.

## #42 Removed-app cleanup archives before delete

- **Function to change:** `reconcileRemovedAppProjects()` in `backend/src/services/removedAppCleanup.ts:116`. It runs `docker compose -p <name> down --remove-orphans` (around line 164), then deletes the directory.
- **Delete:** `removeAppDir()` (`removedAppCleanup.ts:67`). It calls `fs.rm` (line 70), and falls back to a root `rm -rf` inside `RM_HELPER_IMAGE` (lines 78-87) when files are root-owned.
- **Selection:** `selectOrphanAppDirs()` (`removedAppCleanup.ts:102`) decides which `apps/` entries are orphans.
- **No archive:** nothing is archived before `removeAppDir`. `writeArchive()` in `appBackup.ts:177` is the reusable piece.
- **Tests beside the code:** `backend/src/services/removedAppCleanup.test.ts`.
- **What it does now:** an orphaned `apps/<name>/`, including its `data/`, is deleted on boot with no archive.

## #43 Self-update crash-loop rollback

- **No crash-loop detection in code.** Searches for crash, loop, rollback and watchdog in `backend/src` found nothing that compares restart counts or reverts an image.
- **Backend restart path:** `runSelfUpdateSequence()` in `selfUpdate.ts:723-724` marks the run `restarting_backend` with `finished` before the self-restart. The new process reconciles it at boot through `reconcileDanglingSelfUpdateRun()` (`selfUpdate.ts:765`, comparing the running commit with the run target, lines 776-820).
- **Watchdog sidecar:** `CORE_SIDECARS` in `selfUpdate.ts:474` lists `self-update-watchdog`. It is defined in `docker-compose.yml` and implemented in `scripts/self-update-watchdog.sh` (not in `backend/src`; its behaviour was not read for this map). That script is the likely home for crash-loop detection.
- **Previous image:** no record of the previous backend image ID is kept. `getServiceImageIds()` covers managed apps only.
- **Tests beside the code:** `backend/src/services/selfUpdate.test.ts`.
- **What it does now:** a crash-looping backend is not detected or rolled back by the dashboard code. Rollback needs the previous image recorded before the build.

## Not done

- No file was edited besides this one. Nothing was committed.
- `backend/src/services/executor.ts` was read only at the lines cited above. Full behaviour of `composeUpWithManagedConfig` and the watchdog sidecar was not checked.
