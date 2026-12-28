# Handoff: 0039 — Track buttons that push down and light up (claude → lead)

- **Date:** 2026-12-29
- **Type:** return
- **Ledger:** 0039 · **Brief:** [lead to claude](2026-12-29-0039-latching-track-buttons--lead-to-claude.md)
- **Branch:** orch/0039-latching-track-buttons · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-d7334282-71539517c71bf22b`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/80
- **Base commit:** 2341364
- **Status:** open

## Return

**Outcome: done.** Mute, solo and velocity are rubber caps in a dark slot. A press pushes the cap all the way in. On, it stays in, 1 px short of the bottom, and lights all over. The LEDs are gone. The first round's checks are on d960f79. Fix round 1 is on f936ab8 and replaces what it repeats.

### Merge of main after #77

Merged origin/main (5f54434) with `-Xignore-all-space`. There were no conflicts left to settle. In `TrackControls.tsx`, #77's `GrooveLock` wraps solo and velocity, and mute stays outside it. The option dropped #77's indentation inside those wrappers, so I put it back. Nothing else changed.

- **In a challenge**, during the count-in and the run, solo and velocity are dimmed to 50% and can't be pressed or focused. Mute stays at full strength, toggles and latches. This was checked with real presses, a mouse at 1280 and touch at 390, light and dark: 368 of 368 checks pass in Chromium and 368 of 368 in WebKit. In WebKit at 1280 the count-in ended before its checks did.
- **Afterwards** all three work again once Edit is pressed. A challenge leaves the app in pad mode, where these buttons look free and ignore presses. They were ignored there before #77 too, and this item doesn't change it.
- **Checks:** typecheck, lint (the 2 existing warnings), build, `build:lib`, `verify:lib` and 578 of 578 tests pass. The static entry is 30,706. `style.css` is 66,242 bytes, byte for byte the same as main's. The preview on 5517 is this build.

### Fix round 3: review of 0ba8487

**P2, grey ink next to the threshold: fixed.** Only the ink and rim lines in `latch.css` changed. The factor is now `1e12`, not `1e6`, with a small offset. Browsers hold `y` in steps of about 1.5e-8 near 0.18, so no colour lands between black and white, and a tie goes to white. The rim is worked out from the ink. It uses only `calc()` and `clamp()`, so the `@supports` test is unchanged.

841 colours either side of the threshold (256 greys, 101 P3 greens, and steps of 1e-6 and 1e-8 around each flip), read as computed colours:

| | Chromium, before → after | WebKit, before → after |
|---|---|---|
| Grey inks | 168 → 0 | 169 → 0 |
| Grey rims | 1 → 0 | 1 → 0 |
| Lowest ink on cap | 1.31 → 4.54 | 1.28 → 4.54 |

- **`color(display-p3 0.20 0.53 0)`:** WebKit's ink was grey and is now white. Chromium's was black and still is. The lowest lit letter, read from pixels, is 4.59 in WebKit and 4.58 in Chromium, held and unheld, at 1280 and 390.
- **Seven earlier themes** (light, dark, plum, both near-threshold greys, one outside sRGB, one see-through): lowest 4.57 in Chromium and 4.61 in WebKit, at 1280 and 390, with hover at 1280.
- **Light and dark look exactly the same** as 0ba8487. In the app, 0 of 144 button pictures differ by a pixel (Chromium). On a small page of lit buttons, neither engine differs by a pixel.
- **Pads and tap pads, not changed:** this colour does not turn their letters grey in either engine, at any velocity mix. Their formula has the same weakness, though: 82 to 84 of the 841 colours give a grey letter on both, in both engines. One example is `color(srgb 0.461363 0.461363 0.461363)`, unrounded `0.46136345791362765`, in Chromium. At full strength no 8-bit grey (`#000000` to `#ffffff`) is close enough to do it.
- **Checks:** typecheck, lint (the 2 existing warnings), build, `build:lib`, `verify:lib` and 476 of 476 tests pass. The static entry is 30,694 and `style.css` 66,138 bytes, as before. The preview on 5517 is this build.

### Fix round 2: review of 1d60191

**P2, a theme colour outside sRGB: fixed.** The ink was picked from the unclipped colour, and the screen paints a clipped one. `latch.css` now clamps the cap's red, green and blue to 0–1 once, and the cap and the ink both use the result. That is the only change.

