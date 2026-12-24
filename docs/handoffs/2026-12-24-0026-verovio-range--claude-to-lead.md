# Handoff: 0026 — Keep Verovio below 6.5.0 (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0026 · **Spec and plan:** none (quick lane)
- **Dispatch:** [lead → claude](2026-12-24-0026-verovio-range--lead-to-claude.md)
- **Branch:** orch/0026-verovio-range · **Worktree:** /home/shaun/.t3/worktrees/drumlet/t3-76aab2da-49db57bef1cfe8e0
- **Status:** open

## Return

- **Outcome:** done. The note-timing part of `check:embed` failed on this machine and is left to CI.
- **Commits:** 7d9a8bf (ack), 8b5e972 (change)
- **What changed:** `verovio` is `>=6.2.0 <6.5.0` in both `package.json` files and the lock file. The `overrides` pins are gone from `scripts/pack-smoke.mjs` and `scripts/astro-host.mjs`. One line in `CHANGELOG.md`. The package README states no pin or range, so it is unchanged.

## Proof of done

Tested SHA 8b5e972, Node 26.12.0, npm 11.20.0, headless Chromium 1248. Load average on the 12-core machine was 13 to 60 during the browser runs.

- **Packed hosts install 6.4.1 with no pin** — pass. A temporary probe read `node_modules/verovio/package.json` in the packed Vite host and in the Astro host: 6.4.1 in both.
- **Worker draws the score in Petaluma** — pass. `node scripts/astro-host.mjs`: Astro 7.5.3 build and dev server, 4 bars in Petaluma from the worker. `checkWorkerScore` on the packed Vite production host also passed.
- **Fallback works** — pass, from a modified copy of `check:embed` (below). "Score worker failures: refused by the browser, file blocked, crash during a job, no answer: two scores each, playback carries on".
- **6.5.0 fails the font check** — pass. Packed host in a temporary folder with `overrides: { verovio: '6.5.0' }`: installed 6.5.0, `checkWorkerScore` failed with "the score uses Petaluma". The same probe without the override passed on 6.4.1.
- **Lock diff is only the range** — pass. Two `verovio` range lines; the locked version stays 6.2.0.

### Verify commands

- `npm ci && npm run typecheck && npm run lint && npm run build && npm test && npm run build:lib && npm run verify:lib && npm run smoke:pack` — pass (424 tests in 30 files).
- `node scripts/astro-host.mjs` — pass.
- `npm run check:embed` — **fail**, twice, in "Full view: note timing": `made-8x8 at 1x, close: 2 notes submitted late, by up to 35 ms`, then `13 notes … up to 65 ms`. The script stops there.

### What ran in place of the rest of `check:embed`

Temporary copies of the script, deleted afterwards. The committed check is unchanged.

1. Both timing calls skipped, Full view checks in parallel as committed: `checkFullViewAccess` timed out after 15 s waiting for the Full view score (`made-8x8`, 375x812).
2. Both timing calls skipped, the eight Full view checks one at a time: every check passed on 6.4.1, including the dev server.
3. Timing only, with and without a 6.2.0 override. Full view timing failed on both: 2 late notes on 6.4.1, 4 on 6.2.0. The late notes are not specific to 6.4.1. Notation timing did not finish within the 280 s limit I set, so it has no result on either version.

**Still to check in CI:** all of `check:embed` as committed, including both timing parts and the parallel Full view checks. I did not run the run-1 timeout against 6.2.0, so load is the likely cause but not proven.

## Decisions made

- No new assertion on the installed Verovio version. The Petaluma check already catches the failure that matters.

## Out-of-scope issues found

- None.

## Follow-ups

- The upper bound stays until the font loading moves off `fontAddCustom`.

## For GBrain (lead to promote)

- Verovio 6.5.0 draws the score but ignores the custom font: no error, only the Petaluma glyph check fails.
