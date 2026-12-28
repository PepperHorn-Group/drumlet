# Handoff: 0035 — Cool light theme (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0035 · **Brief:** [lead to claude](2026-12-28-0035-cool-light-theme--lead-to-claude.md)
- **Branch:** orch/0035-cool-light-theme · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-d56f6d37-4cdb9248df8cec8e`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/75
- **Base commit:** a47d188
- **Status:** open

## Return

**Outcome: done.** The light theme is white with a hint of light blue in the app, the player and the editor. The page is `#F9FCFE`, panels run from `#F5FAFD` to `#EAF3F9`, and unlit pads are `#DCE7EF`.

![Before and after, Paged at 1280](2026-12-28-0035-cool-light-theme--claude-to-lead--paged-1280.png)

### Fix round 1

The review is [here](https://github.com/PepperHorn-Group/drumlet/pull/75#pullrequestreview-6529017710), at 62fcf18. All three points were real and are fixed.

1. **Tap pad labels.** In light, the name, icon and key hint use the dark text colour, and the key hint's chip is 50% white, up from 20%. The pad's shape, colour and lighting are the same. The rules are in `hardware.css`. `MpcPads.tsx` didn't change.

   Lowest contrast over the 8 track colours at 1280 and 390, against the worst pixel behind each letter:

   | State | Name, `main` | Name, now | Key hint, `main` | Key hint, now | Icon, now |
   |---|---|---|---|---|---|
   | At rest | 1.18 | 8.49 | 1.35 | 10.51 | 9.63 |
   | Lit | 1.23 | 6.68 | 1.45 | 9.22 | 7.99 |
   | Pressed | 1.18 | 8.58 | 1.35 | 10.44 | 9.62 |
   | Lit and pressed | 1.23 | 6.84 | 1.45 | 9.28 | 7.93 |
   | Muted | 1.11 | 12.26 | 1.22 | 12.69 | 13.04 |
   | Muted and lit | 1.11 | 12.15 | 1.22 | 12.49 | 13.04 |

   The states were set on the real pads with the values the app uses. I also pressed a pad with a mouse and ran Rhythm Challenge from the Library at both widths. During a challenge the open dialog dims the pads, and at 390 the four names still have 5.11:1 or better against the middle tone of their pads. They had 1.30 to 1.82 on `main`.

   Registered light themes had the same fault. There the labels are black or white, whichever suits the pad: at least 8.23:1 in my warm test theme.
2. **Button lip.** The built-in lip is fixed at `#CFDDE7`. A registered light theme's lip is its card colour with 14% black. With the burgundy `#6A2339` border it is `#DBDAD5`, and `main` had `#D9D5C9`.
3. **`DESIGN.md`.** Dark Studio now says canvas `#0E1220` and text `#EDE6D3`. The next sentence said the track colours are the same in dark. They are softer, so I corrected that too.

**Dark still matches `main`.** 0 pixels differ in 21 pictures of every view, or in 12 of the tap pads (6 states at 2 widths). Both sides had #68 and #74 merged in.

**Checks:** typecheck, lint (the 2 existing warnings), build, `build:lib` and `verify:lib` pass. The static entry is still 30,619 bytes. `npm test` passed 438 of 441 at a load of 70 to 90, and the other three timed out. The two in `renderStaff.test.ts` pass when that file runs alone. "Every stock groove" in `DrumletEditor.test.tsx` still hits its 90 s limit here. CI passed the full suite on 62fcf18, that test included. Nothing since then changed code, only CSS and docs.

**New pictures** in `shots-cool/`: `tap-pads-light-{1280,390}-before-after.png`, the same with `-lit`, `-pressed` and `-muted`, `tap-pads-challenge-light-{1280,390}-before-after.png` and `registered-burgundy-border-1280-before-after.png`. "Before" is `main` with #68 and #74.

### For the owner

- **Preview:** `~/.local/state/drumlet-0031-pads/build-cool/`, swapped in after fix round 1. It holds this branch with all three fixes, #68 at 5c71e2a and #74 at 18760b2. The only merge conflicts were in the `DESIGN.md` log. The merge was local and never pushed. Asset files from the previous build are still there, so a page that was already open keeps working.
- **Pictures:** `~/.local/state/drumlet-0031-pads/shots-cool/`, before on the left and after on the right.

### What changed

- `hardware.css`: the light block's neutrals, and one comment. The lip under a button has its own token, `--btn-lip`. Tap pad labels are dark in light themes.
- `index.css`, `tailwind.css`, `builtin.ts`: `bg` and `inset` go from `#FAFBFC` to `#F9FCFE`. `builtin.ts` also has a new description.
- `DESIGN.md`: wording, hex values and a decision row. `CHANGELOG.md`: one entry.
- A scan of `src`, `packages`, `scripts`, `public` and `index.html` found no warm neutral outside `hardware.css`, apart from the dark theme's cream. No component changed, and there is nothing to list for the files #68 and 0034 own.

### Proof of done

Fix round 1 replaced the tap pad, button lip and dark results. The other measurements are from 11cc672 or just before it.

Screenshots come from production builds in headless Chromium. "Before" is a47d188 with #68, and "after" is this branch with #68, so the app's full view is covered. Pads "under the playhead" had the playhead class added by hand. Nothing was played.

- **No warm neutral: pass.** A script read every colour in the light block and the base tokens, leaving out accents and track colours. None has more red than blue. Shadow rows show the RGB part, and the opacities are unchanged.

  | Token | Before | After |
  |---|---|---|
  | `--room-bg` | `#F7F5EE`, `#EEECE4`, `#E4E1D7` | `#FDFEFF`, `#F5FAFD`, `#E8F2F8` |
  | `--face-bg` | `60, 50, 30`, `#F6F4EC`, `#ECE9DF` | `20, 56, 90`, `#F5FAFD`, `#EAF3F9` |
  | `--face-border` | `#D6D2C5` | `#D0DEE8` |
  | `--face-shadow` | `50, 45, 35` | `20, 48, 86` |
  | `--well-bg` | `#E4E1D6`, `#ECE9E0` | `#E0ECF4`, `#E8F2F8` |
  | `--well-border` | `40, 36, 28` | `16, 38, 66` |
  | `--well-shadow` | `50, 45, 35` | `20, 48, 86` |
  | `--btn-bg` | `#EFEDE4` | `#EDF5FA` |
  | `--btn-border` | `#D0CCBF` | `#C6D5E0` |
  | `--btn-shadow` | `50, 45, 35` | `20, 48, 86` |
  | `--btn-shadow-active` | `50, 45, 35` | `20, 48, 86` |
  | `--btn-led-off-bg` | `40, 36, 28` | `16, 38, 66` |
  | `--knob-bg` | `#F1EFE7`, `#E1DED3` | `#F1F8FC`, `#DCE8F0` |
  | `--knob-shadow` | `50, 45, 35` | `20, 48, 86` |
  | `--knob-track` | `40, 36, 28` | `16, 38, 66` |
  | `--knob-skirt-bg` | `#D0CDC2`, `#B4B1A4` | `#C5D4DF`, `#A3B6C4` |
  | `--knob-skirt-shadow` | `50, 45, 35` | `20, 48, 86` |
  | `--knob-pointer` | `#3B3A36` | `#2F3B49` |
  | `--pad-rubber` | `#E3D9C5` | `#DCE7EF` |
  | `--pad-wall` | `#AD9F84` | `#8AA2B3` |
  | `--pad-gap` | `56, 44, 24` | `12, 38, 58` |
  | `--pad-gap-lit` | `#2E2514` | `#162838` |
  | `--pad-off-solid` | `#F3F1EA` | `#F1F8FC` |
  | `--color-bg` | `#FAFBFC` | `#F9FCFE` |
  | `--color-inset` | `#FAFBFC` | `#F9FCFE` |
  | `--btn-lip` (was fixed inside `--btn-shadow`) | `#D9D5C9` | `#CFDDE7` |

  The order of lightness is kept: buttons, panels, wells, unlit pads, pad walls.
- **Page close to white: pass.** Sampled from the 1280 Paged screenshot: page `#F9FCFE`, top of the grid panel `#F8FBFC`, near its bottom `#E7F0F5`, the shadow between panels `#EEF5F9`. No large grey area in the pictures.
- **Contrast: pass.** Measured from the pixels behind the text, before and after, at 1280 (Paged, Endless, app full view, player, editor) and 390 (Paged, the "More controls" panel, app full view, player).

  | Pad letters, lowest | Before | After |
  |---|---|---|
  | Lit | 7.52 | 7.52 |
  | Lit, playhead | 9.32 | 9.32 |
  | Unlit | 9.34 | 10.37 |
  | Unlit, playhead | 15.13 | 15.64 |
  | Unlit, hover (Paged 1280) | 17.08 | 17.65 |

  No text on a panel or button got worse. The script flagged one line, the "Loading sounds..." message, because the message closed between two captures. The unlit pad's edge was 5.24:1 against the panel and is now 5.39. In every view where it met 3:1 it still does. Other control borders were below 3:1 before too. The sky focus ring was about 2:1 before and its colour is unchanged. The editor's ring is the text colour, except on its Play button, which has the sky one. Both are unchanged.
- **Unlit, softest sky and playhead can be told apart: pass.** `pad-states-before-after.png` shows them in one row at 1280 and in the 390 full view. Distance between the top colours at 1280 (CIE76):

  | Pair | Before | After |
  |---|---|---|
  | Unlit and softest sky | 26.0 | 19.1 |
  | Unlit and playhead | 20.0 | 9.4 |
  | Softest sky and playhead | 9.6 | 10.3 |

  Unlit and playhead are closer than before, because both are now blue. The playhead pad also has a sky edge and a dark blue wall.
- **Dark and registered themes: pass, with one explained difference.**
  - Dark: 0 pixels differ in 21 pictures (every view in the list at 1280 and 390, plus "More controls" at 390).
  - Registered dark: 0 pixels differ in 12 pictures of the app.
  - Registered light: its own colours are the same. Panel and button shadows, the pad edge and the off lights turn cool. A registered theme takes those from the light theme, as it did before. The button lip is now mixed from the theme's card, and tap pad labels are black or white. See `registered-light-paged-1280-before-after.png`.
  - Registered themes were set through the same attributes and variables as `registerTheme()`, not by calling it. The player has no registered themes of its own.
- **Screenshots: pass.** 21 before and after pairs, and I looked at each view. That is what led to the bluer panels: in my first version the pale chips (Share, Import, Steps) vanished into them.
- **`verify:lib`: pass.** The static entry is 30,619 bytes, the same as `main`. With #68 and 0034 it is 30,635 of 30,716, so 81 bytes are spare.
- **Preview: done.** See "For the owner".
- **Repo checks:** see fix round 1.
- **Not run:** WebKit, Firefox, a real phone, and `check:embed`, which the brief leaves to CI.

### Decisions made

- **`bg` and `inset` moved too.** They were already cool, but beside the new panels `#FAFBFC` looked neutral.
- **Panels are a little bluer than the page and the chips on them.** White panels hid the chips.
- **Softly lit pads look a little cooler**, coral most of all, because the unlit rubber shows through them. The track colours themselves are the same.

### Follow-ups

- On `main` too: the Plugins dialog stays open while a challenge runs, and its backdrop covers the tap pads. It says "Play the pads", but tapping one hits the backdrop, which closes the dialog. I read this from the code (`PluginModal.tsx:73`, `z-40` over the pads' `z-30`) and saw the pads dimmed. I did not try the tap.
- In dark, tap pad names are as weak as they were in light: down to 1.23:1 when lit. The brief keeps dark as it is.
- Tap pad names are 10 px and key hints 9 px. `DESIGN.md` sets a minimum of 12 px on desktop and 14 px on mobile.
- #68 also adds a row at the end of the `DESIGN.md` log. The second to merge gets a small conflict: keep both rows.

### For GBrain

- I searched GBrain at the end, not before starting. `projects/drumlet` came up, and I took nothing from it.