Clamping matches what both browsers paint closely enough to pick the right ink. Lit letters, read from pixels, lowest of held and unheld:

| Colour | Chromium, before → after | WebKit, after |
|---|---|---|
| `color(display-p3 0.88 0 0)`, the reviewer's | 4.27 → 4.88 | 4.88 |
| The same at 40% opacity | 4.27 → 4.88 | 4.88 |
| Orange, `color(display-p3 1 0.5 0)` | 7.80 → 7.80 | 7.84 |
| Green, `color(display-p3 0 0.55 0)` | 4.87 → 4.87 | 4.93 |
| Green, `color(display-p3 0 0.9 0.2)` | 12.66 → 12.66 | 12.77 |
| Orange at 60% opacity, `color(display-p3 0.85 0.3 0 / 0.6)` | 5.20 → 5.20 | 5.20 |

- **Earlier themes:** the lowest is still 4.57 in Chromium and 4.61 in WebKit, at 1280 and 390.
- **Light and dark look exactly the same.** Every track button on six rows, held and unheld, at 1280 and 390: 0 of 144 pictures differ by a single pixel from 1d60191 (Chromium).
- **WebKit "before" wasn't measured.** The reviewer had 4.30.
- **Hover in WebKit at 1280** was measured again only for two of the see-through themes, lowest 6.81. The rest of the WebKit runs at 1280 used a touch profile with no hover, to finish on a machine with a load up to 73. At 1280, hover passed for every theme in Chromium, lowest 4.84.
- **Checks:** typecheck, lint (the 2 existing warnings), build, `build:lib`, `verify:lib` and 476 of 476 tests pass. The static entry is 30,694 and `style.css` 66,138 bytes, as before. Round 2's preview is in `build-r3/`.

### Fix round 1: review of 3cb4479

All three findings were real and are fixed.

**1. P2, see-through colours.** The ink was picked from the theme's colour, but a see-through cap paints darker or lighter than that colour. The cap is now painted solid in the same colour, and the ink is picked from that. The rim also always moves away from the ink, which fixes the near-threshold greys. So a theme's 8% white `stop` lights as a white cap, not as a faint tint.

The reviewer's two cases, lowest contrast of the lit mute letter in Chromium, before → after:

| | 1280 | 390 |
|---|---|---|
| `stop: rgba(255,255,255,0.08)` on dark plum | 1.44 → 21.00 | 1.35 → 21.00 |
| `stop: #757575` | 4.23 → 4.61 | 4.61 → 4.61 |

Lowest over all buttons and states, held included, at 1280 and 390:

| | Chromium | WebKit |
|---|---|---|
| Light | 5.58 | 5.58 |
| Dark | 4.84 | 4.92 |
| Registered: plum, cream, mid-grey | 4.69 | 4.69 |
| Four themes with see-through `stop`, `amber` and `lavender`, two of them with a see-through `cardElevated` | 5.73 | 5.80 |
| Two themes of near-threshold greys, `#747474` to `#7d7d7d` | 4.57 | 4.61 |
| Any of these without relative colours | 4.74 | not run |
| Any of these without `color-mix()` as well | 4.74 | not run |

- As in 0029, the background is read from the painted pixels under and beside each stroke.
- Early runs of the new script gave false lows, down to 1.08, because it took its two pictures while the page was still changing theme. It now retakes them until the page stands still, and the numbers above are from runs that did, or that repeated clean.

**2. P3, velocity 3 without `color-mix()`.** The light is laid at 60% over the unlit cap, so 3 is clearly softer than 7. Its lowest contrast there is 5.00.

**3. P3, styles in the player.** The rules moved to `src/styles/latch.css`, which only `src/index.css` imports, with one line. The player's `style.css` is 66,138 bytes and byte for byte the same as `main`'s. The packed editor and player contain no `latch` class, so neither needs the file. The static entry is still 30,694.

**The look is unchanged** in light and dark: at 1280, no pixel moves by more than 1 level of 255 from round 1. The picture `round-2-before-after-fallback-light-dark-and-see-through.png` shows, in before and after pairs, light and dark without `color-mix()`, then the see-through theme.

**Late notes are still open.** The load stayed at 18 to 62 on 12 cores, so I didn't repeat the comparison. Instead I measured the CPU time each toggle costs, which other programs disturb much less. Playback stopped, 8 tracks, small alternated batches, first batch dropped, nothing else of mine running. Median, `main` → here, with the 95% range of the paired change:

