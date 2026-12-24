# Handoff: 0024 — Notation without a gap in the sound (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0024 · **Spec:** docs/specs/0024-notation-worker.md · **Plan:** docs/plans/0024-notation-worker.md (T1, revision 2)
- **Dispatch:** docs/handoffs/2026-12-24-0024-notation-worker--lead-to-claude.md
- **Branch:** orch/0024-notation-worker
- **PR:** in the PR list for this branch, against `orch/0023-t1-full-view`
- **Base commit:** e4961b0 (PR #65)

## Return

- **Outcome:** done. All pre-merge checks pass on `b036790`. The owner's phone check is still to do.
- **Commits:** e4961b0..b036790, plus this handoff.

### Read this first

1. **Verovio 6.5.0 breaks our score font.** It came out on 2026-12-20 and drops the `fontAddCustom` option, which loads Petaluma. The package asks for `^6.2.0`, so a fresh install gets 6.5.0 and draws scores in another font. The base commit does the same, and 0.3.0 on npm has the same range. I can't change dependencies, so the test hosts pin Verovio to the version in our lock file (6.2.0). **That pin hides the problem from CI.** I suggest `>=6.2.0 <6.5.0` before 0.4.0. 6.4.1 still contains the option, but I haven't drawn a score with it.
2. **The timing check is strict and can fail on a busy machine.** The final code has one full pass. Its smallest margin is 12 ms, for 256 pads in Paged at 4x. Earlier runs are listed under "Timing".

### What changed

- One web worker per page runs Verovio for every player. The package ships a 0.3 kB worker file that imports `verovio` by name, and the host bundles it. No Vite or Astro setup is needed.
- If the worker can't start, fails or doesn't answer, every waiting job moves to the same engine in the page. The page doesn't try the worker again until it reloads.
- The page adds the score to a hidden SVG bar by bar, with gaps for the note timer, and then shows it in one go. The copy in the message is added the same way.
- The last score stays on screen while a change is drawn.
- Closing the full view before its score is ready drops that score. The message keeps Grid until Stop, as it already did after a fast close.
- `NotationView` no longer starts the engine separately (`splitStart`). The copied score in the message (`preview`) stays.

### Proof of done

Environment, unless noted: Chromium headless shell 1248, 375 × 812, 200 BPM, 12-core shared WSL machine, Node 26.12.0, Verovio 6.2.0. Tested SHA: `b036790`.

| Criterion | Result | Check and evidence |
|---|---|---|
| AC1 | pass | `check:embed --stress`. No late notes at 1x, first or later. Least margin 54 ms with 64 pads, 55 ms with 1,024 |
| AC2 | pass | Same run. 64 pads at 4x: at least 41 ms to spare. 1,024 pads at 4x: at most one burst, up to 16 ms late |
| AC3 | pass | Same run. Closing after a change: at least 61 ms to spare with 64 pads at 1x, 54 ms at 4x, and 61 ms with 1,024 at 1x. Paged, 256 pads at 4x: 16 ms |
| AC4 | pass | `node scripts/notation-parity.mjs e4961b0`: 98 grooves match, wrapped and endless |
| AC5 | pass | `check:embed`, "Score worker failures" |
| AC6 | pass | `smoke:pack`, `astro-host.mjs`, `verify:lib`. The static entry is 30,579 of 30,716 bytes. The existing height checks pass. No public export changed |
| A1 | pass | The cases above, with the stress cases behind `--stress`. The default run covers 1,024 pads at 1x, 64 at 4x and Paged. The first change fails on `e4961b0` in all seven default cases |
| A2 | pass | `verify:lib`. It rejects a planted Verovio copy in `dist/assets/`, a missing worker file, and a static Verovio import in the notation chunk |
| A3 | pass | `check:embed`: one worker request, same origin, nothing before notation is needed, and the fallback engine is never requested |
| A4 | pass | `check:embed`, "Player removed during its score", both while the worker engraves and while the page draws. Unit tests cover late answers |
| A5 | pass | The AC4 script, committed, in a real browser |
| A6 | pass | Constructor throws, file blocked, crash during a job, loaded but never answers. Two players each. Both scores appear and playback carries on. The crash and the silence come from a stand-in worker script |
| A7 | pass | Vite 8.0.3 build in `smoke:pack`, build and dev server in `check:embed`. Astro 7.5.3 build and dev server in `scripts/astro-host.mjs`. Each draws 4 bars in Petaluma from the worker |

The whole-item commands all pass on `b036790`: `npm ci`, typecheck, lint (0 errors, 2 existing warnings in AuthModal), build, 424 unit tests, `build:lib`, `verify:lib`, `smoke:pack`, `check:embed` and `check:embed-route`.

**Not run:** WebKit, Firefox and a real phone.

### Must not break

**Timing.** `node scripts/player-embed.check.mjs --timing`, this branch's check run on both builds. "To spare" is how early the latest note was. Each action needs three trials with a healthy control.

| First change to notation | `e4961b0`: fails | `b036790`: passes |
|---|---|---|
| Message, 1,024 pads, 1x | 467 ms late | 72 to 77 ms to spare |
| Full view opened in Grid, 1,024 pads, 1x | 489 ms late | 65 to 77 ms to spare |
| Full view opened in Notation, 1,024 pads, 1x | 688 ms late | 64 to 71 ms to spare |
| Message, 64 pads, 4x | 2,278 ms late | 49 to 63 ms to spare |
| Full view opened in Grid, 64 pads, 4x | 3,040 ms late | 54 to 71 ms to spare |
| Full view opened in Notation, 64 pads, 4x | 2,514 ms late | 41 to 56 ms to spare |
| Full view opened in Grid, Paged, 256 pads, 4x | 2,448 ms late | 35 to 66 ms to spare |

**Same score.** `node scripts/notation-parity.mjs e4961b0` compares the SVG and the step positions of both builds. It passes. The script also recolours one note in each of the 196 scores and requires the comparison to fail, which it does every time. I didn't build a version with a wrong colour in the source.

### Timing

The spec's table, before and after, in ms. "Before" is the spec's single run at `e4961b0`. "After" is the mean of two runs of the final notation code with timers added.

| Step | 64 pads, 1x, first | 1,024 pads, 1x, first | 1,024 pads, 4x, first | 1,024 pads, 4x, later | Now runs in |
|---|---|---|---|---|---|
| Waiting for the engine | 454 → 688 | 331 → 675 | 1,515 → 682 | 0 → 0 | worker |
| Loading the font into it | 700 → 542 | 694 → 505 | 3,335 → 539 | 216 → 0 | worker |
| Reading the music (`loadData`) | 23 → 22 | 87 → 31 | 328 → 30 | 249 → 17 | worker |
| Writing the SVG | 33 → 32 | 73 → 52 | 268 → 61 | 147 → 29 | worker |
| Placing the SVG in the page | 1 → 11 | 16 → 23 | 40 → 89 | 58 → 93 | page, bar by bar |
| Measuring and colouring it | 16 → 7 | 104 → 15 | 361 → 68 | 349 → 50 | page, bar by bar |
| First paint | 4 → 3 | 15 → 3 | 76 → 26 | 58 → 21 | page |

- Chromium's 4x slowdown doesn't seem to reach the worker, so its rows at 4x look faster than a slow phone would be. That delays the score, not the notes.
- "Waiting for the engine" now includes downloading and reading the worker file, about 400 ms.
- Placing now includes layout, which used to count as measuring. Styling the finished score before it shows isn't in the table. It took about 40 ms at 4x in traces, over the plan's aim of 30 ms per task.
- The page takes 290 to 350 ms from the worker's answer to the finished score with 1,024 pads at 4x, gaps included.

Runs that failed before the final code, and what I did:

| Commit | Late | Cause and change |
|---|---|---|
| before fd85101 | Paged, 256 pads, 4x, later change: one note by 11 ms | Styling and painting shared a frame. They are separate now |
| fd85101 | Opened in Notation, 64 pads, 4x, first change: four notes by 4 ms | Not found. Six repeats had 50 ms or more to spare, and it passed in every later run |
| before 5485d37 | Closing while the score is drawn, 64 pads, 4x: four notes by 8 ms | The score and the grid appeared at once. The unfinished score is dropped now |
| 5485d37 | Paged, 256 pads, 4x, closing while the score is drawn: one note by 12 ms | Probably load. It had 47 ms or more to spare in six repeats on the final code |
| 5485d37 | Opened in Notation, 1,024 pads, 4x, first change: two bursts | I had added an inherited style that restyled every note as the score appeared. Removed |

- With 1,024 pads at 4x, closing from Grid is 53 to 103 ms late on `e4961b0` too. The spec leaves that out, so the check doesn't time closing during drawing there.
- With 1,024 pads at 4x, going back from Notation to Grid in the message was 199 to 287 ms late in one early run. That is outside the spec.

### CI failure on PR #65 (added after the merge)

[Run 51473617449](https://github.com/PepperHorn-Group/drumlet/actions/runs/51473617449/job/159068703999): `checkFullViewFollow` waited 15 s for the full view's score, which was in the page but still hidden.

**Cause: the check's own load.** `checkFullView` opened about a dozen pages at once, and each started its own score engine. On four cores the engines held each other up. Placing neither stuck nor restarted: each logged page inserted each score once.

I ran the same eight checks together with `taskset -c 0-3`, on a machine that other jobs kept busy:

| Pages at once | Follow check | Tap to visible score |
|---|---|---|
| All (as before) | failed in 3 of 3 rounds | 12.6 to 15.2 s, or no score within 15 s |
| One per core | passed in 3 of 3 rounds | 6.8 to 9.7 s |

One failure printed the same error as CI, `3 × locator resolved to hidden <svg>`. In that round the engine's first score took 7 to 8 s, the second came 10 to 13 s after the tap, and placing took 2 to 3 s.

**Changes, both in `scripts/player-embed.check.mjs`.** No timeout or assertion changed, and no app or package code.

1. `withMessage` opens no more pages at once than there are cores.
2. `checkFullViewReturn` failed in the same rounds, with and without the first change. It needs the last page to be playing when the view has closed. That page lasted 1.2 s at 200 BPM, and closing took 4 to 7 s under this load. That one case now plays at 40 BPM, where the page lasts 6 s. In a trial with 60 BPM it passed twice, and 200 BPM failed twice.

**Is placing too slow for a member?** 16 bars, 8 tracks, playing, with about 30% of the CPU idle. I couldn't get a quiet machine, so these are upper figures.

| | Placing | Tap to score | Tap to score on `e4961b0` |
|---|---|---|---|
| 1x, first | 0.3 to 0.5 s | 2.1 to 2.5 s | 3.5 to 4.3 s |
| 1x, later | 0.2 to 0.3 s | 0.5 to 0.7 s | 0.8 to 1.6 s |
| 4x, first | 2.2 to 3.1 s | 5.3 to 7.9 s | 14.1 to 14.9 s |
| 4x, later | 2.4 to 3.3 s | 3.7 to 4.8 s | 6.4 to 7.8 s |

The score arrives sooner than before in every case, so I left placing alone. Shorter gaps would risk late notes. The 4x slowdown doesn't seem to reach the worker, so a real slow phone waits longer than this for the first score.

**Checks on `6fa3358`:**

- The eight parallel checks, including the one that failed: 5 of 5 rounds pass on four cores.
- `npm ci`, typecheck, lint, build, 424 unit tests, `build:lib`, `verify:lib`, `smoke:pack` and `check:embed-route` pass.
- `check:embed` without its timing checks passes on four cores.
- **`check:embed` with timing has not passed on this commit.** The one full run failed an existing Grid case, "close", by 44 ms with 1% of the CPU idle. `src` and `packages` are the same as in `b036790`, which passed it in full. CI has to confirm it.

### Decisions made

- **One timer for the worker, not one for each job.** The worker gets one job at a time and always owes an answer while the timer runs. When the timer ends, every waiting job moves to the page, so no job can hang.
- **The limits are 60 s to load and 15 s to answer.** A slow connection needs time to download Verovio, and a failed download is reported at once. A cold start took about 5.5 s at 4x in the page.
- **Bar by bar, not system by system.** The first `getBBox` took 64 to 96 ms with 1,024 pads at 4x, over the plan's 50 ms.
- **Verovio's random ids, attribute order and spaces between parts** are ignored in the parity check.
- Nothing I settled earlier conflicts with revision 2.

### Out-of-scope issues found

- The Verovio 6.5.0 problem above.
- An Astro page that uses `client:load` logs React hydration error 418. `e4961b0` does the same. `client:only="react"` doesn't.

### Follow-ups

- Limit the Verovio range, then drop the pin in the test hosts.
- Phone check by the owner: change to notation while a groove plays, in the message and in the full view.
- `check:embed` takes about 8.5 minutes without `--stress` and 12.5 with it.

### For GBrain (lead to promote)

- Vite's library build bundles a worker's dependencies even when they are external. To ship a small worker, make it a library entry and write `new URL("./worker.js", import.meta.url)` into the output yourself.
- In dev mode, Chromium lists a module worker's own imports among the page's resources.
- Hide an element you will measure with properties that aren't inherited. Removing an inherited one restyles everything inside it.
- GBrain page used: `projects/drumlet`.
