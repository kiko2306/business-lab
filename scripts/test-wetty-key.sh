#!/usr/bin/env bash
# Proves scripts/lib/wetty-key.sh: wetty_install_key <pubkey-file> <authorized_keys> <user> [from-subnets]
#   - writes the key line with from="<subnets>",no-port-forwarding,
#     no-agent-forwarding,no-X11-forwarding (no forced command: a shell is the point)
#   - replaces an existing unrestricted line for the same key instead of adding a second
#   - keeps every other authorized_keys line
#   - refuses root (returns non-zero, prints a message, leaves the file alone)
set -uo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/wetty-key.sh
. "$root/scripts/lib/wetty-key.sh"
fail=0
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
check() { # name, command...
  local name="$1"; shift
  if "$@"; then ok "$name"; else bad "$name"; fi
}

KEY="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIWETTYKEYWETTYKEYWETTYKEYWETTYKEYWETTYK wetty@home-srv-01"
OTHER="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOTHEROTHEROTHEROTHEROTHEROTHEROTHEROT laptop"
SUBNETS="172.16.0.0/12"
pub="$tmp/id_ed25519.pub"
printf '%s\n' "$KEY" > "$pub"
body="AAAAC3NzaC1lZDI1NTE5AAAAIWETTYKEYWETTYKEYWETTYKEYWETTYKEYWETTYK"

count_key() { grep -c -F "$body" "$1"; }

# 1. Fresh file: restricted line with every option.
ak="$tmp/ak1"
wetty_install_key "$pub" "$ak" alice "$SUBNETS" >/dev/null 2>&1
line="$(grep -F "$body" "$ak" || true)"
check "line has from= with the bridge subnets" grep -q "from=\"$SUBNETS\"" <<<"$line"
check "line has no-port-forwarding"            grep -q 'no-port-forwarding' <<<"$line"
check "line has no-agent-forwarding"           grep -q 'no-agent-forwarding' <<<"$line"
check "line has no-X11-forwarding"             grep -q 'no-X11-forwarding' <<<"$line"
check "line has no forced command"             bash -c '! grep -q "command=" <<<"$1"' _ "$line"
check "line still ends with the key"           grep -q -F "$KEY" <<<"$line"

# 2. Existing unrestricted line is replaced, other lines kept, no duplicate.
ak="$tmp/ak2"
printf '%s\n%s\n' "$OTHER" "$KEY" > "$ak"
wetty_install_key "$pub" "$ak" alice "$SUBNETS" >/dev/null 2>&1
check "unrestricted line replaced, not duplicated" test "$(count_key "$ak")" = 1
check "replacement carries from="                  grep -q "from=\"$SUBNETS\".*$body" "$ak"
check "other authorized_keys line kept"            grep -q -F "$OTHER" "$ak"

# 3. Re-running is idempotent.
wetty_install_key "$pub" "$ak" alice "$SUBNETS" >/dev/null 2>&1
check "second run leaves one wetty line"           test "$(count_key "$ak")" = 1
check "second run still keeps the other line"      test "$(grep -c -F "$OTHER" "$ak")" = 1

# 4. A stale restricted line (different subnets) is replaced too.
ak="$tmp/ak3"
printf 'from="10.0.0.0/8",no-port-forwarding %s\n' "$KEY" > "$ak"
wetty_install_key "$pub" "$ak" alice "$SUBNETS" >/dev/null 2>&1
check "stale restricted line replaced"             test "$(count_key "$ak")" = 1
check "stale line now has the new subnets"         grep -q "from=\"$SUBNETS\"" "$ak"
check "stale from= is gone"                        bash -c '! grep -q "10.0.0.0/8" "$1"' _ "$ak"

# 5. Root is refused: non-zero, message, file untouched.
ak="$tmp/ak4"
printf '%s\n' "$OTHER" > "$ak"
before="$(cat "$ak")"
out="$(wetty_install_key "$pub" "$ak" root "$SUBNETS" 2>&1)"; rc=$?
check "root refused (non-zero exit)"               test "$rc" -ne 0
check "root refusal says why"                      grep -qi 'root' <<<"$out"
check "root refusal leaves authorized_keys alone"  test "$(cat "$ak")" = "$before"

exit $fail
