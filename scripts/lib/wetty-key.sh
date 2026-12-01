#!/usr/bin/env bash
# Helper sourced by start.sh and scripts/test-wetty-key.sh.
#
# wetty_install_key <pubkey-file> <authorized_keys> <user> [from-subnets]
#
# Installs the web terminal's public key into the host user's authorized_keys,
# restricted so a stolen private key is worth little: it only works from the
# Docker bridge networks (wetty's own container), and cannot forward ports,
# the agent or X11. No forced command: a shell is the whole point of Wetty.
# Any existing line carrying the same key (unrestricted or stale) is replaced.
# Root is refused: this key must never open a root shell.
wetty_install_key() {
  local pubfile="$1" authkeys="$2" user="$3" subnets="${4:-172.16.0.0/12}"

  if [ "$user" = "root" ]; then
    echo "refusing to install the web terminal key for root: it would open a root shell" >&2
    return 1
  fi

  local pub body tmp
  pub="$(cat "$pubfile")" || return 1
  # Second field of "<type> <base64> <comment>" identifies the key.
  body="$(printf '%s\n' "$pub" | awk '{print $2}')"
  [ -n "$body" ] || { echo "empty public key in $pubfile" >&2; return 1; }

  tmp="$(mktemp)" || return 1
  if [ -f "$authkeys" ]; then
    grep -vF "$body" "$authkeys" > "$tmp" || true
  fi
  printf 'from="%s",no-port-forwarding,no-agent-forwarding,no-X11-forwarding %s\n' "$subnets" "$pub" >> "$tmp"
  cat "$tmp" > "$authkeys"
  rm -f "$tmp"
}
