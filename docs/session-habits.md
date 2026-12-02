# Session habits: project-specific facts

General session habits (one task per session, `/compact`, trimming output, routing
work to cheaper panes) live in the global Claude rules. This page keeps only what is
specific to this repo (plan.md §894, §909).

Measured startup for this repo, 2026-10-09: ~130 KB (≈33k tokens) before the first
prompt, of which ~94 KB was plugin skill descriptions for plugins this repo never
uses. Trimming those plus the hook and `CLAUDE.md` took ~63 KB off it, leaving ~68 KB (≈17k).

## Enforced

- `scripts/test-session-summary.sh` caps the SessionStart hook at 3 KB and
  `CLAUDE.md` at 10 KB, and runs as the `session-startup` CI job. It also checks
  that every open `TODO.md` item lands in exactly one bucket, so none can go missing.
- The hook lists only agent-actionable open items, capped at 12, and reports the
  host-verify queue as a count. Classification is by headline verb: an item
  starting `Beta-test`, `Prove`, `Verify`, `Confirm`, `Show`, `Check`, `Run`,
  `Compare`, `One-off` or `First real build` is the user's to run on srv-live-02 (formerly home-srv-01).

## Reading this repo narrowly

- `plan.md` is over 2 MB: read it with `./scripts/plan-section.sh <N>`, and find
  section numbers with `grep -n` on `plan-index.md`, never by reading either whole.
- The hook already lists the open items; don't re-read `TODO.md` to find them.
