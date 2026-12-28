# 0033-t0 • Reading rounded pads and the first ruled sheet

- Return from Codex gpt-6.3-astra xhigh to the lead, 2026-12-28
- [Dispatch and additions](2026-12-28-0033-t0-real-photo-tuning--lead-to-codex.md) · [Spec](../specs/0033-groove-sheet.md) · [Plan T0](../plans/0033-groove-sheet.md) · [Round 1](2026-12-28-0033-t0-sheet-trial--codex-to-lead.md)
- Ledger 0033 · Branch `orch/0033-t0-sheet-trial` · Private checks on 5531 · No PR
- Worktree `/home/shaun/.t3/worktrees/drumlet/t3-837e27a5-e711a42b164eefd1`
- Base `03f566209b3b6b2928c377ad73be8e49beff9d4e` · Ack `919ef24`, additions `e871a71`
- Tested candidate `554a6767a033be4f03e98d90c99bde5b0796961a`

## Return to lead

**Done for T0. Keep the rounded design.** It read 240/240 synthetic sheets and got 56,228/56,320 boxes right (99.837%). It highlighted all 92 errors. The old design missed small dots without warning and one photo failed to locate a corner. Trial checks passed. Real print and phone acceptance remains open.

I swapped the tested static build into `~/.local/state/drumlet-0033-trial/site/` and retained the former site at `site-r1/` beside it. SHA-256 readback matched all seven new and seven old files. I left the service, server script, certificates and photos alone and did not contact port 5530. Refresh the private trial page to load the new build.

## Goal and scope

Read ordinary pen and pencil marks, including a child's off-centre X. Keep existing sheets readable and give each new pad its own rounded outline. The changes cover `src/sheet/**`, `sheet-trial.html`, test scripts under `scripts/sheet-trial/**` and the two round 2 handoffs. App screens, player, packages, server, credentials, service and saved submissions stay as they were. GBrain page `projects/drumlet` supplied project context. The reference answers come from the dispatch.

## Proof of done

### Owner's ruled sheet — pass

Round 2 read 128/128 correctly. It highlighted 18, 19, 31, 39, 57, 81 and 86, seven in total. No mistakes went unflagged. Round 1 reproduced 122/128 correct with 40 highlights. It missed 2, 17, 23 and 65 and added 31 and 86. All six had highlights. I used the lead's 20-box key. The correction list differs on 2, 4 and 96.

The first few vertical rules sat up to 26 pixels (3.25 mm) left of the nominal grid on the straightened image. This put ink inside the old sampling window. Colour distinguished red pencil from grey print and also exposed colour just inside adjacent boxes. I used this one picture to diagnose those errors and tune the thresholds. Treat the entire improvement on it as in-sample. The implementation has no per-photo or per-box exceptions. The local Chromium check selected the file in place, allowed only local static assets and returned numeric results. It never pressed Send.

### Matched camera tests — pass on the new design

Each table cell gives **sheets read / tried · boxes correct · errors without a highlight · mean highlights per sheet**. Groups overlap. Pen and graphite are the dedicated children's sheets. Mixed includes faint graphite. Both designs use the new reader.

| Sample | Rounded | Ruled |
|---|---|---|
| All | 240/240 · 99.837% · 0 · 11.52 | 239/240 · 99.719% · 24 · 18.23 |
| Both read | 239/239 · 99.836% · 0 · 11.56 | 239/239 · 99.719% · 24 · 18.23 |
| Marked | 186/186 · 99.789% · 0 · 13.66 | 185/186 · 99.637% · 24 · 21.79 |
| Blank | 54/54 · 100.000% · 0 · 4.17 | 54/54 · 100.000% · 0 · 6.00 |
| Children’s marks | 42/42 · 99.726% · 0 · 26.69 | 42/42 · 99.351% · 24 · 48.50 |
| Pen | 6/6 · 99.787% · 0 · 23.83 | 6/6 · 99.503% · 2 · 49.17 |
| Graphite | 6/6 · 99.858% · 0 · 28.50 | 6/6 · 99.077% · 7 · 50.17 |
| Mixed | 54/54 · 99.700% · 0 · 14.17 | 54/54 · 99.645% · 0 · 18.56 |
| Red | 24/24 · 99.876% · 0 · 12.08 | 24/24 · 99.769% · 1 · 20.54 |
| Blue | 24/24 · 99.734% · 0 · 13.00 | 24/24 · 99.556% · 5 · 22.17 |
| Green | 24/24 · 99.769% · 0 · 13.67 | 24/24 · 99.556% · 6 · 21.04 |
| Orange | 24/24 · 99.876% · 0 · 10.92 | 23/24 · 99.677% · 1 · 19.26 |
| Yellow | 24/24 · 99.876% · 0 · 11.21 | 24/24 · 99.787% · 2 · 19.21 |
| Any curl | 78/78 · 99.781% · 0 · 13.97 | 78/78 · 99.678% · 11 · 21.50 |
| Horizontal displacement | 28/28 · 99.797% · 0 · 10.50 | 28/28 · 99.703% · 5 · 16.75 |
| Vertical displacement | 28/28 · 99.830% · 0 · 12.00 | 28/28 · 99.660% · 6 · 17.68 |
| Combined damage | 22/22 · 99.706% · 0 · 20.91 | 22/22 · 99.669% · 0 · 32.41 |

