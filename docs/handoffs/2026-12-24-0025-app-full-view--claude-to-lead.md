# Handoff: 0025 — Full view in the Drumlet app (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0025 · **Spec:** docs/specs/0025-app-full-view.md · **Plan:** docs/plans/0025-app-full-view.md (T1)
- **Dispatch:** docs/handoffs/2026-12-24-0025-app-full-view--lead-to-claude.md
- **Branch:** orch/0025-app-full-view
- **PR:** in the PR list for this branch, against `main`
- **Base commit:** fd547e7
- **Preview:** http://make-1.piranha-bitterling.ts.net:5450/

## Return

- **Outcome:** done. The required pre-merge checks pass on `6e734a1`. The owner's Android check is still to do.
- **Commits:** fd547e7..6e734a1, plus this handoff.

### Read this first

1. **Headless WebKit fails 5 of 14 behaviour checks with the pads' shadows on, and none with them off.** All five are 20 s timeouts, and three of them are the closing checks. This is S63. The slow drawing isn't new, but the app now has it too. No real iPhone or iPad was tried.
2. **`check:embed` failed once, then passed.** The failure was on a busy machine: Paged at 4x, closing while the score is drawn, one note 18 ms late. On a quiet machine this branch passes that case with 16 ms to spare, and the base commit passes with 9 ms. CI could fail there on a busy runner.
3. **My runs used Verovio 6.2.0.** The branch started before 0026 merged. It merges into `main` at b5be76a without conflicts, but I haven't run the merged result.

### What changed

- A Full view button sits beside Notation, Paged and Endless. It opens the player's full view over the app.
- The view shows what will play: the whole groove in Endless or with chaining on, else the current page.
- Tempo, loop and the choice of Grid or Notation go back to the app. Loop shows in Endless only.
- In the view, the app ignores undo, redo, cut, copy, paste and page numbers. Space and Shift with the arrows still work.
- `AppFullView.tsx` connects the app to the view. In `App.tsx`, the notation and grid sections moved into its `drawings` prop, so most of that diff is indentation.
- Two small changes ship in the player package. `setLoop` is optional in `FullView.tsx`, and `parkPads.ts` also finds the app's paged grid.

### Proof of done

Environment, unless noted: `6e734a1`, built app, Chromium headless shell 1248, 375 × 812, 12-core shared WSL machine, Node 26.12.0. "Script" is `scripts/app-full-view.check.mjs`. It blocks every request outside the app, so nothing reached Directus.

| Criterion | Result | Check and evidence |
|---|---|---|
| AC1 | pass | Script, "the button and the screen": in sight with no toolbar scroll, at least 40 px on phones, covers no other control, opens in one tap both stopped and playing. Six sizes from 320 × 640 to 1280 × 800. [Screenshot](2026-12-24-0025-app-full-view--phone-button.png) |
| AC2 | pass | Script, `--timing`: no late notes, see below. "Turning the phone": playback carries on both ways and after closing |
| AC3 | pass | Script, "the groove, tempo and loop", in all three modes: pads, split pads, sticking, headings and an unsaved edit match the app. Muted tracks stay quiet. Tempo and loop go back |
| AC4 | pass, Android Back not run | Script, "closing", in all three modes: Close, Escape and Escape twice return to the same page, scroll, display and focus, with no undo entry. Android Back needs the phone |
| AC5 | pass | Script, "editing and shortcuts", and a new unit test |
| AC6 | pass | Light and dark, upright and sideways, checked by eye on the preview: [grid](2026-12-24-0025-app-full-view--phone-grid.png), [notation](2026-12-24-0025-app-full-view--phone-notation.png), [dark](2026-12-24-0025-app-full-view--phone-dark.png) |
| AC7 | pass | Position and computed style of every element, against a build of the base. Six app layouts of 4,029 to 4,586 elements: only the button's group is wider, and on desktop the controls after it move 40 px right. `?embed=1`: 75 elements, no differences. `check:embed-route` passes |
| AC8 | pass, 28 bytes larger | `verify:lib`: 30,607 gzip bytes, 30,579 on base, limit 30,716. `style.css` is identical. `check:embed` passes unchanged |
| A1 | pass in Chromium, see WebKit below | Script: 14 of 14 behaviour checks and all six timing cases |
| A2 | pass | Same as AC8. No package check was changed |

The whole-item commands pass on `6e734a1`: `npm ci`, typecheck, lint (0 errors, 2 existing warnings in AuthModal), build, 426 unit tests (run with 4 workers), `build:lib`, `verify:lib`, `smoke:pack`, `check:embed` (second run) and `check:embed-route`.

