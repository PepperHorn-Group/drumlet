# Handoff: 0031-t1 — Akai-style pads (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0031 · **Brief:** [lead to claude](2026-12-28-0031-t1-akai-pads--lead-to-claude.md)
- **Branch:** orch/0031-t1-akai-pads · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-9f28a2c4-95e24ae4fb16c572`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/73
- **Base commit:** 7625b21
- **Status:** open

## Return

**Outcome: partial.** Look B is the only step pad in the app, the player and the editor, with warmer unlit pads in light. One check misses: in the full view on wide pads (28 px and up, so 1280 px screens), the `●` sits 1.83 px below the middle of the top face. The limit is 1 px, and main has it at 1.33 px. The fix needs a `data-vel` attribute on the letter in `src/player/StackedGrid.tsx`, which #68 owns, so I stopped there.

**Commits:** 5c13397 to 6069ba8, plus this handoff. 356 lines added and 150 removed outside `docs/`, tests and the check script included.

### Fix round 3

The review is [here](https://github.com/PepperHorn-Group/drumlet/pull/73#pullrequestreview-6524533438), at bb0b7ab. Both findings were real and are fixed at 6069ba8, in `hardware.css`. They only affect registered themes.

1. **`cell` and `cellHover` work again.** When a theme sets them, the unlit rubber and its hover are exactly those colours. When it doesn't, they are mixed from `card` and `text` as before. I checked this with the real `registerTheme()` in light and dark, including `cellHover` alone and going back to a theme without either.
2. **Every letter reaches 4.5:1.** The letter on an unlit pad is black or white, picked from the rubber's own lightness. The lowest measured is 4.57:1. The review's grey card with no `cell` was 3.11 at bb0b7ab in my test and is now 5.77. Three more things had to change to hold that:
   - The middle of an unlit pad is flat. On a mid-grey, no single ink reads on both the lighter and the darker part of the built-in pads' gradient.
   - With a dark `cell`, quiet lit pads take white letters, which fell to 3.53 near the bright rim. Those pads now lose the light on their rim and shoulder.
   - A flaring pad's glow lightened the pads beside it in the 390 px full view, down to 4.36. In registered themes that glow is now tighter and misses their letters.

Lowest contrast for each theme, over the app (Paged, Endless), the player (grid, full view) and the editor at 1280, and the app, player and full view at 390. "Playhead" includes the pads beside it.

| Theme (light and dark) | Unlit, rest | Unlit, hover | Unlit, playhead | Lit |
|---|---|---|---|---|
| Required colours only | 9.60 | 7.59 | 5.51 | 4.70 |
| Grey card `#737373`, white text | 5.77 | 6.66 | 6.19 | 6.28 |
| Light `cell` `#E5DCC4`, hover `#D8CFB7` | 15.23 | 13.50 | 10.98 | 7.57 |
| Mid `cell` `#767676`, hover `#757575` | 4.62 | 4.61 | 4.57 | 5.66 |
| Dark `cell` `#202020`, hover `#303030` | 16.10 | 13.20 | 8.48 | 4.57 |

The mid colours sit on either side of the point where the ink switches. Over every grey and 2 million random colours, the calculated lowest is 4.57:1.

**Older browsers.** Without relative colours, a registered theme's unlit pads are lightened (light) or darkened (dark) by about half and take black or white letters: at least 5.91:1 unlit and 4.71:1 lit. Without `color-mix()`: at least 5.91:1 and 7.57:1.

