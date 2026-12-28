# Plan 0033 — Printable groove sheet

- **Spec:** ../specs/0033-groove-sheet.md
- **Status:** only T0 is planned. The build tasks are written after the trial.
- **Verification (whole item):** `npm run typecheck && npm run lint && npm run build && npm test`

## Approach

Two small modules with no UI: one draws the sheet as a PDF from a page's set-up, the other turns image pixels into a set-up and a table of marks with a confidence for each. Both share one description of the sheet's geometry, so the reader always knows where each box is. The app's buttons and check step sit on top.

## Verification risks

- **Reading real handwriting and photos.** Made-up images can't prove it. T0 tests it on the owner's printed sheets.
- **QR density.** The set-up for 16 tracks may make the code too fine for a photo of the whole page. T0 measures it at 16 tracks and tries a packed form before a bigger code.

## Tasks

### T0 — Trial: can a phone photo of a sheet be read well enough?
- **Kind:** arch · **Risk:** low (nothing merges)
- **Owns:** `src/sheet/**`, `sheet-trial.html`, `scripts/sheet-trial/**`, dependencies in `package.json` on its own branch
- **Acceptance:** see its handoff
- **Then:** the owner prints, fills in and photographs sheets on the trial page, and the lead compares the result with AC2, AC3 and AC11.

## Merge order

Nothing from T0 merges as it is. The build may reuse its modules through a reviewed PR.
