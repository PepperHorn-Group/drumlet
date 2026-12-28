# Handoff: 0038 — Readable tap pad names in the dark theme (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0038 · **Brief:** [lead to claude](2026-12-28-0038-dark-tap-pads--lead-to-claude.md)
- **Branch:** orch/0038-dark-tap-pads · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-a6d8fa17-473664283d99fc65`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/78
- **Base commit:** cd676e9, with `main` at 3a844c8 (#76) merged in
- **Status:** open

## Return

**Outcome: done.** Every tap pad's name, icon and key hint reads in dark themes. The names and icons are black or white to suit the pad, and the key hint is black on a half-white badge.

**Fix round 1** ([review](https://github.com/PepperHorn-Group/drumlet/pull/78#pullrequestreview-6530456945)): both findings were real. The shared light defaults now set `--pad-ease`, so the nearest theme decides: a light player in a dark page had 24 of 24 test pads shaded wrongly and now has 0, a dark player in a light page has 0 before and after, the app's own tap pads don't change by a pixel, and the `DESIGN.md` row says which part is about Dark Studio. Nothing in the player package renders tap pads. Typecheck, lint, build, `build:lib` and `verify:lib` (30,671 bytes) pass.

### What changed

- `hardware.css`: #75's four tap pad rules now apply to every theme. One new variable, `--pad-ease`, sets which pads lose shade at their ends in dark.
- `DESIGN.md`: one decision row. `CHANGELOG.md`: one entry.

### Where the lighting changed

Widening the rule alone also took shade off the ends of five more track colours at rest, which read without it. `--pad-ease` stops that. In the built-in dark theme, for the 8 track colours:

| Pads | Lighting |
|---|---|
| Muted, all 8 | The bright middle goes. White ink would be 2.0 to 2.2:1 on it. |
| Coral, at rest and pressed | Less shade at the ends, by up to 24 of 255. Black would be 4.46:1 with it at 390. |
| Lavender, at rest and pressed | The same, by up to 22 of 255. It would read without this, at 4.64:1. Pure red, when lit, is almost the same lightness and needs it, and the rule goes by lightness. |
| Everything else | Within 1 of 255, from rounding |

The glow and the pad colours are the same. Browsers without relative colours keep all the lighting.

### Proof of done

"Before" is a build of cd676e9. "After" is this branch before I merged #76. The app's CSS declarations are identical after the merge.

- **Contrast: pass in Chromium. In WebKit, five names are under 4.5:1 and are as high as black or white can reach.**

  The 8 dark track colours plus navy `#172435`, black, white, `#808080`, `#767676`, `#FF0000`, `#0000FF` and `#FFFF00`, with the long name "Low Floor Tom". Each at rest, lit, pressed and lit while pressed, and all four again muted, at 390 and 1280. The states were set on copies of the real pads with the values the app uses. Figures are the lowest over every colour, state and width, against the worst pixel behind the letters. For icons only the pixels the icon covers count.

  | Chromium | Name | Icon | Key hint |
  |---|---|---|---|
  | Built-in dark | 4.62 | 5.03 | 5.32 |
  | Registered dark, cell `#6B4A86` | 4.53 | 4.57 | 5.32 |
  | Registered dark, no cell colour | 4.62 | 5.76 | 5.32 |
  | Registered dark, cell `#767676` | 4.62 | 5.00 | 5.32 |
  | Registered dark, cell `#E5DCC4` | 4.62 | 6.65 | 5.32 |
  | No relative colours, all five | 5.25 | 8.33 | 5.32 |
  | No `color-mix()` either, first two | 5.19 | 13.16 | 5.08 |

  - For the 8 track colours alone in built-in dark: names 4.96, icons 6.64, key hints 8.14.
  - `main` fails: 7,108 of 7,680 letters are under 4.5:1 in the five dark themes, with and without relative colours. The lowest are 1.00 for names and icons and 1.02 for key hints, on white. For the track colours in built-in dark they are 1.31, 1.22 and 1.61, on lime.
  - WebKit, built-in dark and `#6B4A86`, at 390: `#FF0000` lit is 4.34 and `#767676` lit while pressed is 4.49, in both themes. Lime, muted and lit, is 4.45 in `#6B4A86`. Every icon and key hint is 4.58 or better.
  - The fallbacks were simulated by turning off those rules in the served CSS, not run in an old browser.
- **Real use: pass.** I opened Pads and pressed the fourth pad with a mouse at both widths. The labels are black, and were white before. I started Rhythm Challenge from the Library at both widths, and the labels show in the pictures.
- **Light, and dark outside the tap pads: pass.**
  - Light tap pads: 0 pixels differ over all 16 colours and 8 states at both widths, with and without relative colours. My first run had a mismatch that did not come back in the two after it, one of them on the final code.
  - App views: 0 pixels differ in 48 pictures. They are start, Paged, Endless, full view, notation, Library, Share and "More controls" in dark and light, and five of those in a registered dark and a registered light theme.
  - Player and editor: no pictures. In the app's stylesheet the only declarations that differ are in tap pad rules, plus `--pad-ease`, which only those rules use. The player and editor have no tap pads.
- **`verify:lib`: pass.** With #76 merged, the static entry is 30,671 of 30,716 bytes. This branch adds none.
- **Pictures and preview: done.** 14 pictures are in `~/.local/state/drumlet-0031-pads/shots-dark/`. The merged branch is in `build-cool/` and 5515 serves it. Asset files from earlier builds are still there, so an open page keeps working.
- **Repo checks** on the merged code: typecheck, lint (the 2 existing warnings), build, `build:lib` and `verify:lib` pass.
- **Not run:** `npm test`, left to CI because only CSS and docs changed. Firefox, a real phone, and WebKit beyond the tap pads.

### Follow-ups

- In dark, the Plugins dialog has white cards with cream titles ("Practice Follow", "Telephone") that can hardly be read. It shows in `tap-pads-challenge-dark-390-before-after.png`, on `main` too. `PluginModal.tsx` belongs to 0037.

### For GBrain

- I read `projects/drumlet`. Its lesson from 0035, to check imported track colours and registered themes too, set the colours tested here.
- When a contrast rule is widened to another theme, compare the surfaces as well as the letters. The contrast figures passed while the rule was still changing pads that did not need it.