**The built-in themes are unchanged.** 56 pictures against a fresh build of bb0b7ab, with every pixel compared exactly: 0 differ. They cover the app (Paged, Endless), the player, its full view and the editor, in light and dark at 1280 and 390, at rest and under the playhead, plus a real mouse over a lit and an unlit pad at 1280 (full view pads don't react to the mouse). So the preview was not rebuilt.

**CI on bb0b7ab is green** (run 52190294423), including the full `check:embed`.

Picture: `build-registered-cell-colours.png`.

### Fix round 2

The review is [here](https://github.com/PepperHorn-Group/drumlet/pull/73#pullrequestreview-6524275530), at 56c80ce. All four findings were real and are fixed at de98a35.

1. **Editor check, red in CI.** `scripts/editor-embed.check.mjs` looked for the chip's padding. It now takes a picture of the pad with and without each of `L`, `M` and `H`, and needs 4.5:1 between the letter and the pad behind it. I ran only this check, on the packed build, in both of its setups (touch in dark, keyboard in light). The rest of `check:embed` is left to CI.

   | Letter | Result |
   |---|---|
   | As built | pass in both |
   | `L` not displayed | fails: 1.00:1 |
   | `L` at zero opacity | fails: 1.00:1 |
   | `L` in the pad's colour | fails: 1.03:1 |
   | Level letters at 30% opacity | fails: `M` 1.85:1 |

2. **Dark playhead on an unlit pad.** Now at least 4.75:1, from 3.28 in the review. The pad looks the same. Its letter turns black while the playhead is on it. Hover had the same fault (4.03) and now has a white letter, at 5.02.
3. **Older browsers.** Without relative colours, the ink is black and quiet pads hold more colour: at least 5.23:1. An unlit pad shows the playhead as an accent edge without the tint, and has no hover tint. Without `color-mix()`, pads are flat and solid: at least 7.57:1.
4. **Registered themes.** The rubber came from `card` and `text` only. Round 3 replaced this.

**What changed to look at in the built-in themes:** only the letter on an unlit pad, under the playhead or the mouse. In dark it goes from ivory to black under the playhead, and to white on hover. In light it goes from near-black to black in both. Pictures: `build-fix2-playhead-before-after.png` and `build-fix2-hover-before-after.png`. At rest, no pixel differs from 56c80ce in the app's Paged view, the player or the editor, in light and dark at 1280 and 390.

### For the owner

- Preview: `~/.local/state/drumlet-0031-pads/build/`, built from code at de98a35 (built-in themes identical to 6069ba8) merged with #68 at 06df25b, and served on 5514. The folder also keeps the previous build's asset files, so a page that was already open can still load its parts.
- Unlit pads in light: `#E3D9C5`. Beside the design round's grey: `build-unlit-grey-vs-warm-1280.png` and `build-unlit-grey-vs-warm-390.png`.

### What changed

- `hardware.css`: new pad rules and tokens. Today's pad shadows, borders, gradients and playhead keyframes are gone. The MPC tap pads got their own copy of the old rules.
- `Cell.tsx`: a bar start is the class `step-cell-bar-start`. `TrackRow.tsx`: a muted row has the class `track-row-muted`.
- `index.css`: removed the old playhead glow. `base.css`: removed the editor's white letter chip and added small letter offsets.
- `scripts/editor-embed.check.mjs`: measures the editor's letters (fix round 2, with the lead's permission).
- `EndlessGrid.tsx` needed no change.

### Proof of done

Fix round 3 reran contrast, resting styles, layout, tap pads, speed, sizes and the repo checks at 6069ba8. The other lines were tested at 36bd4a4. Built-in pads at rest look the same at both. Browser checks ran on production builds in headless Chromium, plus WebKit where named. "Merge" is a local merge with #68 at 06df25b, now removed and never pushed. Screenshots are in `~/.local/state/drumlet-0031-pads/shots/`.

- **Views and themes: pass.** Compared with `fable-b-*` by eye.
  - `build-{app-paged,app-endless,app-full,player,player-full,editor}-{light,dark}-{1280,390}.png`
  - Registered themes: `build-{app-paged,app-full,player,player-full}-{clight,cdark}-{1280,390}.png`. These set the same attributes and variables that `registerTheme()` sets. `build-required-{light,dark}-app.png` use `registerTheme()` itself, with only the required colours.
- **States: pass.** `build-states-{light,dark,clight,cdark}-{1280,390}.png`, `build-states-webkit-{light,dark}-1280.png`, `build-pressed-{lit,unlit}.png`, `build-{drag,delete}-{light,dark}.png`. Muted rows in the full view, on the merge: `build-muted-full-{light,dark}-{390,1280}.png`. #68's `opacity-40` is enough there.
- **Letters within 1 px: fail for one case.**

  | View | `S`, `M`, `H` | `●` | `pp` to `ff` line box | Pairs |
  |---|---|---|---|---|
  | App, Endless, player, editor | at most 0.83 px | at most 0.83 px | 0 | at most 0.67 px |
  | Full view, wide pads | at most 0.5 px | **1.83 px low** | 0 | not measured separately |

  This is with JetBrains Mono. With the fallback font, letters in the player's message grid and the editor are at most 1.0 px off. One offset for all full-view letters can't fix `●` in both fonts, because the fallback font puts `S`, `M` and `H` 0.67 px high.
- **Contrast 4.5:1: pass, muted rows aside.** Measured from the pixels behind each letter, on every palette colour and level, in the app (Paged, Endless), the player (grid, full view) and the editor at 1280, and in the player at 390. Lowest figure for each:

  | Theme | Lit | Unlit | Unlit, playhead | Unlit, hover |
  |---|---|---|---|---|
  | Light | 7.57 | 12.31 | 15.31 | 17.12 |
  | Dark | 4.66 | 6.26 | 4.75 | 5.02 |

  Registered themes are in the fix round 3 table. Lit pads under the playhead are at least 9.25. The fallbacks were measured at 1280 by switching off the matching `@supports` blocks in the built CSS: `build-fallback-{no-relative,no-color-mix}-{light,dark}.png`. A muted row is drawn at 40% opacity, so its letters were 1.9 to 3.3 at 36bd4a4. That is deferred to 0029.
- **Nothing drawn at rest: pass.** Computed styles of every resting pad and its children, in 20 combinations of view, groove and width: none has a `box-shadow`, `filter`, `text-shadow` or border. Main has 178 to 648 per combination.
- **WebKit 2359 speed: pass.** Full view at 390 × 844, 16 tracks and 1,040 pads playing at 120 bpm, 7 seconds a run. Each cell is frames a second, then the load.

  | Round | View | Runs in order |
  |---|---|---|
  | 1 | Player | main 0.2 (13), new 21.1 (15), new 29.0 (15), main 0.4 (15) |
  | 1 | App, merge | main 0.2 (14), new 35.4 (13), new 33.1 (11), main 0.2 (9) |
  | 2 | Player | new 22.6 (22), main 0.3 (21), main 0.2 (20), new 6.9 (24) |
  | 2 | App, merge | new 8.4 (31), main 0.2 (33), main 0.3 (23), new 9.1 (21) |
  | 3 | Player | new 10.2 (31), main 0.2 (28), main 0.4 (26), new 7.5 (24) |
  | 3 | App, merge | main 0.2 (27), new 8.8 (27), new 9.3 (25), main 0.3 (26) |

  | 4 | Player | new 25.3 (21), main 0.2 (21), main 0.3 (22), new 24.0 (20) |
  | 4 | App, merge | main 0.1 (19), new 12.5 (28), new 11.3 (26), main 0.2 (22) |

  Round 1 ran before the last two small CSS commits, round 2 at 36bd4a4, round 3 at de98a35 and round 4 at ef1a539, one registered-theme rule before the head. A registered theme in the player at 6069ba8 ran at 14.2 (22) and 24.7 (23), in 4-second runs. A first version that kept the glow off with `z-index` ran at 2.4 to 11.2 there, so I dropped it. For the app, "main" is main merged with #68. My time limit cut off round 2's app series after two runs, so its last two were a separate start.
- **Reduced motion and layout: pass.** With reduced motion no animation runs and one label shows. No pad box moved or changed size against main in the same 20 combinations. Pressing drops the letter 3 px inside an unchanged box.
- **MPC tap pads: pass.** No pixel differs from main at rest, focus, hover or pressed, in light, dark and both registered themes. Five runs agree with web fonts blocked. With them on, some runs differed in the label text, because the font had loaded in one page and not the other.
- **Player size: pass.** `verify:lib` passes on both.

  | | Static entry (limit 30,716) | `style.css` | `style.css`, gzip |
  |---|---|---|---|
  | main → branch | 30,682 → 30,619 | 55,383 → 60,963 | 8,250 → 9,246 |
  | main + #68 → merge | 30,700 → 30,637 | 55,461 → 61,041 | 8,258 → 9,256 |

- **Repo checks: pass.** Typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib`, `verify:lib`, `smoke:pack`, and 441 of 441 tests.
- **Not run:** a real phone, Firefox, forced colours, and the full `check:embed` at this head, which the brief leaves to CI. Its editor part passes here, and still fails when `L` is not painted.

### Decisions made

- **Editor chip dropped.** Letters pass 4.5:1 without it. A browser without relative colour syntax gets black ink on every lit pad.
- **Bar start is a short printed line in the letter's ink**, not the design round's accent strip, which disappeared on sky-blue and lit pads.
- **Quiet pads in dark keep more of their colour** (`--pad-floor` 40%, against 20% in light). At 20%, white letters on coral and lavender fell to 3.96.
- **Press has no transition**, so nothing can slow a pad that follows the beat.
- **Split pads in the full view put a light chip behind the hand letter**, because the parts under it can differ in colour.
- **An unlit pad in a registered theme has a flat middle**, without the built-in pads' slightly lighter centre. On a mid-grey, no single ink reads on both the lighter and the darker part of it.
- **In a browser without relative colours, a registered theme's unlit pads are lightened (light) or darkened (dark) by about half**, with black or white letters. CSS can't tell how light the theme's colour is there, so moving the pad away from the letter is what keeps 4.5:1.
- `track-row-muted` is only a hook. No CSS uses it, since #68's opacity is enough.

### Follow-ups

- After #68 merges, add `data-vel` to the full-view letter in `StackedGrid.tsx` and lift the `●` in `hardware.css`. Then measure it in both fonts.
- #68 also appends a row to the `DESIGN.md` log. The second to merge gets a small conflict: keep both rows.
- `src/themes/types.ts` says `cell` defaults to white and `cellHover` to `surface1`. Without them the pads use a mix of `card` and `text`. I don't own that file.
- The step numbers in `Grid.tsx` still use a dashed line at a bar start. I don't own that file.

### For GBrain

- I didn't read `projects/drumlet`.
- Playwright against a build that fetches the sample kit from jsDelivr needs the kit served locally: `drumlet-player@0.4.0` isn't published, so the request returns 404 and playback never starts.
