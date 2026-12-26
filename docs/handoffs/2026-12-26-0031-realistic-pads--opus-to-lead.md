# Handoff: 0031 — Realistic pads, two looks (opus → lead)

- **Date:** 2026-12-26
- **Type:** return (design exploration)
- **Ledger:** 0031 · **Brief:** [lead to claude](2026-12-26-0031-realistic-pads--lead-to-claude.md)
- **Branch:** `orch/0031-pads-opus` · **PR:** none, as asked
- **Outcome:** done. Not checked on a real phone.

## The looks

Add `?pads=a` or `?pads=b` to the address. Without it, today's pads show.

- **A, Launchpad.** Thin milky pads (smoky in dark) sit in one dark bed with 2 px gaps. A lit pad is lit from its middle, has a bright cut edge, and tints the bed next to it. In the full view the bed joins up behind all the tracks, so it looks like one Launchpad matrix.
- **B, MPC.** Thick matt rubber with rounded shoulders, a side wall and a dark gap under it. It is warm grey on the cream faceplate and charcoal in dark. The light comes from the rim: the top stays deeper, and the wall and gap glow. A fine grain (a 0.7 KB image) makes the rubber matt.

What makes them read as real is where the light comes from: the middle in A, the edge in B. In both, a quiet hit is a darker shade of its own colour, not a greyer one.

Playhead: a lit pad goes nearly white and glows. An unlit pad gets an accent ring (A) or an accent wall and ring (B), so it can't be mistaken for a sky-blue hit. Pressed: A sinks a little into the bed, B drops 3 px and loses its wall. With reduced motion neither moves.

**I'd choose A.** Lit and unlit pads are easiest to tell apart, it holds up best on the 16 px pads of the full view, and the shared bed is the strongest hardware cue. B is warmer, closer to the toy-like direction in DESIGN.md, and faster in WebKit.

## WebKit figures

Headless WebKit 2359 (26.6), full view, 4 pages of 16 tracks with every pad lit, playing. The look was switched in place on one playing page, with a pause after each switch. Frames a second / longest gap / load.

| Page | Run | Today | A | B |
|---|---|---|---|---|
| 390 px, 3x, dark | now, A, B | 0.1 / 10.4 s / 29 | 8.4 / 2.1 s / 29 | 22.2 / 0.6 s / 27 |
| | B, A, now | 0.7 / 6.4 s / 28 | 1.9 / 1.2 s / 26 | 25.5 / 0.7 s / 27 |
| | A, now, B | 0.1 / 14.1 s / 39 | 0.7 / 3.9 s / 34 | 1.0 / 3.6 s / 40 |
| 1280 px, 1x, light | now, A, B | 0.1 / 7.9 s / 42 | 7.9 / 2.2 s / 37 | 10.5 / 0.6 s / 34 |
| | B, A, now | 0.1 / 19.2 s / 40 | 6.9 / 0.8 s / 38 | 26.0 / 0.6 s / 38 |
| | A, now, B | 0.3 / 5.1 s / 43 | 9.6 / 1.3 s / 44 | 6.4 / 0.9 s / 40 |

Both looks beat today's pads in all six rounds. The machine was very busy (12 cores, load 26 to 44), so trust the order, not the exact numbers. The third 390 px round shows that neither look is smooth under that load. A quiet rerun is worth doing before the build task.

The sounds were replaced by one short local noise burst per instrument, because the page otherwise fetches 1,872 sample files. Notes arriving late were not measured.

**The brief's cost rule needs one change:** shadows with no blur are slow too. With hard-edged shadows only, B drew 0.4 frames a second. With no shadows it drew 32, with its gradients and grain unchanged. Clipping a background to `padding-box` inside a rounded pad was as slow (0.5). So resting pads have no `box-shadow`, and the playhead's glow is a gradient drawn outside the pad with `border-image`.

## Contrast

Measured from pixels in Chromium at 1280 px, 8 track colours, all 6 levels, in the app's grid and the full view. Lowest value:

| | Today | A | B |
|---|---|---|---|
| Sticking letters, light | 9.4 | 10.0 | 6.6 |
| Sticking letters, dark | 5.8 | 4.6 | 4.6 |
| Velocity marks, light | 1.2 | 9.9 | 6.6 |
| Velocity marks, dark | 1.5 | 4.6 | 4.6 |

Letters switch between black and white by the pad's brightness, using CSS relative colours. Browsers without them get dark ink, which falls below 4.5 on dim pads in dark. Pads under the playhead and registered themes were looked at, not measured.

## Proof

- `npm run typecheck`, `lint` (0 errors, 2 warnings in files I didn't touch), `build` and `test` (439 pass). Typecheck, lint and tests ran before a last clean-up of three unused CSS rules. The build ran after it.
- Looked at in Chromium: every state in the brief in light and dark, and most in one made-up registered theme. The playhead, selection and expanded-split states were partly set by adding the class. Mute and press used the real controls.
- WebKit draws the Endless grid the same as Chromium in both looks and themes.
- Screenshots: `~/.local/state/drumlet-0031-pads/shots/opus-*.png` (12). The 390 px ones use a slower groove so that the playhead stays on the visible row.
- Build: `~/.local/state/drumlet-0031-pads/opus/`. Scripts and raw figures: `~/.local/state/drumlet-0031-pads/opus-checks/`. They need the `node_modules` paths from the brief, except that WebKit uses `~/ph-vexflow-view/node_modules`, because the path in the brief no longer exists.

## For the build task

- **Player package:** it already imports `hardware.css`, and the rules cover `.drumlet-player` in light and dark. `data-pads` sits on `<html>`, so the chosen look must become the default `.pad` rules. `verify:lib` and `check:embed` were not run.
- The two looks add about 12 KB of source CSS. One look replacing today's rules would add much less.
- A sets its corner radius with `!important`, because `StackedGrid.tsx` sets one inline. Move that to a CSS variable.
- `DrumletEditor` has its own label chips, which I didn't check with either look.

## Weak points

- A: the dark bed is a heavy band on the cream faceplate. Opening a split pad leaves its sub-pads on the faceplate, outside the bed.
- B: unlit pads in light are greyer and duller than today's. A split pad's wall stays neutral, even when its parts are lit.
- Both: the glow is a little square at the corners. White and black marks can sit side by side in one dark row.
- Already there, not changed: the full view cuts the tails off its bar headings.

## Decisions made

- Velocity marks became dark ink. White was close to unreadable on lit pads.
- The bed is drawn once per row instead of once per pad, so it isn't an extra element, except for one `::before` on a row with an open split.

- **GBrain:** not searched. **For GBrain (lead to promote):** headless WebKit draws any `box-shadow` slowly on hundreds of elements, blurred or not. Use gradients, `outline` and `border-image`.
