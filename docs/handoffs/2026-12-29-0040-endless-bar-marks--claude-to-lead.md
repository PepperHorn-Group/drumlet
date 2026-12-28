# Handoff: 0040 — Endless: bar lines, and bar marks instead of the scroll bar (claude → lead)

- **Date:** 2026-12-29
- **Type:** return, updated after review round 1
- **Ledger:** 0040 · **Brief:** `docs/handoffs/2026-12-29-0040-endless-bar-marks--lead-to-claude.md`
- **Branch:** orch/0040-endless-bar-marks · **Base:** 2341364
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/81 (draft)
- **Outcome:** partial. All of review round 1 is fixed except the WebKit timing, which waits for a quiet machine. Don't merge before that.

## What changed

- A 1 px line runs down all tracks at every bar start. Page joins are stronger.
- A row of dots under the strip replaces the native scroll bar where the strip overflows. It is one slider with one tab stop. Files: `BarMarks.tsx`, `useBarMarks.ts`, `barMarkLayout.ts` in `src/components/`, and `src/styles/endless.css`.
- The marks load as their own chunk. If it fails to load, the native scroll bar stays.
- Fixed a bug that is also on `main`: after three or more scrolls while stopped, Play did not follow the playhead (`useAutoFollow.ts`). A unit test fails with `main`'s hook and passes with this one.

## Review round 1

`2d3d187` is the last code commit. All six findings were real.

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

1. **Pictures: pass.** 48 files in `~/.local/state/drumlet-0040-preview/shots/`, retaken with dots: 2, 8 and 48 bars, 390 and 1280 px, light and dark, for before-stopped, after-stopped, after-playing-hidden and after-playing-touched. "Before" was taken stopped only. The slash pictures are gone.
2. **Bar lines: pass** (Chromium). 4/4 with 1 and 2 bars to a page, 3/4 with 2 and 4, 12/8 with 1 and 2, at 390 and 1280 px with split pads. Unbroken, straight and centred in the gap. 4/4 with one bar to a page has no inner lines, because every bar start is a page join.
3. **Scrolling: pass, except touch swipes in WebKit, which were not run.** 27 checks of click, drag, keys, wheel, tap, focus, hide and show pass in the app and the player, in both engines. Chromium also passes real touch swipes on the pads and a touch drag on the marks.
4. **Following does not show the marks, a user's scroll does: pass** in both engines.
5. **WebKit timing against `main`: not proven.**
6. **`verify:lib`: pass.** The player's entry is 30,692 of 30,716 bytes. Merged with #77 at `dca6483` it is 30,698, so 18 are left, against 8 before. That merge has no conflicts. 0039 at `1d60191` conflicts with this branch in `CHANGELOG.md`, `DESIGN.md` and the imports of `src/index.css`: keep both sides.
7. **Preview: pass.** The build is in `~/.local/state/drumlet-0040-preview/build/`. Port 5518 serves it.

Other checks: typecheck, build and `app-full-view.check.mjs --behaviour` pass. Lint has 0 errors and 2 existing `AuthModal` warnings. `npm test` here: 520 of 521. The other test, "opens and undoes an edit byte-for-byte on every stock groove", hit its 90 s limit in three full runs on this busy machine and passes alone. It is no slower than at `1e65498`: 51 and 52 s, against 55 and 57 s, alternated.

**Correction to the first version of this handoff:** I called the one WebKit player failure ("a user's scroll shows the marks") a race with following. That was wrong. WebKit delivered the scroll event 200 to 440 ms late on this machine, and my check waited 100 ms. With a proper wait it passes 8 of 8.

## Timing

```sh
PLAYWRIGHT_CORE_PATH=~/ph-vexflow-view/node_modules/playwright-core \
  node scripts/endless-timing.mjs <main's dist> <this branch's dist>
```

It takes about a minute on a quiet machine. It plays `main`, this branch with the marks hidden, this branch with them shown, and `main` again, in turn. It prints CPU time per frame, frame rate and late notes, and the difference between the two `main` runs as the noise. It gives no verdict if other work used more than 15% of the CPU, or if `main` differs from itself by more than 10%. `--seconds=180` gives a steadier answer.

I ran it once to test it, for two windows per build at 97% load, and it called the run unfair. What there is so far is mixed: my first runs showed CPU per frame at -0.1% hidden and +6.1% shown. The reviewer's sample and my short test run both had this branch higher, but with as few as 3 frames to a build and `main` 35% away from itself. Treat a real cost as possible until the quiet run.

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

- Run the timing script on a quiet machine, with the merged build.
- Try the marks on a real iPhone.

## For GBrain (lead to promote)

- React 19.2: `useEffectEvent` inside a `memo()` component kept stale values here and broke 12 tests.
- `getBoundingClientRect` is scaled by a host page's CSS zoom or transform, and `scrollLeft` is not. Use `offsetLeft` with `scrollLeft`. WebKit also rounds scroll offsets by up to 2 px when zoomed.
- On a busy shared machine, run the base build twice as a control, and wait for the state, not for a fixed time.
- A state setter called with the value it already holds can still queue an update that undoes a later one. Return early instead.
