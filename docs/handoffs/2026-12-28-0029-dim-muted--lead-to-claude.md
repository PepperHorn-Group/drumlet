# Handoff: 0029 — Muted tracks look muted in every grid (lead → claude)

- **Date:** 2026-12-28
- **Type:** dispatch (quick item)
- **Ledger:** 0029 (from S69, S71, S78, S79 and the open half of S74) · **Spec:** none; this brief defines it
- **Branch:** orch/0029-dim-muted, from `main` · **Worktree:** created by T3 · **Port:** 5490
- **Status:** acked

## Goal

A muted track is dimmed the same way in every grid: Paged, Endless, the groove player's grids and the full view. The owner said "dim everywhere" on 2026-12-24. Today only Paged and the full view do it.

## Context you need

- Paged: `src/components/TrackRow.tsx:107` (`track-row-muted opacity-40`). Full view: `src/player/StackedGrid.tsx:97-264` (`MUTED`). Endless, in the app and the player: `src/components/EndlessGrid.tsx`, which does nothing.
- The pads and their letters are in `src/styles/hardware.css` (0031, 0035, 0038).

## Build

1. Dim muted tracks in Endless as well, in the app and the player, with one shared rule for all the grids. The track's name dims with it, and its mute button doesn't.
2. Letters on dimmed pads: 40% opacity over the whole row makes them faint. Dim the pads' colour and light, and keep hand letters readable, at least 3:1 if a muted row can reach it and still look clearly muted. Measure it. If it can't, say what it reaches and why.
3. S71: in the full view, a row holding two pages takes its mute from the first page only (`StackedGrid.tsx:209`). Take it from each page.
4. The full view's `●` marker for a muted or active row: check that it lines up with the square pads at every size, and fix it if it doesn't. If there's no such fault now, say so.
5. S79: letters stay fully opaque when a registered theme's pad colours are see-through, and the fallback for browsers without relative colours uses `cellHover`.
6. S78: correct the notes on `cell` and `cellHover` in `src/themes/types.ts:45`.
7. The rest of S74: the double-tap step in the slow-frames check (`scripts/player-embed.check.mjs`, about line 844) must fail without the 300 ms rule.
8. Screen readers: a muted track says so in Endless too, as it does in the full view.

## Scope

- **Files you own:** `src/components/EndlessGrid.tsx`, `src/components/TrackRow.tsx`, `src/components/Cell.tsx`, `src/player/StackedGrid.tsx`, `src/styles/hardware.css`, `src/themes/types.ts`, their tests, that one step in `scripts/player-embed.check.mjs`, `DESIGN.md` (one row), `CHANGELOG.md`, your handoff files.
- **Do not touch:** `src/App.tsx`, `src/components/PluginModal.tsx`, `src/components/ChallengeBar.tsx`, `src/state/**` or `src/plugins/**`. 0037 (#77) is open and changes them. If you need one, stop and say so.
- **Out:** S70, S75, S77, S89, and the look of the tap pads.

## Acceptance criteria

- [ ] Before and after pictures of a muted track in Paged, Endless, the player's grid and the full view, light and dark, at 390 and 1280 px, in `~/.local/state/drumlet-0031-pads/shots-muted/`. They look like one design.
- [ ] Muting and unmuting while playing changes the look at once, with no jump in layout and no late notes. A muted playing step is still visible.
- [ ] A groove whose two pages have different mutes is right in the full view. Show the test failing on `main`.
- [ ] Nothing changes in a groove with no muted tracks: pixel for pixel in light and dark.
- [ ] Letters: the measured contrast for a muted row, and for see-through theme colours with and without relative colours.
- [ ] `verify:lib` passes. The static entry is at 30,671 of 30,716 bytes, so there are only **45 bytes** left. If you can't fit, save bytes elsewhere in the files you own; don't raise the limit.
- [ ] A build of your branch in `~/.local/state/drumlet-0031-pads/build-cool/`, which serves the owner's preview on 5515. Build elsewhere first, then swap.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` (`VITEST_MAX_WORKERS=2` helps under load). Leave the full `check:embed` to CI. Run independent checks in parallel, but no more than two heavy jobs at once. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Leave the ports of running previews alone (5431, 5450, 5512 to 5516, 5530, 5531, 5540 to 5580, 6833).

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-28-0029-dim-muted--claude-to-lead.md` on your branch with the evidence for each criterion.

---
## Receiver ack

**Ack (claude, 2026-12-28).** One CSS rule in `hardware.css` dims a muted track's pads, colour stripe and name in Paged, Endless, the player's grid and the full view. It replaces the 40% opacity on whole rows, so that letters stay readable and the mute button stays at full strength. The full view and Endless take the mute from each page, and Endless says "(muted)" to screen readers. Along with that: S78, S79, the double-tap step of S74, and a check of the full view's `●`. I read `●` as the letter of a hit on a one-level track.

One conflict outside my files: `scripts/app-full-view.check.mjs:433` expects an opacity of exactly 0.4 on a muted full-view row. CI doesn't run that script. Any rule that keeps the letters readable breaks the line, so I will leave the file alone and give the new assertion in the return handoff.
