# Handoff: 0040 — Endless: bar lines, and bar marks instead of the scroll bar (lead → claude)

- **Date:** 2026-12-29
- **Type:** dispatch (quick item)
- **Ledger:** 0040 · **Spec:** none; this brief defines it
- **Branch:** orch/0040-endless-bar-marks, from `main` · **Worktree:** created by T3 · **Port:** 5600
- **Status:** acked

## Goal

Two things for Endless, from the owner on 2026-12-29: "Endless: missing bar lines, in lieu of the scroll bar (which should be visible when not playing but hidden until acted upon) can we have slashes or dots representing the bars or group of bars in the viewport that light up as you scroll?"

My reading, which the owner has been told:
- **Bar lines:** a real line between every two bars, not only between pages.
- **Bar marks:** a row of marks under the strip replaces the scroll bar, one per bar. The bars in view are lit, and that changes as you scroll. The marks show while stopped. While playing they are hidden until the user acts (touches, points at, scrolls or tabs into the grid), then go away again after a short while.

## Context you need

- `src/components/EndlessGrid.tsx`, used by the app and the player. Pages are joined by a line (`endless-page-join` and `endless-track-page-join`, `src/styles/hardware.css:673`). A bar start inside a page only has a small tick on its pad.
- The scroll bar: `.grid-scroll` in `src/index.css:149` and `src/player/styles/base.css:70`. Paged uses that class too and keeps its scroll bar.
- Following the playhead: `src/components/useAutoFollow.ts`. The strip scrolls by itself while playing, and a user's scroll pauses that.
- Big grooves are heavy: 16 tracks x 12 pages x 16 steps is 3,072 pads, and work during playback makes notes late in WebKit.
- PR #77 (0037, open, probably merges first) adds an `inert` prop to `EndlessGrid.tsx`. Keep to a small diff there.

## Build

1. Bar lines run unbroken through all the tracks, at every bar start. Page joins stay stronger than bar lines, so both can be read. Keep the beat gaps, and pads the same size. Then judge whether the tick on the pad is still needed in Endless; Paged keeps its tick.
2. Marks: slanted slashes or dots. Try both, choose one, and give me pictures of both. A new page is marked by a wider gap or a stronger mark. When the bars no longer fit at a comfortable size, each mark stands for a group of bars (2, 4, 8), never splitting a page if it can be helped.
3. Lit means the bar is in view, clear of the sticky track names. A bar that is partly in view may be partly lit. The bar that is playing should also be easy to spot when the marks show.
4. The marks replace the scroll bar, so they must do its job: tap or drag along them to move, with a touch target at least 24 px high (44 px on touch screens if there's room), and usable by mouse without a horizontal wheel. Hide the native scroll bar only where the marks are shown. Dragging them while playing pauses following, as a normal scroll does.
5. Keep their space reserved when hidden, so nothing jumps. Fade them, without the fade under `prefers-reduced-motion`. No marks when everything fits.
6. Keyboard and screen readers: one tab stop, with arrow keys, Home and End, and a value such as "bars 3 to 4 of 12". A scroll bar or slider role is fine if it behaves like one. Being hidden while playing must not lose the keyboard focus.
7. Playback comes first. Update the marks outside React's render of the grid (a scroll listener with `requestAnimationFrame`, or an `IntersectionObserver`), and never read layout for every pad.

## Scope

- **Files you own:** `src/components/EndlessGrid.tsx`, a new component and hook beside it, `src/components/useAutoFollow.ts`, `src/index.css`, `src/player/styles/base.css`, `src/player/styles/tailwind.css`, `packages/drumlet-player/vite.config.ts` if the marks need their own chunk, their tests, `DESIGN.md` (one row), `CHANGELOG.md`, your handoff files.
- **Do not touch:** `src/styles/hardware.css` and `src/components/TrackControls.tsx` (0039 is changing them now; put new rules in a new CSS file or your own files, imported by the app and the player), `src/App.tsx`, `src/state/**`, `src/plugins/**`. If you need one, stop and say so.
- **Out:** Paged, the full view (it scrolls by rows), Notation.

## Acceptance criteria

- [ ] Before and after pictures, light and dark, at 390 and 1280 px: 2, 8 and 48 bars, stopped, playing with the marks hidden, and playing after a touch, in `~/.local/state/drumlet-0040-preview/shots/`. Include one of each mark style.
- [ ] Bar lines are right in 4/4, 3/4 and 12/8, with one bar and with several bars to a page.
- [ ] Scrolling by touch, wheel, drag on the marks and keyboard, in Chromium and WebKit, in the app and in the player.
- [ ] The strip following the playhead doesn't make the marks appear, and a user's scroll does.
- [ ] Alternated WebKit runs against `main` on the 3,072-pad groove: no late notes beyond `main`'s own noise and frame rates within 10%, with the marks hidden and shown. Don't rewrite CSS rules while it plays: that alone makes notes late.
- [ ] `verify:lib` passes. The player's static entry limit is 30,716 bytes, and about 10 are left once #77 merges, so load the marks as a separate small chunk in the player, or trim what you own. Don't raise the limit: if it can't fit, deliver the app, leave the player as it is, and say so.
- [ ] An app build of your branch in `~/.local/state/drumlet-0040-preview/build/`, which will be served to the owner on 5518. Build elsewhere, then swap.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` (`VITEST_MAX_WORKERS=2` helps under load). Leave the full `check:embed` to CI. Run independent checks in parallel, but no more than two heavy jobs at once on this shared machine. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. WebKit 2359: `~/ph-vexflow-view/node_modules/playwright-core`. Block `apps.pepperhorn.com` in browser checks. Leave other previews' ports alone (5431, 5450, 5512 to 5518, 5530, 5531, 5540 to 5580, 6833).

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-29-0040-endless-bar-marks--claude-to-lead.md` on your branch with the evidence for each criterion.

---
## Receiver ack

**Acked** 2026-12-29 by claude (latest:opus), on `orch/0040-endless-bar-marks` from `2341364`.

- Endless gets an unbroken line down all tracks at every bar start. It is weaker than the page join, and pads keep their size and beat gaps.
- Where the strip overflows, a row of marks under it replaces the native scroll bar: one mark per bar, or per 2, 4 or 8 bars when there are too many. Marks in view are lit, partly lit when partly in view, and the playing bar stands out. A page start is marked.
- The row works as a scroll bar for touch, mouse, keyboard and screen readers. Using it while playing pauses following. The strip following the playhead does not.
- While playing it fades out with its space and focus kept, and returns when the user acts on the grid. No fade under reduced motion.
- Nothing about it renders React during playback or reads layout per pad. Late notes and frame rate are compared with `main` in WebKit.
- The player loads the marks as a separate chunk, or goes without them if the entry limit can't be met. I won't raise the limit.
- I'll draw slashes and dots, choose one, and give pictures of both.
- `hardware.css`, `TrackControls.tsx`, `App.tsx`, `src/state/**` and `src/plugins/**` stay untouched.

One thing the brief doesn't mention: the player's Paged view and the groove editor also draw `EndlessGrid`, so they get the lines and marks too. The app's Paged uses `Grid.tsx` and is unchanged.
