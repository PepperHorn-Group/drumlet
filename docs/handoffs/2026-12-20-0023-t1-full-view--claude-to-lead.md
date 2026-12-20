# Handoff: 0023-t1 — Full view in the player (claude → lead)

- **Date:** 2026-12-21
- **Type:** return
- **Ledger:** 0023 · **Spec:** docs/specs/0023-full-view.md · **Plan:** docs/plans/0023-full-view.md (r4, task T1)
- **Branch:** orch/0023-t1-full-view · **Worktree:** /home/shaun/.t3/worktrees/drumlet/t3-f7631fb3-10b03e96271b2806
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/65
- **Base commit:** f9c7b6697f15fbaa8a3e6d744b3dab5d51d90406
- **Port (if running a server):** 5431
- **Status:** open

## Return

- **Outcome:** done. Still open: the owner's check on an iPhone and an Android phone, which the plan puts before the 0.4.0 release.
- **Commits:** `367a563` to `37184da`, then this handoff.
- **Preview:** http://make-1.piranha-bitterling.ts.net:5431/message.html?groove=rock-basic-8ths (more links under "Owner's phone check")

## What changed

- The player has a Full view button in `full` and `minimal` chrome. `fullView={false}` removes it.
- The button opens a native modal `<dialog>` inside `.drumlet-player` with the groove in rows of whole bars. Rows follow the playhead. Tapping a pad seeks.
- `NotationView` takes a `stacked` prop for the full view. `useMeasuredAutoFollow` can follow rows as well as columns.
- The packed smoke test has a configurable message page (`message.html`), and `check:embed` covers the full view.
- The package is at 0.4.0, with README, CHANGELOG and one DESIGN.md row.

## Proof of done

**Where it ran.** "Final" is `37184da`. `a028b3a` has the same player code, and only the check script changed after it. Every result is on this machine (12 cores, WSL2, shared with other busy projects) with the packed npm tarball, headless, unless it says otherwise. Earlier SHAs are named where a measurement wasn't repeated.

**Verify with.** All ten commands exit 0 on final, with 403 unit tests passing. Lint has two warnings, both in `AuthModal.tsx` and older than this branch.

### Must not break

| Check | Broken version | Candidate |
|---|---|---|
| Opening in Grid during playback submits no late notes (`check:embed`, "Full view: note timing") | `244f516` patched to draw every pad at once and leave the message's pads on. Failed 3 of 3 runs on `notes submitted late`: 114, 150 and 11 ms; 1, 59 and 157 ms; 35, 154 and 12 ms | Passed 3 of 3 on `244f516` under similar load, with 23 to 76 ms to spare at 1,024 pads. On final, 1,024 pads passed with 55 to 65 ms to spare, and the 4x case was skipped because the machine was too busy. Both cases passed on `a028b3a` |
| The message is as high as in 0.3.0 | An earlier version of this branch compacted the transport with a viewport query and was 48 px taller at 520 px. The check failed on it | Same height as npm 0.3.0 at 264, 320, 375, 500 and 768 px on `244f516`. `check:embed` compares the player with and without the button, and passed on final |

### Spec

- **AC1 — pass** on final in Chromium and WebKit, and on `a028b3a` in Firefox. At 375 px a 4/4 sixteenth groove has 16 pads per row, no sideways scroll, and three whole rows in sight with four tracks.
- **AC2 — pass** on final in Chromium and WebKit, and on `a028b3a` in Firefox. `check:embed` samples the current and next rows during playback for five grooves at three screen sizes.
- **AC3 — pass for Grid**, with the accepted skip for Notation. Figures are under A3.
- **AC4 — pass for Close and Escape** on final in Chromium, and on `a028b3a` in Firefox and WebKit. **Not run for Android Back:** it needs a real phone.
- **AC5 — pass on desktop** Chromium and WebKit, Grid and Notation, light and dark, upright and sideways. **Not run on phones:** the owner's check.
- **AC6 — pass.** See the height row above.
- **AC7 — pass** on final in Chromium, and on `a028b3a` in Firefox and WebKit. Axe with `target-size` on reports no serious issue. The score's contrast is left out, because axe reads SVG text as sitting behind its own dialog.

