# Handoff: 0031-t1 — Build the Akai-style pads (lead → claude)

- **Date:** 2026-12-28
- **Type:** dispatch
- **Ledger:** 0031 · **Spec and plan:** none; the owner chose the look from a design round, and this brief defines the build
- **Branch:** orch/0031-t1-akai-pads · **Worktree:** created by T3 · **Port:** 5511
- **Status:** open

## Goal

Every step pad in Drumlet looks like look B on `orch/0031-pads-fable` (thick rubber pads with the colour glowing through the rim), in the app, the player and the editor. The owner accepted it with one change: **unlit pads in the light theme are too grey and need to be warmer.** They see your preview before anything merges.

## Context you need

- Design round: [its brief](2026-12-26-0031-realistic-pads--lead-to-claude.md), and the return with the measurements, on the branch: `git show origin/orch/0031-pads-fable:docs/handoffs/2026-12-26-0031-realistic-pads--fable-to-lead.md`. Its CSS is the block headed "0031 preview" in `src/styles/hardware.css` at `cafc0c81454cd3637d5044e9255f72a0fc372d49`. Read both; take look B and leave look A.
- Pictures: `~/.local/state/drumlet-0031-pads/shots/fable-b-*.png`, and live at https://make-1.piranha-bitterling.ts.net:5513/?pads=b.
- `hardware.css` also ships in the player package, through `src/player/styles/tailwind.css`.
- 0032 (PR #72) has just centred the pad letters. Look B pads the bottom of the box, so the letter belongs in the middle of the **top face**, not of the whole box.
- PR #68 (0025, approved, not merged) changes `src/player/StackedGrid.tsx`, `src/player/FullView.tsx`, `src/App.tsx` and `src/components/PageTabs.tsx`. It dims a muted row in the full view with `opacity-40` on `.full-view-row-track` and `.full-view-track`.

## Build

1. Make look B the base `.pad` rules. Remove today's pad gradients, shadows and playhead keyframes where look B replaces them, along with any token that nothing uses any more. No `data-pads` switch, no `?pads=`, and no look A.
2. Warm the unlit pads in the light theme, so that they belong on the cream faceplate and still read as rubber that sits proud of it. An unlit pad mustn't look switched on or disabled. Offer one value, and give the owner a side-by-side with the design round's grey in the return handoff.
3. Replace the attribute hooks: a class on the pad for a bar start instead of matching `[style*="dashed"]`, and a class for a muted row instead of matching `.opacity-40`. In the full view, the muted rows need nothing beyond what #68 does; check them on a local merge.
4. Dark theme rules must also apply inside `.drumlet-player[data-theme="dark"]`, and registered themes (`data-theme-custom`) must derive the rubber from their own colours.
5. The MPC tap pads (`.mpc-pad`, challenge mode) keep their present look. If they depend on rules you remove, give them their own.
6. The editor puts a white chip behind each letter (`src/player/styles/base.css`). The new ink picks dark or light by itself. Keep the chip unless the letters are at least 4.5:1 on every colour and level without it, and say which you did.
7. Log the decision in `DESIGN.md`, with the drawing rule: a pad at rest has no `box-shadow`, `filter`, blurred `text-shadow` or border.

## Scope

- **Files you own:** `src/styles/hardware.css`, `src/components/Cell.tsx`, `src/components/TrackRow.tsx`, `src/components/EndlessGrid.tsx`, `src/index.css`, `src/player/styles/base.css`, tests beside those components, `DESIGN.md`, `CHANGELOG.md`, and your handoff files.
- **Do not touch:** the files #68 changes, `packages/drumlet-player/package.json`, or `index.html`. If you need one, stop and say so.
- **Out:** knobs, keycaps, faceplates and their shadows (S76), dimming muted rows in Endless and the player's message grid (0029), sizes and layout, a version bump.

## Acceptance criteria

- [ ] App Paged, Endless and full view, the player's message grid and full view, and the editor all show the new pads, in light and dark, at 390 and 1280 px. Look at each screenshot beside `fable-b-*`. Include the app and the player in a registered light and a registered dark theme.
- [ ] Every state works and can be told apart: unlit, all levels in the three level settings, pressed, hover, playhead on lit and unlit, keyboard focus, copy and cut selection, split pads collapsed and expanded, sticking letters, beat and bar starts, muted rows, deleting and dragging a track.
- [ ] Letters are within 1 px of the middle of the top face (ink of `S`, `M`, `H`, `●`; the line box for `pp` to `ff`; pairs as a pair), and a letter has at least 4.5:1 contrast on every palette colour and level in both themes.
- [ ] At rest, no pad has a `box-shadow`, `filter`, `text-shadow` or border. Check the computed styles.
- [ ] In headless WebKit 2359, the app's full view (on a local merge with #68) and the player's full view with 16 tracks playing draw at least as many frames a second as today's pads, in alternating runs. Give the figures and the load.
- [ ] Reduced motion is respected, and nothing moves on the page: pad boxes keep their size and place.
- [ ] `verify:lib` passes on your branch and on a local merge with `origin/orch/0025-app-full-view` (`06df25ba7c430aa446c04ede4db346916dd29597`). **The player's static entry has 16 bytes to spare there (30,700 of 30,716)**, so keep the component changes tiny. Give `style.css`'s size before and after, too. Remove the merge worktree and don't push it.
- [ ] A preview for the owner: build the merge of your branch with #68 and copy it to `~/.local/state/drumlet-0031-pads/build/`. The lead serves it.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` and `npm run smoke:pack`. Run the independent ones side by side, but no more than two heavy jobs at once: this machine is shared and busy, and `npm test` has timed out under load (`VITEST_MAX_WORKERS=2` helps). Leave the full `check:embed` to CI.

Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. For WebKit 2359 use `~/ph-vexflow-view/node_modules/playwright-core`. Don't sign in or save anything in the app. Its start overlay needs one tap. Leave ports 5431, 5450, 5512, 5513, 5530 and 6833 alone.

## Known gotchas

- In this WebKit a hard-edged shadow costs a third of a blurred one, and a border on a round box with a gradient behind it costs about the same. Outlines and gradients are nearly free.
- A `background` shorthand in a later rule resets `background-repeat`, so layers passed through a variable must each carry `no-repeat`.
- A visual that follows the beat must not inherit a hover or press transition (0022).
- The player's CSS is scoped and unlayered at build time, and a host page may set `animation: none !important` (S54). Playhead styles that don't rely on an animation avoid that.
- GBrain: `projects/drumlet`.

---
## Receiver ack

Claude (Opus 5.6), 2026-12-28. Look B becomes the only step pad, in the shared `.pad` rules, so the app, the player and the editor all get it. Look A, `data-pads` and `?pads=` don't come across. The unlit light pads get one warmer rubber value, shown beside the design round's grey. `Cell.tsx` marks a bar start with a class and `TrackRow.tsx` marks a muted row with one. The dark rules cover the player's own `data-theme="dark"`, and registered themes mix the rubber from their cell colour. The MPC tap pads keep today's look through rules of their own. A resting pad draws no shadow, filter, text shadow or border. I measure frames against today's pads in WebKit 2359, and size on this branch and on a local merge with #68, which I don't push. No questions.

---
## Return
