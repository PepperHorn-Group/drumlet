# Handoff: 0029 — Muted tracks look muted in every grid (claude → lead)

- **Date:** 2026-12-29
- **Type:** return
- **Ledger:** 0029 · **Brief:** [lead to claude](2026-12-28-0029-dim-muted--lead-to-claude.md)
- **Branch:** orch/0029-dim-muted · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-b7c5a7be-0b8157635fd6b375`
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/79
- **Base commit:** 3261980
- **Status:** open

## Return

**Outcome: done, with one script for you to update.** A muted track is dimmed by one rule in Paged, Endless, the player's grid and the full view. `scripts/app-full-view.check.mjs` still expects the old 40% opacity and now fails at line 433. CI doesn't run it and I don't own it. See "Needs you".

### What changed

- `hardware.css`: the class `track-muted` lays a 60% veil in the panel's colour over the pads and fades the name to 55%. Letters are drawn above the veil at 85% of the text colour.
- `EndlessGrid.tsx`: each page takes its own mute. The name fades when every page is muted. A muted pad reads "Snare (muted), bar 1 beat 1, …".
- `StackedGrid.tsx`: each pad takes the mute of its own page (S71). When a row's pages differ, the screen reader text says "muted" after each hit on a muted page.
- S79: pad letters have an opacity of 1, and `cellHover` works without relative colours.
- S78: the notes on `cell` and `cellHover` match the CSS.
- S74: the double-tap step waits one task between the two clicks. Before, React hadn't handled the first click when the second came, so the 300 ms rule was never reached.
- `●`: it was 1.4 to 1.9 px low in the full view on pads of 28 px and up. It is now at most 0.9 px low, muted or not. Smaller pads have no `●`.

### Needs you

`scripts/app-full-view.check.mjs:427-433` reads the opacity of the row. It should look for the class on the pads:

```js
const muted = selector => [...dialog.querySelectorAll(selector)]
  .map(track => [...track.querySelectorAll('.full-view-pad')].every(pad => pad.classList.contains('track-muted')));
// expected: { rows: [false, true, false, false], playhead: [false, true, false, false] }
```

With that change in a scratch copy, `--behaviour` passes 17 of 17.

### Proof of done

Browser checks ran in headless Chromium on production builds. "Before" is 3261980.

- **Pictures: pass.** 26 files in `~/.local/state/drumlet-0031-pads/shots-muted/`: before and after for each grid, light and dark, at 390 and 1280. `all-grids-after-{light,dark}-1280.png` puts the grids together. `mixed*` shows a groove whose pages differ.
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
- **`verify:lib`: pass.** The static entry is 30,708 of 30,716 bytes, so 8 are left. `style.css` went from 62,157 to about 65,200 bytes.
- **Preview: done.** `build-cool/` holds this branch and 5515 serves it. The previous build is in `build-before-0029/`.
- **Double tap (S74): pass.** Packed build, only the slow-frames check:

  | | 300 ms rule | Rule removed |
  |---|---|---|
  | New step | passes | fails: "a double tap closed the view at once", 3 of 3 cases |
  | Old step | not run | passes |

- **`cellHover` without relative colours: pass.** Hovering an unlit pad now takes the theme's hover colour. Before, it didn't change. The fallbacks were simulated by turning off those rules in the served CSS.
- **Repo checks: pass.** Typecheck, lint (0 errors, the 2 existing `AuthModal` warnings), build, `build:lib`, `verify:lib`, and 471 of 471 tests.
- **Not run:** the full `check:embed`, left to CI. A real phone, a real screen reader, WebKit and Firefox.

### Decisions made

- **A veil instead of opacity.** Opacity on the row fades the letters with the pads. The veil is one more background layer, so a pad at rest still has no shadow or filter. I didn't measure drawing speed in WebKit.
- **The mute, solo and velocity buttons keep their full strength.** The volume row fades with the name. In the phone's track panel nothing fades.
- **Paged has its own veil colour**, because its panel isn't the card's colour.
- **A muted split pad loses the light chip behind its hand letter.** The veil makes its parts even enough to read across.
- **The `●` moved for unmuted tracks as well**, or the dots in neighbouring rows would not line up.

### Follow-ups

- Update `app-full-view.check.mjs` as above.
- 8 bytes are left in the player's static entry. The next change there needs room first.
- In Paged on a phone, a muted track has no words for it until its panel is open. The pads could say "(muted)" there too.

### For GBrain

- GBrain has a rule from 0022 that a look following the beat must not have a transition. The muted look has none.
- Two clicks in one script task reach React as two first clicks. A test for a double press must let a task pass between them.
