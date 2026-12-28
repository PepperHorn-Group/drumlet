# Handoff: 0034 — Square pads in the full view (lead → claude)

- **Date:** 2026-12-28
- **Type:** dispatch (quick item)
- **Ledger:** 0034 · **Spec:** changes one detail of [0023](../specs/0023-full-view.md); this brief defines it
- **Branch:** orch/0034-square-full-view-pads, from `main` · **Worktree:** created by T3 · **Port:** 5540
- **Status:** acked

## Goal

The owner asked on 2026-12-28 to "keep the grids 1:1 like the app". The normal grid's pads are square. The full view's pads take their width from the screen and their height (16 to 44 px) from the room for two rows, so they come out about 18 × 44 px on an upright phone and 70 × 44 px at 1280 px. Make them square at every size.

## Context you need

- `src/player/StackedGrid.tsx`: `padHeight` (about line 311), `rowHeight`, `RowTrack` (width is `row.pitch - PAD_GAP`), `offset` and `beatTargets`. `src/player/rowLayout.ts` sets `pitch` from the width and chooses one or two bars per row.
- Pictures of today's shape with the new pads: `~/.local/state/drumlet-0031-pads/shots/build-app-full-{dark,light}-{390,1280}.png`.
- The groove player and, once #68 merges, the app share this view.
- Two open PRs will merge around yours: #68 (`origin/orch/0025-app-full-view`, `06df25ba7c430aa446c04ede4db346916dd29597`) also edits `StackedGrid.tsx`, and #73 (`origin/orch/0031-t1-akai-pads`, `1ab0ac178fa9ff590d68b6830b42ddab15840205`) redraws the pads. Keep your diff small so that all three merge.

## Build

1. One pad size for the whole view: the largest square that fits the width, no more than 44 px (the app's largest pad). Every row uses it, including short rows and rows with fewer bars.
2. Keep one bar per row on an upright phone and two where they fit. Where height is short (a phone on its side), pads may shrink so that the next row still shows as 0023's AC2 asks, but not below today's 16 px minimum height unless the width forces it.
3. When the pads don't fill the width, centre the block of track names and pads. Headings, beat targets, the playhead and the current-row marking follow the pads.
4. Letters, split pads and corners must stay readable and in proportion at the smallest size.
5. Add a line to the decision table in `DESIGN.md`, and a line to `CHANGELOG.md` if the package keeps one there.

## Scope

- **Files you own:** `src/player/StackedGrid.tsx`, `src/player/rowLayout.ts`, their tests, `scripts/player-embed.check.mjs` only where it asserts the old shape, `DESIGN.md`, `CHANGELOG.md`, and your handoff files.
- **Out:** the pads' look (#73), the app's Paged and Endless grids, the player's message grid, notation, muted-row dimming (0029), a version bump.

## Acceptance criteria

- [ ] Measured in the browser, each full-view pad's width and height differ by less than 0.5 px, at 320, 375, 390, 768, 1280 and 1920 px wide, and at 812 × 375 and 667 × 375. Cover 1, 4, 8 and 16 tracks, 4/4 with 16 steps, 12/8, a bar too long for one row, and one, two and many bars.
- [ ] No sideways scrolling, and 0023's AC1 and AC2 still hold.
- [ ] Tapping a beat seeks to that beat at each of those sizes, keyboard focus sits on the pads it names, and following and resuming work as before.
- [ ] More rows now fit on a phone, so more pads are drawn. In headless WebKit 2359, with 16 tracks playing at 390 px, compare frames a second with `main` in alternating runs. Do the same with #73 merged on both sides. Give the figures and the machine's load, and say plainly if it's slower.
- [ ] Full view opens without late notes at 200 BPM with 1,024 pads (the existing check).
- [ ] `verify:lib` passes on your branch and on a local merge with #68 and #73. The static entry has 79 bytes to spare there.
- [ ] A must-not-break check: a test for square pads fails on `main` and passes on your branch.
- [ ] A preview for the owner: build the local merge of your branch with #68 and #73, and copy it over the contents of `~/.local/state/drumlet-0031-pads/build/`, which is served on 5514. Keep the old copy beside it as `build-before-0034/`. Give before and after screenshots at 390 and 1280 px in both themes. Remove the merge worktree and don't push it.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test`. No more than two heavy jobs at once: the machine is shared, and `npm test` can time out under load (`VITEST_MAX_WORKERS=2` helps). Leave the full `check:embed` to CI, but run the parts that touch the full view.

Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. For WebKit 2359 use `~/ph-vexflow-view/node_modules/playwright-core`. Don't sign in or save anything in the app. Leave ports 5431, 5450, 5512, 5513, 5514, 5530 and 6833 alone.

## Return

Open a draft PR against `main` and write `docs/handoffs/2026-12-28-0034-square-full-view-pads--claude-to-lead.md` on your branch, with the evidence for each criterion. Headless Chromium and WebKit results don't stand in for a real phone, so say what wasn't tested.

---
## Receiver ack

2026-12-28, claude-opus-5-6. The full view gets one square pad size for the whole groove: the largest that fits its widest row, at most 44 px. It gets smaller only where the screen is too short for two rows, and then not below 16 px. The number of bars in a row doesn't change. Names and pads sit in the middle as one block, with every row starting at the same left edge, and headings, beat targets and the playhead move with it.

Two readings I'm working from:

- A groove with a single row has no next row to leave room for, so that row may use the whole height.
- With more than eight tracks on a wide screen, pads still shrink towards 16 px so that two rows show, as their height does today.

No questions.
