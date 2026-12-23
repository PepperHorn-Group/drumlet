# Plan 0024: Notation without a gap in the sound

- **Spec:** ../specs/0024-notation-worker.md
- **Base:** `orch/0023-t1-full-view` @ `e4961b001ae18990ac91b5b7c6eb481a86429ec5` (PR #65). The PR for this item targets that branch.
- **Verification (whole item):** `npm ci && npm run typecheck && npm run lint && npm run build && npm test && npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route`

## Approach

Split `renderDrumStaff` in two:

1. **Engine job (worker).** Input: render options, font and bar ranges. It builds the MEI, sets Verovio's options, loads and renders. Output: one SVG string per range. It has no DOM access. Keep it a plain function that takes a toolkit, so the worker, the fallback and the tests share it.
2. **Placing (main thread).** Insert the SVG, read positions, colour it and add headings. Split this into tasks of at most about 30 ms at 4x slowdown, with a real gap between them (`src/player/afterFrame.ts` has one that worked in 0023).

`renderDrumStaff` keeps its signature and result, so `NotationView` and the app barely change.

- **One shared worker**, created on first use, or when `prefetchNotation` runs. Never at import time, because hosts render on a server.
- **Jobs carry an id.** An aborted job's result is dropped. A queued job that was aborted never runs. Two players at once both get their own score.
- **The font** loads once, on the main thread through `loadPetaluma` (the library build swaps its URL), and goes to the worker once.
- **Fallback:** if the worker fails to start, errors, or doesn't report ready in time, run the same job on the main thread through a dynamic import. The next page load tries the worker again. Pick the time limit from measurements. A slow phone's first start took about 5 s here at 4x.
- **The score appears in one go.** Don't show a half-coloured score. Build it out of sight, but where it can still be measured.

## Verification risks

1. **Packaging decides this plan, so prove it first.** Verovio is an external dependency of the package, so the worker file imports it by name and the host's bundler has to bundle the worker. Before anything else, build a minimal worker in the package and show it draws a score in: the packed Vite host (`scripts/pack-smoke.mjs`) built and in dev mode, and an Astro 7 host built and in dev mode. Dev mode matters because Vite pre-bundles dependencies there, which can break the worker's URL. If dev mode needs the fallback, that's acceptable: say so in the README. **If a production build needs host configuration, stop and report.**
2. **The 100 ms budget at 4x.** `getBBox` forces layout of the whole score. If the first call alone goes past the budget with 1,024 pads, report the numbers against AC2. Consider placing the score bar line by bar line.
3. **Memory and size.** Bundling Verovio for both the worker and the fallback puts it in the host's build twice. Confirm that a page only downloads one of them when the worker works.

## Tasks

### T1: Worker engine and sliced placing
- **Depends on:** 0023-t1 (PR #65)
- **Kind:** arch · **Risk:** high
- **Route:** arch (alt), because Codex is out of usage until 2026-12-27
- **Owns:** `src/notation/**`, `src/components/notationPrefetch.ts` and its tests, `src/components/NotationView.tsx` and its tests, `src/player/useFullView.ts`, `src/player/FullView.tsx` and `src/player/DrumletPlayer.tsx` (only where they work around the slow engine, plus tests), `packages/drumlet-player/vite.config.ts`, `packages/drumlet-player/scripts/verify-dist.mjs`, `packages/drumlet-player/README.md`, `CHANGELOG.md`, `scripts/pack-smoke.mjs`, `scripts/player-embed.check.mjs`
- **Do not touch:** `src/audio/**`, `src/editor/**`, the package version (0.4.0 is unreleased), dependencies, `.github/**`
- **Acceptance:** AC1 to AC6, plus:
  - A1. The timing check gains the first switch to notation, with the engine not yet started, in the message and the full view. It fails on `e4961b0`.
  - A2. `verify:lib` still proves that Verovio is never in the static entry, and now checks both the worker and the fallback.
  - A3. Workers are requested from the same origin, with no `blob:` or `data:` URL. crf-staff's report-only policy lists `worker-src 'self'`.
  - A4. After the player is removed, a late worker answer does nothing and throws nothing.
- **Verify:** the whole-item commands
- **Notes:** The engine-start split in `NotationView` (`splitStart`) and the copied score in the message (`preview`) work around the slow engine. Remove a workaround only if the timing and height checks still pass without it. Leaving one in is fine.

## Merge order

PR #65, then this one, both before the 0.4.0 release. Neither merges until both are approved and the owner has done the phone check.
