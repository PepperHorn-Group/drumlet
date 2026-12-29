# Handoff: 0040 — Endless: bar lines, and bar marks instead of the scroll bar (claude → lead)

- **Date:** 2026-12-29
- **Type:** return, updated after the performance round
- **Ledger:** 0040 · **Brief:** `docs/handoffs/2026-12-29-0040-endless-bar-marks--lead-to-claude.md`
- **Branch:** orch/0040-endless-bar-marks · **Base:** 2341364, merged with `main` at d08a88c
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/81 (draft)
- **Outcome:** partial. The cost of the shown marks is cut to within 10% of `main` in scratch runs. The timing script still has to confirm it on a quiet machine. Don't merge before that.

## What changed

- A 1 px line runs down all tracks at every bar start. Page joins are stronger.
- A row of dots under the strip replaces the native scroll bar where the strip overflows. It is one slider with one tab stop. Files: `BarMarks.tsx`, `useBarMarks.ts`, `barMarkLayout.ts` in `src/components/`, and `src/styles/endless.css`.
- The marks load as their own chunk. If it fails to load, the native scroll bar stays.
- Fixed a bug that is also on `main`: after three or more scrolls while stopped, Play did not follow the playhead (`useAutoFollow.ts`). A unit test fails with `main`'s hook and passes with this one.

## Performance round

**The marks row now has its own layer** (`contain: strict; will-change: transform` on `.bar-marks`, in `src/styles/endless.css`). Nothing else about the marks changed. They look the same: pictures of the row with and without the layer are identical in WebKit, and in Chromium up to 13 of 73,200 px differ, by at most 4 of 255.

**Result:** in my scratch runs the shown marks now cost 0 to 7.5% more CPU per frame than `main`, down from 10 to 13%. Hidden is level with `main`. That is within the 10% goal, but `scripts/endless-timing.mjs` has not confirmed it. My one run of it on this build, at 12:31, gave no answer (exit 3): other work used 46 to 79% of the CPU in every window. I waited until 13:11 and the machine stayed over 90% busy, so I stopped at your hour.

Your timing of the build before this change, against `main` at 9cd885a:

| Run | Hidden, CPU per frame | Shown, CPU per frame | Shown, frame rate | `main` against itself |
|---|---|---|---|---|
| 11:55, valid | +11.6% | +29.1% | -23.1% | +4.8% |
| 11:37, `main` too unsteady | -6.8% | +17.0% | -15.8% | -17.5% |
| 11:34, `main` too unsteady | +15.3% | +30.5% | -24.9% | +21.1% |

My scratch runs, against `main` at d08a88c, WebKit, 3,072 pads, 140 BPM, median CPU per frame. Each column is one run with 5 browsers open and 5 to 8 windows per build. I kept windows with up to 40% other work on the CPU, so single figures are only good to about 7%, which is what `main` differed from itself in run A.

| Build | A (12:17) | B (12:21) | C (12:26) |
|---|---|---|---|
| `main` | 565 ms | 598 ms | 586 ms |
| `main` again | +7.4% | | |
| Shown, as reviewed | +12.3% | +13.0% | +9.6% |
| Shown, own layer | +5.1% | +7.5% | +0.2% |
| Shown, own layer, no fade | +6.1% | | |
| Shown, `contain` only | | +5.2% | +6.2% |
| Shown, own layer, no opacity or class changes | | | +1.1% |
| Hidden, own layer | | -1.9% | |

- **Shown:** the layer cut the cost in all three runs, by 5 to 9 points. With the layer, removing the fade, the opacity changes or the class changes saves nothing I can measure, so all of them stay. The likely reason is that WebKit repainted more of the grid when a mark changed beside it. I did not trace the repaints.
- **Hidden:** I found no cost to remove. This groove has one bar to a page, so it has no inner bar lines, only page joins. I did not test the lines alone. Hidden was +1.8% in an earlier run without the layer and -1.9% with it.
- **Dots:** they have no transition and no shadow, so there was nothing to take away there.

**Timing script, your reviewer's P3: fixed.** The browsers open one after another, so a build's CPU time can't include another build's browser. Not done: the other two remarks, on looking at rounds left out beside a passing verdict and on a stall in the branch only.

**Merge with `main`:** both sides kept in `CHANGELOG.md`, `DESIGN.md` and the imports of `src/index.css`.

