# 0033-t0 — Reading paper grooves (Codex → lead)

- Date 2026-12-28 · Return · Ledger 0033 · Port 5530
- [Dispatch](2026-12-28-0033-t0-sheet-trial--lead-to-codex.md) · [Spec](../specs/0033-groove-sheet.md) · [Plan T0](../plans/0033-groove-sheet.md)
- Codex gpt-6.3-astra xhigh · Branch `orch/0033-t0-sheet-trial` · No PR or merge
- Worktree `/home/shaun/.t3/worktrees/drumlet/t3-5366c127-3713615fbd3f04b9`
- Base `e87b624daa5278005b1595233eebcac731a4bebe` · Ack `6fcb95b` · Tested candidate **`860067b5b7ed5db3aa1be47aab6d108fdd299d48`**
- Status closed · Outcome done for T0 · Owner phone trial pending

## Goal and recommendation

**I would build this if the owner's print and phone trial passes.** The reader recovered 287 of 288 synthetic sheets. It missed faint pencil under blur and sometimes counted strokes in the next box. Keep the review step. Ask people to use dark marks near the centre and to lay the page flat. Check AC2, AC3 and AC11 on real paper before approving the spec.

## Scope and context

Changes cover `sheet-trial.html`, `src/sheet/**`, `scripts/sheet-trial/**`, the package manifest and lock, and the two handoffs. No app screens, player, AI, deployment or permanent service. The app's share link has no groove title, so the page offers an optional title. It prints one sheet per page with blank boxes and uses a simple tone per row for playback. App sounds, editing, combining pages, swing playback and saving a new groove belong to the build.

GBrain pages consulted were `projects/drumlet` and `gotchas/becreative-drumlet-overview`. The latter covers grid pages and printing. Neither supplied a photo reader.

## Run the trial

The [server](../../scripts/sheet-trial/serve.py) serves the built page in `~/.local/state/drumlet-0033-trial/site/` at `/`. The lead starts it on a trusted private network. Set CERT and KEY to the certificate chain and private key paths for the hostname the phone will open. From this worktree run

```bash
python3 scripts/sheet-trial/serve.py --host 0.0.0.0 --port 5530 --cert "$CERT" --key "$KEY"
```

Open the HTTPS URL on port 5530. Download A4 or Letter, print landscape at actual size, mark the sheet and choose or take a photo **on this page**. The printed instruction names the future app action. Use Enlarge for the dense grid. Tap every wrongly read box once. The score assumes untouched boxes are correct. Send only if the owner wants to share the entire photo. Failed scans can also be sent.

The server has no authentication. Keep it off the public internet and stop it when done. It accepts same-origin JSON at `POST /trial` with a 16 MiB body limit. It checks the JPEG prefix, boundary bytes and reading shape. The browser redraws the image at up to 4096 px on the long side and exports a JPEG without original EXIF. The upload includes timing, original predictions and zero-based row-major correction indices. It saves to a generated directory under `~/.local/state/drumlet-0033-trial/photos/`, outside the served tree. The lead owns retention and deletion.

## Acceptance criteria and proof of done

All measurements below use the candidate SHA above on Linux. Test images and submissions stayed outside Git. The one committed PNG is a direct render of a blank PDF.

### 1. Sheet dimensions and content — pass

[Fixtures](../../scripts/sheet-trial/fixtures.mjs) generated ten landscape PDFs. I inspected all 14 pages rendered by `pdftoppm` plus six sheets with different QR IDs for scoring. `pdftotext -layout` checked page count, page and track names, groove title and every count. The 12/8 example uses the meter and tempo of Slow 12/8 Blues from the stock library. Three-page PDFs show Start, Middle and End in order. The reader and printer use the [same layout](../../src/sheet/layout.ts). A separate overflow check rejected 20 A4 tracks and 21 Letter tracks with the respective limits of 19 and 20.

| Setup | A4 box, mm | Letter box, mm |
|---|---:|---:|
| 4 × 16 | 14.50 × 28.75 | 13.40 × 30.23 |
| 8 × 16, including three pages | 14.50 × 14.38 | 13.40 × 15.11 |
| 16 × 32 | 7.25 × 7.19 | 6.70 × 7.56 |
| 12/8, 4 × 12 | 19.33 × 28.75 | 17.87 × 30.23 |

![Letter sheet with 16 tracks and 32 blank steps](../../scripts/sheet-trial/blank-letter.png)

### 2. Held-out readings — measured

