# Handoff: 0025 — Full view in the Drumlet app (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0025 · **Spec:** docs/specs/0025-app-full-view.md · **Plan:** docs/plans/0025-app-full-view.md (T1)
- **Dispatch:** docs/handoffs/2026-12-24-0025-app-full-view--lead-to-claude.md
- **Branch:** orch/0025-app-full-view
- **PR:** in the PR list for this branch, against `main`
- **Base commit:** fd547e7
- **Preview:** port 5450 is now yours. I started no other server

## Return

- **Outcome:** done, after fix round 1. The owner's Android check is still to do.
- **Commits:** fd547e7..799dd4c, plus this handoff.

### Fix round 1

[Review r1](https://github.com/PepperHorn-Group/drumlet/pull/68#pullrequestreview-6491495975) at `1d6d072`. All four findings were real. `main` is merged up to d799983, with #67 and #69.

"Old" is the app at `1d6d072` with the new checks, "new" is this branch. Chromium, built app.

| Finding | Fix | Old | New |
|---|---|---|---|
| 1. Blank space after closing on a shorter display | `AppFullView.tsx`: right after closing, and on each scroll or resize, the held height gives up the part below the screen. Changing display, view mode or page, or loading another groove, drops all of it | fails in all three modes: 1,471 px blank in Paged, 316 px in Endless. Run separately in Paged, the page and load cases fail too | passes |
| 2. Closing while stopped moves the player's place | `App.tsx`: the page and start position are noted as the view opens, and put back when it closes while stopped | With chaining: "Page 6" instead of "Page 3". Endless: Play starts at step 1 instead of the picked step 41 | passes |
| 3. The check hid finding 2 | "closing" compares page, scroll and display straight after closing, then presses Play and reads the first pad. It does so for Close, Escape and Escape twice, with and without a tapped beat | as above | passes |
| 4. Muted tracks look like playing ones | `StackedGrid.tsx`: a muted track is at 40% opacity, as in the paged grid, playhead included. Its screen reader text says "(muted)" | fails in all three modes | passes |

- **Finding 1, after a small scroll:** the blank space still on screen stays until it has scrolled off. Dropping it all at once would move the page. It can't be scrolled down into.
- **Finding 2 also covers playing in the view.** If the person plays there, stops and closes, the page and start position go back as well. If playback is still going on closing, nothing is put back.
- **0028:** the place is put back when the view goes, however it goes, so it doesn't rely on the normal closing steps. "Escape twice" takes the `dismiss()` route in the checks. 0028's code wasn't available to test against.
- **For you to decide:** the groove player's own message grid doesn't dim muted tracks, and neither does the app's Endless grid. Both are `EndlessGrid.tsx`. I left it alone, as you asked. So in Endless, a muted track is dim in the full view and not in the page.
- A new unit test covers finding 2 with chaining on, stopped and playing. It fails on `1d6d072`.
- None of the classes BeCreative depends on changed, and Loop still shows in the player's view by default.

**Checks for this round.** On `799dd4c`: `npm ci`, typecheck, lint (0 errors, the same 2 warnings), build, 427 unit tests, `build:lib`, `verify:lib` (30,608 of 30,716 bytes), `smoke:pack`, `check:embed-route` and `--behaviour` (17 of 17) all pass. `--timing` passed on `a287de4`. Only the check script's behaviour part has changed since. `check:embed` is left to CI, as you said.

### Read this first

1. **WebKit is slow to close**, see "WebKit" below. No real iPhone or iPad was tried.
2. **`check:embed` can fail on a busy machine.** It did once in the first round: Paged at 4x, closing while the score is drawn, one note 18 ms late. On a quiet machine this branch had 16 ms to spare there, and the base had 9 ms.

### What changed

- A Full view button sits beside Notation, Paged and Endless. It opens the player's full view over the app.
- The view shows what will play: the whole groove in Endless or with chaining on, else the current page.
- Tempo, loop and the choice of Grid or Notation go back to the app. Loop shows in Endless only.
- In the view, the app ignores undo, redo, cut, copy, paste and page numbers. Space and Shift with the arrows still work.
- `AppFullView.tsx` connects the app to the view. In `App.tsx`, the notation and grid sections moved into its `drawings` prop, so most of that diff is indentation.
- Three small changes ship in the player package. `setLoop` is optional in `FullView.tsx`, `parkPads.ts` also finds the app's paged grid, and `StackedGrid.tsx` dims muted tracks.

### Proof of done

Environment, unless noted: `6e734a1` in the first round, with the script's checks run again in fix round 1, built app, Chromium headless shell 1248, 375 × 812, 12-core shared WSL machine, Node 26.12.0. "Script" is `scripts/app-full-view.check.mjs`. It blocks every request outside the app, so nothing reached Directus.

| Criterion | Result | Check and evidence |
|---|---|---|
| AC1 | pass | Script, "the button and the screen": in sight with no toolbar scroll, at least 40 px on phones, covers no other control, opens in one tap both stopped and playing. Six sizes from 320 × 640 to 1280 × 800. [Screenshot](2026-12-24-0025-app-full-view--phone-button.png) |
| AC2 | pass | Script, `--timing`: no late notes, see below. "Turning the phone": playback carries on both ways and after closing |
| AC3 | pass | Script, "the groove, tempo and loop", in all three modes: pads, split pads, sticking, headings and an unsaved edit match the app. Muted tracks stay quiet and are dim. Tempo and loop go back |
| AC4 | pass, Android Back not run | Script, "closing", in all three modes: Close, Escape and Escape twice return to the same page, start position, scroll, display and focus, with no undo entry. Android Back needs the phone |
| AC5 | pass | Script, "editing and shortcuts", and a new unit test |
| AC6 | pass | Light and dark, upright and sideways, checked by eye on the preview: [grid](2026-12-24-0025-app-full-view--phone-grid.png), [notation](2026-12-24-0025-app-full-view--phone-notation.png), [dark](2026-12-24-0025-app-full-view--phone-dark.png) |
| AC7 | pass | Position and computed style of every element, against a build of the base. Six app layouts of 4,029 to 4,586 elements: only the button's group is wider, and on desktop the controls after it move 40 px right. `?embed=1`: 75 elements, no differences. `check:embed-route` passes |
| AC8 | pass, 28 bytes larger in the first round | `verify:lib`: 30,607 gzip bytes, 30,579 on base, limit 30,716. Now 30,608, with #69 merged. `check:embed` passes unchanged. The dimming in fix round 1 is a change the player's full view gets too |
| A1 | pass in Chromium, see WebKit below | Script: 17 of 17 behaviour checks and all six timing cases |
| A2 | pass | Same as AC8. No package check was changed |

In the first round the whole-item commands passed on `6e734a1`: `npm ci`, typecheck, lint (0 errors, 2 existing warnings in AuthModal), build, 426 unit tests (run with 4 workers), `build:lib`, `verify:lib`, `smoke:pack`, `check:embed` (second run) and `check:embed-route`.

**Not run:** Firefox, a real phone, Android Back.

### Must not break

**Note timing.** `--timing` on `a287de4`, 200 BPM. A trial counts only when at least 40% of the CPU is idle. "To spare" is how early the latest note was. Each action needs three trials with a healthy control.

| Case | Result |
|---|---|
| 200 ms stall added as the view opens | fails as it should: 2 notes late, by up to 126 ms |
| Endless, 1,024 pads | passes, at least 33 ms to spare |
| Endless, 64 pads | passes, at least 55 ms |
| Paged, 1,024 pads | passes, at least 46 ms |
| Paged, 64 pads | passes, at least 64 ms |
| Paged with chaining, 1,024 pads | passes, at least 49 ms |
| Paged with chaining, 64 pads | passes, at least 61 ms |

The actions are opening, closing and changing display, in both Grid and Notation. An early version failed in both Paged modes at 15% to 23% idle. At 2% to 16% idle, notes were late with no view at all. So the script now counts a trial only when at least 40% of the CPU is idle, and fails as inconclusive if too few count.

**Editing is safe.** `--behaviour --only=editing`, on copies of the app that let one shortcut through:

| Let through | Endless | Paged, both kinds |
|---|---|---|
| Nothing (candidate) | passes | passes |
| Undo | "Control+z leaves the groove alone" fails | fails |
| Redo, Shift+Z and Y separately | fails | fails |
| Cut | passes: Endless never selects a pad, so there's nothing to cut | fails |
| Paste | passes, same reason | fails |

My first version of this check missed cut and paste, because each edit was undone by the next key. It now compares the groove after every key. In Paged with chaining, a paste is reported at the next key, because turning the page restarts the app's save timer. I ran the whole table again this round. Taps, right-clicks and a drag over the pads also leave the groove unchanged.

### WebKit

WebKit 2359, headless, behaviour checks, 20 s limit, run one after the other on `4ddba2b`. The script now runs one page at a time in WebKit, because four at once starved each other.

| Pads' shadows | Result |
|---|---|
| Off, `--no-pad-shadows` | 17 of 17 pass |
| On | 12 of 17 pass |

The five failures with shadows on:
- **Four 20 s timeouts:** the button at 768 × 1024, turning the phone in Endless, and the height check in both Paged modes.
- **"Play starts where it did before" in Paged with chaining.** The first pad the check saw wasn't the first one played. It passes with shadows off, so I read it as WebKit skipping the frame, but I didn't prove that.

**Closing can be slow with shadows off too.** Closing after changing from Notation to Grid in Paged took 19 to 31 s with 16 tracks and four rows to a bar, at about 10% CPU idle. It does finish, and the page is right afterwards. 0028's limit would cover this.

### Compared with the packed player at 375 px

360 elements line up in Grid. The pads are identical. The differences are the app's own fonts, its dark-theme blue on the tempo knob, and the Play light described under "Out-of-scope issues".

### For the owner's phone check

1. Open the preview and tap to start.
2. Open the Library, search for "cascara" and tap Salsa Cascara (2-3). It has 8 bars.
3. Tap Endless, then the button with two arrows to its right.
4. Play, change to Notation and back, turn the phone, then close with X and with Android Back.

In the first round I ran steps 1 to 3, Play and X on port 5450 in Chromium: 8 bars, sound playing. Reverb is off on a plain HTTP address. "Loading sounds…" may stay on screen, see below.

### Decisions made

- In Paged without chaining the view counts bars from 1, because `StackedGrid.tsx` does and isn't mine. A page named "Bar 3" is shown as "Page 3" there, so the two numbers don't clash.
- A beat tapped while stopped is forgotten on closing. Otherwise Play could start on a page that isn't in sight.
- After closing, the page keeps only the height that stops it from jumping.
- Space plays or stops even when a button in the view has focus.

None of these needs an ADR. `DESIGN.md` has a row for the view.

### Out-of-scope issues found

- **The player's Play light was in the wrong place.** Fixed by #69.
- **"Loading sounds…" can stay up for good.** Load a groove while the last one's sounds are still loading, and the cancelled track is never taken off the list (`App.tsx:335`). The sounds do load. The base does the same.
- **Loading a groove while Notation shows leaves no score.** It says "Select a track to show notation" until a track is ticked. The base does the same.

### Follow-ups

- The two open issues above fit the quick lane.
- S63 now affects the app as well as the player.
- CI does not run `scripts/app-full-view.check.mjs`, because `package.json` and `.github` are not mine. `--behaviour` would suit it. `--timing` needs a quiet machine.

### For GBrain (lead to promote)

- Tailwind misses a class with a decimal, such as `top-1.5`, when `${` follows it directly in a template string. The class still works if another file uses it, so it can break only in a separate package build.
- A test that presses undo then redo, or cut then paste, before comparing data can't see either one. Compare after each key.
