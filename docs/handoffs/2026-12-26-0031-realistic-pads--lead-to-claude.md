# Handoff: 0031 — Design round: grid pads that look like real hardware (lead → claude)

- **Date:** 2026-12-26
- **Type:** dispatch (design exploration, two sessions with the same brief: Opus 5.6 and Fable 5.2)
- **Ledger:** 0031 · **Background:** DESIGN.md, S63 in docs/wip/LEDGER.md
- **Branch:** `orch/0031-pads-opus` or `orch/0031-pads-fable`, as your task says · **Worktree:** created by T3
- **Status:** ready

## Goal

The owner asked for "more realistic looking pads for the grid view .. our current styling but looking more like a real Launchpad or akai". Make two looks they can try on a phone and choose from. Nothing from this round merges as it is: the chosen look gets its own build task.

## The two looks

- **A, Launchpad:** thin, flat, translucent pads in a dark or light bed with tight even gaps. Unlit pads are milky or smoky. Lit ones are lit from underneath, evenly, with a slightly hotter middle and light catching the edges.
- **B, Akai MPC or MPD:** thicker rubber pads with rounded shoulders, a soft matt top, a visible side and a real gap underneath. The colour glows through the rubber or around its edge.

Keep it Drumlet: the track colours, light and dark themes, fonts, layout, pad sizes and everything else on the page stay as they are. Look at photos or descriptions of the real hardware for how the material behaves. Don't copy logos, brand names or printed markings, and use no product photos.

## Every look must handle

- unlit, lit at every velocity level, pressed, hover, playhead on a lit and an unlit pad, keyboard focus, copy/cut selection, expanded split, split pads, sticking letters (readable), beat and bar starts, and muted tracks
- the light, dark and registered (`data-theme-custom`) themes
- pads from about 16 px to 44 px high, at 390 px and 1280 px wide
- `prefers-reduced-motion`

## Drawing cost, a hard limit

The present pads' blurred `box-shadow`s make WebKit draw only a few frames a second in the full view, and notes can come late when the page is busy.

- **No blurred `box-shadow`, `filter` or `backdrop-filter` on a pad at rest.** Get depth and glow from gradients, borders, hard-edged shadows with no blur, or one small shared image (inline, under 4 KB). The playhead may use one light effect, because few pads have it at once.
- No extra elements per pad unless you need them. Say why if you do.
- **Measure:** the same page with today's pads, A and B in headless WebKit 2359 while a full 16-track groove plays: frames a second and the longest gap between frames. Swap the order, three runs each, and note the load. Every look must be at least as fast as today's pads.

## Scope

- **Files you own:** `src/styles/hardware.css`, `index.html` (only for the switch below), your return handoff, and pad class names in `src/components/Cell.tsx` if you must. If you need more, say so in the return handoff and don't edit it.
- **The switch, for this preview only:** `?pads=a`, `?pads=b` or nothing (today's pads) sets `data-pads` on `<html>`. A small inline script in `index.html` is fine.
- **Out:** merging, a PR, the player package, DESIGN.md, the MPC tap pads in challenge mode, sounds, and moving anything on the page.

## Deliver

- [ ] Commit and push your branch. **No PR.**
- [ ] Build the app (`npm run build`) and copy `dist/` to `~/.local/state/drumlet-0031-pads/<opus|fable>/`. The lead serves that folder. Use port 5510 (opus) or 5511 (fable) for your own checks.
- [ ] Screenshots in `~/.local/state/drumlet-0031-pads/shots/<opus|fable>-<now|a|b>-<light|dark>-<390|1280>.png`: a groove with several track colours and velocities, playing, with the playhead in view. Look at each one yourself, compare it with real hardware, and improve it at least once before you finish.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` and `npm test` pass.
- [ ] A return handoff (`docs/handoffs/2026-12-26-0031-realistic-pads--<opus|fable>-to-lead.md`): what makes each look read as real, the WebKit figures, contrast of sticking letters, what the player package would need, weak points, and which look you'd choose.

## Notes

- Don't sign in or save anything in the app. Its start overlay needs one tap.
- Browser: `NODE_PATH=$HOME/piano-invaders/node_modules`, `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. For WebKit 2359, use the playwright-core in `~/.t3/worktrees/ph-vexflow-view/t3-1e4f1e43-65004c679e2a2828/node_modules`.
- Another session is doing the same brief. Don't read its branch or files. Run one browser at a time, and leave ports 5431, 5450, 5451 and 6871 alone.

---
## Return
