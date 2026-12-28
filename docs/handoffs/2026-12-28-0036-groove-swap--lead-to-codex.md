# Handoff: 0036 — Changing the player's groove shows the new one (lead → codex)

- **Date:** 2026-12-28
- **Type:** dispatch (quick item)
- **Ledger:** 0036 (from S81) · **Spec:** none; this brief defines it
- **Branch:** orch/0036-groove-swap, from `main` · **Worktree:** created by T3 · **Port:** 5560
- **Status:** open

## Goal

When a host changes `DrumletPlayer`'s `groove` prop from one groove straight to another, the player shows, names and plays the new one. Today the old one can stay on screen.

## Context you need

- `src/player/DrumletPlayer.tsx`: `DrumletPlayer` (about line 64) resolves the groove, and `ResolvedPlayer` (about line 127) seeds `useReducer` with `initialState`, so it only takes a new groove if it remounts.
- Confirmed on `main` in the review of #74: https://github.com/PepperHorn-Group/drumlet/pull/74#pullrequestreview-6529118000 (last section). The packed test page showed 128 cells before and after a switch to a 256-cell stock groove. Going through `null` showed all 256. The cause isn't known, so find it first: from reading the code, the "Loading groove…" state should already have unmounted the old player.
- BeCreative isn't affected, because it sets a `key`.

## Build

1. Reproduce it with a test that fails on `main`, and explain the cause in your return handoff. If it only happens in the test page, prove that and report it instead of changing the player.
2. Fix it with the smallest change. Sound from the old groove must stop, as it does on unmount. A new object with the same content must not restart the player, and changes to `bpm`, `view`, `display` or callbacks must not either.
3. `onReady` fires once for each new groove, and `onStop` fires if the old one was playing, as on unmount today. Say so if that isn't what happens on unmount.

## Scope

- **Files you own:** `src/player/DrumletPlayer.tsx`, its tests, `scripts/player-embed.check.mjs` only to add a case, `CHANGELOG.md`, your handoff files.
- **Do not touch:** `src/player/StackedGrid.tsx`, `src/player/rowLayout.ts`, `src/player/FullView.tsx`, `src/player/useFullView.ts`, `src/styles/hardware.css`, `DESIGN.md`. Open PRs #68, #74 and #75 change them or sit close by.
- **Out:** a version bump, the editor.

## Acceptance criteria

- [ ] Object to object, stock to stock, object to stock and back, valid to invalid and back: each shows the right groove or error, stopped and while playing. Two quick changes in a row end on the last one.
- [ ] With the full view open when the groove changes, the view closes or shows the new groove, with no error and nothing left behind. Say which it does.
- [ ] No old notes sound after the change, and Play then plays the new groove.
- [ ] The new test fails on `main` and passes on your branch.
- [ ] `verify:lib` passes alone and merged with #68. The static entry's limit is 30,716 bytes and only about 80 are left there.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test`. No more than two heavy jobs at once: the machine is shared and busy, and editor tests can time out under load (`VITEST_MAX_WORKERS=2` helps). Leave the full `check:embed` to CI. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Leave ports 5431, 5450, 5512 to 5515, 5530, 5531, 5540, 5550 and 6833 alone.

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-28-0036-groove-swap--codex-to-lead.md` on your branch with the evidence for each criterion.

---
## Receiver ack

I’ll reproduce direct groove changes from the host, then fix the player so a changed groove shows and plays the new pattern, stops the old transport, and reports the lifecycle callbacks. Equivalent groove objects and ordinary prop updates should keep the running player. I’ll verify full-view cleanup and the library size on this branch and combined with #68. No open questions.
