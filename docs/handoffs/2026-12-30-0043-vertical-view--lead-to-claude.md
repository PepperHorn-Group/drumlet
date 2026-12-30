# Handoff: 0043 — Vertical view (lead → claude)

- **Date:** 2026-12-30
- **Type:** dispatch
- **Ledger:** 0043 · **Spec:** [0043](../specs/0043-vertical-view.md)
- **Branch:** orch/0043-vertical-view, from `main` · **Worktree:** created by T3 · **Port:** 5630
- **Status:** sent

## Goal

Build the spec: the app's Paged view becomes Vertical, with every bar on the page and up to four on a row.

## Context you need

- `src/components/Grid.tsx` draws one page and already wraps it into rows ("systems"): `barsPerRow` and `mobileLayout` hold today's sizes. `src/App.tsx` mounts it with the selected page's data and handlers.
- Most reducer actions address `state.currentPageIndex` (`src/state/sequencerReducer.ts`). `handleEndlessToggleStep` in `App.tsx` shows the pattern: select the page, then act. Watch for handlers that read `stateRef` before the selection has landed.
- `playMode: endless ? 'groove' : 'page'`, `onePage={!endless && !state.chainMode}` and `pagedGridStep` in `App.tsx` assume one page on screen.
- `src/player/StackedGrid.tsx` and `rowLayout.ts` stack bars for the full view, draw rows one per frame, and follow the music. They're read-only drawings. Reuse ideas and helpers, but a helper shared by the player's entry and a lazy chunk moves to a shared chunk and can grow the entry.
- React 19.2 Effect Events keep stale props inside `forwardRef` and `memo` (facebook/react#34818).
- Timing: compare builds with one browser at a time, never rewrite CSS during playback, and don't trust a run on a busy machine. `scripts/` has the Endless timing check from 0040.

## Scope

- **Files you own:** `src/components/Grid.tsx`, `TrackRow.tsx`, `Cell.tsx`, `TrackControls.tsx`, `PageTabs.tsx`, `AppFullView.tsx` and new files beside them, `src/App.tsx`, `src/state/viewMode.ts`, `src/styles/`, their tests, a browser check under `scripts/`, `DESIGN.md` (one row), `CHANGELOG.md`, your handoff files.
- **Do not touch:** `src/state/usePluginSession.ts` and the `usePluginSession(` call in `App.tsx`. Item 0042 is changing them now; merge `main` once it's in. Also the codec, the reducer's stored shape, and `packages/`.
- If an edit action needs a page index in the reducer, you may add an optional one to the action. Say so in your return.

## Acceptance criteria

AC1 to AC7 in the spec, plus:

- [ ] `verify:lib` passes with the static entry no bigger than `main`'s (30,703 bytes).
- [ ] A new browser check covers AC2 and AC3 in Chromium and WebKit, and finishes in about a minute.
- [ ] An app build in `~/.local/state/drumlet-0043-preview/build/`, pictures in `shots/` beside it. Build elsewhere, then swap. I serve it to the owner on 5520.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` (`VITEST_MAX_WORKERS=2` helps under load). Run `scripts/app-full-view.check.mjs --behaviour`, and leave the full `check:embed` to CI, but update what it looks for. Independent checks in parallel, no more than two heavy jobs at once. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`; WebKit 2359 runs from `~/ph-vexflow-view/node_modules/playwright-core`. Block `apps.pepperhorn.com` in browser checks. Leave other previews' ports alone (5431, 5450, 5512 to 5520, 5530, 5531, 5540 to 5620, 6833).

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-30-0043-vertical-view--claude-to-lead.md` on your branch with the evidence for each criterion. If the look needs a choice the spec doesn't settle, choose, and list it under "Decisions made".

---
## Receiver ack

**claude, 2026-12-30.** The app's Paged button becomes Vertical. Every bar of the groove is on the page, in rows of one to four whole bars, sized to the width, with pads between 28 px (30 on touch) and today's size. On a phone a bar that doesn't fit wraps by beats as it does now. Touching a bar selects it without an undo step, every edit goes to the bar that was touched, tabs scroll to their bar, and the page follows the music until someone scrolls or edits. Rows are drawn near the screen, a bar per frame, and a step redraws only the bar that plays. The embed route keeps its one page, and the player package isn't touched.

How I read three points the spec leaves open. Tell me if any is wrong:

- **Chain and the selected bar.** Today the selected page follows the music while Chain plays. If it still did, an edit would lose its bar in mid-use, and selecting a bar would pull the music to it. So while Chain or a challenge plays, touching a bar only selects it. Pressing a tab still moves the music, as today.
- **Renaming bars.** The app has no way to rename a bar now. I show names that came with a groove and don't add a control.
- **Files.** Edits can take their bar from the selection, so I don't expect to change the reducer. The follow rule needs a scroller that reports its own scrolling, and the page doesn't, so a new file beside `Grid.tsx` bridges that. `useAutoFollow.ts` stays as it is.

GBrain: read `projects/drumlet`.