[Photo generator](../../scripts/sheet-trial/photos.py) and [browser check](../../scripts/sheet-trial/check.mjs) used 96 tuning images, then 288 separate test images with different PDF IDs, seeds 30000–30287, six layouts and eight conditions. Each group has five marked images and one blank. Frames are 2050–3000 px wide before turns. All have perspective, right-angle turns and JPEG encoding. The angle group uses stronger perspective. Combined adds uneven light, shadow, noise, blur, curl and JPEG loss. Synthetic curl bends horizontal lines by 0.7–1.65 mm. Erasures count as rests. Only the originating box of a wandering stroke counts as a hit.

| Group | Read / tried | Right / returned boxes | Wrong | Wrong without highlight |
|---|---:|---:|---:|---:|
| **All** | **287/288** | **66,996/67,456** | **460** | **77** |
| Marked only | 239/240 | 55,732/56,192 | 460 | 77 |
| Blank only | 48/48 | 11,264/11,264 | 0 | 0 |
| A4 4 × 16 | 48/48 | 3,061/3,072 | 11 | 0 |
| A4 8 × 16 | 48/48 | 6,110/6,144 | 34 | 7 |
| A4 16 × 32 | 48/48 | 24,394/24,576 | 182 | 23 |
| Letter 4 × 16 | 48/48 | 3,059/3,072 | 13 | 1 |
| Letter 8 × 16 | 47/48 | 5,993/6,016 | 23 | 2 |
| Letter 16 × 32 | 48/48 | 24,379/24,576 | 197 | 44 |
| Angle | 35/36 | 8,297/8,320 | 23 | 5 |
| Uneven light | 36/36 | 8,418/8,448 | 30 | 5 |
| Shadow | 36/36 | 8,424/8,448 | 24 | 8 |
| Blur | 36/36 | 8,278/8,448 | 170 | 24 |
| Noise | 36/36 | 8,415/8,448 | 33 | 4 |
| JPEG loss | 36/36 | 8,410/8,448 | 38 | 5 |
| Curl | 36/36 | 8,425/8,448 | 23 | 10 |
| Combined | 36/36 | 8,329/8,448 | 119 | 16 |

The two runs produced identical decisions, highlights and failures. The reader accepted 99.65% of images. Among returned boxes, 99.32% were right, 0.114% were wrong without a highlight, and 4,114 (6.10%) were flagged. Excluding blanks gives 99.18% right and 0.137% wrong without a highlight. **47 sheets had at least one unflagged error.** Highlighting caught 383 of 460 errors. The confidence levels are heuristics.

- Seed 30193, Letter 8 × 16, 90° with strong perspective, returned “A corner is out of the picture”. All four page corners were inside the synthetic frame. The box denominator excludes those 128 boxes.
- Blur scored 97.99% right and combined damage 98.59%. On A4 16 × 32 seed 30115 the reader missed 21/512, six unflagged. A4 8 × 16 seed 30068 lost 11/128, all faint pencil, five unflagged.
- Errors included 266/2,493 faint pencil hits missed, 171 false hits next to spills, 15 erasures read as hits and eight missed fills. Ticks, crosses, dots and the source boxes of spills had no errors. Spills caused 43 of 77 unflagged mistakes.

### 3. QR density and resolution — measured

The 16-track TR-808 fixtures encoded 252 bytes on A4 and 254 on Letter, including the version header. QR version 12-M is 65 × 65 modules in 44 × 44 mm, about 0.68 mm per module. A clean flat A4 JPEG at quality 90 first decoded at **440 px** across the whole page. It failed again at 450–480 and 510. All tested widths from **520 through 2100** decoded. Steps were 10 px from 250 to 600 and 50 px above. This probes setup recovery. It says little about small pencil marks or larger payloads.

### 4–5. Blanks and turns — pass on synthetic inputs

All 48 blanks across all eight conditions gave zero hits. Before per-column grid alignment, curled tuning blank 10044 produced 252 false hits, 212 unflagged. The same input now returns zero. A marked A4 sheet gave the same 512 hit decisions after 90°, 180° and 270° rotations. EXIF orientation 6 also matched its untagged JPEG. Missing sheet, dark image, cropped corners and covered code produced distinct messages. A future version was checked at the payload decoder.

### 6. Timing and load — measured

Chromium 156.0.8078.4 on an i7-9750H, 4000 × 3000 JPEG, from file change through image decode, code loading, scan and overlay creation. Each run starts with a cold Scan import followed by two warm reads. The three 4× CDP samples are warm.

