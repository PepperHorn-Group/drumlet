# Spec 0024: Notation without a gap in the sound

- **Status:** approved. The owner said "Fix the notation skip first, start now" on 2026-12-24. The lead set the acceptance criteria.
- **Ledger:** 0024 (was S55) · **Blocks:** the 0023 full view release (player 0.4.0)

## Problem

Switching to notation while a groove plays makes notes late. The score engine starts, loads its font and draws on the browser's main thread. The player schedules sound only 100 ms ahead, from that same thread.

Measured on 2026-12-24 at `e4961b0` (one run per case, Chromium 1248, shared machine), in ms:

| Step | 64 pads, 1x, first | 1,024 pads, 1x, first | 1,024 pads, 4x slowdown, first | 1,024 pads, 4x, later |
|---|---|---|---|---|
| Waiting for the engine | 454 | 331 | 1,515 | 0 |
| Loading the font into it | 700 | 694 | 3,335 | 216 |
| Reading the music (`loadData`) | 23 | 87 | 328 | 249 |
| Writing the SVG | 33 | 73 | 268 | 147 |
| Placing the SVG in the page | 1 | 16 | 40 | 58 |
| Measuring and colouring it | 16 | 104 | 361 | 349 |
| First paint | 4 | 15 | 76 | 58 |

The first four rows can leave the main thread. The last three can't, because they need the page.

## What changes

- The engine runs in a web worker, one per page, shared by every player.
- The main thread places, measures and colours the score in small steps, so the sound timer keeps running between them.
- If a worker can't start or fails, notation still works the way it does now.
- The score looks the same.

## Acceptance criteria

- **AC1:** At normal speed, no note is late when switching to notation during playback, first time or later, with 64 or 1,024 pads. This holds in the message and in the full view, and when the full view opens in notation.
- **AC2:** The same at 4x slowdown with 64 pads. With 1,024 pads at 4x, at most one burst, no more than 100 ms late.
- **AC3:** Closing the full view after a change to notation submits no late notes at 1x or 4x with 64 pads, or at 1x with 1,024. This includes the paged case the owner accepted on 2026-12-21.
- **AC4:** The score and its playhead positions match the current ones for all 98 stock grooves, wrapped and endless.
- **AC5:** Notation works when the worker can't start, crashes or never answers. The player keeps playing in each case.
- **AC6:** The packed package builds and shows notation in Vite and Astro hosts with no new setup. Player height, public API and the 30,716-byte limit on the static entry don't change.

## Out of scope

Scheduling sound further ahead, the look of the score, S58 (clipped names) and S59 (stale groove).
