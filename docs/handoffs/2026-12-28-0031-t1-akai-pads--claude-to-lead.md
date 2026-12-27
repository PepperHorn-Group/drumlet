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

**Commits:** 5c13397 to de98a35, plus this handoff. 320 lines added and 149 removed outside `docs/`, tests and the check script included.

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
4. **Registered themes.** The rubber now comes from `card` and `text`, which every theme must set. Themes with only the required colours measure at least 4.55:1, light and dark, in the app and the player. A dark theme with a cream `cell` measures the same. Using the real `registerTheme()` in the app, with `--color-cell` unset, the unlit letter is 9.43:1 in light and 7.79:1 in dark.

**What changed to look at in the built-in themes:** only the letter on an unlit pad, under the playhead or the mouse. In dark it goes from ivory to black under the playhead, and to white on hover. In light it goes from near-black to black in both. Pictures: `build-fix2-playhead-before-after.png` and `build-fix2-hover-before-after.png`. At rest, no pixel differs from 56c80ce in the app's Paged view, the player or the editor, in light and dark at 1280 and 390.

A registered theme's pads do change colour, because `cell` no longer sets them. No registered theme ships today.

### For the owner

- Preview: `~/.local/state/drumlet-0031-pads/build/`, built from code at de98a35 merged with #68 at 06df25b, and served on 5514. The folder also keeps the previous build's asset files, so a page that was already open can still load its parts.
- Unlit pads in light: `#E3D9C5`. Beside the design round's grey: `build-unlit-grey-vs-warm-1280.png` and `build-unlit-grey-vs-warm-390.png`.

### What changed

- `hardware.css`: new pad rules and tokens. Today's pad shadows, borders, gradients and playhead keyframes are gone. The MPC tap pads got their own copy of the old rules.
- `Cell.tsx`: a bar start is the class `step-cell-bar-start`. `TrackRow.tsx`: a muted row has the class `track-row-muted`.
- `index.css`: removed the old playhead glow. `base.css`: removed the editor's white letter chip and added small letter offsets.
- `scripts/editor-embed.check.mjs`: measures the editor's letters (fix round 2, with the lead's permission).
- `EndlessGrid.tsx` needed no change.

### Proof of done

Fix round 2 reran contrast, resting styles, layout, tap pads, speed, sizes and the repo checks at de98a35. The other lines were tested at 36bd4a4, and pads at rest look the same at both. Browser checks ran on production builds in headless Chromium, plus WebKit where named. "Merge" is a local merge with #68 at 06df25b, now removed and never pushed. Screenshots are in `~/.local/state/drumlet-0031-pads/shots/`.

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
  | Registered light | 7.57 | 9.54 | 10.95 | 13.18 |
  | Registered dark | 4.85 | 6.39 | 4.58 | 5.84 |
  | Light, required colours only | 7.57 | 9.54 | 10.95 | 13.18 |
  | Dark, required colours only (two themes) | 4.58 | 5.97 | 4.55 | 6.01 |

  Lit pads under the playhead are at least 9.25. The fallbacks were measured at 1280 by switching off the matching `@supports` blocks in the built CSS: `build-fallback-{no-relative,no-color-mix}-{light,dark}.png`. A muted row is drawn at 40% opacity, so its letters were 1.9 to 3.3 at 36bd4a4. That is deferred to 0029.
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

  Round 1 ran before the last two small CSS commits, round 2 at 36bd4a4 and round 3 at de98a35. For the app, "main" is main merged with #68. My time limit cut off round 2's app series after two runs, so its last two were a separate start.
- **Reduced motion and layout: pass.** With reduced motion no animation runs and one label shows. No pad box moved or changed size against main in the same 20 combinations. Pressing drops the letter 3 px inside an unchanged box.
- **MPC tap pads: pass.** No pixel differs from main at rest, focus, hover or pressed, in light, dark and both registered themes. Five runs agree with web fonts blocked. With them on, some runs differed in the label text, because the font had loaded in one page and not the other.
- **Player size: pass.** `verify:lib` passes on both.

  | | Static entry (limit 30,716) | `style.css` | `style.css`, gzip |
  |---|---|---|---|
  | main → branch | 30,682 → 30,619 | 55,383 → 59,633 | 8,250 → 9,016 |
  | main + #68 → merge | 30,700 → 30,637 | 55,461 → 59,711 | 8,258 → 9,025 |

- **Repo checks: pass.** Typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib`, `verify:lib`, `smoke:pack`, and 441 of 441 tests.
- **Not run:** a real phone, Firefox, forced colours, and `check:embed`, which the brief leaves to CI.

### Decisions made

- **Editor chip dropped.** Letters pass 4.5:1 without it. A browser without relative colour syntax gets black ink on every lit pad.
- **Bar start is a short printed line in the letter's ink**, not the design round's accent strip, which disappeared on sky-blue and lit pads.
- **Quiet pads in dark keep more of their colour** (`--pad-floor` 40%, against 20% in light). At 20%, white letters on coral and lavender fell to 3.96.
- **Press has no transition**, so nothing can slow a pad that follows the beat.
- **Split pads in the full view put a light chip behind the hand letter**, because the parts under it can differ in colour.
- **`cell` no longer colours step pads in a registered theme.** It is optional, and the built-in dark theme sets a cream one. It still colours the tap pads.
- `track-row-muted` is only a hook. No CSS uses it, since #68's opacity is enough.

### Follow-ups

- After #68 merges, add `data-vel` to the full-view letter in `StackedGrid.tsx` and lift the `●` in `hardware.css`. Then measure it in both fonts.
- #68 also appends a row to the `DESIGN.md` log. The second to merge gets a small conflict: keep both rows.
- `src/themes/types.ts` still describes `cell` and `cellHover` as the step pad's face. I don't own that file.
- The step numbers in `Grid.tsx` still use a dashed line at a bar start. I don't own that file.

### For GBrain

- I didn't read `projects/drumlet`.
- Playwright against a build that fetches the sample kit from jsDelivr needs the kit served locally: `drumlet-player@0.4.0` isn't published, so the request returns 404 and playback never starts.
