# Handoff: 0028 — [quick] The full view always closes soon after Close (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0028 · **Dispatch:** [lead to claude](2026-12-24-0028-close-limit--lead-to-claude.md)
- **Branch:** orch/0028-close-limit · **Worktree:** /home/shaun/.t3/worktrees/drumlet/t3-7752b978-4f00a591ac336543
- **PR:** draft, link to follow
- **Base commit:** 138474c (main, merged in)
- **Status:** open

## Return

- **Outcome:** partial. The code is done. The timing check has to be settled by CI, and the 1,024-pad figures after Grid are still being recorded.
- **What changed:** `src/player/useFullView.ts` finishes closing after 2 s, or on a second Close or Escape. It shows the message, closes the dialog and focuses the Full view button. The dialog's close event then reports back as usual. When the browser closes the dialog on its own, nothing has changed.
- **Limit:** 2 s, the lead's choice (option A). The first handback on this branch, ca68206, has the question.
- **Tested code:** the player code is final at b75865d. Later commits change only the check script and this handoff.

### Proof of done

"Main" is the same tree with `useFullView.ts` from origin/main, packed the same way.

- **A frame a second, Close and Escape, with and without a change of display** — pass on 3442d80, Chromium 1248. `checkFullViewSlowClose` (new, 12 cases): closed in 2,076 to 2,562 ms, against 3,000 allowed.
  - **Must-not-break:** on main 9 of the 12 cases fail. Six were still open after 15 s and three closed after 9.1 s. The other three are Escape twice, which already closed at once.
  - An earlier run at load 64 missed the time limits (3,066 and 4,074 ms). The passing run was at load 46.
- **A second press closes at once** — pass on 3442d80, same check: 82 to 640 ms after the second press.
- **After an early close** — pass on 3442d80, same check. When the dialog closes, the right display shows, no pad is hidden, the page hasn't moved and focus is on the button. Playback carries on, and the view opens and closes again.
- **One close event, and `onClosed` runs** — pass. `useFullView.test.tsx` (new) wraps `closed` and `dismiss` as 0025 does. An early close gives one close event and one `onClosed` call.
- **Nothing left over** — pass. The unit tests cover opening again, turning the view off and removing the player. The browser check keeps the next view open past the old limit. On main, 4 of the 6 unit tests fail; the other 2 cover what main already does.
- **Normal closing never hits the limit in AC3's cases** — not settled locally, left to CI. No close in AC3's plain cases reached the limit, but this machine was too busy for the check's own rule on late notes: it failed at 11% idle with 11 notes up to 47 ms late. Main and the candidate, taking turns, were late equally often:

| Plain close | Build | Closes with late notes | Slowest close |
|---|---|---|---|
| 64 pads, 4x, load 12 to 29 | main | 7 of 9 | 876 ms |
| 64 pads, 4x, load 12 to 29 | candidate | 7 of 9 | 845 ms |
| 1,024 pads, 1x, load 32 to 43 | main | 6 of 9 | 1,003 ms |
| 1,024 pads, 1x, load 32 to 43 | candidate | 5 of 8 | 1,359 ms |

- **WebKit at 1280 px, playing, Notation to Grid, then Escape** — recorded, WebKit 2359, `cuban-salsa-cascara`, 2 to 38% idle, load 33 to 47:

| | Run 1 | Run 2 | Run 3 | Run 4 |
|---|---|---|---|---|
| Before | open after 60 s | open after 25 s | open after 25 s | open after 25 s |
| After | 3.9 s | 3.6 s | 3.7 s | 5.6 s |

  It takes longer than 2 s because the timer waits for the frame being drawn. The view drew 1 to 3 frames in that time.
- **Static entry under 30,716 gzip bytes** — pass: 30,684. Merged with 0025 at its head on 2026-12-24, it was 30,709 (built at the first code commit). **That leaves 7 bytes, so 0025's fix round could go over.**

**Verify commands**, on the final player code: `npm ci`, `typecheck`, `lint` (0 errors, 2 old warnings in `AuthModal.tsx`), `build`, `build:lib`, `verify:lib`, `test` (430 passed) and `smoke:pack` all pass. `test` and `build` ran before two later changes to comments.

**Full view parts of `check:embed`**, run one at a time on the packed candidate: page, playback, loading, heading, follow, rows, access, return, return to Notation and score recovery all pass. Follow timed out once waiting for a score, and passed on the rerun.

### 1,024 pads at 4x, for the record

Without the limit is main, and with it is the candidate. "Usable" means every note before Close had 40 ms to spare. Times are from Close to the view being gone.

| Close | Limit | View gone (ms) | Late notes | Latest (ms) | Idle |
|---|---|---|---|---|---|
| No change | no | 1,850 | 16 of 142 | 156 | 73% |
| No change | no | 1,521 | 26 of 128 | 186 | 51% |
| No change | no | 2,060 | 19 of 154 | 136 | 51% |
| No change | yes | 1,656 | 22 of 132 | 172 | 72% |
| No change | yes | 2,219 | 57 of 162 | 196 | 40% |
| No change | yes | 1,468 | 26 of 120 | 104 | 67% |
| After Grid | no | 1,333 | 7 of 116 | 63 | 73% |

### Closing times

From the click on Close to the dialog closing, in ms. Packed player built from a7857ec, before the change, Chromium headless shell 1248, 375 × 812, playing at 200 BPM. The machine was busy: 8 to 40% idle, load 15 to 28, so these are higher than on a quiet one.

| Case | No change | After Notation | After Grid | Notation, Grid, Notation, then Close at once |
|---|---|---|---|---|
| 64 pads, 1x (3 runs) | 94 to 174 | 100 to 110 | 184 to 392 | 129 to 366 |
| 1,024 pads, 1x (3 runs) | 239 to 790 | 187 to 356 | 300 to 1,057 | 309 to 442 |
| 64 pads, 4x (2 runs) | 517 to 821 | 162 to 202 | 517 to 702 | 267 to 483 |
| 1,024 pads, 4x | **2,170 to 2,840** (5 runs) | 829 (1 run) | **4,328 to 5,478** (5 runs) | 1,613 (1 run) |

A busy machine doesn't explain the last row. The four slowest closes after Grid (5,290 to 5,478) ran at 27 to 40% idle, and took 40 to 48 frames each.

The first run of the script reached its 5-minute limit during the 64-pad case at 4x, before printing it. The repeat finished. I didn't find out why.

### Decisions made

- **An early close goes through the dialog's own close event,** not `dismiss()`. Otherwise the view unmounts and 0025's `onClosed` never runs.
- **The hook finds the dialog beside the surface** (`.full-view[open]` in the surface's parent). Both the player and 0025 draw it there. If it's somewhere else, an early close does nothing.
- **The grid's missing tracks are drawn at once** on an early close.
- **Focus moves during the early close,** not a frame later, because that frame can take seconds.
- **The timing check now fails when a normal close reaches 2 s.** Cases that allow a burst of late notes (1,024 pads at 4x) are left out. No existing rule changed.

### Out-of-scope issues found

None.

### Follow-ups

- Check the static entry size again when 0025 merges.

### For GBrain (lead to promote)

- Unmounting a React `<dialog>` that is closing loses its `onClose`, because the event arrives after React has let go of the element. Close the dialog first and unmount on the event.
- GBrain pages used: `gotchas/drumlet-playing-pad-visibility-on-dialog-close`, `projects/drumlet`.
