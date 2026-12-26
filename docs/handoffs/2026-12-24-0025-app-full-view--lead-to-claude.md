# Handoff: 0025 — Full view in the Drumlet app (lead → claude)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Ledger:** 0025 · **Spec:** docs/specs/0025-app-full-view.md · **Plan:** docs/plans/0025-app-full-view.md (T1)
- **Branch:** orch/0025-app-full-view · **Worktree:** created by T3 · **Base commit:** a64e80425102148f67fa223ee1037c5147152694 or later on main
- **Port (if running a server):** 5450
- **Status:** acked

## Goal

On drumlet.app, one tap opens the groove over the whole screen, with bars stacked down the page, to play along and read ahead. It's the view the groove player already has. Editing stays in the normal page.

## Context you need

- The spec and plan hold the decisions. Read both, then `DESIGN.md`, `src/player/FullView.tsx`, `src/player/useFullView.ts`, and in `src/App.tsx` the transport, `handleKey`, and the grid and notation sections.
- `docs/handoffs/2026-12-20-0023-t1-full-view--claude-to-lead.md` and `docs/handoffs/2026-12-21-0023-t1-full-view--codex-to-lead.md` list the traps already found: late notes when a modal opens, WebKit scroll jumps, and pads hidden after closing.
- The owner uses this on an Android phone, upright.

## Scope

- **In:** T1 in the plan. **Out:** editing in the view, the scoring game, notation downloads, audio code.
- **Files you own:** T1's **Owns** list, plus your handoff files. **Do not touch:** T1's list. Item 0026 is changing `package.json`, the lock file, `CHANGELOG.md` and `scripts/pack-smoke.mjs` right now.

## Order of work

1. Smallest version that opens and closes over a playing 1,024-pad groove. Prove "Verification risks" 1. **Stop and report if it fails.**
2. Then the rest.

## Acceptance criteria

- [ ] AC1 to AC8 in the spec
- [ ] A1 and A2 in the plan

## Verify with

The plan's whole-item commands and the new script. Must not break, with both results required before merge:
- **Note timing:** no late notes on opening and closing at normal speed. Show the check fails on a version with an artificial 200 ms stall as the view opens.
- **Editing is safe:** tapping and dragging over pads in the view, and the edit shortcuts, leave the groove's data unchanged. Show the check fails if one edit shortcut is let through.

The browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Check idle CPU before timing: this machine is shared. Block or stub Directus requests in tests, and never sign in or save.

Leave a preview of the built app on port 5450, bound to 0.0.0.0, for the owner's phone check. Share links need HTTPS (S57), so give a way to load a long groove without one, such as the stock library. Use the host name make-1.piranha-bitterling.ts.net.

## Known gotchas / decisions already made

- Leave port 5431 alone.
- WSL can restart without warning. Commit often.
- GBrain: `projects/drumlet`.

## Open questions

None.

---
## Receiver ack

Claude (Opus 5.6), 2026-12-24, on `orch/0025-app-full-view` from `fd547e7`.

- The app gets a Full view button beside Notation, Paged and Endless. It opens the player's full view over the app, for playing and reading only. It shows what will play: the whole groove in Endless or with chaining on, else the current page. Tempo and loop go back to the app. Loop shows in Endless only.
- Nothing in the view changes the groove. Undo, redo, cut, copy, paste and page numbers do nothing there. Space and Shift with the arrows still work.
- Order: get it opening and closing over a playing 1,024-pad groove and measure the notes. If any are late at normal speed, I stop and report. Then the rest.
- Both must-not-break checks get a recorded failure on a broken version and a pass on the candidate.
- `StackedGrid.tsx`, `Grid.tsx`, `src/notation` and the package files aren't mine, so anything they need goes in the return handoff.

No questions.

---
## Return
