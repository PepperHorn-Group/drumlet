# Handoff: 0031 — Design round: grid pads that look like real hardware (fable → lead)

- **Date:** 2026-12-26
- **Type:** return
- **Ledger:** 0031 · **Brief:** `docs/handoffs/2026-12-26-0031-realistic-pads--lead-to-claude.md`
- **Branch:** `orch/0031-pads-fable` · **Worktree:** `~/.t3/worktrees/drumlet/t3-e98fa69c-e133d40bc379fc84`
- **PR:** none (the brief says no PR)
- **Base commit:** `240ebfd`
- **Port:** 5511 (stopped; the lead serves the copied build)
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`)
- **Status:** closed

## Receiver ack

Two pad looks for the step grid behind `?pads=a` (thin translucent pads lit from below) and `?pads=b` (thick rubber pads), for the owner to compare on a phone. Nothing merges. Each look covers every pad state and theme in the brief, and must draw at least as fast as today's pads in headless WebKit 2359. I own `src/styles/hardware.css`, the switch in `index.html` and this file. No questions.

## Return

- **Outcome:** done
- **Commits:** `240ebfd..HEAD` on `orch/0031-pads-fable`
- **Build:** `~/.local/state/drumlet-0031-pads/fable/`
- **Screenshots:** `~/.local/state/drumlet-0031-pads/shots/fable-<now|a|b>-<light|dark>-<390|1280>.png` (12 files, taken while the groove played, with the playhead in view)

### What changed

- `index.html`: an inline script sets `data-pads="a"` or `"b"` on `<html>` from `?pads=`.
- `src/styles/hardware.css`: one block of about 330 lines, all under `:root[data-pads]`. The rules for today's pads are untouched, and so are the MPC tap pads (`:not(.mpc-pad)` throughout).
- No extra elements, no image, no change to `Cell.tsx`.

### What makes each look read as real

**A, thin translucent pads.** A flat 5 px-radius pad seated in a dark hairline, the bed showing as tight even gaps. An unlit pad is milky: a pale top rim, a faint sheen, and a 2 px lower edge that shows the sheet's thickness. A lit pad is the track colour from edge to edge with a hotter, whiter middle (a `closest-side` radial, brighter with velocity), and the hairline turns into a one-pixel ring of the colour, moved one pixel outwards, so light looks like it leaks past the edge onto the bed. Pressing drops the lower edge and sinks the pad a pixel.

**B, thick rubber pads.** A matt top face with 8–9 px shoulders, a visible side wall (3 px) and a dark slot under it (2 px), drawn as background layers: two radial corner pieces, a wall strip and a slot strip. An unlit pad is warm grey rubber with a soft highlight. A lit pad glows through the rubber: the colour is mixed into the rubber tone, brighter towards the rim than the middle, the wall takes a darker shade of the same colour, and the edge line carries the colour. Pressing collapses the wall and moves the face down by its height.

Both: the legend ink picks black or white from the pad's own colour, velocity changes brightness but never drops to the unlit tone, and the playhead is a cursor in the accent colour on unlit pads and a flash to near white, with a bloom, on lit pads.

Improved after comparing with the hardware: removed a dirty centre smudge on A's unlit pads and added its lower edge and seat line; softened B's dark centre and toned down its playhead fill; then rebuilt both looks twice for drawing cost (below).

### WebKit figures

Playwright WebKit 2359, headless (software drawing), on this 12-core machine while other projects' work kept the load at 16–35. Each run is 10 s of the 16-track test groove playing at 120 bpm, counting animation frames. Order was `now a b`, `b now a`, `a b now` per page.

**Full view** (embed player, 390×844, 1040 pads, 384–388 lit):

| Pads | Frames a second | Longest gap (ms) | Load |
|---|---|---|---|
| today's | 0.2 / 0.3 / 0.2 | 7273 / 7098 / 6952 | 32 / 26 / 19 |
| A | 12.6 / 26.6 / 24.6 | 475 / 430 / 367 | 25 / 25 / 22 |
| B | 9.0 / 6.2 / 8.5 | 570 / 574 / 771 | 28 / 34 / 20 |

**App grid** (1280×1800, 256 pads, 95 lit):

| Pads | Frames a second | Longest gap (ms) | Load |
|---|---|---|---|
| today's | 0.3 / 0.2 / 0.2 | 7244 / 6240 / 5645 | 35 / 16 / 25 |
| A | 0.5 / 0.4 / 0.5 | 2395 / 3378 / 2082 | 29 / 22 / 34 |
| B | 0.5 / 1.2 / 0.5 | 2231 / 1505 / 2486 | 28 / 20 / 29 |

Both looks are faster than today's pads on both pages in every run. Today's pads drew 3 frames in 10 s, so their figures are coarse.

The app grid stays slow because the pads are no longer what costs there. With the earlier version of look A and every non-pad shadow on the page stripped, the grid went from 0.2 to 1.2 frames a second, and with the pads flat as well to 7.2 (one run each, load 26–41). The faceplates, keycaps, knobs and LEDs use blurred shadows too, and the label `text-shadow` is blurred. That is outside this item.

**Pads alone** (a test page of 256 pads using the built CSS, every pad repainted every frame; an empty page takes 16–17 ms):

| Pads | ms a frame | Load |
|---|---|---|
| today's | 3666 | 23 |
| A | 80–136 (218 once) | 26–37 |
| B | 191–256 | 26–37 |

**What WebKit charges for**, per repaint of 256 rounded boxes, less the empty-page time:

| Drawn with | ms |
|---|---|
| solid fill, radius, radial gradient | 20–45 |
| one linear gradient / four | 40 / 63 |
| outline (any colour, with alpha) | 61–80 |
| opaque border on a solid fill | 62–77 |
| **hard-edged outer `box-shadow`, one / two** | **289 / 635** |
| **inset `box-shadow`, one / two** | **341–395 / 559** |
| **translucent border on a round box** | **362** |
| **round border with a gradient or `padding-box` background** | **403–530** |
| mask | 593 |
| blurred `text-shadow` | 744 |
| blurred `box-shadow` | 944 |

The brief allowed hard-edged shadows and borders. In this WebKit a hard-edged shadow costs a third of a blurred one, and a border on a round box with a gradient behind it costs about the same. My first version (hard shadows) took 1278 ms (A) and 1468 ms (B) a frame on the pads-alone page, the second (borders) 379–507 ms. The version here uses neither at rest: the edge is an `outline` inset by a pixel, and the depth is background gradients.

The only blurred effect is the bloom on a lit pad under the playhead (one `box-shadow`, at most one pad a track).

### Contrast of sticking letters

Measured in Chromium from the computed colours, over the 33 colour and level pairs in the test groove. Lowest ratio per look:

| Look | Light | Dark |
|---|---|---|
| A | 7.57:1 | 4.27:1 against the pad's edge colour, 5.65:1 against its centre, where the letter sits (coral at `pp`) |
| B | 7.57:1 | 4.5:1 (coral at 50%) |

The ink is `oklch(from <pad colour> …)`, black above a lightness of 0.57 and white below. Every pair in the test groove resolves to black. I saw the white branch once in Chromium, on a dim sky-blue pad when the threshold was 0.6, and haven't seen it in WebKit. Browsers without relative colours get `#0F172A`. On a muted row the letters take the theme's text colour and the row keeps today's 40% opacity. I didn't measure that case.

