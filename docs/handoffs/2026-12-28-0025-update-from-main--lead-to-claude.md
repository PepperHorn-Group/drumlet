# Handoff: 0025 — Bring #68 up to date with main (lead → claude)

- **Date:** 2026-12-28
- **Type:** fix round (merge conflict)
- **Ledger:** 0025 · **PR:** [#68](https://github.com/PepperHorn-Group/drumlet/pull/68) · **Branch:** `orch/0025-app-full-view`, head `06df25ba7c430aa446c04ede4db346916dd29597`
- **Status:** open

## Goal

The owner said on 2026-12-28 "merge the app full view too". The branch is approved with green CI, but it conflicts with `main` since #73 (new pads). Merge `origin/main` into it so that it can be reviewed again and merged. Change nothing else.

## Build

1. In your worktree, check out `orch/0025-app-full-view` and run `git merge origin/main`. Don't rebase and don't force-push.
2. The only text conflict is in the decision table of `DESIGN.md`. Keep both rows, oldest first.
3. Check that the pieces work together: since the branch was cut, `main` has gained #70 and #71 (closing the full view), #72 (centred letters) and #73 (new pads, with a class for muted rows).
4. If something is broken and the fix is more than a few lines, stop and report it.

## Files you own

What the merge touches, plus `docs/handoffs/2026-12-28-0025-update-from-main--claude-to-lead.md`. A second task (0034) is editing `src/player/StackedGrid.tsx` and a third (0035) `src/styles/hardware.css` on their own branches, so make no edits of your own there.

## Acceptance criteria

- [ ] `git diff origin/main...HEAD -- . ':(exclude)docs/**'` shows the same changes as before the merge, apart from any fix you list.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build`, `npm test`, `npm run build:lib && npm run verify:lib` pass. Give the static entry's size (limit 30,716).
- [ ] `scripts/app-full-view.check.mjs --behaviour` passes. Run its note timing part when the machine is quiet, or say that it wasn't.
- [ ] Look at the app's full view in light and dark at 390 and 1280 px, with a muted track: pads have the new look, the muted row is dimmed once and not twice, and double-tapping Close presses nothing behind it.

## Verify with

`npm ci` first. No more than two heavy jobs at once: the machine is shared (`VITEST_MAX_WORKERS=2` helps). Leave the full `check:embed` to CI. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Don't sign in or save anything in the app. Use port 5455, and leave 5431, 5450, 5512 to 5515, 5530, 5540, 5550 and 6833 alone.

## Return

Push the branch, leave the PR as a draft, and report the full head SHA with the result for each criterion.

---
## Receiver ack
Merge `origin/main` into `orch/0025-app-full-view` with no rebase or force-push, keep both `DESIGN.md` rows, check the app's full view against #70 to #73, make no edits of my own unless something is broken by a few lines, and leave #68 as a draft. No questions.
