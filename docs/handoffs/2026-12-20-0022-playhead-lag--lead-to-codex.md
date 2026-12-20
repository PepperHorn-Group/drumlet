# Handoff: 0022 — Playhead highlight keeps up with the sound (lead → codex)

- **Date:** 2026-12-20
- **Type:** quick
- **Ledger:** 0022
- **Branch:** orch/0022-playhead-lag · **Worktree:** created by T3
- **Base commit:** 6875a9056bb2fdf02ccca09721a45fd2d29887b2
- **Port (if running a server):** 5420
- **Status:** closed

## Goal

On an Android phone, the owner sees the pad highlight arrive a little after the sound, most clearly on the downbeat. Make the highlight show at full strength on the first painted frame after its step is due.

**Likely cause:** `.pad` in `src/styles/hardware.css` (about line 219) fades `background`, `box-shadow` and `filter` over 140 ms, and `.playhead-active` uses all three. A sixteenth step lasts 125 ms at 120 BPM and 107 ms at 140 BPM, so the highlight can move on before it has fully appeared. This comes from reading the code, not from a measurement. Confirm it first.

Don't shift the visual clock or add a latency offset. The transport compares step times with `AudioContext.currentTime`. If the highlight is still late after the fade is gone, measure where the time goes and report it as a follow-up.

## Files you own

- `src/styles/hardware.css`
- A focused check under `scripts/` only if an existing one can't hold it
- Your own handoff files

Do not touch `src/audio/**`, `src/player/**`, `src/editor/**`, `scripts/editor-embed.check.mjs` or `scripts/player-embed.check.mjs`. Open PR #63 changes them.

## Acceptance criteria

- [ ] AC1: When a pad gains `playhead-active`, its background, box-shadow and filter have their final values straight away, for lit, unlit and split pads.
- [ ] AC2: When the playhead leaves, no pad keeps a visible glow trail for longer than one sixteenth at 140 BPM (107 ms).
- [ ] AC3: The press animation and the fade when a pad is switched on or off are unchanged while the playhead is elsewhere.
- [ ] AC4: The app grid and the library build both have the fix.

## Verify with

- AC1 and AC2: in real Chromium, play a groove at 140 BPM and sample computed styles per animation frame after the class changes. Record the time to the final value on the base commit (expected about 140 ms) and on your branch (expected the first frame). Both results are required before merge.
- Also record, on your branch with 6x CPU slowdown, the delay between a step's audio time and the painted highlight. This is information for the lead, not a pass mark.
- AC3: compare a pad press and a pad toggle with the base.

```bash
npm ci && npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib
```

## Receiver ack

I’ll measure the 140 BPM playhead fade in Chromium on the pinned base, then fix the pad styles so the highlight reaches full strength on its first frame and clears within one step. I’ll check lit, unlit and split pads, compare press and toggle behavior, verify the app and package builds, and record the 6× CPU timing in the return handoff. The change is scoped to pad CSS and any focused check needed to prove it.
