# Plan 0023 — Full view for the groove player

- **Spec:** ../specs/0023-full-view.md (approved 2026-12-20)
- **Base:** main @ b366d4e5724487394abe2d971f093f0920254a95
- **Revision:** r1
- **Verification (whole item):** `npm ci && npm run typecheck && npm run lint && npm run build && npm test`, then `npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route`
- **Baseline to keep:** 363 tests pass at c45bdce, drumlet-player 0.3.0

## Approach

`PlayerSurface` in `src/player/DrumletPlayer.tsx` draws the controls and the groove from state held above it, and playback lives in `AudiblePlayer`. So the full view is a second drawing of the same state. Opening it must not remount `AudiblePlayer`, which is what keeps the sound going (AC3).

**Overlay.** A native `<dialog>` opened with `showModal()`, rendered in place inside `.drumlet-player`. The browser's top layer puts it above the host's sticky headers and banners, makes the rest of the page inert, and gives focus handling and Escape without a library. It keeps the package's scoped styles, so no portal. The dialog is its own size container, because container units inside it would otherwise measure the small player in the message.

**New files:** `src/player/FullView.tsx` (dialog, compact controls, Back handling), `src/player/StackedGrid.tsx` (rows of `Cell`) and `src/player/rowLayout.ts` (pure row-splitting function).

## Contract: package API (0.4.0)

- `DrumletPlayer` gains `fullView?: boolean`, default `true`. With `false`, or `chrome="none"`, there is no button.
- No other prop, export or ref method changes. The `view`, `display`, `onPlay`, `onStop` and `onStep` behaviour is unchanged. Opening and closing call none of them.
- The full view shows Play, tempo, Loop, Grid/Notation and Close, for both `full` and `minimal`. It has no Paged/Endless choice. Tempo, Loop and Grid/Notation are the same state as in the message, so a change carries over both ways. With `minimal`, the message keeps the changed display after closing.

## Row layout

`rowLayout` takes the available width, steps per page, steps per bar and steps per beat, and returns rows of global steps.

- A row never crosses a page boundary, as the pages of a groove can end part way through a bar.
- **Pitch** is the space one step gets: (width − label column − padding − beat gaps) ÷ steps in the row.
- Two bars share a row when the pitch is at least 18 px. Otherwise one bar per row.
- If one bar's pitch is under 14 px, the bar breaks at a beat into the fewest equal rows that reach 14 px.
- Expected: at 375 px, sixteenths in 4/4 give one bar per row and eighths give two. At 320 px, sixteenths still fit one bar. Turned sideways at 812 px, sixteenths give two bars.
- Track names use the full column where the width is 600 px or more. Below that they use a narrow column with a short label, and the full name stays as the accessible name. Two tracks must not get the same short label.

## Back button

- Chrome on Android closes a modal `<dialog>` on Back by itself, through its close watcher. Where `window.CloseWatcher` exists, add nothing to the history.
- Elsewhere (Safari, Firefox), opening pushes one history entry that keeps the existing `history.state` and adds a marker. Closing by button or Escape goes back over it, so no extra entry stays behind.
- crf-staff uses Astro's `ClientRouter`, which treats a `popstate` as a page change and would redraw the page and stop the sound. becreative has its own listeners (`src/scripts/member-form-guard.ts`). The player must handle its own `popstate` in the capture phase and stop it there, and must let every other one through.

## Verification risks

1. **Back with ClientRouter.** Prove this first, before building the rest: a small Astro page with `ClientRouter`, or a fixture that has the same `popstate` listener. If the player's entry can't be hidden from the router, stop and report. The fallback is to drop history there, so Back leaves the page in those browsers, and that needs the owner's OK.
2. **Speed.** Only the rows the playhead leaves and enters may redraw on a step.
3. **Real phones.** The spec asks for an iPhone and an Android phone. The owner does that check on the preview after T1's browser checks and before 0.4.0 is released.

## Tasks

### T1 — Full view in the player (drumlet)
- **Depends on:** #63 and #64, both merged
- **Kind:** ui
- **Risk:** high (public API)
- **Owns:** `src/player/**`, `src/components/useAutoFollow.ts` and its test, `src/components/NotationView.tsx` and its test, `src/components/NotationBoundary.tsx`, `scripts/player-embed.check.mjs`, `packages/drumlet-player/{README.md,package.json}`, `package-lock.json` (version line only), `CHANGELOG.md`, `DESIGN.md` (one decision row)
- **Don't touch:** `src/audio/**`, `src/editor/**`, `src/components/{Cell,EndlessGrid,Grid}.tsx`, `src/styles/hardware.css`
- **Acceptance:** AC1 to AC7, with AC5 on desktop Chromium and WebKit where it runs. Real phones are the owner's check. Plus:
  - A1: With `fullView={false}` or `chrome="none"`, the button and dialog aren't in the DOM.
  - A2: With the button shown, the player in the message is the same height as 0.3.0 at 320, 375, 500 and 768 px wide, for `full` and `minimal`. becreative reserves that height (`src/components/drumlet/reserved-height.ts`).
  - A3: One AudioContext, no call to `stop` or `play`, and no gap in the scheduled notes across open and close.
  - A4: After open and close by each route, `history.length` and the URL leave the user able to go back to the previous page with one Back. A foreign `popstate` still reaches the host's listeners.
  - A5: Two players on one page open and close independently. Removing an open player from the page leaves the page usable.
  - A6: 1,024 pads at 200 BPM with 4x CPU slowdown: record the delay from step time to painted highlight for Endless in 0.3.0 and for the full view. The full view must be no slower.
  - A7: The player's static size stays within the package's existing limit (30,716 gzip bytes; it is 26,979 at 0.3.0).
- **Verify:** the whole-item commands, and a click-through of the packed player on port 5431 at 375 × 812, 812 × 375 and 1180 × 820, light and dark
- **Notes:**
  - Extend `useMeasuredAutoFollow` to follow rows vertically rather than writing a second follow hook. It must not move sideways scrolling in Endless.
  - `Cell` takes its width from `--cell-w`, but uses fixed sizes from the `md` breakpoint up. Override that from the player's own styles.
  - At 18 px the velocity letters and sticking may not both fit. Keep the hit, its strength by colour, and the sticking letter. The accessible name keeps everything.
  - Make pads taller than they are wide on a narrow screen, so they are easier to tap.
  - `NotationView` gets a compact mode: a given number of bars per line and no toolbar. Nothing changes without it.
  - While the dialog is open, freeze the drawing in the message so each step isn't drawn twice. Its height must not change.
  - Use `100dvh` and the safe-area insets. Contain overscroll, and honour reduced motion when the view moves to a new row.
  - The expand icon goes at the top right of the player without adding a row to the transport.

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
- `overflow: hidden` on the host page to stop scrolling can move the page by the scrollbar's width on desktop. Prefer containing the overscroll.