**Not run:** Firefox, a real phone, Android Back.

### Must not break

**Note timing.** `--timing`, 200 BPM, 52% to 88% of the CPU idle. "To spare" is how early the latest note was. Each action needs three trials with a healthy control.

| Case | Result |
|---|---|
| 200 ms stall added as the view opens | fails as it should: 2 notes late, by up to 114 ms |
| Endless, 1,024 pads | passes, at least 36 ms to spare |
| Endless, 64 pads | passes, at least 65 ms |
| Paged, 1,024 pads | passes, at least 39 ms |
| Paged, 64 pads | passes, at least 51 ms |
| Paged with chaining, 1,024 pads | passes, at least 54 ms |
| Paged with chaining, 64 pads | passes, at least 59 ms |

The actions are opening, closing and changing display, in both Grid and Notation. An early version failed in both Paged modes at 15% to 23% idle. At 2% to 16% idle, notes were late with no view at all. So the script now counts a trial only when at least 40% of the CPU is idle, and fails as inconclusive if too few count.

**Editing is safe.** `--behaviour --only=editing`, on copies of the app that let one shortcut through:

| Let through | Endless | Paged, both kinds |
|---|---|---|
| Nothing (candidate) | passes | passes |
| Undo | "Control+z leaves the groove alone" fails | fails |
| Redo, Shift+Z and Y separately | fails | fails |
| Cut | passes: Endless never selects a pad, so there's nothing to cut | fails |
| Paste | passes, same reason | fails |

My first version of this check missed cut and paste, because each edit was undone by the next key. It now compares the groove after every key. Taps, right-clicks and a drag over the pads also leave the groove unchanged.

### WebKit

WebKit 2359, headless, behaviour checks, run one after the other. The first run was on `ef7de43`, which differs from `6e734a1` only in a class-name space and a comment.

| Pads' shadows | Result |
|---|---|
| On | 9 of 14 pass. Timeouts: closing in all three modes, the button at 768 × 1024, turning the phone in Paged with chaining |
| Off, `--no-pad-shadows` | 14 of 14 pass |

An earlier run on `8b897c5` passed 14 of 14 with shadows on, but with a 90 s limit. I took that limit out again when you asked for no longer timeouts.

### Compared with the packed player at 375 px

360 elements line up in Grid. The pads are identical. The differences are the app's own fonts, its dark-theme blue on the tempo knob, and the Play light described under "Out-of-scope issues".

### For the owner's phone check

1. Open http://make-1.piranha-bitterling.ts.net:5450/ and tap to start.
2. Open the Library, search for "cascara" and tap Salsa Cascara (2-3). It has 8 bars.
3. Tap Endless, then the button with two arrows to its right.
4. Play, change to Notation and back, turn the phone, then close with X and with Android Back.

I ran steps 1 to 3, Play and X on that address in Chromium: 8 bars, sound playing. Reverb is off there because the address isn't HTTPS. "Loading sounds…" may stay on screen, see below.

### Decisions made

- In Paged without chaining the view counts bars from 1, because `StackedGrid.tsx` does and isn't mine. A page named "Bar 3" is shown as "Page 3" there, so the two numbers don't clash.
- A beat tapped while stopped is forgotten on closing. Otherwise Play could start on a page that isn't in sight.
- After closing, the page keeps its height if shrinking would make it jump.
- Space plays or stops even when a button in the view has focus.

None of these needs an ADR. `DESIGN.md` has a row for the view.

### Out-of-scope issues found

- **The player's Play light is in the wrong place.** It sits beside the triangle instead of in the corner. `DrumletPlayer.tsx:252` has `top-1.5${`, and without a space Tailwind misses the class. The base has it too, so 0.4.0 as built does as well. The fix is one space.
- **"Loading sounds…" can stay up for good.** Load a groove while the last one's sounds are still loading, and the cancelled track is never taken off the list (`App.tsx:314`). The sounds do load. The base does the same.

### Follow-ups

- The two issues above fit the quick lane.
- S63 now affects the app as well as the player.
- CI does not run `scripts/app-full-view.check.mjs`, because `package.json` and `.github` are not mine. `--behaviour` would suit it. `--timing` needs a quiet machine.

### For GBrain (lead to promote)

- Tailwind misses a class with a decimal, such as `top-1.5`, when `${` follows it directly in a template string. The class still works if another file uses it, so it can break only in a separate package build.
- A test that presses undo then redo, or cut then paste, before comparing data can't see either one. Compare after each key.
