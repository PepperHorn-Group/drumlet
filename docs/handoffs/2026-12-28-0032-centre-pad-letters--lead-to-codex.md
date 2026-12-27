# Handoff: 0032 — [quick] Centre the letters on the pads (lead → codex)

- **Date:** 2026-12-28
- **Type:** dispatch
- **Ledger:** 0032 · **Spec and plan:** none (quick lane)
- **Branch:** orch/0032-centre-pad-letters · **Worktree:** created by T3 · **Port:** 5520
- **Status:** open

## Goal

The velocity letters on the pads (`S` `M` `H`, `pp` to `ff`, and the `●`) sit in the vertical middle of the pad. Now a letter on its own sits low. The owner asked for this on 2026-12-28.

## Context you need

- The cause is `.step-cell-label { top: calc(5 / 32 * 100%) }` in `src/index.css:121` and again in `src/player/styles/base.css:49`. It moves the label down by 5/32 of its containing block.
- `src/components/Cell.tsx` uses the label four ways: alone, under a hand letter (which cancels the nudge with `[&_.step-cell-label]:top-0!`), in an expanded split's sub-pads, and in the 200 ms spin when a velocity changes. In the spin the labels are `absolute` in a flex box, so `top: 0` would put them at the top edge and `top: auto` centres them. Check where they really land, since `position: relative` in the same rule competes with `absolute`.
- `.step-option-glyph` and `.mobile-step-glyph` use the same nudge for note glyphs. That's a separate matter: leave them.

## Scope

- **In:** single letters, hand letter plus velocity as a pair, sub-pads and the spin, in the app (Paged and Endless), the player and the editor. Remove the override in `Cell.tsx` if nothing needs it any more.
- **Out:** pad colours and shapes (0031), letter size and font, the player's version number.
- **Files you own:** `src/index.css`, `src/player/styles/base.css`, `src/components/Cell.tsx`, a small test if one is useful, and your handoff files.
- **Do not touch:** `src/styles/hardware.css`, `src/player/StackedGrid.tsx`, `src/player/FullView.tsx`, `src/App.tsx` (0025 and 0031).

## Acceptance criteria

- [ ] In a browser, the drawn capital letter (its ink, not its line box) is within 1 px of the pad's vertical middle, for `S`, `M`, `H` and `●`, at 390 px and 1280 px wide. Give the measured offsets before and after. Lowercase marks such as `pp` have descenders: centre their line box and look at them.
- [ ] A hand letter with a velocity under it is centred as a pair, within 1 px.
- [ ] When a velocity changes, the letter ends the spin where it then rests, with no jump of more than 1 px.
- [ ] Before and after screenshots of the app's grid at 390 px and 1280 px, and one after from the player and the editor.

## Verify with

`npm ci && npm run typecheck && npm run lint && npm run build && npm run build:lib && npm run verify:lib && npm test`

Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Don't sign in or save anything in the app. Its start overlay needs one tap.

## Receiver ack

2026-12-28 · Codex · Accepted. I’ll centre standalone, paired, split and
spinning velocity labels in the app, player and editor, within the owned files.
I’ll measure the browser output at both widths, capture the requested
screenshots and run the full verification suite on the candidate.

---
## Return