### Proof of done

- Every state in the brief — pass on Chromium 1248 at 2× and 3×, light and dark: unlit, seven velocity levels, hover, playhead on lit and unlit pads, keyboard focus, copy selection, expanded split with sub-cells, split pads, sticking letters, bar starts (8th-note step value), a muted row. Pressed was checked from computed styles (A: `translateY(1px) scale(0.97)`; B: the 3 px wall moves from bottom padding to top), not from a screenshot.
- Registered themes — pass: a made-up light and a made-up dark theme registered through `registerTheme` on the dev server, both looks, with the states above.
- Sizes — pass: 44 px pads at 1280, 48 px at 390 (app grid), 14×16 px in the full view at 390.
- WebKit 2359 rendering — pass for both looks, dark, 1280, with states applied. The keyboard focus ring didn't show there because the script's `focus()` doesn't count as keyboard focus in WebKit; it shows in Chromium.
- `prefers-reduced-motion` — pass: computed `transition` is `none` for both looks. The press still moves the pad, at once.
- At rest a lit pad computes `box-shadow: none`, `filter: none`, `border: 0`, `animation: none`.
- `npm run typecheck`, `npm run lint` (0 errors, 2 existing warnings in `AuthModal.tsx`), `npm run build`, `npm test` (439 of 439) — pass on the final CSS.
- The WebKit figures were taken on commit `3ee1c43`. The two changes since (ink threshold, one dead rule removed) don't change what is drawn at rest, and I didn't re-measure.

### Not checked

- A real phone. Safari on an iPhone draws on the GPU and may rank these costs differently from headless WebKit.
- Firefox, forced-colours mode, the endless grid view, and the editor inside the player package.
- Dark theme in the full view on the rebuilt looks (I checked light there; dark was checked on the first version).