### Plan

- **A1 — pass** on final. No button or dialog with `fullView={false}` or `chrome="none"`.
- **A2 — pass.** On final, `check:embed` finds the same height with and without the button, and no control covered. Against npm 0.3.0 on `244f516`, heights at 320, 375, 500 and 768 px: 362, 362, 362 and 328 for `full`; 274, 274, 274 and 290 for `minimal`. 0.3.0 gives the same numbers. The transport and the button haven't changed since. A sweep from 250 to 800 px in 2 px steps on `244f516` matched at every width.
- **A3 — pass.** One AudioContext and one `play` event through opening, changing display and closing. Note timing in Grid at 200 BPM, as trials with no late note:

  | Case | `a028b3a` | Earlier builds |
  |---|---|---|
  | 1,024 pads, 375 × 812, 1x | 8 of 8 | 28 of 28 |
  | 1,024 pads, 1180 × 820, 1x | 8 of 8 | 26 of 27 |
  | 64 pads, 4x slowdown | 8 of 8 | 26 of 28 |

  The three trials with late notes were 34 to 87 ms late. In two of them 7% and 18% of the CPU was idle. The check can't tell a busy machine from a slow page.

  A trial counts when the second before opening had at least 40 ms to spare.
- **A4 — pass** on final in Chromium, and on `a028b3a` in Firefox and WebKit. History, URL and page scroll are unchanged, with every scroll key pressed twice at both ends. The page also stays put after Grid to Notation and back near its bottom, in both chromes.
- **A5 — pass** on final in Chromium, and on `a028b3a` in Firefox and WebKit. Two players, replacing the groove while open, removing the player while open, and Strict Mode.
- **A6 — pass** on final. Three runs each at 200 BPM, 375 × 812, as missed steps of 128 and 95th-percentile delay:

  | Groove and CPU | Full view | 0.3.0 Endless |
  |---|---|---|
  | 1,024 pads, 1x | 0, 0, 0; 41, 42, 42 ms | 0, 0, 0; 51, 45, 46 ms |
  | `cuban-salsa-cascara`, 1x | 0, 0, 0; 48, 43, 40 ms | 0, 0, 0; 48, 44, 47 ms |
  | 1,024 pads, 4x | 0, 7, 0; 81, 163, 64 ms | 9, 39, 49; 191, 381, 294 ms |
  | `cuban-salsa-cascara`, 4x | 3, 43, 2; 75, 156, 56 ms | 56, 92, 42; 162, 385, 128 ms |

  With 1,024 pads at 1x, 100%, 99.2% and 100% of steps were painted within 50 ms. The 1x runs waited until 60% of the CPU was free. An earlier round on final with 1% to 20% free missed steps in both versions and met no absolute limit (42% to 59% within 50 ms). The full view still had the better median in every case.
- **A7 — pass** on final. 28,932 gzip bytes against the limit of 30,716.
- **A8 — pass.** The accessibility tree was read in Chromium on final. Focus was checked in all three browsers. Focus stays on "Bar 1, beat 1" while playback is in bar 7, and the tree lists every row's hits.

### Notation lateness (accepted by the owner)

Latest note in ms. A minus sign means it was early enough.

| | 64 pads, 1x | 64 pads, 4x | 1,024 pads, 1x | 1,024 pads, 4x |
|---|---|---|---|---|
| First switch, 0.3.0 message | 512 | 2,547 | 849 | 4,515 |
| First switch, full view | 465 | 3,186 | 771 | 3,302 |
| Later switch, 0.3.0 message | −66 | 186 | 20 | 926 |
| Later switch, full view | −73 | −72 | −69 | −54 |
| Opening in Notation, engine loaded | −17 | 233 | 99 | 789 |
| Closing after a change to Notation | −71 | 197 | 34 | 1,005 |
| Closing after a change to Grid | −63 | −31 | −36 | 699 |

First switches are medians of three (`244f516`). The rest are single samples from the build before it. At 64 pads and 4x the first switch is slower by median, with overlapping runs: 2,243, 3,398 and 3,186 ms against 2,513, 2,547 and 3,615 ms.

### Click-through

