# Handoff: 0039 — Track buttons that push down and light up (claude → lead)

- **Date:** 2026-12-29
- **Type:** return
- **Ledger:** 0039 · **Brief:** [lead to claude](2026-12-29-0039-latching-track-buttons--lead-to-claude.md)
- **Branch:** orch/0039-latching-track-buttons · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-d7334282-71539517c71bf22b`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/80
- **Base commit:** 2341364
- **Status:** open

## Return

**Outcome: done.** Mute, solo and velocity are rubber caps in a dark slot. A press pushes the cap all the way in. On, it stays in, 1 px short of the bottom, and lights all over. The LEDs are gone. All checks below are on d960f79, the code commit. Later commits only change this file.

### What changed

- `hardware.css`: a new class, `latch-btn`, with `latch-on` and `latch-soft`. `.hw-btn` and `.hw-led` are untouched.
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
- **Contrast: pass, at least 4.69:1 everywhere.** Lowest value at either width, against the worst pixel under or beside the letter's strokes. Held states measure the same as unheld.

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
- **`verify:lib`: pass. This costs 0 bytes of the static entry:** 30,694, the same as `main`, and 30,706 with #77. `style.css` grows from 66,138 to 69,996 bytes. With #77 merged it is 10,428 bytes gzipped, against 9,890 on `main`. The player doesn't use these rules, but it ships all of `hardware.css`.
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
