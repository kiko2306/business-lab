#!/usr/bin/env bash
# Convention check for every apps/<name>/ that has a docker-compose.yml (audit
# Q43, issue #46; rules in docs/app-conventions.md "Adding an app"). Prints one
# "FAIL <app>: <what>" line per gap and exits 1 when there is any. Checks:
#   1. the app has an entry in backend/src/config/services.ts (matched by its
#      composePath folder, since registry ids may differ from folder names)
#   2. apps/<name>/.env.example exists
#   3. docs/ports.md, docs/app-credentials.md and docs/licences.md each mention
#      the app by display label or folder name (case-insensitive)
#   4. unless the registry entry has hideFromHomePage: true, the compose file
#      carries homepage.group/name/icon/description/href labels
# CONVENTIONS_ROOT overrides the repo root; the test uses it on a fixture.
set -uo pipefail
root="${CONVENTIONS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
registry="$root/backend/src/config/services.ts"
fail=0

# One TSV row per registry entry: folder, label, hideFromHomePage (1/0).
# python3 -I ignores the current directory and user site, so no local module
# can shadow the stdlib re/sys used here.
registry_rows="$(python3 -I - "$registry" <<'PY'
import re, sys

text = open(sys.argv[1], encoding="utf-8").read()
# Entries sit at exactly two spaces; nested objects (healthCheck: {) sit deeper,
# so they do not start a new block. The object ends at the first "};".
text = text.split("\n};", 1)[0]
starts = list(re.finditer(r"^  '?[A-Za-z0-9_-]+'?: \{", text, re.M))
for i, m in enumerate(starts):
    end = starts[i + 1].start() if i + 1 < len(starts) else len(text)
    block = text[m.start():end]
    cp = re.search(r"composePath:\s*'apps/([^/']+)/", block)
    if not cp:
        continue
    label = re.search(r"label:\s*'([^']*)'", block)
    hidden = re.search(r"hideFromHomePage:\s*true", block)
    print(f"{cp.group(1)}\t{label.group(1) if label else ''}\t{1 if hidden else 0}")
PY
)"
if [ -z "$registry_rows" ]; then
  echo "FAIL registry: no entries parsed from $registry"
  exit 1
fi

# Lower-cased, alphanumeric-only copy of a file, one line per source line.
normalise() { sed -E 's/[^[:alnum:]]+//g' "$1" 2>/dev/null | tr '[:upper:]' '[:lower:]'; }

# True when any of the given names, normalised the same way, occurs in the file.
mentions() { # file, name...
  local file="$1" hay needle
  shift
  hay="$(normalise "$file")"
  for needle in "$@"; do
    needle="$(printf '%s' "$needle" | sed -E 's/[^[:alnum:]]+//g' | tr '[:upper:]' '[:lower:]')"
    if [ -n "$needle" ] && grep -qF -- "$needle" <<< "$hay"; then
      return 0
    fi
  done
  return 1
}

apps=0
for compose in "$root"/apps/*/docker-compose.yml; do
  [ -f "$compose" ] || continue
  app="$(basename "$(dirname "$compose")")"
  apps=$((apps + 1))
  row="$(printf '%s\n' "$registry_rows" | awk -F'\t' -v a="$app" '$1 == a { print; exit }')"

  # Still run the other checks without a registry row: one run should name
  # every gap, not just the first.
  label="$app"
  hidden=0
  if [ -z "$row" ]; then
    echo "FAIL $app: not in backend/src/config/services.ts"
    fail=1
  else
    label="$(printf '%s' "$row" | cut -f2)"
    hidden="$(printf '%s' "$row" | cut -f3)"
    [ -n "$label" ] || label="$app"
  fi

  if [ ! -f "$root/apps/$app/.env.example" ]; then
    echo "FAIL $app: apps/$app/.env.example missing"
    fail=1
  fi

  # Docs say "NetBird" for the "Netbird VPN" entry and "Stirling-PDF" for
  # "Stirling PDF", so the match ignores case, spaces and hyphens, and also
  # accepts the label without a trailing VPN (the brand name).
  brand="$(printf '%s' "$label" | sed -E 's/[[:space:]]+VPN$//I')"
  for doc in ports app-credentials licences; do
    if ! mentions "$root/docs/$doc.md" "$label" "$app" "$brand"; then
      echo "FAIL $app: docs/$doc.md does not mention $label"
      fail=1
    fi
  done

  if [ "$hidden" != "1" ]; then
    for key in group name icon description href; do
      if ! grep -q "homepage\.$key" "$compose"; then
        echo "FAIL $app: compose lacks homepage.$key"
        fail=1
      fi
    done
  fi
done

if [ "$fail" -eq 0 ]; then
  echo "ok: $apps apps pass the convention check"
fi
exit "$fail"
