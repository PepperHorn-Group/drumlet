# Handoff: 0025 — Bring #68 up to date with main (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0025 · **Brief:** `docs/handoffs/2026-12-28-0025-update-from-main--lead-to-claude.md`
- **Branch:** `orch/0025-app-full-view` · **PR:** https://github.com/PepperHorn-Group/drumlet/pull/68
- **Status:** open

## Return
- **Outcome:** done. The note timing check was not run, and the one full `npm test` run had a timeout (below).
- **Commits:** merge `2a27e1e` (parents `06df25b` and `origin/main` `63b7bea`), then this handoff and the ack.
- **What changed:** the merge only. The one conflict was the `DESIGN.md` decision table; both rows are kept, oldest first. No fixes.

## Proof of done

All on `2a27e1e`, on the shared dev machine at load 80 to 100 (12 cores).

- **Same changes as before the merge: pass.** The `+` and `-` lines of `git diff origin/main...HEAD -- . ':(exclude)docs/**'` are identical to those of the pre-merge diff against its merge base.
- **Gates: pass, with one timeout.**
  - `typecheck`, `build`, `build:lib` and `verify:lib` pass. `lint` has 0 errors and 2 warnings in `AuthModal.tsx`, which the PR doesn't touch.
  - `npm test`: 443 of 444. `DrumletEditor.test.tsx` "opens and undoes an edit byte-for-byte on every stock groove" hit its 90 s timeout. That file then passed alone, 10 of 10. The full suite was not run again.
  - Static entry: 30,637 gzip bytes (limit 30,716).
- **`app-full-view.check.mjs --behaviour`: pass, with one rerun.** 16 of 17 passed in the full run. `Paged with chaining: closing` failed at "Play starts where it did before", then passed alone (`--only=`) at the same load.
- **Note timing: not run.** The machine was never quiet.
- **Look at the full view: pass.** Production build on port 5455, headless Chromium with touch, 390×844 and 1280×800, light and dark, four tracks with the snare muted.
  - Pads have the #73 look.
  - The muted row's label and pads have an effective opacity of 0.4, so it is dimmed once.
  - Double-tapping Close closed the view in all four cases, and no `pointerdown` or `click` reached the page behind. On 390 light I also compared state: saved groove and view mode unchanged, not playing.

## Decisions made
- Did not merge `d23c8fa`, a ledger-only commit that reached `main` during the run.

## Follow-ups
- `Paged with chaining: closing` can fail on a heavily loaded machine: its first-lit-pad read seems to arrive a step late. The log didn't record which pad it saw.

## CI fix round (2026-12-28)

- **Failure:** CI run 52266342629 on `5ceb288`, `appViewMode.test.tsx:225`, "ignores shortcuts that edit or change page…".
- **Cause:** the dialog leaves the DOM before the passive effect in `App.tsx` has swapped the `window` key handler, so the old handler (`fullViewOpen` true) ignores Ctrl+Z. The two presses are synchronous, so both are ignored, not only the first.
- **Fix:** `app.rerender(<App />)` after the close wait. React runs pending effects before it renders again. No sleep, same assertions, `src/App.tsx` unchanged.

### Proof of done
- **Broken case:** with the close wait temporarily replaced by a `MutationObserver` that resumes at the removing mutation, the test failed at the last assertion, and tempo and steps were unchanged after each press. Adding the `rerender` to that same harness made it pass.
- **20 runs of the file:** 20 passed, 8 of 8 tests each, at load 73 to 117.
- **Gates:** `typecheck` passes, `lint` has 0 errors and the same 2 warnings. Full `npm test`: 443 of 444; the same `DrumletEditor.test.tsx` 90 s timeout, and that file alone passes 10 of 10.
- **A person's key press:** in the built app (Chromium, load about 87) the handler was swapped after one frame in 8 of 8 closes, 6 to 80 ms after the dialog went. Not a reason to change the app.

### Other places
- **Other tests in the file:** no same gap. Their next steps are React handlers, which run pending effects first, or read what App's layout effect has already set. Opening is safe because the controls arrive in a later render.
- **`app-full-view.check.mjs`, `Paged with chaining: closing`:** not this gap, since no `window` key handler is involved. Its `firstPad` reads whichever pad is lit at the next frame. An 800 ms stall after Play made it read `bar 3 beat 1, step 2` instead of `step 1`, which would fail that assertion. That this caused the earlier miss is likely, not proven: the log didn't record the pad. Not changed.

## Review round 3 fixes (2026-12-28)

All three findings of review 6528821770 are fixed. This replaces "Not a reason to change the app" above. `src/player` is unchanged.

1. **Shortcuts after the dialog closes.** The key handler now asks whether `dialog.full-view[open]` exists instead of reading `fullViewOpen`. A key that arrives after the close but before React removes the view first puts the place back and forgets it, so the later restore can't undo a page change.
2. **A late second tap.** `AppFullView` passes the click event to `full.close`.
3. **`firstPad` in the browser check.** It holds the audio clock just past the first step's time, so a late frame still paints that step. Failures now name the pad read.

### Proof of done
- **Before, on `f075b45`'s app code:** both new tests in `appViewMode.test.tsx` failed: Ctrl+Z right after `dialog.close()` left the steps unchanged, and a second tap stamped 60 ms later but handled 1 s late had closed the dialog.
- **After:** the file passes 10 of 10, with the `rerender` workaround removed. With only `placeBeforeView.current = null` deleted, the shortcut test fails (page 0, expected 1).
- **Check script, before and after:** with an 800 ms stall injected right after Play, `Paged with chaining: closing` failed with the old `firstPad` and passed with the new one.
- **Gates:** `typecheck`, `build`, `build:lib` and `verify:lib` pass; `lint` has 0 errors and the same 2 warnings; `npm test` 446 of 446; static entry 30,637 gzip bytes (limit 30,716).
- **`app-full-view.check.mjs --behaviour`:** 17 of 17 in one run, at load 63 to 75. No reruns needed.
- **Not run:** note timing, WebKit, real devices.

### Follow-ups
- A pointer press in the same frame or so after the dialog closes can still be undone by the later restore, if it changes the page. Not part of the findings, and not changed.

## Review round 4 fix (2026-12-28)

- Closes the page-tab gap of review 6529068624, with pad taps and Endless seeks, which had it too: all restore and forget the place first, through `settleViewRef` in `App.tsx`. The new test's three cases failed on `5c71e2a` (page 0, expected 1) and pass now. It uses `flushSync`: without it, a pad tap after a beat tap during closing edited the wrong page (temporary check, not committed). `typecheck`, `build` pass, `lint` 0 errors and 2 old warnings, `npm test` 448 of 449 and `--behaviour` 16 of 17; both misses were timeouts at load 70 to 105 (the editor test; `Paged: the groove, tempo and loop`) and passed alone.

## Review round 5 fix (2026-12-28)

- Review 6529364375: the settle helper now returns early with no saved place, so ordinary pad taps, page clicks, seeks and number keys call no `flushSync` (5 calls on `58880a4`), and page removal settles first. Both new checks failed on `58880a4` and pass now; `typecheck`, `build` and `npm test` (451 of 451) pass, `lint` 0 errors and 2 old warnings; `--behaviour` not rerun.
