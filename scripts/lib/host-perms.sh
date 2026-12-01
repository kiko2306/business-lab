#!/usr/bin/env bash
# Helper sourced by start.sh, setup_server.sh and scripts/test-start-perms.sh.
# Issue #17 (audit Q8, Q37).

# hostperms_fix_repo_perms <repo-dir> <gid>
#   Gives group <gid> read/write on the checkout (g+rwX, setgid directories) so
#   the backend container can self-update it, then narrows every dotenv file
#   named exactly ".env" (not .env.example) to mode 660: the blanket chmod would
#   otherwise leave them world-readable on a default umask. Reason for 660, not
#   600: the backend runs as "appuser", a member of the DOCKER_GID group but not
#   the file owner, and rewrites these files in place
#   (backend/src/services/appEnv.ts, utils/envFile.ts), so it needs group write.
#   "Other" gets nothing. Returns non-zero if any step failed.
hostperms_fix_repo_perms() {
  local dir="$1" gid="$2"
  {
    chgrp -R "$gid" "$dir" \
      && chmod -R g+rwX "$dir" \
      && find "$dir" -type d -exec chmod g+s {} + \
      && find "$dir" -type f -name .env -exec chmod 660 {} +
  } 2>/dev/null
}

# hostperms_set_docker_log_opts <daemon.json>
#   Merges log-driver=json-file, log-opts max-size=10m, max-file=3 into the
#   file (created when missing), keeping every other key. Writes only when the
#   content would change, so a second run leaves the file byte-identical.
#   Status: 0 = file changed, 3 = already correct (unchanged), 1 = error
#   (for example the existing file is not valid JSON; it is left untouched).
hostperms_set_docker_log_opts() {
  python3 -I -c '
import json, os, sys

path = sys.argv[1]
exists = os.path.exists(path)
data = {}
if exists:
    text = open(path).read()
    if text.strip():
        try:
            data = json.loads(text)
        except ValueError as e:
            sys.stderr.write("%s is not valid JSON: %s\n" % (path, e))
            sys.exit(1)
    if not isinstance(data, dict):
        sys.stderr.write("%s is not a JSON object\n" % path)
        sys.exit(1)

want = {"max-size": "10m", "max-file": "3"}
opts = data.get("log-opts")
if not isinstance(opts, dict):
    opts = {}
new = dict(data)
new["log-driver"] = "json-file"
new["log-opts"] = dict(opts, **want)

if exists and new == data:
    sys.exit(3)

os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
with open(path, "w") as f:
    json.dump(new, f, indent=2)
    f.write("\n")
sys.exit(0)
' "$1"
}