| | Mute | Solo | Velocity |
|---|---|---|---|
| Chromium, everything | 61 → 44 ms, -26% (-31 to -19) | 43 → 31 ms, -30% (-36 to -21) | 88 → 85 ms, -9% (-15 to -4) |
| Chromium, style and layout | 8.6 → 7.5 ms, -13% (-26 to -5) | 1.2 → 0.7 ms, -38% (-47 to -37) | 11.0 → 10.4 ms, -7% (-12 to 0) |
| Chromium, paint | 11.6 → 8.0 ms, -31% (-39 to -26) | 6.3 → 3.5 ms, -50% (-53 to -46) | 21.4 → 21.5 ms, -5% (-11 to +1) |
| WebKit, everything | 330 → 250 ms, -28% (-38 to -2) | 220 → 95 ms, -46% (-57 to -40) | 900 → 735 ms, -18% (-24 to +20) |

A toggle costs no more than on `main`, and usually less. Chromium has 19 pairs of 8 toggles per button, WebKit 18 pairs of 2.

**Checks:** typecheck, lint (the 2 existing warnings), build, `build:lib`, `verify:lib` and 476 of 476 tests pass. The interaction checks pass again: 81 in Chromium, 65 in WebKit. No new test covers the CSS, because jsdom doesn't paint. Round 1's preview is in `build-r1/`.

**Merging:** checked with `git merge-tree`, not built this time.

- **#77:** still only `CHANGELOG.md` with `-Xignore-all-space`.
- **0040:** conflicts in `CHANGELOG.md`, `DESIGN.md` and `src/index.css`, where both branches add an import after `hardware.css`. Keep both sides in all three.

### What changed

- `latch.css`: a new class, `latch-btn`, with `latch-on` and `latch-soft`. `src/index.css` imports it. `.hw-btn` and `.hw-led` are untouched.
- `TrackControls.tsx`: the six buttons use it, and the LED spans are gone. Velocity's name is "Velocity: 3 levels". A small set of pointer handlers pushes the cap down (see Decisions).
- `TrackControls.test.tsx`: new, 5 tests.
- `DESIGN.md` (one row) and `CHANGELOG.md`.

### Proof of done

- **Pictures: pass.** In `~/.local/state/drumlet-0039-preview/shots/`: `before-` and `after-`, light and dark, 390 and 1280, plus 3x close-ups. Rows show, top to bottom: all off, mute on, solo on, velocity 3, velocity 7, everything on. `after-*-held-*` has every button pressed. There are also pictures of reduced motion, keyboard focus and the merge with #77.
- **Mouse, touch and keyboard: pass, with gaps.** 81 checks in Chromium and 65 in WebKit, all passing.

  | | Chromium | WebKit |
  |---|---|---|
  | Mouse: press, hold, drag off, back on, release, both ways | pass | pass |
  | Touch: quick tap, both ways | pass | pass |
  | Touch: hold 0.3 s, drag off, both ways | pass | not tested, Playwright can't hold a touch there |
  | Enter, both ways | pass | pass |
  | Reduced motion: the cap and letter don't move | pass | pass |

  - The cap is down 0.3 to 4 ms after the finger lands. No button or row changes size or place when pressed or latched (mouse in both engines, touch in Chromium).
  - **Space doesn't press these buttons.** The app uses it for Play and cancels the button's own action. `main` does the same.
- **Contrast: pass.** Round 1's numbers, for the opaque themes. Fix round 1 above has the full set. Lowest value at either width, against the worst pixel under or beside the letter's strokes. Held states measure the same as unheld.

  | | Off | Off, hover (mute) | Mute on | Solo on | Velocity 3 | Velocity 7 |
  |---|---|---|---|---|---|---|
  | Light | 16.38 | 16.38 | 5.58 | 11.79 | 12.51 | 8.75 |
  | Dark | 5.47 | 4.84 | 5.58 | 9.98 | 5.00 | 7.75 |
  | Registered, dark plum | 9.10 | 7.88 | 6.34 | 5.93 | 8.29 | 7.61 |
  | Registered, cream | 17.79 | 17.95 | 5.22 | 10.05 | 7.74 | 5.14 |
  | Registered, all mid-greys, worst case | 5.39 | 5.92 | 4.69 | 21.00 | 13.08 | 21.00 |

  Without relative colours, and without `color-mix()`, the lowest is 4.74. Cream wasn't measured that way. I simulated those browsers by switching the rules off in the CSS.
