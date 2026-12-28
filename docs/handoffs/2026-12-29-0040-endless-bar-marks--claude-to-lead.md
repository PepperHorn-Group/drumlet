# Handoff: 0040 — Endless: bar lines, and bar marks instead of the scroll bar (claude → lead)

- **Date:** 2026-12-29
- **Type:** return
- **Ledger:** 0040 · **Brief:** `docs/handoffs/2026-12-29-0040-endless-bar-marks--lead-to-claude.md`
- **Branch:** orch/0040-endless-bar-marks · **Base:** 2341364
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/81 (draft)
- **Outcome:** partial. Everything is built. Two proofs are incomplete: the frame rate criterion (the machine was too busy to settle 10%) and a real touch swipe in WebKit.

## What changed

- A 1 px line runs down all tracks at every bar start. Page joins are stronger. The tick on the pad is gone in Endless and stays in Paged.
- A row of slanted marks under the strip replaces the native scroll bar where the strip overflows. It is one slider with one tab stop. Files: `BarMarks.tsx`, `useBarMarks.ts`, `barMarkLayout.ts` in `src/components/`, and `src/styles/endless.css`.
- The marks load as their own chunk. If it fails to load, the native scroll bar stays.
- Fixed a bug that is also on `main`: after three or more scrolls while stopped, Play did not follow the playhead (`useAutoFollow.ts`).

## Evidence

`74b9053` is the last code commit. It differs from `ebd6220` only in the colours of the lines and page joins, plus `DESIGN.md`.

1. **Pictures: pass** (74b9053). 56 files in `~/.local/state/drumlet-0040-preview/shots/`: 2, 8 and 48 bars, 390 and 1280 px, light and dark, for before-stopped, after-stopped, after-playing-hidden and after-playing-touched. Eight more show dots (`style-dots`). "Before" was taken stopped only.
2. **Bar lines: pass** (`ebd6220`, Chromium). 4/4 with 1 and 2 bars to a page, 3/4 with 2 and 4, 12/8 with 1 and 2, at 390 and 1280 px with split pads. Lines are unbroken, straight and centred in the gap. 4/4 with one bar to a page has no inner lines, because every bar start is a page join. Line and join contrast on the card: 2.18 and 3.31 light, 2.69 and 4.0 dark.
3. **Scrolling: pass, except touch swipes in WebKit, which were not run** (`ebd6220`). 26 checks each of click, drag, keys, wheel, tap, focus, hide and show:

   | | App | Player |
   |---|---|---|
   | Chromium | 26 of 26 | 26 of 26 |
   | WebKit | 26 of 26 | 25 of 26 |

   The WebKit failure was "a user's scroll shows the marks", in a check that sets `scrollLeft` by script and can lose a race with the follow step. The same check passed in an earlier run, and a real wheel passed 5 of 5 in each engine. Chromium also passed real touch swipes on the pads and a touch drag on the marks. The WebKit player logged "Importing a module script failed" when the script left the page mid-load. I did not compare that with `main`.
4. **Following does not show the marks, a user's scroll does: pass** in both engines (`ebd6220`; wheel repeated on 74b9053).
5. **WebKit timing against `main`: no difference beyond `main`'s own noise, but 10% is not proven.** 3,072 pads, 140 BPM, alternated 3 s windows, `main` run twice as a control. Other jobs kept the machine 88 to 91% busy, so every build ran at about 1 to 2 frames per second and every build had late notes. The build timed predates `1e2c45d`, `ebd6220` and `74b9053`. Ranges are bootstrap intervals.

   | | CPU per frame vs `main` | Frame rate vs `main` | Late notes | Worst |
   |---|---|---|---|---|
   | Marks hidden, 7 rounds | -0.1% (-9 to +7) | +8.4% (-2 to +19) | 121 of 1,172 | 352 ms |
   | `main` again | -5.5% (-14 to +2) | +24.9% (-7 to +66) | 92 of 947 | 413 ms |
   | `main` | | | 160 of 1,137 | 327 ms |
   | Marks shown, 6 rounds | +6.1% (-10 to +20) | +15.9% (-27 to +81) | 101 of 873 | 370 ms |
   | `main` again | -1.5% (-14 to +11) | +14.5% (-15 to +52) | 72 of 992 | 425 ms |
   | `main` | | | 89 of 858 | 220 ms |

   With the marks shown, the late share is 11.6%, against 10.4% and 7.3% for `main`. Rerun on a quiet machine before merging. No CSS rules are rewritten while it plays: the marks change by inline opacity and attributes.
6. **`verify:lib`: pass** (74b9053). The player's entry is 30,696 of 30,716 bytes (`main` is 30,694). In a trial merge with #77 at `9d97684`, only `CHANGELOG.md` conflicted. The merged entry was 30,712 bytes when this branch alone was 30,702, so I expect about 10 bytes left. I have not rebuilt that merge since.
7. **Preview: pass** (74b9053). The build is in `~/.local/state/drumlet-0040-preview/build/`. Port 5518 returns 200 and serves it.

Other checks on 74b9053: typecheck and build pass, lint has 0 errors and 2 existing `AuthModal` warnings, `npm test` passes 504 of 504, and `app-full-view.check.mjs --behaviour` passes in Chromium.

The Play fix has a unit test that fails with `main`'s hook and passes with this one.

## Not tested

- A real phone, Safari, Firefox or a real screen reader.
- Touch swipes in WebKit (taps, mouse drag and wheel only).
- The groove editor by hand in a browser, registered custom themes, forced colours, browsers without `color-mix()`, and reduced motion in a browser.
- Playback timing in Chromium, and the full `check:embed` (left to CI).

## Decisions made

- Slashes, not dots. A row of dots reads as a picture carousel.
- The marks sit under the scrolling strip, not inside it.
- The first tap on hidden marks only shows them, so a tap while playing does not jump by accident.
- Marks hide 2.5 s after the last action.
- Groups can pass 8 bars on very long grooves. No mark spans two pages.

## Things the owner may notice

- The player's Paged view and the groove editor also draw `EndlessGrid`, so they get the lines and marks.
- The row is 28 px high, 44 px on touch screens. It appears once its chunk loads, so content below moves down once.
- Page joins are slightly lighter than before in dark.

## Out-of-scope issues found

None beyond the Play bug, which is in a file I own and is fixed here. The fix also applies to the full view's row grid.

## Follow-ups

- Repeat the WebKit timing on a quiet machine, with the merged build.
- Try the marks on a real iPhone.

## For GBrain (lead to promote)

- React 19.2: `useEffectEvent` inside a `memo()` component kept stale values here and broke 12 tests.
- On a busy shared machine, run the base build twice as a control. The two `main` runs differed by up to 25% in frame rate. CPU time per frame, counted only for the test's own processes, was steadier.
- A state setter called with the value it already holds can still queue an update that undoes a later one. Return early instead.
