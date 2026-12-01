#!/usr/bin/env bash
# Proves scripts/check-conventions.sh (issue #46, audit Q43) on a fixture repo:
#   - an app missing from the registry, .env.example, the docs and homepage
#     labels prints one FAIL line per gap and the script exits 1
#   - a complete app and a hideFromHomePage app (no labels needed) print no FAIL
set -uo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
checker="$root/scripts/check-conventions.sh"
fail=0
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

f="$tmp"
mkdir -p "$f/backend/src/config" "$f/docs" "$f/apps/good" "$f/apps/bad" "$f/apps/hid"

cat > "$f/backend/src/config/services.ts" <<'TS'
export const SERVICES: Record<string, ServiceDefinition> = {
  good: {
    name: 'good',
    label: 'Good App',
    composePath: 'apps/good/docker-compose.yml',
  },
  'hid-id': {
    name: 'hid-id',
    label: 'Hidden App',
    composePath: 'apps/hid/docker-compose.yml',
    hideFromHomePage: true,
  },
  'netbird-vpn': {
    name: 'netbird-vpn',
    label: 'Netbird VPN',
    composePath: 'apps/netbird-vpn/docker-compose.yml',
  },
  'stirling-pdf': {
    name: 'stirling-pdf',
    label: 'Stirling PDF',
    composePath: 'apps/stirling-pdf/docker-compose.yml',
  },
};

export function getService(name: string) {
  return SERVICES[name];
}
TS

cat > "$f/apps/good/docker-compose.yml" <<'YML'
services:
  good:
    labels:
      - homepage.group=Tools
      - homepage.name=Good App
      - homepage.icon=good.png
      - homepage.description=Complete app
      - homepage.href=https://good.example
YML
: > "$f/apps/good/.env.example"

cat > "$f/apps/bad/docker-compose.yml" <<'YML'
services:
  bad:
    image: example/bad
YML

cat > "$f/apps/hid/docker-compose.yml" <<'YML'
services:
  hid:
    image: example/hid
YML
: > "$f/apps/hid/.env.example"

# Docs name the brand (NetBird) and the hyphenated folder spelling (Stirling-PDF),
# not the registry label, so the match must ignore case, spaces and hyphens.
for doc in ports app-credentials licences; do
  printf '# %s\n\nGood App row.\nHidden App row.\nNetBird row.\nStirling-PDF row.\n' "$doc" > "$f/docs/$doc.md"
done
for app in netbird-vpn stirling-pdf; do
  mkdir -p "$f/apps/$app"
  printf 'services:\n  %s:\n    labels:\n      - homepage.group=Tools\n      - homepage.name=X\n      - homepage.icon=x.png\n      - homepage.description=X\n      - homepage.href=https://x.example\n' "$app" > "$f/apps/$app/docker-compose.yml"
  : > "$f/apps/$app/.env.example"
done
# The bad app is in no doc at all.

out="$(CONVENTIONS_ROOT="$f" bash "$checker" 2>&1)"; rc=$?

if [ "$rc" -eq 1 ]; then ok "exits 1 when apps are incomplete"; else bad "exit $rc, want 1"; fi
for want in \
  "FAIL bad: not in backend/src/config/services.ts" \
  "FAIL bad: apps/bad/.env.example missing" \
  "FAIL bad: docs/ports.md does not mention" \
  "FAIL bad: compose lacks homepage.group" ; do
  if printf '%s\n' "$out" | grep -qF "$want"; then ok "$want"; else bad "missing line: $want"; fi
done
if printf '%s\n' "$out" | grep -q "^FAIL good"; then bad "complete app reported: $out"; else ok "complete app passes"; fi
if printf '%s\n' "$out" | grep -q "^FAIL hid"; then bad "hidden app reported: $out"; else ok "hideFromHomePage app needs no homepage labels"; fi
if printf '%s\n' "$out" | grep -q "^FAIL \(netbird-vpn\|stirling-pdf\):"; then bad "brand/spacing mention not matched: $out"; else ok "NetBird and Stirling-PDF match their registry labels"; fi

# A fully complete fixture must pass with exit 0.
cat > "$f/backend/src/config/services.ts" <<'TS'
export const SERVICES: Record<string, ServiceDefinition> = {
  good: {
    name: 'good',
    label: 'Good App',
    composePath: 'apps/good/docker-compose.yml',
  },
  bad: {
    name: 'bad',
    label: 'Bad App',
    composePath: 'apps/bad/docker-compose.yml',
  },
  'hid-id': {
    name: 'hid-id',
    label: 'Hidden App',
    composePath: 'apps/hid/docker-compose.yml',
    hideFromHomePage: true,
  },
  'netbird-vpn': {
    name: 'netbird-vpn',
    label: 'Netbird VPN',
    composePath: 'apps/netbird-vpn/docker-compose.yml',
  },
  'stirling-pdf': {
    name: 'stirling-pdf',
    label: 'Stirling PDF',
    composePath: 'apps/stirling-pdf/docker-compose.yml',
  },
};
TS
: > "$f/apps/bad/.env.example"
for doc in ports app-credentials licences; do echo "Bad App row." >> "$f/docs/$doc.md"; done
cat > "$f/apps/bad/docker-compose.yml" <<'YML'
services:
  bad:
    labels:
      - homepage.group=Tools
      - homepage.name=Bad App
      - homepage.icon=bad.png
      - homepage.description=Now complete
      - homepage.href=https://bad.example
YML
out="$(CONVENTIONS_ROOT="$f" bash "$checker" 2>&1)"; rc=$?
if [ "$rc" -eq 0 ]; then ok "exits 0 when every app is complete"; else bad "exit $rc on complete fixture: $out"; fi

if [ "$fail" -eq 0 ]; then echo "all checks passed"; fi
exit "$fail"
