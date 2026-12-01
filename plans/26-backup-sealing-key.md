# #26 Control-plane backup carries the sealing key

Issue: [#26](https://github.com/kiko2306/business-lab/issues/26). Decision: `docs/adr/0001-backups-carry-sealing-key.md`. Code map: `plans/backup-selfupdate-map.md`.

## What the code does today

- `createBackupArchive()` (`backend/src/services/backup.ts:104`) tars `database.sql`, `settings.json` and `users.json` with `tar -czf`. There is no encryption and no passphrase, so the ADR's "encrypted backup archive" does not exist yet.
- Restore is `POST /api/backups/restore` (`backend/src/routes/backup.ts:271`): `tar -xzf`, `psql -f database.sql`, then `setSettings()` on `settings.json`. It never reads `users.json`.
- Sealed data: `users.totp_secret` (sealed in `routes/auth.ts:571`) and every settings row where `isSecretSettingKey()` is true (`utils/settingsStore.ts`). Both use `sealSecret`/`openSecret` in `utils/totpSecret.ts`, keyed by HKDF over `process.env.JWT_SECRET`.
- `JWT_SECRET` is written only by `start.sh` into the root `.env`; the backend never writes it.
- Existing bug found on the way: `settings.json` holds raw (already sealed) values, and `setSettings()` seals them again, so a restored `cloudflare_tunnel_token` comes back double-sealed.

## Decisions (user, 2026-12-01)

1. **Cipher:** the whole tar.gz is encrypted with AES-256-GCM from Node's `crypto`, key from the passphrase via scrypt with a random salt. File name `backup-<timestamp>.tar.gz.enc`.
2. **Passphrase:** Kopia's `KOPIA_PASSWORD`, read with `readKopiaRepositoryPassword()` (`services/kopiaTargetApply.ts:285`). One secret to keep, custody already a contract term (§84.5). Without Kopia installed, the backup fails with a clear error; it never writes an unencrypted archive holding the key.
3. **Key on restore:** the archive carries `sealing-key.json` with the old `JWT_SECRET`. After `psql`, every sealed value is opened with the archived key and re-sealed under the host's current key. The backend never writes the root `.env`. Old sessions end; users log in again.
4. **Old archives:** plain `.tar.gz` archives still restore as before (no key inside, no re-seal).
5. **Scope:** no fresh-host upload or pre-login restore entry point in #26. A new `TODO.md` item covers it, plus a `beta` item for the real-stack round trip.

## Shape of the change

- `utils/totpSecret.ts`: `sealSecret(plaintext, master?)` and `openSecret(sealed, master?)`; `master` defaults to `process.env.JWT_SECRET`.
- `services/backup.ts`:
  - `encryptBackup(data: Buffer, passphrase: string): Buffer` and `decryptBackup(data: Buffer, passphrase: string): Buffer`. Format: magic `BLCP1`, 16-byte salt, 12-byte IV, 16-byte tag, ciphertext. A wrong passphrase or tampered file throws a generic error that never contains the passphrase or key.
  - `createBackupArchive()` writes `sealing-key.json`, tars to the temp dir, encrypts with the Kopia password, writes only the `.tar.gz.enc` to `BACKUP_DIR`. No plaintext archive ever lands in `BACKUP_DIR`.
  - `resealSecrets(oldMaster)`: re-seals `users.totp_secret` and the secret settings rows from `oldMaster` to the current key. Skips when the keys are equal; leaves a row alone if it does not open with `oldMaster`.
  - `restoreBackupArchive(fileName)`: the restore logic moved out of the route (decrypt if `.enc`, extract, psql, reseal, then `settings.json` secret values opened with the archived key before `setSettings`). The route stays thin.
  - Listing (`routes/backup.ts:37`) and `pruneOldBackups` accept `.tar.gz.enc` as well as `.tar.gz`.

## Tests (written first)

`backend/src/services/backup.test.ts` and `backend/src/utils/totpSecret.test.ts`: encrypt/decrypt round trip, wrong passphrase throws, error text never contains the passphrase or key, `createBackupArchive` refuses without a Kopia password, `resealSecrets` turns values sealed under key A into values that open under key B, `settings.json` secret values are not double-sealed on restore, listing and prune see `.enc` files.

## Status

- [x] Tests written (Sonnet), seen red (OpenCode)
- [x] Code (Sonnet), green (OpenCode)
- [x] `plan.md` section, `TODO.md` items (fresh-host restore flow; beta round trip), docs (`docs/recovery-troubleshooting.md`)
- [x] Opus review in full (backup), version bump, commit to `dev`
