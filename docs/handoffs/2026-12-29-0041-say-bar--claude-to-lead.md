# Handoff: 0041 — Say "bar", not "page" (claude → lead)

- **Date:** 2026-12-29
- **Type:** return
- **Ledger:** 0041 · **Brief:** `docs/handoffs/2026-12-29-0041-say-bar--lead-to-claude.md`
- **Branch:** orch/0041-say-bar · **Base:** 7d7826a
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/82 (draft)
- **Outcome:** done. `184d088` is the last code commit, and every result below is for it unless it says otherwise.

## What changed

- `src/state/bars.ts` makes the label from a page's place and the meter: "Bar 3" or "Bars 5–6". `labelPages` swaps it in for a default name (empty, `Page`, `Page N`, `Bar N`) when the app, the player or the editor draws. Nothing stored changes.
- Tabs, pager, hints, dialogs and the editor say bar. The pager shows bar numbers, and "Jump to bar" opens the page that holds that bar.
- Where a page holds two bars the hints say so: "Add 2 bars", "Clear all steps in these 2 bars". The step control says "Steps".
- The full view says "Bar 1" once, and "Bar 2 · Chorus" for an own name. The rename in `AppFullView.tsx` is gone.
- `Cell.tsx` lost its editor for split steps to a new file, `SubCells.tsx`, and two near-equal branches became one. This made room under the player's size limit.

## Proof of done

- **No "page" left in seen or heard words** — pass. I listed every string and JSX text in `src/` with a script, and checked visible text, `aria-label` and `title` in the browser cases below. Exceptions:
  - "Paged", the name of the view.
  - "reload the page": `AppFullView.tsx:113`, `DrumletPlayer.tsx:389`, `usePluginSession.ts:66`.
  - Codec errors, which I may not touch: `src/codec/validateV4.ts:109`, `:113`, `:162`, `:167` and `src/codec/index.ts:25`. The player and the editor can show these for a broken groove.
  - The stored default names, which are replaced when drawn.
- **Right in each meter** — pass, 16 of 16 cases in Chromium, 8 in the app and 8 in the player: 4/4 with 8 eighths, 8, 16 and 32 sixteenths, 3/4 with 12 and 24, 12/8 with 12 and 24. Own names are mixed in. The app cases also remove a middle page and add one.
- **Pager** — pass in unit tests (`PageTabs.test.tsx`), and seen in the pictures. I did not click through it in a browser.
- **Same share links** — pass, 5 of 5 grooves, `main` against this branch: default names, mixed names, two bars to a page, 12/8 and 14 pages. The link is the same byte for byte at load, after an edit, and after removing and adding a page. The saved state is the same, ignoring the random ids of the added page. Links made by `main` open and share again the same.
- **Pictures** — 56 in `~/.local/state/drumlet-0041-preview/shots/`: Paged, Endless, full view, notation, pager, player and two bars to a page, at 390 and 1280 px, light and dark, before and after. I looked at the 390 light and 1280 dark ones. They use fallback fonts, because outside requests were blocked.
- **"Bars 5–6" fits its tab** — pass, measured with the real fonts on an earlier build of this branch: 96 px wide, not clipped at 390 or 360 px.
- **Player size** — pass. `verify:lib` reports 30,707 of 30,716 bytes. The limit is unchanged.
- **Preview** — the build of `184d088` is in `~/.local/state/drumlet-0041-preview/build/`. https://make-1.piranha-bitterling.ts.net:5519/ answers 200 with that build's `index.html`.
- **Verify commands** — typecheck clean, lint 0 errors (2 warnings that `main` has too), `npm run build` and `npm run build:lib` pass, 660 of 660 tests pass.
- **`scripts/app-full-view.check.mjs --behaviour`** — 17 of 17 pass, exit 0. The run before it, on the same commit, printed 16 passes. It had a 115 s limit and ran beside two other browser checks, so I think the limit cut it off, but I didn't keep its output.

## Decisions made

- **One page on its own keeps its bar numbers.** The full view of a single page and the player's Paged view used to count from 1. They now count from the start of the groove, so the tab, the pads and the heading agree.
- **"1-9: switch bar tabs"** in the key hints, because the keys pick tabs, and a tab can hold two bars.
- **`StackedGrid` builds "Bars a–b" itself.** Importing `bars.ts` there moves it to a shared chunk, which costs the player more bytes.

## Not tested

- A real phone, Safari, Firefox, or a real screen reader.
- The full `check:embed`, left to CI.
- Play timing. The `Cell` change isn't meant to affect it, but I didn't measure it.

## Follow-ups

- The player has 9 bytes left under its limit. The next change to it will need room or a new limit.
- "Page" also shows in `index.html:58` and `README.md:9` ("multi-page patterns"), and in `packages/drumlet-player/README.md` (lines 29, 41, 143, 165, 198). These are outside my files.
- The codec errors above could say "bar" too.
- At 1280 px the app is 43 px wider than the window, on `main` too.
- **For GBrain:** a helper imported by both the player's entry and a lazy chunk moves to a shared chunk and costs the entry more than a copy.
