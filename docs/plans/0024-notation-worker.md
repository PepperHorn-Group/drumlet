# Plan 0024: Notation without a gap in the sound

**Revision 2** (2026-12-24), after review r1 by DeepSeek V4.1 Flash: REVISE with six findings, all accepted. Finding 5 is handled differently from what it proposed (see "Verification risks" 1).

- **Spec:** ../specs/0024-notation-worker.md
- **Base:** `orch/0023-t1-full-view` @ `e4961b001ae18990ac91b5b7c6eb481a86429ec5` (PR #65). The PR for this item targets that branch.
- **Verification (whole item):** `npm ci && npm run typecheck && npm run lint && npm run build && npm test && npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route`

## Approach

Split `renderDrumStaff` in two:

1. **Engine job (worker).** Input: render options, font and bar ranges. It builds the MEI, sets Verovio's options, loads and renders. Output: one SVG string per range. It has no DOM access. Keep it a plain function that takes a toolkit, so the worker, the fallback and the tests share it.
2. **Placing (main thread).** Insert the SVG, read positions, colour it and add headings. Split this into tasks of at most about 30 ms at 4x slowdown, with a real gap between them (`src/player/afterFrame.ts` has one that worked in 0023).

`renderDrumStaff` keeps its signature and result, so `NotationView` and the app barely change.

- **One shared worker**, created on first use, or when `prefetchNotation` runs. Never at import time, because hosts render on a server.
- **Jobs carry an id and settle exactly once.** An aborted job's result is dropped. A queued job that was aborted never runs. Two players at once both get their own score.
- **Every job has a time limit** that covers starting, queueing and drawing, not just the worker's start. If a job times out or the worker fails, terminate the worker, don't use it again on that page, and move every waiting job to the fallback. Late messages are ignored.
- **Placing takes the same abort signal** and checks it between steps. On abort or removal it takes out its hidden element and does no more work.
- **No static Verovio import on the main thread.** The module `NotationView` imports must not reach `verovio` statically. Only the worker and the fallback's `import()` may.
- **The font** loads once, on the main thread through `loadPetaluma` (the library build swaps its URL), and goes to the worker once.
- **Fallback:** run the same job on the main thread through a dynamic import. The next page load tries the worker again. Pick the time limit from measurements. A slow phone's first start took about 5 s here at 4x.
- **The score appears in one go.** Don't show a half-coloured score. Build it out of sight, but where it can still be measured.

## Verification risks

1. **Packaging decides this plan, so prove it first.** The review showed that a worker in a package works in Vite 8 and Astro 7 hosts with no configuration, built and in dev mode. But with Vite's library build, Verovio ended up inside our own worker file (7.9 MB), although it's listed as external. That has three costs: our MIT package would ship LGPL code, its Verovio could differ from the fallback's, and a host's dev server turned the file into a 65 MB response that took about 5 s.
   - **Preferred:** ship a small worker file that imports `verovio` by name, and let the host bundle it. Prove it in the packed Vite host and an Astro 7 host, each built and in dev mode, and draw a real score with Petaluma.
   - **If only the bundled worker works in a production build, stop and report.** Shipping Verovio inside the package is a licensing choice for the owner.
2. **The 100 ms budget at 4x.** `getBBox` forces layout, and the first call lays out everything inserted so far. Measure this right after the packaging proof, with 1,024 pads at 4x. If the first call goes past about 50 ms, insert the score one system at a time (one chunk of bars at a time when endless) into the same hidden SVG, and measure each before adding the next. The nested viewBox and transforms stay as Verovio wrote them, so positions don't change. If that still can't meet AC2, stop and report the numbers.
3. **Memory and size.** Bundling Verovio for both the worker and the fallback puts it in the host's build twice. Confirm that a page only downloads one of them when the worker works.

## Tasks

### T1: Worker engine and sliced placing
- **Depends on:** 0023-t1 (PR #65)
- **Kind:** arch · **Risk:** high
- **Route:** arch (alt), because Codex is out of usage until 2026-12-27
- **Owns:** `src/notation/**`, `src/components/notationPrefetch.ts` and its tests, `src/components/NotationView.tsx` and its tests, `src/player/useFullView.ts`, `src/player/FullView.tsx` and `src/player/DrumletPlayer.tsx` (only where they work around the slow engine, plus tests), `packages/drumlet-player/vite.config.ts`, `packages/drumlet-player/scripts/verify-dist.mjs`, `packages/drumlet-player/README.md`, `CHANGELOG.md`, `scripts/pack-smoke.mjs`, `scripts/player-embed.check.mjs`, and new `scripts/notation-parity.mjs` and `scripts/astro-host.mjs`
- **Do not touch:** `src/audio/**`, `src/editor/**`, the package version (0.4.0 is unreleased), dependencies, `.github/**`
- **Acceptance:** AC1 to AC6, plus:
  - A1. **Timing cases.** Each starts from a fresh page with the engine not yet started, then repeats warm: the message, the full view opened in Grid, and the full view opened in Notation. 64 and 1,024 pads at 1x and 4x. Closing is timed after a change to notation for AC3's cases, and while the score is still being placed. The check asserts no late notes, except that 1,024 pads at 4x allows one burst of at most 100 ms. Run the cases needed to guard AC1 to AC3 in `check:embed`. The slowest stress cases can sit behind a flag if CI time grows too much, but run them all once and record the results. The first-switch check fails on `e4961b0`.
  - A2. `verify:lib` proves that Verovio is never in the static entry, that the notation chunk doesn't import it statically, and that both the worker file and the fallback exist. The current script only reads top-level JavaScript files, so a worker under `assets/` would be missed.
  - A3. `check:embed` finds the worker's request, and asserts the same origin, no `blob:` or `data:` URL, and no request before notation is first needed. When the worker works, the fallback's Verovio is never downloaded. crf-staff's report-only policy lists `worker-src 'self'`.
  - A4. After the player is removed, a late worker answer does nothing and throws nothing. Removal while the score is being placed leaves nothing behind.
  - A5. **Same score (AC4).** A committed script compares SVG and step positions between two builds in a real browser, for all 98 stock grooves, wrapped and endless. jsdom can't measure positions. Run it once against `e4961b0`. It doesn't need to run in CI.
  - A6. **Failures (AC5).** Browser cases for a constructor that throws, a blocked worker file, a crash during a job, and a worker that reports ready and then never answers, each with two players. The score appears through the fallback and playback carries on.
  - A7. **Hosts (AC6).** The Vite proof stays in `smoke:pack`. The Astro proof, built and in dev mode, is a committed script that isn't part of CI.
- **Verify:** the whole-item commands
- **Notes:** The engine-start split in `NotationView` (`splitStart`) and the copied score in the message (`preview`) work around the slow engine. Remove a workaround only if the timing and height checks still pass without it. Leaving one in is fine.

## Merge order

PR #65, then this one, both before the 0.4.0 release. Neither merges until both are approved and the owner has done the phone check.
