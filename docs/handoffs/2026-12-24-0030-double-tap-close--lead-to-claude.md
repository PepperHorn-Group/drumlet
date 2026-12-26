# Handoff: 0030 — [quick] A double tap on Close never presses what's behind the view (lead → claude)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Ledger:** 0030 · **Background:** docs/handoffs/2026-12-24-0028-close-limit--claude-to-lead.md (PR #70), docs/specs/0023-full-view.md
- **Branch:** orch/0030-double-tap-close · **Worktree:** created by T3 · **Base commit:** b8a509d3f24603a50c378af59cc78569b785747e or later on main
- **Status:** ready

## Goal

When someone double-taps Close by accident, the second tap does nothing. Today the view can be gone before it lands, so it presses whatever is behind.

## Context you need

- 0028 ignores a second press within 300 ms (`DOUBLE_TAP` in `src/player/useFullView.ts`), but only while the view is open.
- The BeCreative lead reported this on the 0.4.0 candidate, built from b8a509d. In Chromium at 390 px, in Grid, stopped, with no change in the view, 4 of 14 double taps reached the message. The second tap came 265 to 289 ms after the first, and 42 to 280 ms after the view had closed. Nobody has measured it on a real phone, where closing may be quicker.
- The dialog closes in the `leaving` effect, `src/player/FullView.tsx:109`. That file is downloaded separately, so code there doesn't count towards the static entry, which has only 11 bytes to spare once 0025 is merged.

## Scope

- **In:** after a tap or click on Close, keep the dialog open until at least 300 ms after that press was made, even when the message is ready sooner. Do the usual closing steps straight away, and hold back only the last one, closing the dialog.
- **Escape and Android Back don't wait.** Nothing behind the view can be pressed by them.
- **Close pressed with Enter or Space:** focus returns to the Full view button, so a quick second press could open the view again. Check whether it does, and cover it if so.
- A deliberate second press after 300 ms, the 2 s limit, and the browser closing the dialog itself all still work as now.
- **Suggested place:** `FullView.tsx`, where the press and the `leaving` effect both are. Choose another if it's better, and say why.
- **Out:** swallowing presses outside the player, the 300 ms value, 0029's work, and the version number.
- **Files you own:** `src/player/FullView.tsx`, `src/player/useFullView.ts`, their tests, `scripts/player-embed.check.mjs`, `CHANGELOG.md` (one line under 0.4.0, or a change to 0028's line), and your handoff files.
- **Do not touch:** `src/App.tsx`, `src/components/**`, `src/player/StackedGrid.tsx`, `src/player/parkPads.ts`. PR #68 (0025) changes them, and it also changes a few lines of `FullView.tsx`, so keep your change there small.

## Acceptance criteria

- [ ] **Must not break:** a new browser check puts a link or button behind Close and taps twice, with 60, 150, 250 and 290 ms between taps. It covers playing and stopped, with no change, to Notation and to Grid. Nothing behind is pressed, and focus ends on the Full view button. It fails on b8a509d and passes here.
- [ ] After a press on Close, the dialog closes no sooner than 300 ms after the press, and in normal use no more than about 50 ms after both that time and the message being ready. Record closing times before and after.
- [ ] Escape closes as quickly as on main.
- [ ] A second press after 300 ms closes at once, and the 2 s limit still holds with slow frames.
- [ ] No late notes from the wait: the existing timing cases for closing pass in CI, and playback carries on.
- [ ] No leftover timer acts after the view has closed, opened again or been removed.
- [ ] The static entry stays under 30,716 gzip bytes with 0025 (06df25b) merged in a temporary folder. Record the number. The merge has no conflict, or you say how to solve it.
- [ ] With 0025 merged there, a double tap on Close in the app does nothing behind the view either.

## Verify with

`npm ci && npm run typecheck && npm run lint && npm run build && npm run build:lib && npm run verify:lib && npm test && npm run smoke:pack`, and the closing parts of `check:embed`.

Other agents are timing on this machine. Run one browser check at a time, and leave the full `check:embed` and its timing suites to CI. The browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Use port 5500, and leave 5431, 5450, 5451, 5453, 5480, 5481 and 6871 alone.

## Receiver ack

Claude, 2026-12-24, from base edde153.

- After Close is pressed, by tap, click, Enter or Space, the usual closing steps run straight away. Only `dialog.close()` waits, until 300 ms after the first press. A second tap within that time lands on the view, where the hook already ignores it.
- Escape, Android Back, the 2 s limit, a second press after 300 ms and a close by the browser don't wait.
- The wait goes in the `leaving` effect in `FullView.tsx`, which clears its timer when the view goes.
- A new browser check in `player-embed.check.mjs` taps twice with something to press behind Close. I run it on b8a509d first, where it must fail.
- I check the size and the app with 0025 (06df25b) merged in a temporary folder.
- GBrain pages used: `projects/drumlet`, `gotchas/drumlet-playing-pad-visibility-on-dialog-close`.

No questions.

---
## Return
