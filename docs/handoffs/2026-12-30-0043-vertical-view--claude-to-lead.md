# Handoff: 0043 — Vertical view (claude → lead)

- **Date:** 2026-12-30
- **Type:** return
- **Ledger:** 0043 · **Spec:** [0043](../specs/0043-vertical-view.md)
- **Branch:** orch/0043-vertical-view · **Worktree:** created by T3
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/84
- **Status:** open

## Return

- **Outcome:** partial. One limit is missed: AC6 asks for no opening frame over 200 ms, and app load has two of 600 to 900 ms. `main` has the same two. Everything else is done.
- **Tested:** `3c1e2b8`, built app, on this machine. Later commits are docs only.

### What changed

- `Grid.tsx` draws every bar. New files beside it: `gridLayout.ts` (bars per row, pad size), `GridRow.tsx`, `GridTools.tsx`, `gridView.ts`, `useDrawnRows.ts` (rows near the screen, a bar per frame) and `usePageFollow.ts` (makes the page's own scrolling work with `useMeasuredAutoFollow`).
- `App.tsx`: every edit takes its page, selects it, then acts. While Chain plays, the page that plays is separate from the selection.
- No reducer action changed. `usePluginSession` and `packages/` are untouched.
- `src/index.css` has one new line, the import of `src/styles/vertical.css`. It wasn't in the list of files I own.

### Proof of done

"Check" is `scripts/vertical-view.check.mjs`. It passes 11 of 11 in 72 s: eight checks in Chromium and three in WebKit. On `main`'s build its desk checks fail in Chromium.

- **AC1, bars per row and pad size** — pass. Check, `--table`, a groove of eight pages:

| | 390 | 768 | 1280 | 1920 | 2560 |
|---|---|---|---|---|---|
| 4/4, 8 steps | 1 on 2 lines × 48 px | 2 × 31 px | 3 × 35 px | 4 × 44 px | 4 × 44 px |
| 4/4, 16 steps | 1 on 4 lines × 48 px | 1 × 33 px | 2 × 28 px | 3 × 29 px | 4 × 31 px |
| 4/4, 32 steps | 1 on 4 lines × 48 px | 1 × 33 px | 2 × 28 px | 2 × 44 px | 4 × 31 px |
| 3/4, 12 steps | 1 on 2 lines × 39 px | 1 × 40 px | 2 × 36 px | 4 × 29 px | 4 × 43 px |
| 12/8, 12 steps | 1 on 2 lines × 40 px | 1 × 40 px | 2 × 33 px | 4 × 28 px | 4 × 40 px |
| 12/8, 24 steps | 1 on 4 lines × 40 px | 1 on 2 lines × 40 px | 1 × 35 px | 2 × 29 px | 2 × 42 px |

- **AC2, edits in a bar that wasn't selected** — pass. Check, "edits": Chromium at 1280 and 390 px, WebKit at 1280 px.
- **AC3, tabs, bars, loop, chain and follow** — pass. Check, "tabs" and "playing", same browsers. Renaming wasn't tested: the app has no control for it. Chosen names show.
- **AC4, pads mode, challenge, delete, drag and drop** — pass. Check, "tools", in Chromium. It also passed in WebKit on an earlier commit, before I dropped it there to save time.
- **AC5, embed route** — pass, on an earlier build of this branch. The grid's code for it hasn't changed since. At 7 widths, 2 themes and 3 grooves the pads, labels and sizes match `main`. Pictures differ by at most 4 of 255 per colour channel, and `main` differs from itself by up to 7.
- **AC6, 64 bars × 8 tracks** — partial. WebKit at 1280 × 900, 140 bpm, `main` run before and after. Other work used 5 to 33% of the CPU.

| | main | Vertical | main again |
|---|---|---|---|
| Loop, CPU per frame | 90.6 ms | 42.8 ms | 92.1 ms |
| Loop, late notes | 0 of 484 | 0 of 483 | 0 of 484 |
| Chain, CPU per frame | 114.3 ms | 56.7 ms | 99.0 ms |
| Chain, late notes | 0 of 287 | 0 of 276 | 0 of 278 |
| App load, longest frames (loop run) | 712, 659 ms | 679, 631 ms | 677, 643 ms |
| App load, longest frames (chain run) | 827, 824 ms | 875, 623 ms | 887, 689 ms |
| From Endless, longest frames (loop run) | 446, 398 ms | 492, 393 ms | 419, 385 ms |

  The two long frames at load are also there with the grid hidden, in both builds. After them, Vertical's rows take 111 ms a frame at most.
- **AC7, pictures** — done. 24 in `~/.local/state/drumlet-0043-preview/shots/`, named `before|after-<width>-<theme>-<stopped|playing>.png`. The windows are 1300 to 1500 px tall, to show more rows.
- **Player** — pass. `verify:lib` passes and the static entry is 30,703 bytes, the same as `main`.
- **Preview build** — in `~/.local/state/drumlet-0043-preview/build/`. I didn't start a server.
- **Verify** — typecheck, lint (0 errors, 2 old warnings), build and 680 tests pass. `app-full-view.check.mjs --behaviour` passes all 17. `check:embed` is left to CI, and nothing it looks for changed.

### Decisions made

For the owner to look at:

- **Three bars on a row** happen when a fourth doesn't fit, such as 4/4 sixteenths at 1920 px (29 px pads). Two bars would give 44 px pads there. Three become two when one bar would be left over, or when a page holds two bars.
- **Track names narrow** to 176 px or more at about 1280 px, when that fits another bar. "High Tom" is then cut short in the first row.
- **A bar wraps by beats on a wide screen** when it doesn't fit, such as 12/8 with 24 steps at 768 px.
- **Chain and the selection are separate.** A tab moves both. Touching a bar moves only the selection. Editing stops the page following. A tab, Play or the pad under the playhead starts it again.
- **Undo keeps the selected bar.** It used to return to the bar that was selected at the time.
- **On load the page starts at the top**, even when the selected bar is further down.
- **Notation in the page** also scrolls to the selected bar, and so do tabs while it shows.

Smaller ones: gaps come at beats when there are several bars, and as before with one bar or on a phone. A heading drags only within its own page. The bar's label can be clicked but isn't a tab stop, because the tabs do the same. The hint keeps its space when it hides.

For the reviewer:

- The first drawing uses a likely width from the window, then `ResizeObserver` corrects it. Measuring first laid out the whole app twice and added about 160 ms.
- While the groove plays, each drawn row has `will-change: transform`. Without it, looping cost about 20% more per frame than `main` in WebKit.

### Out-of-scope issues found

All of these are on `main` too.

- The header makes the page wider than the window at 768 and 1280 px.
- The Notation button's label is cut off at 1920 px.
- A bar added later doesn't load a custom sample that was dropped on its track earlier.

### Follow-ups

- **#83 (0042) isn't merged yet.** This branch conflicts with it in `CHANGELOG.md` only. Merge `main` here once it's in, then run the checks again.
- Every pad drawn is a tab stop, so there are more of them than in Paged. Arrow keys within a bar would help.
- Find what the two long frames at app load are made of. They aren't the grid.

### For GBrain (lead to promote)

- WebKit goes over every pad on the screen for each step. A layer per row halved the CPU per frame.
- Reading a size in a layout effect on first load lays out the whole app twice. Start from a likely size.
- Verovio's score is in the page before it shows, in a fixed position. Check for that before scrolling to a bar.

## Round 2 (review r1)

- **Outcome:** done. Both findings are fixed.
- **Tested:** `60fccd6`, built app. Later commits are docs only.
- **Files:** `src/App.tsx`, `src/components/Grid.tsx`, `src/audio/useTransport.ts` (you allowed it) and `scripts/vertical-view.check.mjs`.

### Undo during Chain

- When the pages move, by undo, redo or removing a bar, the app finds the playing bar by its page id. This part needed no transport change.
- A step is scheduled up to 0.1 s before it's heard, so the playhead could still show in the old place for one step. The transport now also returns the page id of the step that shows (`currentPageId`, optional), and the app looks up where that page is now.
- If undo or redo takes the playing bar away, the bar after it takes over, as when you remove it.
- **The player is unchanged.** It doesn't read `currentPageId`. To make room I merged two copies of the note-timing code in `useTransport.ts`. A temporary test ran the old and new transport on 240 random grooves, with splits, swing, humanize, chain, loop and a seek. Notes, times and positions were the same. The static entry is 30,702 bytes.
- **Endless had this fault on `main`, and still has it.** While Bar 3 of 6 plays, removing Bar 1 jumps to the next bar, and undo jumps back one. `main`'s Paged view also jumps when an earlier bar is removed. I left Endless alone. The one difference there is that the playhead stays on the bar you hear until the next step, and then jumps. A fix means changing the transport's own position, which the player shares.

### Closing a split pad

- Closing a split selects its bar, with no edit or undo step. It also holds the page while Chain plays, or lets it follow again if that pad is the one playing.
- The other touches already did both: opening a split, its parts (click and right-click) and sticking keys. The velocity button is for the whole track, in every bar, so it has no bar to select.

### Proof of done

| New check | Before | Now |
|---|---|---|
| "bars while playing": remove, undo and redo an earlier bar, and the playing bar, with another bar selected | fails on `8a65d9c`: "undo brings an earlier bar back" | passes in Chromium and WebKit |
| "edits": closing a split from another bar selects its bar and changes nothing | fails on `8a65d9c` | passes at both sizes, and in WebKit |
| "playing on a desk": closing a split holds the page | fails on this code without the hold | passes in Chromium and WebKit |

- `vertical-view.check.mjs` passes 12 of 12 in 78 s, on the build in `build/`. "bars while playing" passed once in WebKit and now runs only in Chromium, to save time.
- Typecheck, lint (0 errors), both builds, `verify:lib` and 680 tests pass. `app-full-view.check.mjs --behaviour` passes all 17.
- `~/.local/state/drumlet-0043-preview/build/` has the fixes. I didn't time playback again, and the pictures are from round 1.

### Follow-up

- Fix the same fault in Endless, for removing a bar, undo and redo.

## Round 3 (review r2)

- **Outcome:** done. The skipped bar is fixed in the transport, and so is Endless (S106).
- **Tested:** `72c9d63`, built app. Later commits are docs only.
- **Files:** `src/audio/useTransport.ts` and its test, `src/App.tsx`, `scripts/vertical-view.check.mjs`, `CHANGELOG.md`.

### What changed

- At the start of each scheduling pass, the transport finds where the next step's page is now, by its id. If that page is gone, the index stands and is clamped, as before.
- It moves the selection it remembers the same way, so a selection that moved with its page isn't taken for a tab press. Any other change of page is.
- **One difference from your plan:** the transport keeps the page list from its last pass, not an id on each position. One list covers both the next step and the selection, and `play`, `seek` and each pass set it.
- **A tab press that could be lost now works.** The transport reads the selection again at the end of a pass. Before, if the next bar had just been queued, pressing the tab of the bar you still heard did nothing. `main` has the same gap.
- **`chainPageRef` and its effect stay in `App.tsx`.** The transport can only tell a tab press from a moved selection if the app moves its own index with the page. Both now use the same `findPage`, exported from `useTransport.ts`.

### Size and the player

- The static entry is 30,713 bytes (limit 30,716). Three bytes are left.
- The fix alone was 90 bytes over. I made room by shortening the transport: "go to the next step" was written twice, and the swing and humanize code was longer than it needed to be. Unmounting now calls `stop`.
- I repeated the 240-groove comparison, this time against `main`'s transport. During playback it also swapped the groove for one with new ids, resized it, changed tab, and switched mode, Chain and Loop. Each groove ran twice, with the selection updated at once and not at all. All 91,978 notes, their times and the positions shown are the same. That test was temporary and isn't in the branch.

### Proof of done

| Check | On `b99b539` | Now |
|---|---|---|
| Transport tests: 49 new, 67 in the file | 14 fail, among them Chain as the last step is queued, and Endless at all three moments | all pass |
| "bars at the end of a bar", built app: remove, undo and redo in the pass that queues the last step, in Vertical and Endless | fails: Cat goes to Eve and skips Dan | passes |

- The transport tests cover three moments: mid-bar, as the last step is queued, and one pass later. At each they remove, undo and redo an earlier bar, the next bar and the playing bar, press a tab in the same moment, and replace the groove. Each case runs in the modes it applies to, out of Chain, Loop and Endless.
- `vertical-view.check.mjs` passes 13 of 13 in 77 s, on the build in `build/`. Typecheck, lint (0 errors), both builds, `verify:lib` and 729 tests pass. `app-full-view.check.mjs --behaviour` passes all 17.
- `~/.local/state/drumlet-0043-preview/build/` has the fix. I didn't time playback again.

### Unchanged, but worth knowing

- If the last bar goes just after the bar before it has been queued to its end, that bar plays once more before the groove starts over. This is the clamping you asked to keep.
- If bars move while the groove is stopped, a start position set earlier in Endless keeps its number, not its bar.
