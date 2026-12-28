# Handoff: 0034 — Square pads in the full view (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0034 · **Brief:** [lead to claude](2026-12-28-0034-square-full-view-pads--lead-to-claude.md)
- **Branch:** orch/0034-square-full-view-pads · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-739eeea8-19e3721899d1d5c8`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/74
- **Base commit:** d61b331, with main merged in at 4e3bc86 (after #73)
- **Status:** open

## Return

**Outcome: done.** Full-view pads are square at every size. With 16 tracks WebKit is about as fast as `main`. With four tracks, where the new shape draws more pads, it was slower in most runs (figures below).

The first round was tested at 6a3d132. Fix round 1 comes first below. Where the two differ, fix round 1 is current.

### Fix round 1

The review is [here](https://github.com/PepperHorn-Group/drumlet/pull/74#pullrequestreview-6529118000), at 18760b2. Both findings were real. The fixes are at 3e3bc37.

1. **Long grooves no longer throw.** The widest row is found with a reduction, in one helper that both places use. The new test lays out 300,000 steps in 150,000 rows. It failed first with `RangeError: Maximum call stack size exceeded`. I tested the layout only, not a full view with that many rows on screen.
2. **A hand letter leaves the split visible.** On split pads under 28 px, the letter and its chip start 30% of the way down and reach over the pad's wall. All parts of the split show above them: strips of about 2.6, 3.2 and 4.5 px on 12, 14 and 18 px pads, below the pad's 1 px edge. The letter keeps its size. The change is in `StackedGrid.tsx`, and `hardware.css` is untouched.
   - Picture: `~/.local/state/drumlet-0031-pads/shots/0034-r1-split-letters.png`. It shows four-way and two-way splits with and without a letter, before and after, at 12.0, 13.9 and 18.3 px in light and dark. The page used a fallback font, not JetBrains Mono.
3. **S80: long bars split evenly.** 24 steps at 390 px are now 12 and 12, with 24.7 px pads instead of 12.1. The number of rows is still the fewest that keeps pads at 12 px or more, except where one beat alone is wider than that. A throwaway test compared 5,376 combinations of width, beat and bar length with the old layout: the same number of rows every time, never more than one beat apart. The change is about 10 lines in `rowLayout.ts`.

**Checked again on this code**

- 208 size and groove combinations in Chromium: square in all of them, no sideways scrolling, and two whole rows for up to eight tracks.
- 129 taps, 129 playhead positions and 332 focused beats in Chromium: all right. 8 taps needed another try under load.
- The packed `checkFullViewRows` passes. With #68 merged at 5c71e2a, its check of the groove, tempo and loop passes in all three app views.
- `verify:lib` passes: 30,618 bytes on the branch and 30,637 merged with #68, 79 under the limit.
- Typecheck, lint (the 2 existing warnings) and both builds pass. 455 of 456 tests pass here. The other, the editor's stock-groove test, ran for 101 seconds under load, as it did in the review. CI has the last word on it.
- `StackedGrid.test.tsx` against `main`'s code: 12 of 12 fail. Here 12 of 12 pass.
- Not run again: WebKit, because 4/4 rows are unchanged. Not measured: speed with long 12/8 bars, whose pads are now bigger.
- The previews are untouched, so the one on 5514 doesn't have these fixes from me.

## First round

### What changed

- One pad size for the whole groove: the largest that fits the width of its widest row, up to 44 px. A 4/4 bar of sixteenths gets 18.3 px at 390 px wide, 33.6 px at 1280 (two bars) and 44 px at 1920.
- Pads shrink on a short screen to keep the next row in sight, but not below 16 px unless the width forces it. Bars per row are chosen as before.
- Names and pads sit in the middle as one block. Headings, beat targets and the playhead use the same left edge.
- Letters are 14 px, or three quarters of the pad on pads under about 19 px. At 14 px their tops were cut off on 14 px pads.
- `player-embed.check.mjs`: two cases used grooves that no longer fill the screen. One now has a 500 px high screen instead of 700, the other eight tracks instead of four. No assertion changed.
- Lines in `DESIGN.md` and `CHANGELOG.md`.

### Proof of done

Browser checks ran on production builds in headless Chromium 1248, and WebKit 2359 where named. #73 reached `main` during the work, so "main" includes it and only #68 needed a local merge. I merged #68 at 5ceb288, its head at the time. It has moved since.

- **Square: pass.** The largest difference between a pad's width and height is 0 px. That covers 208 cases: the eight sizes in the brief, each with 26 grooves. The grooves are 1, 4, 8 and 16 tracks in 4/4 with 16 steps (1, 2 and 8 bars), 12/8 in eighths and sixteenths, and 32-step bars (too long for one row on a phone), plus one each in quarters and eighths. All pads in a view are the same size.
- **No sideways scrolling, 0023's AC1 and AC2: pass.** No case scrolls sideways. At 375 px a 4/4 bar in sixteenths fills one row, and 7.9 rows of four tracks fit. Every groove of up to eight tracks with more than one row has at least two whole rows on screen, 375 px high screens included.
- **Tapping: pass.** 128 taps in Chromium at the eight sizes, on three grooves, each reached the tapped step. So did 48 in WebKit on one groove. 11 taps needed a second or third try, because the page stalled past the first step under load. Three sizes of the third groove timed out in the first run and passed when rerun.
- **Focus and playhead: pass.** 332 focused beats in Chromium and 96 in WebKit cover the pads they name and no others. The playhead is within 0.6 px of the pads under it.
- **Following and resuming: pass in CI**, in the full `check:embed`. Locally the rows and height checks passed. The accessibility, following and return-to-notation checks timed out here at a load of 80 to 105, so CI is the evidence for those.
- **WebKit speed: about the same with 16 tracks, slower in most runs with four.** 390 × 844, playing at 120 bpm, 6 seconds a run, in the order run. Each cell is frames a second (load). The machine was busy throughout, so compare runs with each other and not with 0031's figures.

  | Groove | Pads drawn, main / branch | Runs in order |
  |---|---|---|
  | 16 tracks, 8 bars | 2,048 / 2,048 | main 1.6 (86), branch 1.1 (83), branch 2.0 (87), main 1.9 (90), main 2.9 (85), branch 3.1 (83) |
  | 16 tracks, 16 bars | up to 2,304 / 2,304 | main 1.5 (76), branch 1.7 (75), branch 1.6 (81), main 1.7 (79), branch 1.5 (79), main 2.8 (81), main 2.2 (77) |
  | 4 tracks, 32 bars | 768 / 1,280 | main 10.6 (76), branch 6.7 (75), branch 6.9 (70), main 7.7 (68), branch 6.8 (73), main 12.3 (76), main 8.3 (81), branch 11.8 (84) |

  With 16 tracks the shape hardly changes the pad count, because today's pads are already about 21 px high there. With four tracks the averages are 9.7 on main and 8.1 on the branch. The second series stopped before its eighth run, when the browser closed. I didn't measure the app's full view (merge with #68) in WebKit.
- **Notes on opening at 200 BPM with 1,024 pads: pass in CI** (run 52269713153). I didn't run it here because the check needs an idle machine.
- **`verify:lib`: pass on both.** The static entry is 30,620 bytes on the branch and 30,635 merged with #68, against a limit of 30,716.
- **Must-not-break: pass.** `src/player/StackedGrid.test.tsx` on `main` at 4e3bc86: 11 of 11 fail, with `expected 2 to be 1` for the number of pad sizes. On the branch: 11 of 11 pass.
- **Preview: done.** The merge with #68 is in `~/.local/state/drumlet-0031-pads/build/`, served on 5514. The old copy is in `build-before-0034/`. The new build was copied over the old one, so a page that was already open still finds its files. #68's own behaviour check passes on the merge (all 17 lines). The merge worktree is gone and was never pushed.
- **Screenshots:** `~/.local/state/drumlet-0031-pads/shots/0034-{before,after}-{light,dark}-{390,1280}.png`.
- **Repo checks:** typecheck, lint (0 errors, the 2 existing warnings), build and `build:lib` pass. CI is green on 6a3d132, tests and the full `check:embed` included. Here, 451 of 453 tests passed. The other two, in `src/editor/`, took 16 and 151 seconds under load. They pass in CI.
- **Not tested:** a real phone or tablet, Firefox, and registered themes.

### Decisions made

- **A groove with a single row may use the whole height**, since there is no next row to leave room for. Eight tracks and one bar at 812 × 375 get 36 px pads instead of 16.
- **More than eight tracks still shrink towards 16 px** so that two rows show, as their height did before. 16 tracks at 1280 × 800 get 20 px pads.
- **Letters go below DESIGN.md's 14 px mobile minimum on small pads.** They are 13.7 px at 390 px wide and 10.4 px at 320. The brief asks for letters in proportion at the smallest size.

### Follow-ups

- **Break long bars evenly:** done in fix round 1 (S80).
- **Possible bug, not from this branch:** in the packed test page, changing the player's `groove` from one groove to another left the old one showing, on both `main` and this branch. Going through `null` first worked. I suspect `useEffectEvent` inside `forwardRef` in `DrumletPlayer.tsx` reads the previous groove with React 19.2.4. I didn't confirm the cause.
- **Letters over splits:** fixed in fix round 1.

### For GBrain

- I searched for this project and used nothing from it.
- `useEffectEvent` inside `forwardRef` may read old props in React 19.2.4. Worth a page if the bug above is confirmed.
