# Handoff: 0041 — Say "bar", not "page" (lead → claude)

- **Date:** 2026-12-29
- **Type:** dispatch (quick item)
- **Ledger:** 0041 · **Spec:** none; this brief defines it
- **Branch:** orch/0041-say-bar, from `main` · **Worktree:** created by T3 · **Port:** 5610
- **Status:** sent

## Goal

People read "Bar 1", "Bar 2" wherever the app and the groove player say "Page 1", "Page 2". The owner, 2026-12-29: "Change page to bar". It's about words on the screen. The model, the code names, the share links and the saved projects keep `page`.

## Context you need

- A page holds one bar with the usual step counts, but can hold two or more (32 sixteenths in 4/4), or part of one (8 sixteenths in 4/4). The grids already number bars across pages, and every page starts a new bar: `src/player/StackedGrid.tsx:39`, `src/components/EndlessGrid.tsx` (`firstBar`).
- Names are stored: `Page 1` is the default (`src/state/sequencerReducer.ts:308`, `:329`, `:498`, `src/state/presets.ts:140`, `src/state/projectSerializer.ts:340`, `src/state/shareCodec.ts:168`). Stock rhythms store `Bar 1`. People and lessons can have their own, such as "Verse" or "Chorus".
- Where it shows: the tabs, titles and hints in `src/components/PageTabs.tsx`, the headings in `EndlessGrid.tsx`, "Bar 1 · Page 1" in the full view, `src/player/DrumletPlayer.tsx:308`, notation labels, `Transport.tsx:337`, `TrackRow.tsx:115`, `Library.tsx:480`, the editor, and dialogs in `App.tsx`.

## Build

1. One small pure function gives a page's label from its place and the meter: "Bar 3", or "Bars 5–6" when it holds more. Numbers match the ones the grids and the Endless dots use. A page with part of a bar counts as one bar, as in the grids.
2. A stored default name (empty, `Page`, `Page N`, `Bar N`) is replaced by that label when it's shown, also after pages are added, removed or moved, so numbers never skip or repeat. A person's own name always shows as it is.
3. Don't change stored names, share links, exports or the public API: old links and projects open as before, and new ones are the same bytes as today. If something must change there, stop and say so.
4. The full view says a thing once: "Bar 1", not "Bar 1 · Bar 1". A person's own name still shows beside it. The rename in `src/components/AppFullView.tsx:69` may then not be needed.
5. Tabs and hints: "Add bar", "Previous bar", "Next bar", "Jump to bar", "right-click to remove", "Steps per bar", "Clear all steps in this bar", "Delete … from all bars". Where a page holds two bars, the words must still be true: for example "Steps per page" can't become "Steps per bar" there. "Steps" alone is fine. With many pages the tabs show bare numbers: they must be bar numbers too, and "Jump to bar" goes to the page that holds that bar.
6. "Paged", the name of the view, stays for now. I'm asking the owner. "Reload the page" stays, since it means the web page.
7. Screen readers hear the same words, without saying the bar twice.

## Scope

- **Files you own:** the files named above, a new helper with tests, other files under `src/` where the word is shown to people, the checks under `scripts/` that look for those words, `DESIGN.md` (one row), `CHANGELOG.md`, your handoff files.
- **Do not touch:** the codec and share format, `src/state/projectSerializer.ts` apart from reading it, and how pages work.
- **Out:** renaming code, and the look of the tabs.

## Acceptance criteria

- [ ] `git grep` shows no "page" left in words people see or hear, apart from the exceptions above. List them.
- [ ] Right in 4/4 with 8, 16 and 32 steps, 3/4 and 12/8; with own names mixed in; after removing a page in the middle; and with enough pages for the pager.
- [ ] The same groove gives byte for byte the same share link as on `main`, and old links and saved projects open the same.
- [ ] Before and after pictures at 390 and 1280 px, light and dark: Paged, Endless, the full view, notation, the pager and the player, in `~/.local/state/drumlet-0041-preview/shots/`. "Bars 5–6" fits its tab on a phone.
- [ ] `verify:lib` passes. The player's static entry is at 30,703 of 30,716 bytes. Reuse what's there and trim what you touch. If it can't fit, tell me the size you need instead of raising the limit.
- [ ] An app build in `~/.local/state/drumlet-0041-preview/build/`, served to the owner on 5519. Build elsewhere, then swap.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` (`VITEST_MAX_WORKERS=2` helps under load). Run `scripts/app-full-view.check.mjs --behaviour`, and leave the full `check:embed` to CI, but update any words it looks for. Independent checks in parallel, no more than two heavy jobs at once. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. Block `apps.pepperhorn.com` in browser checks. Leave other previews' ports alone (5431, 5450, 5512 to 5519, 5530, 5531, 5540 to 5600, 6833).

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-29-0041-say-bar--claude-to-lead.md` on your branch with the evidence for each criterion.

---
## Receiver ack

Acked by claude, 2026-12-29, on `orch/0041-say-bar` from `7d7826a`.

- People see and hear "Bar 3" or "Bars 5–6" where the app and the player say "Page 3". One pure helper makes that label from a page's place and the meter, with the numbers the grids and Endless dots use.
- Default names (empty, `Page`, `Page N`, `Bar N`) give way to the label when shown. A person's own name shows as it is.
- Only words change. The model, stored names, share links, exports and public API stay the same, and I'll compare link bytes with `main`.
- Where a page holds two bars, "this bar" would be false, so those hints use words that stay true.
- "Paged" and "Reload the page" stay. Tabs keep their look.
- The player's static entry must stay within 30,716 bytes. If it can't, I report the size and don't raise the limit.

No questions. GBrain: searched for drumlet and page names, nothing that changes this task.
