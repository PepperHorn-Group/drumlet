# Plan 0023 — Full view for the groove player

- **Spec:** ../specs/0023-full-view.md (approved 2026-12-20)
- **Base:** main @ b366d4e5724487394abe2d971f093f0920254a95
- **Revision:** r4 (after review r3, the last round: one blocking finding, about notation, which is the owner's decision, and one suggestion taken). **Not dispatchable until the owner accepts the notation limit** in "Verification risks" 1 and the spec's AC3
- **Verification (whole item):** `npm ci && npm run typecheck && npm run lint && npm run build && npm test`, then `npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route`
- **Baseline to keep:** 363 tests pass at c45bdce, drumlet-player 0.3.0

## Approach

`PlayerSurface` in `src/player/DrumletPlayer.tsx` draws the controls and the groove from state held above it, and playback lives in `AudiblePlayer`. So the full view is a second drawing of the same state. Opening it must not remount `AudiblePlayer`, which is what keeps the sound going (AC3).

**Overlay.** A native `<dialog>` opened with `showModal()`, rendered in place inside `.drumlet-player`. The browser's top layer puts it above the host's sticky headers and banners, makes the rest of the page inert, and gives Escape without a library. It keeps the package's scoped styles, so no portal.

- Size it with percentages against the modal's own fixed position from the browser. `verify-dist.mjs` refuses viewport units and `position: fixed`, and stays as it is. Reset the browser's default maximum size, margin, padding and border.
- The dialog is a size container named `dp-player`, because the package's breakpoints are compiled to container queries with that name. Otherwise they would still measure the small player in the message.
- The dialog itself is the scroller, with the controls in a sticky bar inside it. Keys such as Page Down then scroll the groove wherever focus is. Its content is always slightly taller than the dialog, so that `overscroll-behavior: contain` applies to short grooves too. WebKit still passes a second Page Down on to the message at the end of the dialog, so cancel scrolling keys there: Page Up, Page Down, Home, End, Space and the up and down arrows, when the dialog can't scroll further that way and the focused control doesn't use the key itself.

**New files:** `src/player/FullView.tsx` (dialog and compact controls), `src/player/StackedGrid.tsx` (the rows) and `src/player/rowLayout.ts` (pure row-splitting function). Both `.tsx` files go in the `@source` list in `tailwind.css`.

## Contract: package API (0.4.0)

- `DrumletPlayer` gains `fullView?: boolean`, default `true`. With `false`, or `chrome="none"`, there is no button.
- No other prop, export or ref method changes. The `view`, `display`, `onPlay`, `onStop` and `onStep` behaviour is unchanged. Opening and closing call none of them.
- The full view shows Play, tempo, Loop, Grid/Notation and Close, for both `full` and `minimal`. It has no Paged/Endless choice. Tempo, Loop and Grid/Notation are the same state as in the message, so a change carries over both ways. With `minimal`, the message keeps the changed display after closing.

## Row layout

`rowLayout` takes the available width, number of pages, steps per page, steps per bar and steps per beat, and returns rows of global steps.

- Split each page into bars first. A bar cut short by the end of its page stays a partial bar. All 98 stock grooves have one bar per page, so whole bars next to each other may share a row across a page boundary. A partial bar always ends its row.
- Constants: 44 px label column under 600 px wide and 112 px from there, 8 px padding each side, and 2 px between beats. Safe-area insets come off the width first. A pad's gap to its neighbour is inside its pitch, and the app's `Cell` margins aren't used.
- **Pitch** = (width − labels − padding − beat gaps) ÷ steps in the row.
- Two whole bars share a row when the pitch is at least 18 px. Otherwise one bar.
- If one bar's pitch is under 14 px, break it at the latest beat that still gives 14 px, and repeat for what is left. Rows may be unequal. A beat that doesn't fit on its own gets its own row.
- All rows with the same number of steps use the same pitch, so beats line up down the page.
- "Two where they fit" also holds on an upright phone: at 375 px, thirteen stock grooves show two bars per row.
- The test table covers 320, 360, 375, 390 and 812 px for eighths, sixteenths, three steps per beat and thirty-seconds, in 4/4, 3/4 and 7/8, plus a ten-step page in 4/4 sixteenths. For 4/4 sixteenths, the pitch is 15.9, 18.4, 19.3 and 20.3 px with one bar per row at the four narrow widths, and two bars at 812 px.

**Height (AC2).** Pads are 16 to 44 px tall. Take the tallest that lets two rows show below the control bar, which is at most 56 px. In a 375 px high landscape screen that fits two rows of eight tracks. That is the range AC2 covers: up to eight tracks at 375 px high. Above that, the current row shows in full where it can and the next one shows as much as fits. Test eight and sixteen tracks.

## Pads and seeking

Pads here are drawings, not buttons. A 24 px target can't fit sixteen times across 375 px, and the accessibility check fails narrower ones when its target-size rule is on.

- Each beat has one transparent button over its column in all the tracks of the row, at least 24 px wide, named for its position ("Bar 3, beat 2"). With narrower beats, merge neighbours.
- Tapping or clicking it seeks to the step under the finger. Enter or Space seeks to the start of the beat.
- One tab stop per row, with arrow keys, Home and End moving between beats, as `EndlessGrid` does for pads.
- Each row has hidden text listing the hits, their strength and the sticking for each track.
- The hidden text and the beat buttons stay in the page for every row. Only the pad drawings of far rows are left out (see "Verification risks" 1). Otherwise a screen reader would lose most of the groove, and focus would jump to the host page when its row is removed.
- Pads reuse the `.pad`, `.pad-on`, `.pad-off` and `.playhead-active` styles, so the highlight from 0022 applies.

## Notation

Reuse `NotationView`'s wrapped layout with its automatic fitting, with at most two bars per line, and scale down further if one bar is still too wide. Pass it all the pages and the real page index, so the highlight falls on the right step. Hide its toolbar. Follow the playhead by the line positions the renderer already returns. Its lines are its own: they don't have to match the grid's rows for partial or split bars.

## Opening, closing and Back

- The button, Escape and the Close button work through the native dialog.
- On Android, Back sends the browser a close request, which closes a modal `<dialog>` without a history entry. The owner checks this on their phone.
- Nothing is added to the browser history. The owner accepted that swiping back on an iPhone, or the browser's own Back arrow, leaves the message. Review r1 showed that catching it lets Astro's `ClientRouter` in crf-staff redraw the page and stop the sound.
- Set focus on Close when opening, and return it to the expand icon when closing, both without scrolling. Never change the host page's scroll position or styles.
- While open, the drawing in the message is frozen. On close, keep its old height as a minimum, so that a change between Grid and Notation can't shorten the page and move it. Drop the minimum when the user next changes the display or view in the message.
- Unmounting while open closes the dialog and leaves nothing behind.

## Verification risks

1. **Sound while opening. Prove this first.** The transport schedules only 100 ms ahead on the main thread, so a slow first draw makes notes late even though nothing remounts. So draw the pads near the current row first, and leave out the pads of rows further than about one screen away, at the same height, until they come close. Record each note's requested start against `AudioContext.currentTime` when it's submitted.
   - Pass: opening and closing in Grid submits no note late with 1,024 pads at 200 BPM at normal speed, nor with a 64-pad groove at 200 BPM with 4x CPU slowdown.
   - If it fails with rows drawn this way, stop and report before building the rest. Don't change `src/audio`.
   - **Waiting for the owner: notation.** Each newly mounted score is engraved on the main thread, even when the engine is loaded. Review r3 measured notes 46 to 80 ms late when opening a 1,024-pad groove in Notation at normal speed. So one short skip is allowed when the view opens in Notation, or changes to it, while playing. Keep it to one: draw the score once per opening, reuse a score already drawn at that width, and don't redraw the message's score on close unless the display changed. Report the measured lateness for a 64-pad and a 1,024-pad groove, at normal speed and 4x slowdown.
2. **Switching to notation while playing is already slow, and stays out of scope.** Review r2 measured notes about 0.5 s late on the first switch at normal speed, and 2.3 s at 4x slowdown. The cause is the score engine starting and engraving on the main thread. The player in the message uses the same code and has no protection either. T1 must not make it worse: measure the first and a later switch in the message on 0.3.0 and in the full view, and report both. Fixing it means engraving off the main thread, which is suggestion S55.
3. **Real phones.** The owner checks an iPhone and an Android phone on the preview, after T1's browser checks and before 0.4.0 is released. That includes Back on Android.

## Tasks

### T1 — Full view in the player (drumlet)
- **Depends on:** #63 and #64, both merged
- **Kind:** ui
- **Risk:** high (public API)
- **Owns:** `src/player/**`, `src/components/useAutoFollow.ts` and its test, `src/components/NotationView.tsx` and its test, `scripts/player-embed.check.mjs`, `scripts/pack-smoke.mjs`, `packages/drumlet-player/{README.md,package.json}`, `package-lock.json` (version line only), `CHANGELOG.md`, `DESIGN.md` (one decision row)
- **Don't touch:** `src/audio/**`, `src/editor/**`, `src/components/{Cell,EndlessGrid,Grid}.tsx`, `src/styles/hardware.css`, `packages/drumlet-player/scripts/**`
- **Acceptance:** AC1 to AC7, with AC5 on desktop Chromium and WebKit. AC7 runs with axe's `target-size` rule switched on. Real phones are the owner's check. Plus:
  - A1: With `fullView={false}` or `chrome="none"`, the button and dialog aren't in the DOM.
  - A2: With the button shown, the player in the message is the same height as 0.3.0 at 320, 375, 500 and 768 px wide, for `full` and `minimal`. becreative reserves that height (`src/components/drumlet/reserved-height.ts`).
  - A3: One AudioContext, no call to `stop` or `play`, and the timing limits under "Verification risks" 1.
  - A4: `history.length` and the URL don't change on open or close. The host page's scroll position is the same after opening, pressing each scrolling key twice at both ends of the dialog, and closing, in Chromium, WebKit and Firefox. It is also the same after changing Grid to Notation, and back, in a message near the bottom of its page, for `full` and `minimal`.
  - A5: Two players on one page open and close independently. Replacing the groove, or removing the player, while the view is open and playing leaves the page usable. React Strict Mode changes nothing.
  - A6: The highlight keeps up, measured from browser paint traces against step times taken from the groove's real meter. A step whose highlight is never painted counts as missed. With 1,024 pads at 200 BPM in 4/4 sixteenths (75 ms a step), at least 95% of steps are painted within 50 ms at normal speed. With `cuban-salsa-cascara`, the longest stock groove (2/2, 37.5 ms a step), and with either groove at 4x CPU slowdown, the full view misses no more steps and is no later than Endless in 0.3.0. Compare the median missed steps and the median 95th-percentile paint delay of three complete runs each, allowing each the baseline's own spread. Count every expected step, including silent ones.
  - A8: While playback moves far past a focused beat button, focus stays on it, and the accessibility tree still lists every row's hits.
  - A7: The player's static size stays within the package's existing limit (30,716 gzip bytes; it is 26,979 at 0.3.0).
- **Verify:** the whole-item commands, and a click-through of the packed player on port 5431 at 375 × 812, 812 × 375 and 1180 × 820, light and dark. Make the packed fixture configurable, as it is fixed at 520 px today: real container widths, both chrome presets, Paged and Endless, Grid and Notation, host styles on `dialog` and `::backdrop`, `fullView={false}`, a stock groove, a partial-page groove, a sixteen-track groove, and an offline stand-in for the TR-808 samples so that `cuban-salsa-cascara` plays (the packed check blocks their requests today), and the host-audio fixture. Check the iframe embed too, because it loads the app's stylesheet.
- **Notes:**
  - Extend `useMeasuredAutoFollow` to follow rows vertically rather than writing a second follow hook. It must not change sideways following in Endless.
  - Below 600 px, tracks show a short label with the full name in the row's hidden text. Two tracks must not get the same short label.
  - At 18 px the strength letter and sticking may not both fit. Show strength by colour and keep the sticking letter.
  - Honour reduced motion when the view moves to a new row.
  - The expand icon goes at the top right of the player without adding a row to the transport or covering a control.

### T1-release — 0.4.0
- **Depends on:** T1 merged, the owner's phone check and the owner's OK
- **Kind:** lead. Publish as for 0.3.0.

### B1 — becreative
- **Depends on:** T1-release
- **Owner:** becreative lead, in its own ledger
- **Scope:** move the pin to 0.4.0, recheck `reserved-height.ts`, and test the view over the sticky header and raffle banner on the share page and the family page.

### S1 — crf-staff
- **Depends on:** T1-release, and S1a of 0021
- **Owner:** crf-staff lead
- **Scope:** move the pin to 0.4.0 and test opening the view from the composer and the sent message with `ClientRouter` on.

## Merge order
T1 → T1-release → B1 and S1 in either order

## Risks
- A host's styles on `dialog` or `::backdrop` could reach the overlay. The package's style isolation check must cover both.
