# Handoff: 0042 — A challenge returns you to the mode you were in (lead → codex)

- **Date:** 2026-12-30
- **Type:** dispatch (quick item)
- **Ledger:** 0042 (from S99) · **Spec:** none; this brief defines it
- **Branch:** orch/0042-challenge-mode-back, from `main` · **Worktree:** created by T3 · **Port:** 5620
- **Status:** sent

## Goal

A challenge played with the pads switches the app to pad mode (`src/state/usePluginSession.ts:382`) and leaves it there. In pad mode the track's mute, solo and velocity buttons ignore presses until "Edit" is pressed. The owner, 2026-12-30: "Yes, go back".

## Build

- When a challenge ends, for any reason (finished, stopped during the count-in or the run, failed to start, plugin closed or unloaded), the app goes back to the mode it was in when the challenge started: edit or pad.
- Someone who was in pad mode already stays in pad mode.
- "Try again" and a second challenge started from the results still return to the first mode at the end, not to a pad mode the challenge itself set.
- If the person can and does switch the mode during the run, their choice wins.
- The results still show as they do now. If the pads must stay up while results show, restore when the results close, and say so.

## Scope

- **Files you own:** `src/state/usePluginSession.ts` and its test, only the `usePluginSession(` call in `src/App.tsx`, `CHANGELOG.md`, your handoff files.
- **Do not touch:** anything else in `App.tsx`. Item 0043 is changing it now.
- Keep it under 50 changed lines outside `docs/` and tests where you can.

## Acceptance criteria

- [ ] Unit tests for each case above. They fail without the change.
- [ ] In the built app in a browser: start in edit mode, run a pad challenge to the end, then mute works without pressing Edit. Again with Stop during the count-in, and starting from pad mode.
- [ ] `verify:lib` size unchanged.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` (`VITEST_MAX_WORKERS=2` helps under load). Leave `check:embed` to CI. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Block `apps.pepperhorn.com`. The app's start overlay needs one tap. No more than two heavy jobs at once. Leave other ports alone.

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-30-0042-challenge-mode-back--codex-to-lead.md` on your branch with the evidence.

---
## Receiver ack

I’ll restore the mode chosen before challenge play whenever the session ends, including failure and plugin cleanup. A later user choice takes precedence, and results and retries should keep working. I’ll cover the lifecycle in the hook tests, verify the built app on port 5620, and compare the player package to the base build. My edits are limited to the files and call site listed above. No open questions.

GBrain context: `projects/drumlet` records the visual count-in and the track controls introduced in PRs #77 and #80.
