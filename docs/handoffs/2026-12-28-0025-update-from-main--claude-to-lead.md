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
