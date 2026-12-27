# Handoff: 0031-t1 — Akai-style pads (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0031 · **Brief:** [lead to claude](2026-12-28-0031-t1-akai-pads--lead-to-claude.md)
- **Branch:** orch/0031-t1-akai-pads · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-9f28a2c4-95e24ae4fb16c572`
- **PR:** the draft PR for this branch
- **Base commit:** 7625b21
- **Status:** open

## Return

**Outcome: partial.** Look B is the only step pad in the app, the player and the editor, with warmer unlit pads in light. One check misses: in the full view on wide pads (28 px and up, so 1280 px screens), the `●` sits 1.83 px below the middle of the top face. The limit is 1 px, and main has it at 1.33 px. The fix needs a `data-vel` attribute on the letter in `src/player/StackedGrid.tsx`, which #68 owns, so I stopped there.

**Commits:** 5c13397 to 36bd4a4, plus this handoff. 238 lines added and 143 removed outside `docs/`, tests included.

### For the owner

- Preview: `~/.local/state/drumlet-0031-pads/build/`, built from code at 36bd4a4 merged with #68 at 06df25b. It isn't served yet.
- Unlit pads in light: `#E3D9C5`. Beside the design round's grey: `build-unlit-grey-vs-warm-1280.png` and `build-unlit-grey-vs-warm-390.png`.

### What changed

- `hardware.css`: new pad rules and tokens. Today's pad shadows, borders, gradients and playhead keyframes are gone. The MPC tap pads got their own copy of the old rules.
- `Cell.tsx`: a bar start is the class `step-cell-bar-start`. `TrackRow.tsx`: a muted row has the class `track-row-muted`.
- `index.css`: removed the old playhead glow. `base.css`: removed the editor's white letter chip and added small letter offsets.
- `EndlessGrid.tsx` needed no change.

### Proof of done

Everything was tested on code at 36bd4a4 unless a line says otherwise. Browser checks ran on production builds in headless Chromium, plus WebKit where named. "Merge" is a local merge with #68 at 06df25b, now removed and never pushed. Screenshots are in `~/.local/state/drumlet-0031-pads/shots/`.

- **Views and themes: pass.** Compared with `fable-b-*` by eye.
  - `build-{app-paged,app-endless,app-full,player,player-full,editor}-{light,dark}-{1280,390}.png`
  - Registered themes: `build-{app-paged,app-full,player,player-full}-{clight,cdark}-{1280,390}.png`. The final shots set the same attributes and variables that `registerTheme()` sets. I called `registerTheme()` itself only on an earlier build.
- **States: pass.** `build-states-{light,dark,clight,cdark}-{1280,390}.png`, `build-states-webkit-{light,dark}-1280.png`, `build-pressed-{lit,unlit}.png`, `build-{drag,delete}-{light,dark}.png`. Muted rows in the full view, on the merge: `build-muted-full-{light,dark}-{390,1280}.png`. #68's `opacity-40` is enough there.
- **Letters within 1 px: fail for one case.**

  | View | `S`, `M`, `H` | `●` | `pp` to `ff` line box | Pairs |
  |---|---|---|---|---|
  | App, Endless, player, editor | at most 0.83 px | at most 0.83 px | 0 | at most 0.67 px |
  | Full view, wide pads | at most 0.5 px | **1.83 px low** | 0 | not measured separately |

  This is with JetBrains Mono. With the fallback font, letters in the player's message grid and the editor are at most 1.0 px off. One offset for all full-view letters can't fix `●` in both fonts, because the fallback font puts `S`, `M` and `H` 0.67 px high.
- **Contrast 4.5:1: pass, muted rows aside.** Measured from the pixels behind the ink on every palette colour and level. Lowest on a lit pad: 4.66 in dark (coral, `pp`), 7.57 in light, 5.35 in the registered dark theme and 7.57 in the registered light one. Hand letters on unlit pads: at least 4.88. A muted row is drawn at 40% opacity, so its letters are 1.9 to 3.3. The design round's ink measured 1.15 to 2.2 there.
- **Nothing drawn at rest: pass.** Computed styles of every resting pad and its children, in 20 combinations of view, groove and width: none has a `box-shadow`, `filter`, `text-shadow` or border. Main has 178 to 648 per combination.
- **WebKit 2359 speed: pass.** Full view at 390 × 844, 16 tracks and 1,040 pads playing at 120 bpm, 7 seconds a run. Each cell is frames a second, then the load.

  | Round | View | Runs in order |
  |---|---|---|
  | 1 | Player | main 0.2 (13), new 21.1 (15), new 29.0 (15), main 0.4 (15) |
  | 1 | App, merge | main 0.2 (14), new 35.4 (13), new 33.1 (11), main 0.2 (9) |
  | 2 | Player | new 22.6 (22), main 0.3 (21), main 0.2 (20), new 6.9 (24) |
  | 2 | App, merge | new 8.4 (31), main 0.2 (33), main 0.3 (23), new 9.1 (21) |

  Round 1 ran before the last two small CSS commits, round 2 on the final code. For the app, "main" is main merged with #68. My time limit cut off round 2's app series after two runs, so its last two were a separate start.
- **Reduced motion and layout: pass.** With reduced motion no animation runs and one label shows. No pad box moved or changed size against main in the same 20 combinations. Pressing drops the letter 3 px inside an unchanged box.
- **MPC tap pads: pass.** No pixel differs from main at rest, focus, hover or pressed, in light, dark and both registered themes.
- **Player size: pass.** `verify:lib` passes on both.

  | | Static entry (limit 30,716) | `style.css` | `style.css`, gzip |
  |---|---|---|---|
  | main → branch | 30,682 → 30,619 | 55,383 → 60,880 | 8,250 → 9,009 |
  | main + #68 → merge | 30,700 → 30,637 | 55,461 → 60,958 | 8,258 → 9,020 |

- **Repo checks: pass.** Typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib`, `verify:lib`, `smoke:pack`, and 441 of 441 tests.
- **Not run:** a real phone, Firefox, forced colours, and `check:embed`, which the brief leaves to CI.

### Decisions made

- **Editor chip dropped.** Letters pass 4.5:1 without it. A browser without relative colour syntax gets dark ink on every lit pad.
- **Bar start is a short printed line in the letter's ink**, not the design round's accent strip, which disappeared on sky-blue and lit pads.
- **Quiet pads in dark keep more of their colour** (`--pad-floor` 40%, against 20% in light). At 20%, white letters on coral and lavender fell to 3.96.
- **Press has no transition**, so nothing can slow a pad that follows the beat.
- **Split pads in the full view put a light chip behind the hand letter**, because the parts under it can differ in colour.
- `track-row-muted` is only a hook. No CSS uses it, since #68's opacity is enough.

### Follow-ups

- After #68 merges, add `data-vel` to the full-view letter in `StackedGrid.tsx` and lift the `●` in `hardware.css`. Then measure it in both fonts.
- #68 also appends a row to the `DESIGN.md` log. The second to merge gets a small conflict: keep both rows.
- The step numbers in `Grid.tsx` still use a dashed line at a bar start. I don't own that file.

### For GBrain

- I didn't read `projects/drumlet`.
- Playwright against a build that fetches the sample kit from jsDelivr needs the kit served locally: `drumlet-player@0.4.0` isn't published, so the request returns 404 and playback never starts.
