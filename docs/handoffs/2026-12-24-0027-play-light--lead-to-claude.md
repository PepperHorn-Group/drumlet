# Handoff: 0027 — [quick] Play light in the corner of the player's Play button (lead → claude)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Ledger:** 0027 · **Spec and plan:** none (quick lane)
- **Branch:** orch/0027-play-light · **Worktree:** created by T3 · **Base commit:** b5be76a250c5103d57de480e7ba983342bee4df9 or later on main
- **Status:** open

## Goal

In the groove player, the small light on the Play button sits in the button's top right corner. Now it sits beside the triangle, because the package's stylesheet has no `top-1.5` class.

## Context you need

- `src/player/DrumletPlayer.tsx:252` has `top-1.5${active ? …}`. With `${` straight after it, Tailwind doesn't see the class (reported in 0025's return handoff). `FullView.tsx:77` shows the working form, with a space.

## Scope

- **In:** that line, and a check that would have caught it. Look for the same pattern (a class name with `${` straight after it) in every file listed as an `@source` in `src/player/styles/tailwind.css`, and in the editor's stylesheet sources. Fix any whose class is missing from the built CSS.
- **Out:** the light's look, any other styling, and the version number.
- **Files you own:** `src/player/DrumletPlayer.tsx`, any other file with the same fault except those listed next, `packages/drumlet-player/scripts/verify-dist.mjs` or `scripts/player-embed.check.mjs` for the check, `CHANGELOG.md` (one line under 0.4.0), and your handoff files.
- **Do not touch:** `src/App.tsx`, `src/components/PageTabs.tsx`, `src/player/FullView.tsx`, `src/player/parkPads.ts` (0025 is changing them).

## Acceptance criteria

- [ ] In the packed player, the light sits in the top right corner of the Play button, in the message and in the full view, playing and stopped. Give before and after screenshots at 375 px.
- [ ] The check fails on the current main and passes on your branch.
- [ ] The static entry stays under 30,716 gzip bytes.

## Verify with

`npm ci && npm run typecheck && npm run lint && npm run build && npm run build:lib && npm run verify:lib && npm test && npm run smoke:pack`. Leave the full `check:embed` to CI: other agents are timing on this machine. If you put the check there, run only that part.

The browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`.

## Receiver ack

The groove player's Play light loses its `top-1.5` class because `${` follows it directly, so Tailwind never generates it. I fix that line, look for the same fault in every `@source` file in `src/player/styles/tailwind.css` (the editor is one of them), and add a check to `verify-dist.mjs` that fails on main and passes here. No styling or version changes, and nothing in the files 0025 owns. Before and after screenshots at 375 px come from the packed player. GBrain: not consulted; the handoff covers the task.

---
## Return
