# Handoff: 0035 — Cool light theme (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0035 · **Brief:** [lead to claude](2026-12-28-0035-cool-light-theme--lead-to-claude.md)
- **Branch:** orch/0035-cool-light-theme · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-d56f6d37-4cdb9248df8cec8e`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/75
- **Base commit:** a47d188
- **Status:** open

## Return

**Outcome: done, with the full test run left to CI.** The light theme is white with a hint of light blue in the app, the player and the editor. The page is `#F9FCFE`, panels run from `#F5FAFD` to `#EAF3F9`, and unlit pads are `#DCE7EF`. Two tests ran past their time limits here at a machine load of 80 to 105. See "Repo checks".

![Before and after, Paged at 1280](2026-12-28-0035-cool-light-theme--claude-to-lead--paged-1280.png)

### For the owner

- **Preview:** `~/.local/state/drumlet-0031-pads/build-cool/`. It holds this branch at 11cc672 (the same colours as the head), #68 at 5ceb288 and 0034 (#74) at 6a3d132. The only merge conflict was the `DESIGN.md` log. The merge was local, was never pushed, and is removed.
- **Pictures:** `~/.local/state/drumlet-0031-pads/shots-cool/`, before on the left and after on the right.

### What changed

- `hardware.css`: the light block's neutrals, and one comment. The lip under a button now uses `--btn-border` instead of its own colour.
- `index.css`, `tailwind.css`, `builtin.ts`: `bg` and `inset` go from `#FAFBFC` to `#F9FCFE`. `builtin.ts` also has a new description.
- `DESIGN.md`: wording, hex values and a decision row. `CHANGELOG.md`: one entry.
- A scan of `src`, `packages`, `scripts`, `public` and `index.html` found no warm neutral outside `hardware.css`, apart from the dark theme's cream. No component changed, and there is nothing to list for the files #68 and 0034 own.

### Proof of done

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
  | `--btn-shadow` lip | `#D9D5C9` | `var(--btn-border)`, so `#C6D5E0` |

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

  No text on a panel or button got worse. The script flagged one line, the "Loading sounds..." message, because the message closed between two captures. The unlit pad's edge was 5.24:1 against the panel and is now 5.39. In every view where it met 3:1 it still does. Other control borders were below 3:1 before too. The sky focus ring was about 2:1 before and its colour is unchanged. The editor's ring is the text colour, also unchanged.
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
  - Registered light: its own colours are the same. Panel and button shadows, the lip under buttons, the pad edge and the off lights differ, by at most 39 of 255 on any pixel. A registered theme takes those from the light theme, as it did before. A fixed blue lip looked wrong on a warm theme, so the lip is now the theme's own border colour. See `registered-light-paged-1280-before-after.png`.
  - The button lip changed last. Paged, share and notation were compared again after it, and the other dark and registered pictures are from just before. Dark has its own button shadow, so the lip can't reach it.
  - Registered themes were set through the same attributes and variables as `registerTheme()`, not by calling it. The player has no registered themes of its own.
- **Screenshots: pass.** 21 before and after pairs, and I looked at each view. That is what led to the bluer panels: in my first version the pale chips (Share, Import, Steps) vanished into them.
- **`verify:lib`: pass.** The static entry is 30,619 bytes, the same as `main`. With #68 and 0034 it is 30,635 of 30,716, so 81 bytes are spare.
- **Preview: done.** See "For the owner".
- **Repo checks:** typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib` and `verify:lib` pass. `npm test`: 439 of 441 passed on the full run, before the last small colour changes. The other two ran out of time:
  - `DrumletPlayer.test.tsx`, "opens over a playing minimal player": passed when I ran the file again.
  - `DrumletEditor.test.tsx`, "every stock groove": has a 90 s limit and ran out all three times. It has not passed here. It checks edit data, not colours. CI has to confirm it.
- **Not run:** WebKit, Firefox, a real phone, the challenge mode tap pads (`--pad-off-solid` changed), and `check:embed`, which the brief leaves to CI.

### Decisions made

- **`bg` and `inset` moved too.** They were already cool, but beside the new panels `#FAFBFC` looked neutral.
- **Panels are a little bluer than the page and the chips on them.** White panels hid the chips.
- **Softly lit pads look a little cooler**, coral most of all, because the unlit rubber shows through them. The track colours themselves are the same.

### Follow-ups

- #68 also adds a row at the end of the `DESIGN.md` log. The second to merge gets a small conflict: keep both rows.

### For GBrain

- I searched GBrain at the end, not before starting. `projects/drumlet` came up, and I took nothing from it.