`message.html` on port 5431, on `2c3a833` (the rotation row is on `a028b3a`). Chromium and WebKit did the same steps with the same result:

1. Play in the message, then tap Full view.
2. Tap a beat in the current row, change to Notation, change back to Grid, press Escape.
3. The page was at the same scroll position and the player at the same height. Playback had never stopped: one `play` event and no others.

| Case | Full view showed |
|---|---|
| `rock-basic-8ths`, 375 × 812, light and dark | 4 rows of 16, 3 whole rows in sight |
| Same, 812 × 375 | 2 rows of 32, both in sight |
| Same, 1180 × 820 | 2 rows of 32, both in sight |
| `cuban-salsa-cascara` with TR-808 stand-in, `minimal` | 8 rows of 16, 2 whole rows in sight |
| Paged | 8 rows of 16 |
| 12/8 groove that starts in Notation | 4 lines |
| Host styles on `dialog` and `::backdrop` | No effect on the view |
| Ten steps per page | 6 rows of 10 |
| Sixteen tracks | 2 whole rows in sight, pads 17 × 20 px |
| Host audio | Plays through the host's context |
| `fullView={false}` | No button, no dialog |
| Turned sideways and back while playing | The current row stayed in sight in Grid and Notation |

The app's iframe embed (`?embed=1`) at 375 × 700, 360 × 400 and 812 × 360 on `244f516`: the view covers the frame and closes with playback running.

![Grid at 375 × 812](2026-12-20-0023-t1-full-view--phone-grid.png)
![Notation at 375 × 812](2026-12-20-0023-t1-full-view--phone-notation.png)

## Owner's phone check

Open on an iPhone and an Android phone. Add `&theme=dark` for dark.

- Short rock groove: http://make-1.piranha-bitterling.ts.net:5431/message.html?groove=rock-basic-8ths
- Longest stock groove: http://make-1.piranha-bitterling.ts.net:5431/message.html?groove=cuban-salsa-cascara
- 1,024 pads at 200 BPM: http://make-1.piranha-bitterling.ts.net:5431/message.html?groove=made-8x8&bpm=200

Check Back on Android, turning the phone while playing, and the sound while opening and closing.

## Decisions made

- **The view loads in its own chunk** after the player mounts. With it in the main chunk, the static size would go over the limit.
- **The message's pads are skipped while the view is open** (`content-visibility: hidden` at a fixed size). Opening a modal restyles everything behind it, and that alone made notes late. They come back over a few frames after closing.
- **Opening and closing are split into separate tasks** with a 4 ms gap (`afterFrame.ts`), so the note scheduler's timer can run between them.
- **The playhead is its own layer.** Repainting lit pads took 98 ms per step at 4x slowdown. Moving a layer takes 16 ms.
- **The score engine starts in one task and engraves in the next** in the full view. Without the gap the first switch was later than in 0.3.0.
- **`minHeight` is set on the element before React updates it.** WebKit had already moved the page when React set it.

None needs an ADR.

## Out-of-scope issues found

- **A groove from a share link needs HTTPS or localhost.** `src/state/shareCodec.ts` calls `crypto.randomUUID`, which browsers leave out on plain http. The player then stays empty with no error in the console. 0.3.0 does the same. The preview page has a stand-in, so the `made-` links above work on a phone.
- **Instrument names in Notation are cut off at the left** in 18 of 98 stock grooves, where tracks share a staff line. 0.3.0 does the same. The code is in `src/notation`.

## Follow-ups

- In an iframe the view fills the iframe, not the page. A host that embeds by iframe gets a small full view.
- Engraving off the main thread (S55) would remove the skip in Notation.

## For GBrain (lead to promote)

- Opening a modal `<dialog>` restyles every element behind it. With about 1,000 elements it can hold up a 100 ms audio look-ahead.
- React sets `minHeight` too late to hold a page still in WebKit. Set it on the element before the update.
- When a scroller grows past its content, the browser scrolls it to the top and sends a normal `scroll` event. Code that treats scrolls as the user's must allow for that.
- Tailwind's `min-[..]` variants become container queries in this package's CSS build. `max-[..]` stays a viewport query.
- GBrain page read: `projects/drumlet`.
