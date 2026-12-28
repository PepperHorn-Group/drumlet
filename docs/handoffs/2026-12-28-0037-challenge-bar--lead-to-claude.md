# Handoff: 0037 — Play a challenge by tapping the pads (lead → claude)

- **Date:** 2026-12-28
- **Type:** dispatch (quick item)
- **Ledger:** 0037 (from S82) · **Spec:** none; this brief defines it
- **Branch:** orch/0037-challenge-bar, from `main` · **Worktree:** created by T3 · **Port:** 5570
- **Status:** acked

## Goal

While Practice Follow, Rhythm Challenge or Telephone counts in or runs, the person can tap the pads. On `main`, the plugin window stays open over them: a tap on a pad hits the backdrop, closes the window, and the pad doesn't play. The owner said yes on 2026-12-28 to this: "While a challenge runs, the window shrinks to a slim bar at the top, showing the countdown, progress and a Stop button. The pads stay clear underneath, and the full window comes back with your score." They see a preview before it goes live.

## Context you need

- `src/components/PluginModal.tsx`: the backdrop (line 73), `isRunning` (line 69), and the parts for `countdown`, `running` and `results` (from about line 201).
- `src/state/usePluginSession.ts` runs the session. `src/App.tsx` mounts the window (about line 1482) and the pads, `MpcPads`, which only show in Play mode (`playMode`, about line 1417). Work out what a person sees if they start a pads session outside Play mode: they must get pads they can tap.
- Input can also be the keyboard or the microphone. Those must keep working.

## Build

1. In `countdown` and `running`, show a slim bar at the top of the screen in place of the window and its backdrop. It holds the mode's name, the countdown or progress, and Stop. It covers no pads or grid that people need, doesn't move the page, and nothing behind it is blocked.
2. Stop ends the session cleanly: no score is recorded, playback and the microphone stop, and the window returns to its settings. Escape does the same.
3. When the session ends by itself, the window comes back with the result, as now.
4. For screen readers: announce the start, the last beat of the count-in and the end, and don't announce every beat. Move focus to Stop when the bar appears, unless that would make the space bar or a pad key press it: then keep focus where the keys play pads. Put it in the window when the result shows.
5. Follow DESIGN.md: keycap button, legends, safe area at the top on a notched phone, light and dark. Reduced motion is respected. Every element has a contextual class name. Add a decision row to DESIGN.md and a CHANGELOG line if the app has one.

## Scope

- **Files you own:** `src/components/PluginModal.tsx`, a new component beside it if useful, `src/state/usePluginSession.ts` (only for Stop), the mounting code for the window and pads in `src/App.tsx`, tests beside them, `DESIGN.md`, `CHANGELOG.md`, your handoff files.
- **Take care:** #68 also changes `src/App.tsx` and will merge first. Keep your changes there to a few lines, away from the full view, page and shortcut code, and check a local merge with `origin/orch/0025-app-full-view`.
- **Do not touch:** `src/styles/hardware.css` and the look of the tap pads. #75 is changing them, and the dark theme's pad names follow as their own item.
- **Out:** scoring, latency, the settings themselves, new modes.

## Acceptance criteria

- [ ] In each of the three modes with pads as input, by touch at 390 px and by mouse at 1280 px, and starting both in and out of Play mode: every pad can be tapped from the count-in to the end, plays its sound, and counts towards the score. Show the test failing on `main`.
- [ ] Keyboard pads and the microphone path still work (use a fake microphone).
- [ ] Stop and Escape during the count-in and during the run end it cleanly, and a new session can start straight away.
- [ ] No page jump when the bar comes and goes. The bar covers nothing needed at 320, 390, 812 × 375 and 1280.
- [ ] The result window, share link and Retry work as before, and Retry shows the bar again.
- [ ] Keyboard focus and announcements are as described. No axe violations of serious or critical level.
- [ ] A preview for the owner: build a local merge of your branch with the newest #68 into `~/.local/state/drumlet-0037-preview/build/`, and say what it contains. The lead serves it. Remove the merge worktree and don't push it.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm test`. No more than two heavy jobs at once: the machine is shared and busy, and editor tests can time out under load (`VITEST_MAX_WORKERS=2` helps). Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Don't sign in or save anything in the app, and block Directus requests. Its start overlay needs one tap. Leave ports 5431, 5450, 5512 to 5515, 5530, 5531, 5540, 5550, 5560 and 6833 alone.

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-28-0037-challenge-bar--claude-to-lead.md` on your branch with the evidence for each criterion and screenshots of the bar at 390 and 1280 px in both themes.

---
## Receiver ack

**Acked 2026-12-28 by claude (claude-opus-5-6), on `orch/0037-challenge-bar` from 54720df.**

While a session counts in or runs, a slim bar at the top replaces the plugin window and its backdrop, so pads and grid can be pressed. The bar has the mode's name, the count or the time left, and Stop. Stop and Escape end the session with no score, silence the rhythm, the count-in and the microphone, and bring back the window with the person's settings. A session that ends by itself brings back the window with the score.

How I read two points:
- With pads as input, focus goes to the bar itself, because Space would press a focused Stop. With audio as input, it goes to Stop.
- `usePluginSession.ts` is mine only for Stop, and `audioFollowCore.ts` isn't mine. Other faults I find there go in the return handoff.
