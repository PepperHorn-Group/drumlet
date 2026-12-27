# Handoff: 0033-t0 — Trial: read a hand-filled groove sheet from a phone photo (lead → codex)

- **Date:** 2026-12-28
- **Type:** dispatch (trial, nothing merges)
- **Ledger:** 0033 · **Spec:** ../specs/0033-groove-sheet.md (draft; the owner confirmed its scope) · **Plan:** ../plans/0033-groove-sheet.md, T0
- **Branch:** orch/0033-t0-sheet-trial · **Worktree:** created by T3 · **Port:** 5530
- **Status:** open

## Goal

Find out whether Drumlet can print a grid, and read a phone photo of the filled-in sheet, well enough to build. The owner will print sheets, mark them by hand and photograph them on their own phone, so you deliver a page they can use for that, plus your own tests on made-up photos.

## Context you need

- Read the spec first. Its geometry, QR and privacy rules hold here, except where this handoff says otherwise.
- `src/state/shareCodec.ts` has the compact form of a groove (`encodeStatePayload`, `hydratePayload`). `src/state/sequencerReducer.ts` has the meters and step counts. `src/data/stockRhythms.json` has real grooves for test sheets.
- Rough QR sum by the lead, not tested: 16 tracks are about 900 bytes of JSON, perhaps 350 compressed. A 12-megapixel photo of an A4 page gives about 13 pixels a millimetre.
- npm facts on 2026-12-28: `jsqr` 1.4.0 (Apache-2.0, 280 KB unpacked), `zxing-wasm` 3.1.9 (MIT, 3.6 MB, kept up to date), `js-aruco2` 2.0.0 (MIT), `pdf-lib` 1.17.1 (MIT, last changed 2022), `jspdf` 4.2.1 (MIT). OpenCV is ruled out by size. You may add packages on this branch. Prefer writing the corner finding yourself if it stays small and does as well.

## Build

1. **The sheet** (`src/sheet/`): a PDF for a given groove page, A4 or US Letter, landscape, as the spec describes. One geometry description shared with the reader.
2. **The reader** (`src/sheet/`): image in; set-up, marks and a confidence for each box out, or one of the spec's named failures. No UI and no React in either module.
3. **The trial page** (`sheet-trial.html`, for phones first, with its own simple look):
   - Download three ready-made sheets, each in A4 and Letter: 4 tracks by 16 steps, 8 by 16, and 16 by 32. Also a sheet made from a pasted Drumlet share link.
   - Take or choose a photo, then show the straightened photo with each box's reading drawn over it, the unsure ones highlighted, the time taken, and any failure by name.
   - The owner taps each box that was read wrongly, then the page shows the score: boxes right, wrong, and wrong without a highlight.
   - Play the result with a simple sound, or open it in the app through a share link, whichever is less work.
   - **"Send this photo to the trial"**: a separate button that saves the photo, the reading and the corrections to this machine, so that you can improve the reader. State that plainly beside the button. Nothing is sent without that tap.
4. **A small server** (`scripts/sheet-trial/serve.py`, standard library only): serves the built page over HTTPS on a given port with a given certificate and key, and accepts only that one kind of upload. It limits size and type, picks the file names itself, and writes to `~/.local/state/drumlet-0033-trial/photos/`. The lead starts it.
5. **Your own tests** (`scripts/sheet-trial/`): render the PDFs with `pdftoppm`, draw varied marks (fills, ticks, crosses, dots, faint pencil, strokes that cross into the next box, rubbed-out marks), then add angle, turns, uneven light, shadow, blur, noise, JPEG loss and slight paper curl. Compare with the known marks. Keep the images you tune on apart from those you score on.

## Scope

- **Files you own:** `src/sheet/**`, `sheet-trial.html`, `scripts/sheet-trial/**`, `package.json` and `package-lock.json`, and your handoff files. If the trial page needs its own Vite config, put it under `scripts/sheet-trial/`.
- **Out:** the app's own screens, `src/App.tsx`, the player package, AI services, reading letters or loudness, and a PR.
- **Never commit a photo** from the owner or from anyone else. The repo is public.

## Acceptance criteria

- [ ] The sheets meet spec AC1's sizes. Render each to an image, look at it, and include one in the return handoff.
- [ ] Results on the scored made-up set, by sheet size and by kind of damage: sheets read, boxes right, boxes wrong without a highlight. Use at least 200 images, and give the failures as well as the average.
- [ ] The QR size for 16 tracks, and the smallest picture width at which it still reads.
- [ ] A blank sheet reads as empty in every scored condition, or say where it doesn't.
- [ ] Turned photos (90, 180, 270) give the same reading.
- [ ] Time to read a 12-megapixel photo in Chromium, plain and at 4x CPU slowdown, and the gzipped size of what Print and Scan each load.
- [ ] The trial page works at 390 px in Chromium and headless WebKit: download, choose a photo, see the reading, correct it, send it. No console errors.
- [ ] The built page is in `~/.local/state/drumlet-0033-trial/site/`, with the exact command to serve it.
- [ ] The return handoff says whether to build this, with which packages and why, what would break it, and which spec targets look unsafe.

## Verify with

`npm ci && npm run typecheck && npm run lint && npm run build && npm test`, plus your own test command.

Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. For WebKit 2359 use `~/ph-vexflow-view/node_modules/playwright-core`. Leave ports 5431, 5450, 5512, 5513 and 6833 alone. Don't use the machine's OpenCV or any other tool that the browser wouldn't have in the reader.

## Known gotchas

- `crypto.randomUUID` is missing on plain http, so a share link comes out empty there (S57). Use HTTPS or localhost.
- iPhone photos may carry their turn as metadata instead of in the pixels.
- GBrain: the lead searched for earlier work on reading sheets and found none for this project.

---
## Receiver ack
I will build the standalone print and scan trial on orch/0033-t0-sheet-trial, starting at e87b624. I will keep photos on the device until an explicit Send, store submissions outside the repo, and leave serving on port 5530 to the lead. I will measure held-out synthetic scans, page sizes, browser journeys, load size and timing, then return the evidence and a build recommendation. Changes stay within the listed trial files, dependencies and handoffs. No PR or committed photos. No open questions.

---
## Return