## Review round 2

`1dacb37` is the last code commit of that round.

1. **Page without tracks: fixed.** I reproduced the crash in a unit test first. A bar without pads now takes an equal share of its page's width. Pages with no tracks, fewer tracks or fewer steps keep the grid and all marks, in the middle and at the end, and at the start for the last two. Checked in unit tests, and in both engines in the middle and at the end, with fewer steps on every page. If page 1 has no tracks, Endless draws nothing, as on `main`: it takes its rows from page 1.
   **Faults: contained.** An error boundary around the marks removes them and gives the grid its scroll bar back. Faults in scroll, pointer, key and resize listeners go to it too. Checked by breaking the marks' chunk in both engines, and with a failing listener in a unit test.
2. **Work while playing: cut.** While the marks are hidden and the strip follows, a step or a scroll changes no DOM and reads no layout. A unit test checks that over 99 steps and scrolls. Two small wrappers still render for each step. The marks' own component renders once per bar, not once per step, and its list of dots only when the layout changes. When the marks show, a scroll reads the offset and the list once. The cost of this: while the strip follows, the slider's value waits until the marks show, the slider gets focus or following stops.
3. **Unlit dots: 3.03:1 in light**, from 1.73. I deepened the lit ones to keep them apart, from 4.33 to 5.43. Dark is 4.97 unlit and 11.51 lit. The playing dot is 3.2 and 5.89 in light, 7.08 and 10.76 in dark.
4. **44 px shift when the window narrows before the marks load: left.** It needs a resize observer in the player's static entry, which is more than a line or two. Logged under Follow-ups. The grid now uses the same overflow test as the marks, and the player's Paged view no longer loads their chunk.
5. **Timing script: fixed.** See Timing.

## Review round 1

All six findings were real.

0. **Dots.** The slash style is gone. A dot is 8 px. The playing one is 12 px and green. `DESIGN.md` says the owner chose dots.
1. **Embed check: fixed.** Line 553 of `scripts/player-embed.check.mjs` names the tempo slider. Nothing else in the script changed. The tempo step passes in all four of its set-ups, and so does the editor check. The full check is left to CI.
2. **Slider value: fixed.** It reports the bars in view, such as "Bars 11 to 12 of 12". The number is now 0 to 100, how far along the strip is, so it reaches both ends. It is refreshed on focus, after each move made with the slider, and when playback or following stops. While the slider has focus and the strip follows the playhead, it stays still, so a screen reader doesn't speak every bar.
3. **Zoom: fixed.** Bars are measured in the scroller's own px. At 67, 80, 90, 110, 125 and 150%, by browser zoom and by CSS `zoom`, and with `transform: scale(0.8)`: both ends, arrows, taps, drags and lit marks pass in both engines. Bar starts now come from the pads, so arrows line up on 19-, 15- and 27-step pages too. They land within 0 to 1.4 px of the bar in Chromium, and up to 2.1 px in WebKit under CSS zoom, where it rounds scroll offsets. That rounding also made the right arrow stick at 67% in WebKit. It has a unit test.
4. **Grouped marks: fixed.** A tap goes to the bar under it, inside a group too. The outer half of the last mark goes to the end of the strip. Drags reach both ends at the first and last marks. Checked with 48 bars at 390 px, as 48 and as 24 pages, in both engines.
5. **The player's Paged view: as on `main`.** Its scroll bar and ticks are back and the lines are gone. A picture of the grid is identical to `main`'s, pixel for pixel, in both engines. This needed one line in `src/player/DrumletPlayer.tsx` (`paged={!endless}`), which is not on my list of files. #77 and 0039 don't touch it. The editor keeps lines and marks.
6. **Wheel: fixed.** A sideways wheel, or Shift with the wheel, scrolls the strip from over the marks. A plain up-and-down wheel still scrolls the page there, as it does over the strip.
   **Space while loading: fixed.** The grid leaves room for the row before its chunk arrives, only if the strip overflows. Nothing below moves, with a mouse or a touch screen. The row is 6 px taller than before where the scroll bar took 6 px.
7. **Timing: open.** See below.

## Evidence for the brief's criteria

