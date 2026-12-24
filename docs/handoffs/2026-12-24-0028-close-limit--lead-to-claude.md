# Handoff: 0028 — [quick] The full view always closes soon after Close (lead → claude)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Ledger:** 0028 · **Background:** docs/specs/0023-full-view.md, S63 in docs/wip/LEDGER.md
- **Branch:** orch/0028-close-limit · **Worktree:** created by T3 · **Base commit:** 4a6c1923cfff6e40b524985e8122da649fd19819 or later on main
- **Status:** acked

## Goal

When someone closes the full view, it goes away soon, however slowly the browser is drawing. Today it can stay open for many seconds, and pressing Close again does nothing.

## Context you need

- BeCreative's lead saw it in headless WebKit at 1280 px: change Notation to Grid while playing, then press Escape, and the view can still be open 30 s later. Drawing the pads' shadows is very slow there (S63).
- In `src/player/useFullView.ts`, closing goes through several phases (`closing`, one track per frame, `uncovered`, `showPadsInFrames`, `leaving`), and each waits for a frame. Nothing limits the total. `close()` does nothing unless the phase is `open`.
- The steps exist so that notes aren't late on closing, and that must stay true in normal use. `dismiss()` already closes at once: it restores the message and returns focus.

## Scope

- **In:** if the view is still closing after a time limit, or someone presses Close or Escape again while it's closing, finish at once through `dismiss()` or the same steps.
- **Choose the limit from measurements.** Record how long closing takes in the existing timing cases (Chromium at 1x and 4x, 64 and 1,024 pads). The limit must be longer than those, so that normal closing never hits it, and no more than 2 s. If both can't hold, stop and report the numbers.
- **Out:** the pads' look, opening the view, and the version number.
- **Files you own:** `src/player/useFullView.ts`, its tests, `src/player/DrumletPlayer.tsx` (only if it's needed), `scripts/player-embed.check.mjs`, `CHANGELOG.md` (one line under 0.4.0), and your handoff files.
- **Do not touch:** `src/player/FullView.tsx`, `src/player/parkPads.ts`, `src/App.tsx`, `src/components/**` (0025 is changing them, and its `AppFullView.tsx` uses this hook, so keep the hook's interface). 0027 is changing one line of `DrumletPlayer.tsx` and one of `CHANGELOG.md`.

## Acceptance criteria

- [ ] With frames held back to one a second in Chromium (in the test only), the view closes within the limit plus one frame, after Close and after Escape, with and without a change of display in the view.
- [ ] Pressing Close or Escape a second time closes it at once.
- [ ] After an early close, playback carries on, the message shows the right display with every pad visible, the page is where it was, and focus is on the Full view button. Opening it again works.
- [ ] No leftover timer or callback acts after the view has closed, opened again, or been removed.
- [ ] In the existing timing cases, normal closing never hits the limit.
- [ ] Headless WebKit at 1280 px, playing, Notation to Grid, then Escape: record the closing time before and after, three runs each.
- [ ] The static entry stays under 30,716 gzip bytes (30,579 now; 0025 adds 28).

## Verify with

`npm ci && npm run typecheck && npm run lint && npm run build && npm run build:lib && npm run verify:lib && npm test && npm run smoke:pack`, and the full view parts of `check:embed`. Must not break: the new slow-frames check fails on main and passes here.

Other agents are timing on this machine. Run one browser check at a time, check idle CPU before any timing, and leave the full `check:embed` to CI. The browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. WebKit 2359 is in ~/.cache/ms-playwright. Use port 5480, and leave 5431, 5450, 5451, 5452 and 6871 alone.

## Receiver ack

Claude, 2026-12-24. Closing waits for a frame at each step, so slow drawing can hold the view open with no limit, and `close()` ignores a second press. I'll measure normal closing at 1x and 4x with 64 and 1,024 pads, choose a limit above those times and no more than 2 s, and finish through the `dismiss()` steps when the limit passes or someone presses Close or Escape again. The hook's interface stays as it is, and normal closing keeps its steps. If no limit fits both conditions, I'll stop and report the numbers. No questions.

---
## Return