### What the player package would need

- `src/player/styles/tailwind.css` already imports `hardware.css`, so the rules ship. The preview's selectors hang off `<html data-pads>`. The build task should fold the chosen look into the base `.pad` rules.
- The dark tokens are keyed on `<html>` (`data-theme`, `data-theme-mode`). The player sets `data-theme="dark"` on `.drumlet-player`, so the tokens need a `.drumlet-player[data-theme="dark"]` twin, as line 69 of `hardware.css` does for today's.
- `litVars()` in `src/player/StackedGrid.tsx` sets the same three variables as `padVars()` in `Cell.tsx`, so the full view needs no change. Its letter carries `text-slate-900`, which the look's ink overrides.
- `src/player/styles/base.css:132` gives editor legends a white chip. With the ink switching by itself the chip may no longer be wanted. That is a design call for the build task.
- `npm run build:lib`, `npm run verify:lib` and `npm run check:embed` were not run. The player package is out of scope here.

### Weak points

**A**
- In the light theme an unlit pad is close to today's flat pad. Most of the change is in lit pads and the dark theme.
- At 14–16 px the rim, sheen and lower edge come down to a pixel each.

**B**
- Two to three times A's drawing cost in WebKit (6–9 against 13–27 frames a second in the full view).
- The wall and slot take 5 px of height from the face (3 px in the full view), so letters sit higher and small pads have less room.
- In the light theme the grey rubber is heavier than the cream page around it.
- The corners are radial-gradient pieces. I saw no seams at 1×, 2× or 3×, but didn't try fractional zoom.

**Both**
- A bar start is found with `[style*="dashed"]`, because `Cell.tsx` marks it with an inline border and no class.
- The app grid in headless WebKit is still under 2 frames a second because of everything round the pads.

### Decisions made

- **No shadows or borders at rest**, against the brief's "hard-edged shadows are fine". The table above is why.
- **The outline is the pad's edge**, so the focus ring is restated for both looks (2 px accent, offset 2–3 px).
- **Colour no longer fades on toggle or under the playhead.** LEDs switch at once, and it removes a `filter` transition. Only the press animates.
- **The quietest velocity is lifted**: `--pad-mix` 25–100% becomes 40–100% of the track colour, so `pp` can't be mistaken for an unlit pad.
- **Legend ink follows the pad's colour** and the legend `text-shadow` is dropped (blurred `text-shadow` is one of the dearest things to draw).
- **Bar starts** become a 3 px accent strip down the pad's left edge in place of the dashed border, which would bring the slow border path back.
- **Muted rows** are matched with `.track-row.opacity-40`, a Tailwind class used as a hook.

### Which look I'd choose

**B.** It is the one that reads as hardware at a glance, in both themes, and the owner asked for realism. It draws about thirty times faster than today's pads in the full view. A is the safer one: cheaper again, closer to how Drumlet looks now, and better at 16 px. If B stutters on the owner's phone in the full view, keep B in the editing grid and give the full view A's flat geometry, since a 2 px wall on a 16 px pad adds little.

### Out-of-scope issues found

- Blurred shadows on the non-pad chrome and the blurred label `text-shadow` dominate WebKit's drawing time on the app page (figures above).
- The brief's path for the WebKit `playwright-core` (`~/.t3/worktrees/ph-vexflow-view/t3-1e4f1e43-65004c679e2a2828/node_modules`) doesn't exist. I used `~/ph-vexflow-view/node_modules/playwright-core` (1.63.0, WebKit 2359).
- `src/editor/DrumletEditor.test.tsx` ("opens and undoes an edit byte-for-byte on every stock groove") timed out at 90 s once when the load was about 64. It passes alone and in the final full run.

### Follow-ups

- Build task for the chosen look: add a `step-cell-bar-start` class and a muted-row class in the components, drop the attribute selectors, delete the look not chosen and today's pad shadows.
- A separate item for the chrome's shadows if the app grid's frame rate in WebKit matters.

### For GBrain (lead to promote)

- In headless WebKit (WPE, software drawing) a hard-edged `box-shadow` costs a third of a blurred one, and a border on a round box with a gradient or `padding-box` background costs as much. Outlines and gradients are nearly free. "No blur" is not enough of a rule.
- A `background` shorthand in a later rule resets `background-repeat`, so sized layers passed in through a variable must each carry `no-repeat`.
- GBrain: searched for drumlet pad and WebKit drawing notes, nothing used.
