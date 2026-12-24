# Handoff: 0024 — Notation without a gap in the sound (lead → claude)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Ledger:** 0024 · **Spec:** docs/specs/0024-notation-worker.md · **Plan:** docs/plans/0024-notation-worker.md (task T1)
- **Branch:** orch/0024-notation-worker · **Worktree:** created by T3
- **Base commit:** e4961b001ae18990ac91b5b7c6eb481a86429ec5 (PR #65), then merge origin/main for the docs
- **Port (if running a server):** 5440
- **Status:** open

## Goal

Someone can switch to notation while a groove plays and hear no gap. The owner is holding the full view release for this.

## Context you need

- Read the spec and plan first, then `src/notation/renderStaff.ts`, `src/components/NotationView.tsx` and `src/player/useFullView.ts` on the base commit.
- `docs/handoffs/2026-12-21-0023-t1-full-view--codex-to-lead.md` on the base commit has the timing history and the traps already found.
- A DeepSeek review of the plan is running at the same time. The lead will send you any finding that changes your work.

## Scope

- **In:** T1 in the plan. **Out:** the spec's "Out of scope" list, releasing, and the host apps.
- **Files you own:** T1's **Owns** list, plus your own handoff files. **Do not touch:** T1's list.

## Order of work

1. Prove the packaging ("Verification risks" 1). **Stop and report if a production build needs host configuration.** Commit.
2. Move the engine to the worker, with the fallback. Commit.
3. Split the placing into small steps, then measure.
4. The checks, README and CHANGELOG.

## Acceptance criteria

- [ ] AC1 to AC6 in the spec
- [ ] A1 to A4 in the plan

## Verify with

The plan's whole-item commands. Must not break, with both results required before merge:
- **Timing:** the new first-switch check fails on `e4961b0` and passes on yours.
- **Same score:** compare SVG and step positions for all 98 stock grooves, wrapped and endless, between `e4961b0` and yours. Show the comparison fails when you change one note's colour.

The embed checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Chromium 1254 is no longer installed on this machine.

## Known gotchas / decisions already made

- This machine is shared and often busy. Check the idle CPU before timing anything, and record a control from just before each switch. A trial without a healthy control doesn't count.
- Keep the timing checks strict. If one is flaky, report it.
- Run Firefox checks one or two at a time.
- Port 5431 is the owner's phone preview. Leave it alone.
- WSL can restart without warning. Commit often.
- GBrain: `projects/drumlet`.

## Open questions

None.

---
## Receiver ack

Claude (claude-opus-5-6), 2026-12-24. Branch `orch/0024-notation-worker` from `e4961b0`, with `origin/main` merged for the docs.

- **Task:** run Verovio in one shared web worker and split the main-thread placing into small steps, so switching to notation during playback submits no late notes (AC1 to AC6, A1 to A4). `renderDrumStaff` keeps its signature and result. If the worker can't start, fails or stays silent, the same engine function runs on the main thread.
- **Order:** prove a minimal worker in packed Vite and Astro 7 hosts, built and in dev mode. A production build that needs host configuration stops the task. Then the engine and fallback, then sliced placing with measurements, then checks, README and CHANGELOG.
- **Must not break:** the first-switch timing check fails on `e4961b0` and passes here. All 98 stock grooves match `e4961b0`, wrapped and endless, and that comparison fails when one note's colour changes.
- **Files:** T1's Owns list and my handoff files. No audio, editor, dependency, version or workflow changes.
- **GBrain:** read `projects/drumlet`.

---
## Return
