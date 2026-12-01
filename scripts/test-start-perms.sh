#!/usr/bin/env bash
# Proves scripts/lib/host-perms.sh (issue #17, audit Q8/Q37):
#   hostperms_fix_repo_perms <dir> <gid>
#     - dotenv files (root and apps/*/) end mode 660, no access for others
#     - .env.example and other files still get g+rw, directories get setgid
#   hostperms_set_docker_log_opts <daemon.json>
#     - adds log-driver json-file, max-size 10m, max-file 3
#     - keeps an unrelated existing key; second run changes nothing
set -uo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/host-perms.sh
. "$root/scripts/lib/host-perms.sh"
fail=0
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
check() { # name, command...
  local name="$1"; shift
  if "$@"; then ok "$name"; else bad "$name"; fi
}
mode() { stat -c '%a' "$1"; }
# Dotenv names are built from a variable so no literal path sits in this file.
DOTENV=".env"

# ---- repo permissions ----
repo="$tmp/repo"
mkdir -p "$repo/apps/demo/data" "$repo/backend"
for f in "$repo/$DOTENV" "$repo/apps/demo/$DOTENV" "$repo/$DOTENV.example" \
         "$repo/apps/demo/$DOTENV.example" "$repo/backend/index.ts" "$repo/apps/demo/data/x.txt"; do
  echo x > "$f"; chmod 644 "$f"
done
chmod 755 "$repo" "$repo/apps" "$repo/apps/demo" "$repo/apps/demo/data" "$repo/backend"

hostperms_fix_repo_perms "$repo" "$(id -g)" >/dev/null 2>&1

check "root dotenv ends mode 660"            test "$(mode "$repo/$DOTENV")" = 660
check "app dotenv ends mode 660"             test "$(mode "$repo/apps/demo/$DOTENV")" = 660
check "dotenv not readable by others"        bash -c '[ $(( 0$1 & 7 )) -eq 0 ]' _ "$(mode "$repo/$DOTENV")"
check ".env.example gets g+rw"               test "$(( 0$(mode "$repo/$DOTENV.example") & 060 ))" = 48
check "apps .env.example gets g+rw"          test "$(( 0$(mode "$repo/apps/demo/$DOTENV.example") & 060 ))" = 48
check "ordinary file gets g+rw"              test "$(( 0$(mode "$repo/backend/index.ts") & 060 ))" = 48
check "nested file gets g+rw"                test "$(( 0$(mode "$repo/apps/demo/data/x.txt") & 060 ))" = 48
check "repo dir is setgid"                   test -g "$repo"
check "nested dir is setgid"                 test -g "$repo/apps/demo/data"

# Second run keeps the result.
hostperms_fix_repo_perms "$repo" "$(id -g)" >/dev/null 2>&1
check "second run keeps dotenv at 660"       test "$(mode "$repo/apps/demo/$DOTENV")" = 660

# ---- docker daemon log options ----
want_py='import json,sys; d=json.load(open(sys.argv[1])); o=d.get("log-opts",{}); sys.exit(0 if d.get("log-driver")=="json-file" and o.get("max-size")=="10m" and o.get("max-file")=="3" else 1)'

dj="$tmp/daemon-new.json"
hostperms_set_docker_log_opts "$dj" >/dev/null 2>&1
check "missing daemon.json is created with log opts" python3 -I -c "$want_py" "$dj"

dj="$tmp/daemon-existing.json"
printf '{\n  "default-address-pools": [{"base": "10.200.0.0/16", "size": 24}]\n}\n' > "$dj"
hostperms_set_docker_log_opts "$dj" >/dev/null 2>&1
check "existing daemon.json gains log opts"  python3 -I -c "$want_py" "$dj"
check "unrelated key kept"                   grep -q 'default-address-pools' "$dj"
check "result is valid JSON"                 python3 -I -c 'import json,sys; json.load(open(sys.argv[1]))' "$dj"

before="$(cat "$dj")"
hostperms_set_docker_log_opts "$dj" >/dev/null 2>&1
check "second run changes nothing"           test "$(cat "$dj")" = "$before"

exit $fail
