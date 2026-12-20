# Handoff 0022 — Playhead highlight keeps up with the sound

- **Outcome:** Done
- **Branch:** orch/0022-playhead-lag
- **Worktree:** /home/shaun/.t3/worktrees/drumlet/t3-9e32993e-567c1cad4af9cfed
- **Dispatch:** [Lead handoff](2026-12-20-0022-playhead-lag--lead-to-codex.md)
- **Base tested:** 6875a9056bb2fdf02ccca09721a45fd2d29887b2
- **Candidate tested:** bdde99399fa0bcaf70d8f2c424b08b381e8b5e8b
- **GBrain:** Drumlet (`projects/drumlet`), package CSS scoping context

## What changed

The pad's 140 ms transitions animated the lit pad filter and the unlit pad shadow during playhead entry. A step at 140 BPM lasts about 107 ms. The base trace showed the playhead moving on before these effects reached their final values.

The active pad now holds its glow with a zero-duration CSS animation. The glow clears when playback leaves the pad. The press transform still transitions, and pads outside the playhead keep their normal transitions. The app and embedded player use the shared stylesheet.

## Proof of done

Chromium 158.0.8127.18, Linux headless, mobile viewport 393 × 851 at 2× device scale. Served the pinned base app, candidate app and a separate Vite host importing the built library JS and CSS on local port 5420. Opened the same 140 BPM fixture, enabled audio in the app, clicked Play, sampled computed background, box-shadow and filter per animation frame, then clicked Stop. The fixture includes lit, unlit and split pads. Counts below follow that order.

| Criterion | Base result on 6875a90 | Candidate result on bdde993 |
| --- | --- | --- |
| AC1. Full highlight on the first frame | **Fail as expected.** Final on first frame for 0/18, 0/31 and 0/5 entries. Holding each pad active showed a 140 ms transition and final values at 168.5–168.7 ms including frame scheduling. | **Pass.** Final on first frame for 17/17, 28/28 and 6/6 entries in the app. Holding the class on a copy of each rendered pad returned final values on the first synchronous style read with no running CSS transition. |
| AC2. Clear the glow within a step | **Fail as expected.** Removing the class from fully highlighted pads took 150.0–150.2 ms to reach resting styles, beyond the 107 ms step. | **Pass.** Resting values on the first frame for all 51 app exits, with a maximum of 55.7 ms from class removal to sample. All three held copies returned to rest on the first synchronous read. |
| AC3. Preserve off-playhead press and toggle | **Pass.** Pressed an unlit pad, released to turn it on, then right-clicked to clear it. | **Pass.** The comparison matched the base for press keyframes, 140 ms spring and shadow durations, 140 ms background-color toggle fade, and the final lit styles. Right-click returned the pad to the off state. |
| AC4. App and library | **Fail as expected in the app** under AC1. Base library playback not run. The pinned-base regression check targeted the app reproducer. | **Pass.** Both production builds and the library's scoped CSS and SSR checks passed. The separate library host reached final styles on the first frame for all 63 entries and 63 exits. The longest sampled exit was 38.5 ms. |

The local probe and JSON results are in `/tmp/drumlet-0022` on the implementation host. The pinned-base check exits with the expected first-frame assertion failure. The candidate app and library checks exit zero. The interaction comparison has no diff.

## Timing under CPU slowdown

At 6× CPU slowdown, three unambiguous scheduled-note-to-renderer-paint pairs measured 50.7, 88.3 and 90.3 ms. The downbeat measured 88.3 ms. The probe matched scheduled sample starts to the highlighted step, marked its first frame with final styles and used the next Chromium renderer Paint event. It excluded pairs more than one step apart because delayed frames and looping made those pairs ambiguous. All 93 sampled entries still showed final styles on their first available frame. One renderer stall delayed the next sample after a departure by 766.3 ms. The glow was already gone on that frame.

## Verification

After the `orch-deslop` review, the full check reran on bdde993 with Node 26.12.0 and npm 11.20.0. `npm ci`, `npm run typecheck`, `npm run lint`, `npx eslint src`, `npm run build`, `npm test`, `npm run build:lib` and `npm run verify:lib` all passed. Vitest passed 319 tests across 25 files. ESLint reported two existing hook dependency warnings in `AuthModal.tsx`. Library verification passed scoped CSS, SSR import and all 28 bundled sample comparisons.

## Decisions made

Use a held CSS animation for the playhead glow so removing the active class also removes the glow immediately. The background, shadow and filter values come from the existing highlight rules. The diff changes only the shared pad stylesheet and the two handoffs.

## Follow-up

Physical Android timing remains open because this environment has no phone attached. The Chromium trace measures renderer paint against Web Audio’s scheduling clock.
