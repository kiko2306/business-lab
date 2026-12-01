---
paths:
  - "README.md"
  - "plan.md"
  - "plan-index.md"
  - "VERSION"
  - "scripts/bump-version.sh"
---

## Commits go to `dev`; `dev` → `beta` → `main`

All work is committed to the rolling `dev` branch — never straight to `beta` or `main`. `dev` is always safe to push: every change lands there once the affected workspace check passes. Live-stack verification is **not** a gate for `dev`. Do not leave finished work uncommitted; make one commit per coherent change and push it as it lands.

Merge `dev` into `beta` only when a commit truly gives the user something new to test there — it touches Docker/exposure/network/backup, or it finishes a slice that is now reachable end-to-end. A doc- or plan-only fix, or a backend-only slice that nothing exposes yet, stays on `dev` and waits for the change that makes it reachable. That is a judgment call each time, not a fixed file-path list.

When a commit clearly clears that bar, the merge is **only** a merge and a push (fast-forward when possible) — no rebuild, no restart, no live-stack test, and no need to ask permission. The user pulls the code onto the run box themselves via the dashboard's self-update panel (the Update page, tracking `beta`); that trigger is theirs, not yours. Say plainly when the merge lands, and that the test listed in TODO.md still needs to be run before `main`. Say it too when you hold a commit back from `beta`.

`beta` → `main` happens only when the user explicitly asks for a `beta` test and that test passes — that ask-and-pass is the go-ahead, with no separate confirmation. Run exactly what the TODO.md item describes; if one thing fails, report it and do not merge. Never test `beta` or merge to `main` on your own initiative.

Branch off `dev` to isolate a spike or a throwaway experiment; merge it back into `dev`, and delete the branch once it has served its purpose. Check `git status` before committing — the repo is public, and `.env` must never be in the diff.

## Batches and planning passes

Does the work arrive as a list rather than a single task? Do a planning pass before step 2: append the plan to `plan.md`, add each piece to TODO.md, then propose. That way the intent survives a session that gets cut off, and the build order stays the user's call.

A proposal can ask for batch approval: name several independent, already-planned items and run them all through steps 3-5 with no stop between. Each still gets its own step 4 record and its own step 5 commit. Save that for items that are truly independent (where no item's output feeds the next); stop the batch the moment one outcome changes what a later one should do.

## TODOs live in TODO.md, and get deleted

`TODO.md` is the **only** place open work is tracked — no `// TODO` comment, no second list in `plan.md`, no note on a doc page.

When an item finishes: **delete it**. Do not leave a tick box behind — done work is what `plan.md` and `git log` are for. The same goes for an item that turns out wrong or is no longer wanted; say why in the commit message.

New work found mid-task goes in as a new item, with no fixing in passing, unless it is truly part of the change at hand.

## Version

`VERSION` is the single source of truth: the backend reads it live from the bind-mount checkout and serves it at `GET /version` (plan.md §343), so a version-only bump deploys as a bare `git pull`, with no rebuild. The `package.json` version fields are frozen — do **not** bump them. Bump with `scripts/bump-version.sh <patch|minor> <Category> "<bullet>"`, never by hand-editing those files; review its diff before committing.
