# Handoff: 0023-t1 — Full view in the player (lead → claude)

- **Date:** 2026-12-20
- **Type:** dispatch
- **Ledger:** 0023 · **Spec:** docs/specs/0023-full-view.md · **Plan:** docs/plans/0023-full-view.md (r4, task T1)
- **Branch:** orch/0023-t1-full-view · **Worktree:** created by T3
- **Base commit:** f9c7b6697f15fbaa8a3e6d744b3dab5d51d90406
- **Port (if running a server):** 5431
- **Status:** open

## Goal

One tap on the groove player opens the groove over the whole screen, with bars stacked down the page, so someone on a phone can see what's coming. Playback carries on. The message keeps its size. This is drumlet-player 0.4.0.

## Context you need

- The spec and plan hold every decision. Read both in full, then `DESIGN.md` and `src/player/DrumletPlayer.tsx`.
- The plan went through three reviews that tried these ideas in real browsers. Its details, such as percentage sizing, the dialog as the scroller, cancelled keys at its ends and one button per beat, are there because the obvious version failed. Tell the lead if you need to depart from one.
- The owner plays this on an Android phone in portrait. The message leaves the player about 264 px of a 412 px wide screen, which is why they asked for this.

## Scope

- **In:** T1 in the plan.
- **Out:** publishing, the host apps, engraving off the main thread (S55), and any change to the app's own pages.
- **Files you own:** T1's **Owns** list, plus your own handoff files.
- **Do not touch:** T1's list.

## Order of work

1. Build the smallest version that opens over a playing groove, and prove "Verification risks" 1 for Grid. **Stop and report if it fails.**
2. Then the rest.

## Acceptance criteria

- [ ] AC1 to AC7 in the spec, with the limits in the plan. Real phones are the owner's check.
- [ ] A1 to A8 in the plan

## Verify with

The plan's whole-item commands and T1's Verify line. Must not break, with both results required before merge:
- Note timing: opening in Grid during playback submits no late notes. Show the check fails on a version that draws every pad at once.
- Message height: the same as 0.3.0 at the four widths.

```bash
npm ci && npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route
```

The embed checks need Playwright, which isn't in this repo. Set `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell`.

Leave a preview running on port 5431, bound to 0.0.0.0, for the owner's phone check after review. Give its link with the host name make-1.piranha-bitterling.ts.net.

## Known gotchas / decisions already made

- Chromium drops a tap that comes right after a drag that ends where it started. Wait about 700 ms in tests.
- Pads must not fade when the playhead reaches them (0022). Reuse the `.playhead-active` styles in `hardware.css`.
- `src/notation/renderStaff.test.ts` can time out when the machine is busy. Rerun it before treating it as a failure.
- WSL on this machine restarted twice today. Commit often.
- GBrain: `projects/drumlet`.

## Open questions

None.

---
## Receiver ack

Replacement ack, 2026-12-21, Codex gpt-6.3-astra high. I took over PR #65 at 5f81c4d on orch/0023-t1-full-view-r4. I will fix all five round-two findings within T1, measure cold and warm scheduling through restoration, and leave port 5431 and S59 alone. I read projects/drumlet and the accepted Paged exception on main. No open questions.

Acked 2026-12-20 by the Claude implementer.

I will add a "Full view" button to the player. It opens a native modal `<dialog>` inside `.drumlet-player`, drawn from the state the message already uses, so `AudiblePlayer` never remounts. Grid draws rows from a pure `rowLayout` function, with pads only near the screen and one button per beat. Notation reuses `NotationView` with at most two bars per line. The message's drawing is frozen while the view is open, and its height doesn't change.

Order: the smallest view that opens over a playing groove, then the Grid note-timing check (with a version that draws every pad at once as the failing case). If Grid submits late notes, I stop and report. Then the rest, in T1's **Owns** list only.

GBrain: read `projects/drumlet`. No questions.

---
## Return
