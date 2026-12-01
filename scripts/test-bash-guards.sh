#!/usr/bin/env bash
# Proves .claude/hooks/bash-guards.sh guard 2 (dotenv reads/writes through the
# shell): real reads and writes are refused, while a command that only mentions
# a dotenv file in prose (a task text, a heredoc, a commit message) next to an
# unrelated read command elsewhere passes. The false positive blocked agent
# task texts several times (audit Q69, TODO.md).
set -uo pipefail
hook="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.claude/hooks/bash-guards.sh"
E=.env  # built at run time so this file itself never reads like a real read
fail=0

run() { jq -cn --arg c "$1" '{tool_input:{command:$c}}' | bash "$hook"; }
denied() { # name, command
  if run "$2" | grep -q '"deny"'; then echo "ok   deny: $1"; else echo "FAIL deny: $1"; fail=1; fi
}
allowed() {
  if run "$2" | grep -q '"deny"'; then echo "FAIL allow: $1"; fail=1; else echo "ok   allow: $1"; fi
}

# Real reads and writes stay blocked.
denied "cat root dotenv"            "cat $E"
denied "cat app dotenv"             "cat apps/foo/$E"
denied "grep in dotenv"             "grep KEY ./$E"
denied "read after &&"              "ls && sed -n 1p apps/x/$E"
denied "read in a pipe"             "cat $E | head -3"
denied "ssh remote read"            "ssh host 'cat apps/x/$E'"
denied "redirect write"             "echo X=1 > $E"
denied "source it"                  "source ./$E"
denied "dot-source it"              ". ./$E"
denied "heredoc into it"            "cat > apps/x/$E <<'EOF'
A=1
EOF"

# Mentions in prose, next to a read command in another statement, pass.
allowed "templates"                 "cat apps/x/$E.example"
allowed "listing"                   "ls -la $E"
allowed "prose line, cmd elsewhere" "bash task.sh \"Never open any $E file.
Run: grep -n TODO plan.md\""
allowed "prose in heredoc"          "cat >> TODO.md <<'EOF'
- the guard blocks a command whose text mentions a $E path
EOF"
allowed "escaped grep pattern"      "grep -rn '\\$E' backend/src"

exit $fail