The rounded design beat the original 99.32% correct and 0.114% unflagged limits both overall and for each pencil and curl group. All 108 blanks read empty (25,344 boxes). The 239 returned ruled sheets had 56,098/56,256 correct and 24 errors without a highlight (0.043%). A 4-track Letter ruled sheet in shadow with orange pencil, seed 50148, returned the corner error. The comparison excludes its 64 boxes. All 24 unflagged errors on ruled sheets were small dots. The biggest error groups on rounded sheets were 29 erasures counted as hits, 25 faint pencil misses and 12 missed dots.

### Children's marks — pass on the new design

The generator draws small uneven Xs, ticks, dots, rings and single strokes away from the centre. Some touch the outline. Lines range from 0.30 to 0.49 mm before rounding to pixels. The table counts intended hits only. Every miss on rounded sheets had a highlight.

| Mark | Rounded hits | Ruled hits |
|---|---:|---:|
| All | 3,040/3,067 (99.12%) | 3,003/3,067 (97.91%) |
| X | 592/593 | 590/593 |
| Tick | 635/639 | 634/639 |
| Dot | 595/607 | 565/607 |
| Ring | 643/645 | 643/645 |
| Single stroke | 575/583 | 571/583 |

The 99% target is across all children's marks. Dots (98.02%) and single strokes (98.63%) fell below 99% on their own. By material, rounded hits were pen 434/437, graphite 448/450, red 416/418, blue 434/444, green 443/448, orange 436/440 and yellow 429/430.

### Tuning and regression checks

The first run on `96de111` found five false hits on three blank rounded sheets (50016, 50134, 50136), all highlighted. They were at the upper left corners of bar-start pads. A rectangular sample included a few pixels of the curved outline. I trimmed a small triangle from each sampling corner, keeping the rest of each edge for dots. These three images became regression cases.

All 54 new rounded blanks were clean at `97afc96`. Two of the new ruled blanks (70176, 70216) had one highlighted false hit each in deep shade with JPEG loss, noise, blur, uneven light and curl. Both registered weak colour alone with zero dark pixels. A weak colour difference now needs supporting evidence of ink to count as a hit. These two images joined the regression cases. All five regressions now return zero hits.

The final score set uses 240 pairs. It repeats the 186 marked pairs from seeds in 50000–50239, uses 48 blank pairs from 70000–70239 and replaces the six combined-damage blank pairs again with fresh seeds from 90000–90239. The 84 original tuning pairs (20000–20083) have different QR IDs. We rescored the marked cases after each blank fix. Each pair uses identical rotation, perspective, light, noise, curl and JPEG settings. Position and size follow the writable area, so the old tall boxes change the spacing.

Each design has six layouts. Each layout has one blank and one mixed sheet in each of nine conditions, three more sheets per coloured pencil, and seven sheets with children's marks. Mixed includes pen, faint graphite, fills, spills and erasures. An erasure is a rest and a spill counts only in its source box. Curl moves the picture sideways, vertically, or both in combined damage. The synthetic displacement is 1.5–3.25 mm before perspective. Blank sheets include warm and cool casts. Rates use returned boxes. Highlights are averaged over returned sheets.

### Alternating 12 MP reads — pass

[Timing runner](../../scripts/sheet-trial/timing.mjs), Chromium 156.0.8078.4 on the shared Linux host. I alternated two warmed tabs on the same 4000 × 3000 synthetic version 1 JPEG. The time runs from choosing the file through decode, reading and creating the overlay. Both readers returned 512 boxes every time. I discarded one cold scan per build.

| Build | 12 warm readings in order, ms | Median | Mean |
|---|---|---:|---:|
| Round 1 | 2404, 1864, 2340, 1321, 1165, 1893, 1942, 1736, 2170, 1802, 1486, 1389 | 1833 | 1792.7 |
| Round 2 | 3111, 2314, 1617, 962, 1112, 1393, 2340, 1017, 1275, 1008, 2055, 1249 | 1334 | 1621.1 |

The median fell 27.2% and the mean fell 9.6%, within the 10% slowdown limit. Variation is large. On the version 2 control, the three 4× CPU slowdown readings were 4033, 3999 and 3409 ms. These runs cannot settle the four-second phone target.

Scan loads 434,080 bytes gzipped and Print 181,924. On a flat JPEG of the 16-track sheet the first successful QR decode was at 560 px wide, then every tested width up to 2100 px. Round 1's different QR first decoded at 440 px and was reliable from 520 px. Very small images remain a risk. The sweep checks only whether the QR decodes.

### Print and old sheets — pass