| Run | Normal, ms | 4× slowdown, ms |
|---|---|---|
| During repository checks | 3630, 1655, 2199 | 4584, 5847, 4063 |
| Repository checks paused | 2404, 2315, 4842 | 4205, 2906, 5273 |

The host remained busy in both runs. The host’s one-minute load average exceeded 70 on 12 logical CPUs during the second run. Treat the four-second phone target as unsafe. Profile on the owner's phone first. Test a smaller working bitmap and a worker before shipping if necessary.

Gzipping each requested asset from the production trial build gave **181,755 bytes for Print** and **433,310 bytes for Scan**, including the shared code chunk in both and the local reader WASM in Scan. No app entry changed. These measurements cover the trial downloads. Check the app's 2 KB first-load budget at integration.

### 7–8. Trial page and HTTPS — pass

On Chromium 156.0.8078.4 and headless WebKit 26.6 at 390 × 844 CSS px, scale 2, touch enabled, both runs completed without console errors. Each browser downloaded all six examples and a three-page Letter PDF from a pasted link. Choosing a rotated photo gave a 512-box overlay. Enlarge made the target at least 41 px wide. Tapping the first unflagged box changed the score to 511 right, one wrong and one wrong without a highlight. Tapping again restored 512. A third tap re-applied the edit. Play once changed to Stop and stopped on tap. Sound quality and physical camera capture remain untested.

No photo left the page until Send. One tap produced one POST. I verified the JPEG, all 512 predictions, setup equality and correction index 0 on disk in a temporary HOME. Fetching the saved file returned 404. Bad photo type, absent origin and wrong content type returned 400, 403 and 415. The isolated loopback test server shut down. The built site is ready for the lead.

### 9. Decisions made and open questions

- Use MIT-licensed `pdf-lib` 1.17.1 for vector printing and `uqr` 0.1.2 for a binary QR matrix. Print only track setup and page identity in the code. The QR uses browser DEFLATE and a version header. The tests checked Unicode names, kit and soundfont metadata, swing, humanize, and omission of hits, hands and arbitrary plugin data.
- Use `zxing-wasm` 3.1.9 reader only, served locally, and the small ring detector. It handled these photos within the size budget. No OpenCV or marker package. Keep third-party notices for the bundled native code. Dependencies still need owner approval for the build.
- A fold, a hidden ring, a dark or out-of-focus code, heavily compressed photos, long setup data or off-centre marks can defeat this trial. The test sheets share the same TR-808 kit. Test a larger custom setup and real camera backgrounds. Record a new independent scoring set after tuning on owner photos.
- For GBrain, the lead can record the curl regression and QR result once confirmed on paper. No implementer write.

## Verify with

From the worktree, use the Playwright installations specified in the dispatch, Python with Pillow and NumPy for fixtures, Poppler, OpenSSL and curl. Only the test runner needs those tools. The HTTPS server itself uses the standard library.

```bash
npm ci && npm run typecheck && npm run lint && npm run build && npm test
bash scripts/sheet-trial/check.sh score
git diff --stat origin/main...HEAD
```

Use `VITEST_MAX_WORKERS=2` on a busy host. The script rebuilds the site, generates fixtures in a fresh temporary directory, prints its path and writes `score/results.json` there. For just the site, run `npx vite build --config scripts/sheet-trial/vite.config.mjs`. For the 96 tuning cases use `bash scripts/sheet-trial/check.sh tune`. Run the tests before starting the server. Both use port 5530.

## Return to lead

- `npm ci`, typecheck, `npm run lint`, `npx eslint src` and the app build passed. Lint reported two existing hook warnings in AuthModal. npm audit listed 21 findings, including two critical, across existing package names. None of the new packages appeared in that list. No audit fixes attempted.
- The first suite passed 438/439. Another run timed out in NotationBoundary and the stock editor. NotationBoundary passed in the serial retry and in the next full run. After the cleanup review, the three-worker suite passed 438/439. The unchanged [98-groove undo test](../../src/editor/DrumletEditor.test.tsx#L9) took 90,102 ms against its 90,000 ms limit. `npm test -- src/editor/DrumletEditor.test.tsx` then passed all ten tests. **Final run with `VITEST_MAX_WORKERS=2 npm test` passed all 439 tests in 31 files.** No timeout or source changes.
- I ran orch-deslop, shortened the handoff and left the measured implementation unchanged. Both runs of the trial script passed. I compared the resulting JSON after removing elapsed times. Every image, prediction, highlight and failure matched.
- Scope check against the branch base and origin/main found only the owned paths. The ack and tested code are separate commits. This return is the only change after the tested SHA.
