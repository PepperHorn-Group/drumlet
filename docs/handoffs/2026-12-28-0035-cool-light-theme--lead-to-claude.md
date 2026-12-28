# Handoff: 0035 — Light theme: white with a hint of light blue (lead → claude)

- **Date:** 2026-12-28
- **Type:** dispatch (quick item)
- **Ledger:** 0035 · **Spec:** none; this brief defines it
- **Branch:** orch/0035-cool-light-theme, from `main` · **Worktree:** created by T3 · **Port:** 5550
- **Status:** open

## Goal

The owner, 2026-12-28: "Can you take the golden ish tint off the light theme? Should be white with a hint of light blue." The canvas should read as white first, with a slight cool blue. It mustn't turn grey, lavender or baby blue.

## Context you need

- The tint is in the light block at the top of `src/styles/hardware.css`: `--room-bg`, `--face-*`, `--well-*`, `--btn-*`, `--knob-*`, `--pad-rubber`, `--pad-off-*`, and warm shadow colours such as `rgba(50, 45, 35, …)`. The base tokens in `src/index.css` and `src/player/styles/tailwind.css` (`#FAFBFC`, `#FFFFFF`, `#E2E8F0`) are already cool.
- PR #73 (0031, the new pads, merged as `b981cde`) set `--pad-rubber` to a warm `#E3D9C5`, to suit the cream panels. That reason goes away here, so the unlit pads need to go cool too.
- `hardware.css` also ships in the player package, so the groove player and editor change with the app. That is intended.
- `DESIGN.md` calls the light theme "warm" in several places. The owner has now changed that.

## Build

1. Move every warm neutral in the built-in light theme to the new cool white: background, faceplates, wells, buttons, knobs, borders, unlit pads and shadows. Keep the order of lightness between surfaces, so panels, recessed wells and raised buttons still read as they do now.
2. Unlit pads must still read as rubber sitting proud of the panel, neither switched on nor disabled. They mustn't be mistaken for a pale sky-blue track (`#5BC0EB`) at its softest level, or for the playhead.
3. Look for warm neutrals outside `hardware.css` that show in the light theme (components, `index.html`, notation, overlays, the start screen) and change them as well.
4. Leave alone: the dark theme (its cream lettering stays), track colours, amber and the other accents, LEDs, and registered themes' own colours.
5. Update `DESIGN.md`: the wording, the hex values and a decision row that quotes the owner. Add a `CHANGELOG.md` line.

## Scope

- **Files you own:** `src/styles/hardware.css`, `src/index.css`, `src/player/styles/tailwind.css`, `src/player/styles/base.css`, `src/themes/builtin.ts`, `index.html` (colours only), tests that assert the old colours, `DESIGN.md`, `CHANGELOG.md`, your handoff files. If a warm colour sits in another component, you may change that colour value only, but not in the files #68 (`src/App.tsx`, `src/components/PageTabs.tsx`, `src/components/AppFullView.tsx`) or 0034 (`src/player/StackedGrid.tsx`, `src/player/rowLayout.ts`) change. List those instead.
- **Out:** layout, sizes, shapes, the pads' construction, S79, a version bump.

## Acceptance criteria

- [ ] In the built-in light theme, no neutral surface, border or shadow is warm: for each neutral you changed, blue is at least as high as red. Give a before and after table.
- [ ] Sampled from screenshots, the page background is close to white with a slight blue lean, and no large area looks grey.
- [ ] Letters on every pad level, unlit pads included, stay at 4.5:1 or better, and text on panels and buttons is no worse than before. Control edges and focus rings that met 3:1 still do.
- [ ] Unlit, softest lit in sky, and playhead on unlit can be told apart in a screenshot, side by side.
- [ ] Dark theme screenshots match `main` pixel for pixel. A registered light theme and a registered dark theme match too, or you explain each difference.
- [ ] Screenshots before and after in light at 390 and 1280 px: app Paged, Endless and full view, notation, start overlay, library and share dialogs, the player's message grid and full view, and the editor. Look at each one.
- [ ] `verify:lib` passes. The static entry has 79 bytes to spare once #68 is in.
- [ ] A preview for the owner: build a local merge of your branch with `origin/orch/0025-app-full-view`, plus `origin/orch/0034-square-full-view-pads` if that has been pushed. Copy it to `~/.local/state/drumlet-0031-pads/build-cool/` and say what it contains. The lead serves it. Don't write to `build/`, because 0034 uses it. Remove the merge worktree and don't push it.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test`. No more than two heavy jobs at once: the machine is shared, and `npm test` can time out under load (`VITEST_MAX_WORKERS=2` helps). Leave the full `check:embed` to CI.

Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Don't sign in or save anything in the app. Leave ports 5431, 5450, 5512 to 5515, 5530, 5540 and 6833 alone.

## Return

Open a draft PR against `main` and write `docs/handoffs/2026-12-28-0035-cool-light-theme--claude-to-lead.md` on your branch, with the evidence for each criterion.

---
## Receiver ack
<!-- implementer: claude (Opus 5.6) -->
Acked 2026-12-28. The built-in light theme's cream surfaces, borders, shadows and unlit pads become white with a slight cool blue, at the same order of lightness. Only colour values change. Layout, pad construction, dark, accents and track colours stay.

The scan for warm neutrals outside `hardware.css` found only the dark theme's cream, so I expect to change no component. Registered light themes inherit the light block's shadow colours. Those go cool too, and I will report the difference instead of keeping a warm copy for them. No open questions.
