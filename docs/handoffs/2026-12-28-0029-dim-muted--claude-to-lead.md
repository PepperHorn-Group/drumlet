# Handoff: 0029 — Muted tracks look muted in every grid (claude → lead)

- **Date:** 2026-12-29
- **Type:** return
- **Ledger:** 0029 · **Brief:** [lead to claude](2026-12-28-0029-dim-muted--lead-to-claude.md)
- **Branch:** orch/0029-dim-muted · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-b7c5a7be-0b8157635fd6b375`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/79
- **Base commit:** 3261980
- **Status:** open

## Return

**Outcome: done.** A muted track is dimmed by one rule in Paged, Endless, the player's grid and the full view.

### Fix round 1: review of c938cc1

Both findings are fixed in `hardware.css`. `DESIGN.md` has one more sentence.

**1. Late notes in WebKit.** Two separate things, reproduced in WebKit 2359:

- **Most of the late notes came from the review's script.** It rewrites the `:has()` rules during playback, and `main` has none to rewrite. Changing a rule makes WebKit restyle all 3,072 pads. In a copy of that script, one or two runs each:

  | | No rewrites | Rewrites |
  |---|---|---|
  | `main` | 0 of 608 late | 131 of 304 late (two unrelated rules rewritten) |
  | c938cc1 | 0 of 605 late | 122 of 304 late |

- **c938cc1 was still slower to draw**, by 16% per scrolled frame. The cause was `opacity` on the Endless names, which sit in sticky labels. Without it, the same stylesheet was 2% slower than `main`. The names now fade by colour at the same strength. Mixing the muted colours into each pad, with no extra layer, was no faster, so the veil stays.

Timing against `main` (3261980), 16 tracks × 12 pages × 16 steps at 140 BPM. Playback alternates 2.5-second windows of the two builds. "Fixed steps" moves the playhead by hand and compares the best time for each step, which is steadier.

| | Playback frame rate | Worst window, fps | Late notes, `main` | Late notes, here | Fixed steps, time per frame |
|---|---|---|---|---|---|
| WebKit, Endless, half muted | -8% (-16 to +2) | 2.8 → 2.0 | 9 of 1,548 | 13 of 1,545 | +5% |
| WebKit, Endless, none | -5% (-11 to +4) | 3.1 → 3.0 | 15 of 2,008 | 5 of 2,077 | -1% |
| WebKit, full view, half | +7% (-15 to +34) | 4.8 → 3.3 | 3 of 1,097 | 14 of 1,090 | -2% |
| WebKit, full view, none | +3% (-8 to +17) | 5.9 → 6.0 | 94 of 3,533 | 21 of 3,519 | +1% |
| Chromium 4x slower, Endless, half | -13% (-32 to +9) | 6.5 → 3.9 | 106 of 206 | 96 of 204 | +2% |
| Chromium 4x slower, Endless, none | -19% (3 pairs) | 4.0 → 3.2 | 218 of 309 | 241 of 331 | +2% |
| Chromium 4x slower, full view, half | -11% (-27 to +7) | 5.2 → 4.8 | 193 of 373 | 196 of 339 | -10% |
| Chromium 4x slower, full view, none | -14% (-44 to +16) | 5.3 → 6.1 | 324 of 920 | 386 of 941 | +4% |

- **The review's scenario without the rewrites:** 0 of 1,207 notes late here and 0 of 1,198 on `main`, four runs each. Frames: 312 here, 344 on `main`, so 9% fewer.
- **Worst run:** WebKit, Endless, half muted: 13 late notes in one 2.5-second window, by up to 131 ms, at 2.0 fps. `main`'s worst in the same case was 64 ms.
- **"No late notes" isn't met in the playback runs, for `main` either.** Other projects' tests kept this machine about half busy throughout. Ranges are 95% intervals.
- **Chromium's playback numbers are weak:** 3 to 8 pairs, on a machine up to 95% busy. The fixed steps are the better guide there. `main` against itself varied by up to 11%.
- **Endless with half muted is inside the 10% limit with little to spare.**

The scripts and both builds are in `~/.cache/0029r1/` (`pair.mjs`, `fixed.mjs`, `rev2.mjs`) for the next review.

**2. Split letter in a registered theme.** The letter on a muted split pad now sits on a small chip in the card's colour, in the theme's text colour. Built-in themes don't need it and don't get it. Lowest contrast over 8 track colours, including white, black and mid-grey, in Paged, Endless and the full view:

| Theme | Split letters, before → after | Other letters |
|---|---|---|
| The reviewer's charcoal | 2.52 → 7.46 | 3.66 |
| Charcoal, no relative colours | not measured → 7.81 | 5.39 |
| Two more registered themes | 4.10 → 13.38 | 4.10 |
| Built-in light | 4.42, unchanged | 4.42 |
| Built-in dark | **2.75**, unchanged | **2.75** |

Built-in dark is under 3:1 only for a pure white track. The app's palette has no white, but an embedded groove could use it. I left it alone.

**Look:** in the built-in themes, the full view and Paged are identical to c938cc1. In Endless only the names differ, by at most 7 of 255 levels. New pictures: `charcoal-split-letter-{paged,endless,full}-1280-before-after.png`, before on top.

### Size and the merge with #77

The lead asked for 30 bytes or less, a trial merge with #77, and a clear difference between muted and locked.

- **Static entry:** 30,694 of 30,716 bytes, 23 more than `main` (it was 37). Endless now fades a name with `:has()` in CSS. A browser without `:has()` still dims the pads but not the Endless name.
- **Merged locally** with `orch/0037-challenge-bar` at 9d97684 and `main` at 919f835, not pushed: **30,706 bytes**, 10 to spare. `verify:lib`, typecheck, the app build and 528 of 528 tests pass.
- **One conflict:** `CHANGELOG.md`, under "Fixed". Keep both sets of entries. `TrackRow.tsx`, `EndlessGrid.tsx` and `DESIGN.md` merge by themselves.
- **Muted and locked look different.** #77 dims locked buttons to 50% and leaves names, pads, mute and volume alone. A muted track dims its name and pads and leaves its controls alone. I stopped fading the volume row on a muted track, because it looked locked. Checked in the merged build during a Practice Follow count-in: `muted-and-locked-with-0037-{light,dark}-1280.png`.
- **Nothing else looks different from 4f9be1e.** 12 pictures of Paged, Endless and the player's grid: Paged at 1280 differs in the volume row. Two of Endless differ only in the corner where "Loading sounds" shows. The rest are identical.

### What changed

- `hardware.css`: the class `track-muted` lays a 60% veil in the panel's colour over the pads and fades the name to 55%. Letters are drawn above the veil at 85% of the text colour. In registered themes, a split pad's hand letter sits on a chip in the card's colour.
- `EndlessGrid.tsx`: each page takes its own mute. The name fades once every page is muted. A muted pad reads "Snare (muted), bar 1 beat 1, …".
- `StackedGrid.tsx`: each pad takes the mute of its own page (S71). When a row's pages differ, the screen reader text says "muted" after each hit on a muted page.
- `app-full-view.check.mjs`: with the lead's permission, the muted check looks for the class on the pads, not 40% opacity. `--behaviour` passes 17 of 17.
- S79: pad letters have an opacity of 1, and `cellHover` works without relative colours.
- S78: the notes on `cell` and `cellHover` match the CSS.
- S74: the double-tap step waits one task between the two clicks. Before, React hadn't handled the first click when the second came, so the 300 ms rule was never reached.
- `●`: it was 1.4 to 1.9 px low in the full view on pads of 28 px and up. It is now at most 0.9 px low, muted or not. Smaller pads have no `●`.

### Proof of done

Browser checks ran in headless Chromium on production builds. "Before" is 3261980. Muting while playing, the main contrast table, the `●` and the double tap were measured at 4f9be1e, before the size changes and the fix round.

- **Pictures: pass.** 31 files in `~/.local/state/drumlet-0031-pads/shots-muted/`: before and after for each grid, light and dark, at 390 and 1280. `all-grids-after-{light,dark}-1280.png` puts the grids together. `mixed*` shows a groove whose pages differ.
- **Muting while playing: pass in Paged.** Six toggles at 140 bpm, at 1280 and 390: the look changes by the next frame, no row or pad moves, and 0 of 99 and 0 of 98 notes were late. A muted pad under the playhead has a full-strength edge, and a hit also glows.
  - Endless and the full view have no mute button, so I muted in Paged and switched to Endless while playing. In three runs each, alone on the machine, this branch had no late notes and `main` had 5, 9 and 0. One earlier run of this branch had 11 late, while 40 screenshots were being taken.
- **Different mutes per page: pass.** The new tests in `StackedGrid.test.tsx` fail on `main` in both directions (`expected [ false, false ] to deeply equal [ true, false ]`), with the class name swapped for the old `opacity-40`. They pass here.
- **No muted tracks, nothing changes: pass, apart from the `●`.** 72 pictures of the five views at both widths in light and dark, at rest, under the playhead, focused and hovered. 66 are identical. The 6 that differ are the full view at 1280, by 152 pixels each. With no `●` in the groove, those 12 full view pictures are identical.
- **Letters: pass, at least 3:1 everywhere on a muted track.** Lowest value over all 8 track colours and every level, against the worst pixel behind the letter:

  | Muted track | Lit | Lit, playhead | Unlit |
  |---|---|---|---|
  | Light | 6.77 | 11.66 | 9.68 |
  | Dark | 3.26 | 3.58 | 5.97 |
  | Light, no relative colours | 7.49 | 11.66 | 9.68 |
  | Dark, no relative colours | 3.49 | 3.90 | 7.06 |
  | Registered themes (7) | 4.01 | 4.02 | 4.01 |
  | Registered themes (4), no relative colours | 5.24 | 6.48 | 5.24 |

  Before, they were 1.9 to 3.3 (measured in 0031). The registered rows were measured at 1280 in Paged, Endless and the full view.

  See-through registered colours, track not muted, before → after:

  | Theme | Unlit | Lit | Unlit, no relative colours (after) |
  |---|---|---|---|
  | Light, `cell` 35% pale blue | 2.39 → 16.28 | 5.90 → 7.57 | 18.34 |
  | Dark, `cell` 40% navy | 3.51 → 12.45 | not compared → 3.95 | 17.90 |
  | Light, `cell` 20% black on white | 1.10 → **1.61** | 4.31 → 7.57 | 14.59 |

  The last row is still unreadable. The letter is solid, but CSS picks white because the colour is black, and can't see the white card through it. The note on `cell` says so.
- **`verify:lib`: pass.** The static entry is 30,694 of 30,716 bytes, so 22 are left. `style.css` went from 62,157 to about 65,200 bytes.
- **Preview: done.** `build-cool/` holds this branch and 5515 serves it. The previous build is in `build-before-0029/`.
- **Double tap (S74): pass.** Packed build, only the slow-frames check:

  | | 300 ms rule | Rule removed |
  |---|---|---|
  | New step | passes | fails: "a double tap closed the view at once", 3 of 3 cases |
  | Old step | not run | passes |

- **`cellHover` without relative colours: pass.** Hovering an unlit pad now takes the theme's hover colour. Before, it didn't change. The fallbacks were simulated by turning off those rules in the served CSS.
- **Repo checks: pass.** Typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib`, `verify:lib`, and 471 of 471 tests.
- **Not run:** the full `check:embed`, left to CI. A real phone, a real screen reader, Safari and Firefox. WebKit was run for timing only.

### Decisions made

- **A veil instead of opacity.** Opacity on the row fades the letters with the pads. The veil is one more background layer, so a pad at rest still has no shadow or filter.
- **Endless names fade by colour, not opacity.** Opacity in those sticky labels slows every scrolled frame in WebKit.
- **All of a muted track's controls keep their full strength**, volume included.
- **Paged has its own veil colour**, because its panel isn't the card's colour.
- **A muted split pad loses the light chip behind its hand letter in the built-in themes.** The veil makes its parts even enough to read across. In a registered theme the chip stays, in the card's colour.
- **The `●` moved for unmuted tracks as well**, or the dots in neighbouring rows would not line up.

### Follow-ups

- With #77 merged, 10 bytes are left in the player's static entry. The next change there needs room first.
- In Paged on a phone, a muted track has no words for it until its panel is open. The pads could say "(muted)" there too.

### For GBrain

- GBrain has a rule from 0022 that a look following the beat must not have a transition. The muted look has none.
- Two clicks in one script task reach React as two first clicks. A test for a double press must let a task pass between them.