The QR header selects version 1 for ruled sheets and version 2 for separate pads. The original printer comes from the round 1 commit via the [fixture loader](../../scripts/sheet-trial/fixtures.mjs). The [compatibility check](../../scripts/sheet-trial/compatibility.py) marked three positions on every track, including strokes ending in the new gaps, and compared every prediction. Both versions read 64/64, 128/128 and 512/512 on each paper size, 2,816/2,816 across 12 PDFs. The new layout caps A4 at 34 steps and Letter at 32, both at 17 tracks. The reader retains the old limits for version 1.

| Paper and tracks | Outside width × height, mm | Gap, mm |
|---|---:|---:|
| A4, 4 | 13.20 × 13.20 | 2 |
| A4, 8 | 13.00 × 13.00 | 2 |
| A4, 16 | 6.50 × 6.50 | 1 |
| Letter, 4 and 8 | 12.10 × 12.10 | 2 |
| Letter, 16 | 6.50 × 6.50 | 0.544 |

I measured a bar-start pad from each PDF at 40 px/mm with Poppler. The pitch uses the smaller available dimension per step or track. Every pad in a grid has the same outer side. Beat and bar outlines get darker and thicker towards the inside, leaving at least 6 mm clear even with a 0.25 mm stroke. The 4- and 8-track examples have 16 steps and the 16-track examples have 32.

### Correcting a reading

The original 8-track tap target measured 16.7 CSS px wide at a 390 px viewport. A neighbouring tap was plausible. We cannot infer which wrong taps were accidental. The photo and buttons now use the same measured boundaries. On the owner’s photo, I compared the overlay edges to local print contrast peaks within ±12 image pixels. Across 256 edges per axis, counting shared edges twice, median absolute error was 0 px and the 95th percentile was 1 px on both axes. The largest discrepancies were 10 px on a vertical rule and 1 px on a horizontal rule. Box 18 enlarged to 51 CSS px. Correcting and undoing it left 17 unchanged, with no Send. On small boxes, the first tap centres and enlarges the area without changing the answer. A correction identifies the track, step and resulting state. Keyboard activation still corrects directly.

On Chromium 156 and WebKit 26.6 at 390 × 844, scale 2, I downloaded all six sheets and a three-page custom PDF. The rotated 512-box example enlarged to at least 47 CSS px per target. A second tap changed only the selected box, undo restored 512, another tap corrected it again, and Play and Stop changed state. Only Send posted the synthetic image. The throwaway server saved exactly correction 0. No browser errors. Turns of 90°, 180°, 270° and EXIF orientation 6 preserved the readings.

## Decisions made

- [Alignment and marks](../../src/sheet/marks.ts) trace a path through single rules or paired outlines in both directions. A penalty for abrupt displacement lets neighbouring divisions guide the path through a fill. Local paper colour provides the baseline for pencil colour. A shallow mark needs a stronger stroke meeting it across the same edge to be discounted. Ambiguous extensions get a highlight.
- [Projection](../../src/sheet/locate.ts) samples the original colour pixels directly and computes grey only where needed. The viewer retains colour. The upload schema stays compatible with the original server.
- A build now stages outside the served directory. The isolated checks use a temporary HOME. Keep the trial private. No app deployment, merge or publication.

## Repository checks — pass

`npm ci`, typecheck, lint, ESLint on src, build and the final 439 tests in 31 files passed. Lint still reports two hook warnings in AuthModal. npm reported 21 audit findings including two critical. The package files did not change in this round. The build still warns about large chunks.

Earlier suite runs on the loaded host passed 433, 436 and 438 tests. Failures included timeouts in the catalogue, undo and notation tests, a missing getBBox after the notation timeout, and two full-view close waits. A full serial run then passed 439/439. I repeated it after the last colour change. That run passed 439/439 in 377.73 s. No test source outside the trial, test deadlines or suite configuration changed.

I ran orch-deslop, removed the single-process fixture pool and temporary diagnostics, reviewed the prose and reran verification. The diff from `03f5662` stays within the task's files. The full diff from main also includes round 1's package changes and server. Only this return follows the tested code.

## Verify with

```bash
npm ci
npm run typecheck && npm run lint && npm run build
VITEST_MAX_WORKERS=1 NODE_OPTIONS="--max-semi-space-size=64" npm test
export TRIAL_DIR="$(mktemp -d)"
TRIAL_WORKERS=1 bash scripts/sheet-trial/check.sh score
R1_SITE="$HOME/.local/state/drumlet-0033-trial/site-r1" bash scripts/sheet-trial/check.sh timing
git diff --stat 03f5662...HEAD
```

## Open questions and follow-ups

Ask the owner to print a new A4 8 × 16 at actual size and photograph it blank first. Then add small thin Xs, ticks, dots, rings and single strokes in graphite and light colours, including a few on an edge and across a gap. Leave their neighbours blank. Take the same sheet flat and on a lap. Record the intended boxes before correcting. Next try the 16 × 32 sheet for the smaller pads and denser QR. Capture the phone times and check whether tapping the enlarged view feels accurate.

For the lead to record in GBrain if confirmed on paper, a four-corner projection can still leave 3 mm of local error. Reuse the actual printed outlines for the overlay and test both directions of curl. The owner still needs to establish real-world accuracy and phone speed before approving the spec.
