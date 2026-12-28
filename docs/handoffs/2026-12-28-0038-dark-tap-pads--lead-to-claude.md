# Handoff: 0038 — Readable tap pad names in the dark theme (lead → claude)

- **Date:** 2026-12-28
- **Type:** dispatch (quick item)
- **Ledger:** 0038 (from S83) · **Spec:** none; this brief defines it
- **Branch:** orch/0038-dark-tap-pads, from `main` · **Worktree:** created by T3 · **Port:** 5580
- **Status:** acked

## Goal

In the dark theme, the name, icon and key hint on every tap pad can be read. On `main` they fall as low as 1.23:1. The owner agreed on 2026-12-28 to the same fix the light theme got.

## Context you need

- `src/styles/hardware.css`, from about line 485: the tap pads. #75 added the light theme's rules at about lines 522 to 550: ink that turns black or white by the surface under it, and a fallback for browsers without relative colours.
- How #75 measured it: `docs/handoffs/2026-12-28-0035-cool-light-theme--claude-to-lead.md`.

## Build

Give the dark theme the same rule, preferably by widening the light one instead of copying it. Keep the dark pads' colours, glow and lighting. Change the lighting only where a label can't be read otherwise, and say where.

## Scope

- **Files you own:** `src/styles/hardware.css` (tap pads only), `DESIGN.md` (one decision row), `CHANGELOG.md`, your handoff files.
- **Do not touch:** anything else. #76 and 0037 are open and change the player, `App.tsx` and `PluginModal.tsx`.
- **Out:** the step pads, muted tracks (0029).

## Acceptance criteria

- [ ] Name, icon and key hint are at least 4.5:1, or as high as black or white can reach, for the 8 track colours (dark values) plus navy, black, white, mid grey, saturated red, blue and yellow, at rest, lit, pressed, lit while pressed and muted. Cover the built-in dark theme, a registered dark theme and the fallback, at 390 and 1280 px. Show `main` failing.
- [ ] The light theme, and everything in dark outside the tap pads, matches `main` pixel for pixel.
- [ ] `verify:lib` passes. The static entry's limit is 30,716 bytes, and #76 will leave about 45.
- [ ] Before and after pictures at 390 and 1280 px in `~/.local/state/drumlet-0031-pads/shots-dark/`, and a build of your branch in `~/.local/state/drumlet-0031-pads/build-cool/`, which serves the owner's preview on 5515. Build elsewhere first, then swap the files in.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`. Leave the full `npm test` to CI if only CSS and docs changed. Run independent checks in parallel, but no more than two heavy jobs at once. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Leave the ports of running previews alone (5431, 5450, 5512 to 5515, 5530, 5531, 5540 to 5570, 6833).

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-28-0038-dark-tap-pads--claude-to-lead.md` on your branch with the evidence for each criterion.

---
## Receiver ack

In a dark theme, every tap pad's name and icon should turn black or white to suit the pad, and the key hint should be black on its half-white badge, as #75 did for light. I'll widen the light rules to every theme instead of copying them, then measure which dark pads lose any lighting and check that each one needs to. Light, and dark outside the tap pads, must not change by a pixel. Only CSS and docs change. No questions.
