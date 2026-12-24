# Handoff: 0030 — [quick] A double tap on Close never presses what's behind the view (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0030 · **Dispatch:** [lead to claude](2026-12-24-0030-double-tap-close--lead-to-claude.md)
- **Branch:** orch/0030-double-tap-close · **Worktree:** /home/shaun/.t3/worktrees/drumlet/t3-4ebd7685-078f2529cfbe8c3e
- **PR:** see the ledger or `gh pr list --head orch/0030-double-tap-close`
- **Base commit:** edde153 (player code as in b8a509d)
- **Status:** open

## Return

- **Outcome:** done, except that the note timing cases need CI. I didn't run them here, as the brief asks.
- **What changed:** only `src/player/FullView.tsx` in the player. After a press on Close, the last step waits until 300 ms after the press, then three frames, then the click of any tap that has already begun. Escape, Android Back, the 2 s limit, a second press after 300 ms and a close by the browser don't wait.
- **Tested code:** 34e077c. Chromium headless shell 1248 at 375 × 812, load 21 to 50 on 12 cores.
- **Lines changed outside docs:** 240 added, 3 removed. Added: `FullView.tsx` 34, unit tests 86, browser check 118, changelog 2.

### Why 300 ms alone wasn't enough

My first version closed the dialog 300 ms after the press. The new check failed it for taps at 250 and 290 ms, for two reasons:

1. **A tap reaches the page late.** Its click goes to whatever is there on arrival. I measured up to 50 ms at first, and over 150 ms while playing on this busy machine. The delay grows with the frame time, so the wait is counted in frames. Two frames still let about 1 press in 30 through here. Three fit the 50 ms allowance.
2. **A tap's click comes when the finger lifts.** A finger that goes down at 250 ms and lifts at 340 ms would press what's behind. The view now stays until that click, a cancelled touch, or 100 ms after a drag ends. The 2 s limit still applies.

### Proof of done

- **Must not break: two presses on Close do nothing behind** — pass. `checkFullViewDoubleTap` (new) covers the page with a button and presses Close twice: 60, 150, 250 and 290 ms apart, stopped and playing, with no change, to Notation and to Grid. It also has a second tap held for 90 ms, and Enter and Space twice. That is 30 cases.
  - **On b8a509d it fails, 25 of 30 cases.** 19 pressed the button behind, 1 opened the view again, and 5 closed before 300 ms.
  - **On 34e077c's player code it passes, 4 runs of 4.** 120 cases, of which 2 were tried again (see "Limits of the check").
- **Closes no sooner than 300 ms, and about 50 ms after at most** — pass when frames are on time. See the table. A unit test fixes the order: nothing before 300 ms, then the third frame. The slower closes in the table are a busy machine: when the message is ready later than 300 ms, three frames are added to that.
- **Escape as quick as on main** — pass, see the table.
- **A second press after 300 ms closes at once, and the 2 s limit holds** — pass. `checkFullViewSlowClose`: 2,115 to 2,637 ms, and 120 to 489 ms after a second press. The check allows 3,000 and 1,000.
- **No late notes from the wait** — **not run here**. CI has to settle the timing cases. Playback carries on in the double tap, slow close and playback checks.
- **No leftover timer** — pass. Unit tests let the wait begin, then close the view from the browser, turn it off or remove it. Nothing calls `close()` afterwards. A view opened again stays open.
- **Static entry** — pass. **30,705 gzip bytes with 0025 (06df25b)**, 11 under the limit, and 30,687 alone. Both are the same as before this change. The merge had no conflict.
- **The app with 0025** — pass. 48 double taps with a throwaway script (Endless, Paged and chaining, stopped and playing, to Notation and Grid, the four gaps). None pressed anything, the saved groove didn't change, and focus ended on the Full view button. 1 was tried again. Without this change, 6 of 16 in Endless pressed the menu button behind Close. 0025's own closing and height checks pass in all three modes.

### Closing times

From the press to the dialog closing, in ms, 64 pads, 4 closes each, load 28 to 35.

| | Before | After |
|---|---|---|
| Close, stopped, no change | 112 to 220 | 344 to 360 |
| Close, stopped, to Notation | 120 to 201 | 337 to 346 |
| Close, stopped, to Grid | 88 to 224 | 339 to 343 |
| Close, playing, no change | 193 to 390 | 345 to 375 |
| Close, playing, to Notation | 104 to 213 | 342 to 429 |
| Close, playing, to Grid | 277 to 413 | 344 to 365 |
| Escape, stopped, all three | 71 to 281 | 85 to 194 |
| Escape, playing, all three | 114 to 997 | 88 to 362 |

In the app at load 30 to 41, some closes took over 2 s both before (up to 2,723) and after (up to 2,481). A trace showed the second click had arrived early in each slow close. The time went on the usual closing steps.

### Enter and Space

On b8a509d a quick second Enter did open the view again. The same wait covers it.

### Limits of the check

A press that takes over 40 ms to reach the page can still get through, because the allowance doesn't leave room for more. The check tries such a case again, up to 6 times, but only if the view stayed at least 300 ms. A view that closes sooner always fails. The result says how many were tried again.

### Verify

`npm ci`, `typecheck`, `lint` (0 errors, 2 old warnings), `build`, `build:lib`, `verify:lib`, `test` (439 passed) and `smoke:pack` pass on 34e077c.

Full view checks run one at a time, all passing: double tap, slow close, return, return to Notation, height, playback, loading, page and access. Access timed out at my 110 s cap and passed with more time (159 s).

**Not run:** the timing cases, rows, follow, heading, score recovery, the rest of `check:embed`, WebKit, Firefox and a real phone.

### Decisions made

- **The wait is in `FullView.tsx`,** as suggested. It costs the static entry nothing, and the app gets it too.
- **300 is written in both files.** Importing it from `useFullView.ts` would add an export to the static entry.
- **Only the first press on Close counts,** so more taps don't put off the close.
- **After Escape, a tap on Close within 300 ms does hold the view,** because that tap can be doubled too.

### Out-of-scope issues found

- If the view is still open 300 ms after the first tap, a second tap closes it at once, as the brief asks. A third tap right after it could then press what's behind. It needs three taps on a slow device.

### Follow-ups

- Try a double tap on a real phone, in Safari too.

### For GBrain (lead to promote)

- A tap's click goes to whatever is under the finger when it arrives, not when the finger went down. A time limit alone can't guard a closing overlay. Also wait a few frames, and for the click of any tap that has begun.
- GBrain pages used: `projects/drumlet`, `gotchas/drumlet-playing-pad-visibility-on-dialog-close`.