- **Late notes: no difference from `main` beyond its own noise, but the noise is large.** Paged at 1280, 140 BPM, 2 pages, a button clicked about every 250 ms, alternating 4-second windows. No CSS rules were rewritten.

  | | Late, `main` | Late, here | Frames per second, `main` → here |
  |---|---|---|---|
  | Chromium, 8 tracks, 11 windows each | 110 of 1,458 | 59 of 1,438 | 38 → 41 |
  | WebKit, 8 tracks, 8 windows each | 12 of 1,074 | 10 of 1,158 | 3.4 → 5.3 |
  | Chromium, 16 tracks, 5 windows | 2 of 1,408 | 8 of 1,412 | 44 → 45 |
  | WebKit, 16 tracks, 3 windows | 217 of 664 | 221 of 606 | 0.9 → 0.9 |
  | Chromium 4x slower, 16 tracks, 3 windows | 503 of 884 | 539 of 765 | 5.4 → 3.4 |

  - Other projects kept the load at 15 to 35 on 12 cores. The last two rows were overloaded on both builds and show little.
  - The Chromium 16-track row is worse here: all 8 late notes fell in one window, by up to 25 ms.
  - A steadier check, with playback stopped, is the time from a click to the second frame after it. Median, `main` → here. Chromium (114 clicks per button): mute 45.9 → 35.1 ms, solo 33.4 → 33.4, velocity 52.2 → 51.7. WebKit (6 clicks): mute 1,336 → 1,310, solo 1,641 → 1,219, velocity 661 → 403.
- **Trial merge with #77: pass.** Merged locally with `origin/orch/0037-challenge-bar`, not pushed.
  - During a Practice Follow count-in, solo and velocity are at half strength and mute at full strength, and mute still works. A locked button that is on still sits in its slot. See `locked-muted-pressed-with-0037-*`.
  - Typecheck, the app build, `verify:lib` and the 17 tests in the three related files pass. I didn't run the full suite on the merge.
  - **To merge:** `git merge -Xignore-all-space` leaves one conflict, in `CHANGELOG.md`. Keep both sides. Without that flag `TrackControls.tsx` conflicts too, because #77 indents the solo and velocity buttons.
- **`verify:lib`: pass. This costs 0 bytes of the static entry:** 30,694, the same as `main`, and 30,706 with #77. `style.css` doesn't change (fix round 1).
- **Preview: done.** `build/` holds this branch and 5517 serves it.
- **Repo checks: pass.** Typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib`, `verify:lib`, and 476 of 476 tests.
- **Not run:** a real phone, Safari, Firefox, a screen reader. The full `check:embed` is left to CI.

The scripts are in `~/.cache/0039/`: `act.mjs`, `contrast.mjs`, `late.mjs`, `cost.mjs`, `shots.mjs`. The `main` and `new` builds are there too. All but `late.mjs` and `cost.mjs` expect `new` on port 5590 and `main` on 5591.

### Decisions made

- **Velocity follows your proposal.** 3 and 7 sit at the same depth, so the light and the number tell them apart. 3 is the default, so a new groove shows a column of softly lit, pushed-in buttons.
- **On is 1 px short of fully in.** Pressing a lit button then still moves it, so both directions answer the finger.
- **The cap follows pointer events as well as `:active`.** In headless Chromium a held touch never set `:active`, not even on a plain button. I couldn't check a real phone, so the buttons don't depend on it. It also makes the cap come up when you drag off.
- **Reduced motion drops the cap's travel, not the depth.** The cap and letter stay put and the wall under them sinks.
- **The three buttons sit 2 px further left on wide screens.** The track column clipped the velocity button's focus ring.
- **They differ from a step pad** by size, a paler cap, rounder corners and a letter that is always there.

### Follow-ups

- The step pads rely on `:active` alone, so on a phone they may not go down at once. Worth a look on a real one.
- Space can't press any button in the app, because it always plays. Keyboard users need Enter.
- Mute and solo are named "M" and "S", with the full word only in the tooltip.
- The transport, page and header buttons still have LEDs. I'd leave them until the owner has seen these.

### For GBrain

- Playwright's Chromium doesn't set `:active` for touches. Test a pressed look with pointer events or on a real phone.
