# Handoff: 0026 — [quick] Limit the Verovio range (lead → claude)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Ledger:** 0026 (was S60) · **Spec and plan:** none (quick lane)
- **Branch:** orch/0026-verovio-range · **Worktree:** created by T3 · **Base commit:** a64e80425102148f67fa223ee1037c5147152694 or later on main
- **Status:** acked

## Goal

A fresh install of the player package never picks Verovio 6.5.0 or later. That version drops `fontAddCustom`, the option that loads our score font. The owner approved this dependency change on 2026-12-24 ("limit Verovio").

## Scope

- **In:**
  - `verovio` becomes `>=6.2.0 <6.5.0` in `packages/drumlet-player/package.json` and in the root `package.json`, with a matching `package-lock.json`. Keep the locked version at 6.2.0 unless npm insists.
  - Remove the Verovio pin (`overrides`) in `scripts/pack-smoke.mjs` and `scripts/astro-host.mjs`, so those hosts install what a real host would (6.4.1 today).
  - One line under 0.4.0 in `CHANGELOG.md`, and the package README wherever it mentions the pin or range.
- **Out:** the package version, any other dependency, and source code.
- **Files you own:** the ones above, plus your handoff files.

## Acceptance criteria

- [ ] The packed hosts install 6.4.1 with no pin, the worker draws the score in Petaluma, and the fallback works.
- [ ] A test host with Verovio forced to 6.5.0 fails the font check. Run it once in a temporary folder and record the result, so we know the check would catch this.
- [ ] `git diff` on the lock file shows only the range change.

## Verify with

`npm ci && npm run typecheck && npm run lint && npm run build && npm test && npm run build:lib && npm run verify:lib && npm run smoke:pack`, then `npm run check:embed` and `node scripts/astro-host.mjs`.

The browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. The timing part of `check:embed` can fail when this shared machine is busy. If only that part fails, say so and leave it to CI. Don't change the check.

## Receiver ack

Limit `verovio` to `>=6.2.0 <6.5.0` in the root and player `package.json` and the lock file, keep 6.2.0 locked, drop the two test-host `overrides` so packed hosts resolve 6.4.1, and note it in the CHANGELOG (and README if it states a range). Prove once, in a temporary folder, that 6.5.0 fails the Petaluma check. No questions.

---
## Return