1. **Pictures: pass.** 48 files in `~/.local/state/drumlet-0040-preview/shots/`, retaken with the new dot colours: 2, 8 and 48 bars, 390 and 1280 px, light and dark, for before-stopped, after-stopped, after-playing-hidden and after-playing-touched. "Before" was taken stopped only. The slash pictures are gone.
2. **Bar lines: pass** (Chromium). 4/4 with 1 and 2 bars to a page, 3/4 with 2 and 4, 12/8 with 1 and 2, at 390 and 1280 px with split pads. Unbroken, straight and centred in the gap. 4/4 with one bar to a page has no inner lines, because every bar start is a page join.
3. **Scrolling: pass, except touch swipes in WebKit, which were not run.** 27 checks of click, drag, keys, wheel, tap, focus, hide and show pass in the app and the player, in both engines. Chromium also passes real touch swipes on the pads and a touch drag on the marks.
4. **Following does not show the marks, a user's scroll does: pass** in both engines.
5. **WebKit timing against `main`: likely within 10%, not yet confirmed by the script. See Performance round.**
6. **`verify:lib`: pass.** The player's entry is 30,703 of 30,716 bytes, merged with `main`, so 13 are left.
7. **Preview: pass.** The build is in `~/.local/state/drumlet-0040-preview/build/`. Port 5518 serves it.

Other checks: typecheck, build, `npm test` (640 of 640) and `app-full-view.check.mjs --behaviour` (17 of 17) pass. Lint has 0 errors and 2 existing `AuthModal` warnings. After the merge and the layer I reran these, and the browser checks in both engines. Under heavy load some WebKit and Chromium runs hit my own time limits and passed when repeated.

**Correction to the first version of this handoff:** I called the one WebKit player failure ("a user's scroll shows the marks") a race with following. That was wrong. WebKit delivered the scroll event 200 to 440 ms late on this machine, and my check waited 100 ms. With a proper wait it passes 8 of 8.

## Timing

```sh
PLAYWRIGHT_CORE_PATH=~/ph-vexflow-view/node_modules/playwright-core \
  node scripts/endless-timing.mjs <main's dist> <this branch's dist>
```

It plays `main`, this branch with the marks hidden, this branch with them shown, and `main` again, in turn, always from the same step with the strip scrolled to the start.

A round counts only if all four windows are sound: notes were played, at least 3 frames drew, the groove moved on, the strip moved, the marks were as they should be in every frame, and other work used at most 15% of the CPU during the window. It prints why it left a round out. It needs 3 sound rounds, and `main` within 10% of itself. It exits with 0 when the branch keeps up, 1 when it doesn't, and 3 for no answer. `--seconds=180` gives a steadier answer.

The numbers are under Performance round.

## Not tested

- A real phone, Safari, Firefox or a real screen reader.
- Touch swipes in WebKit (taps, mouse drag and wheel only).
- Registered custom themes, forced colours and browsers without `color-mix()`, since the change to dots.
- Playback timing in Chromium, and the full `check:embed` (left to CI).

## Decisions made

- The marks sit under the scrolling strip, not inside it.
- The first tap on hidden marks only shows them, so a tap while playing does not jump by accident.
- Marks hide 2.5 s after the last action.
- Groups can pass 8 bars on very long grooves. No mark spans parts of two pages.
- Page joins are slightly lighter than before in dark.

## Follow-ups

- Run the timing script on a quiet machine: `main` at d08a88c against the build in `~/.local/state/drumlet-0040-preview/build/`.
- If the strip fits at first and the window narrows before the marks' chunk arrives, the row still pushes the page down by 44 px on a touch screen. Fix: watch the grid's size until the chunk loads.
- Try the marks on a real iPhone.

## For GBrain (lead to promote)

- React 19.2: `useEffectEvent` inside a `memo()` component kept stale values here and broke 12 tests.
- `getBoundingClientRect` is scaled by a host page's CSS zoom or transform, and `scrollLeft` is not. Use `offsetLeft` with `scrollLeft`. WebKit also rounds scroll offsets by up to 2 px when zoomed.
- A lazy extra beside the main content needs an error boundary, and its own listeners must report to it: React only catches faults in renders and effects.
- In WebKit, a small row that changes beside a very big grid should have its own layer (`contain: strict; will-change: transform`). Here that cut its cost from about 12% of a frame to about 5%.
- On a busy shared machine, run the base build twice as a control, and wait for the state, not for a fixed time.
- A state setter called with the value it already holds can still queue an update that undoes a later one. Return early instead.
