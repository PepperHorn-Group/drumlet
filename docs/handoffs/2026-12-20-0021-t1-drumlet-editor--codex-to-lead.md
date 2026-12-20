# Handoff 0021-t1 — DrumletEditor 0.3.0

- **Date** 2026-12-20
- **Type** Return from Codex gpt-6.3-astra high to the Drumlet lead
- **Ledger** 0021 · [Spec](../specs/0021-groove-authoring.md) · [Plan r4, Contract 1 and T1](https://github.com/PepperHorn-Group/drumlet/blob/5f42ce78149df7d609f2bdda7f80316b36fe2f87/docs/plans/0021-groove-authoring.md) · [Dispatch](2026-12-20-0021-t1-drumlet-editor--lead-to-codex.md)
- **Branch** `orch/0021-t1-drumlet-editor`
- **Worktree** `/home/shaun/.t3/worktrees/drumlet/t3-f4b7263a-24bbf5c15d6fd7d0`
- **Base** `5f42ce78149df7d609f2bdda7f80316b36fe2f87`
- **Port** 5411, stopped after the check
- **PR** [Draft #63](https://github.com/PepperHorn-Group/drumlet/pull/63) against main
- **Status** Ready for another review

## Goal and scope

The editor opens a v4 groove and reports validated edits to the host. The host saves. This branch owns only the [T1 files](../plans/0021-groove-authoring.md#t1--drumleteditor-package-030-this-repo) and the two T1 handoffs. The app keeps its existing undo behaviour through the extracted history functions. No changes to the codec, notation, app screens, other repos, grants or deployment. No tags or npm publication.

## Acceptance and verification

Run these from the repository root. The two browser paths below point to existing local installations.

```bash
export PLAYWRIGHT_CORE_PATH="$HOME/piano-invaders/node_modules/playwright-core"
export CHROMIUM_PATH="$HOME/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell"
npm ci
npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route
git diff --stat main...HEAD
```

## Return

**Outcome** Ready for another review. The playback and payload tests passed at `48534f2` before the interface commit. Review 1 covered `74c874e` and review 2 covered `5818f016`. The fixes and cleanup end at `71bbd746bbbb5cbedb5acfd44d2fe6d3586df8bd`.

### Proof of done

Unless a row names an earlier commit, these checks cover `71bbd746bbbb5cbedb5acfd44d2fe6d3586df8bd` on WSL2 Linux 6.6.87.2, Node 26.12.0, npm 11.20.0 and React 19.2.4. Browser checks used Playwright Core 1.64.1 and headless Chromium 158.0.8127.18 unless marked T3. Only the handoff changed after that commit.

| Criterion | Result | Check and observation |
|---|---|---|
| AC1, exact payload | Pass | Vitest mounted all 98 stock grooves. Each ref returned the canonical bytes before editing and after one hit and Undo. On every groove, each edit type passed `validateV4` and matched `resolveGroove` by encoded state and actual step arrays. |
| Contract 1, defaults and history | Pass | `src/editor/model.test.ts` compared exact bytes for explicit defaults, null voice keys, names, headings, written rests, split steps, sticking, metadata and moved rows. Reset replaced different `pm` through undo and redo. Mounted tests checked host rerenders, stable pad identity, callbacks, dirty state, 50 undos and held keys. |
| Contract 1, limits and signatures | Pass | Vitest rendered 4,096 buttons. At 4,097 and at 17 pads with one 125,000-part split the alert and error callback fired with no pads mounted. Tests refused additions past either limit and a longer signature past the pad limit. A small groove with 17 tracks and 33 pages opened intact. Tests refused an unavailable first hit and named the stranded Coda on page two. Going from 4/4 to 2/2 preserved sticking at step 16. |
| Contract 1, playback | Pass | Simulated clock in `src/editor/playback.test.ts` kept the submitted split at 0.10, 0.35 and 0.60 seconds. The edit sounded at 0.85. Tests covered rapid out-of-order loads, late failure with the other track playing, first hits, new voices, volume undo, page reuse, shortening without a gap and losing ownership during loading. |
| AC2, graph and SSR | Pass | `verify:lib` followed static and dynamic chunk edges and checked bundled source names. Neither path reached editor code. Both entries imported with throwing browser globals. The codec stayed dependency-free. |
| Must not break | Pass | In a temporary Vite build a transform appended `export { DrumletEditor } from "../editor/index.js"` to the player entry in memory. The same verifier exited 1 as expected with `Player reaches editor source editor/model.ts in editor-C8X5QsV2.js`. On the unmodified package it exited 0. |
| AC2, audio | Pass | `check:embed` observed one AudioContext on each packed page. Every transition between editor, player and real PepperScore 0.4.1 stopped the previous owner through PepperScore's audio host. The standalone pair also stopped each other. The score loaded the local C note. The harness counted scheduled sample starts, intercepted machine and MIDI requests with local audio and blocked outside traffic. |
| AC3 | Pass | The light keyboard and dark touch runs at 375 × 850 measured 375px for editor width, scroll width and document width. Touch taps and drags, then keyboard alone, covered accents, sticking, kits, sounds, volume, tempo, swing, signature, track moves both ways, track and bar additions and removals, undo, redo and reset. Two drags undid separately. Axe-core 4.10.3 found zero serious or critical editor issues on each run. |
| App and package | Pass | All commands above passed. Vitest passed 363 tests in 28 files including the existing app suite and the new transport regression. Existing player checks passed all 12 host isolation probes, notation loading and shared audio. No dependency changed. Only the temporary host installs PepperScore and axe. |
| Scope | Pass | `git diff --check` passed. The diff from the common base contains only T1-owned paths. Outside docs, 1,746 lines were added and 102 removed. The lockfile changes only the package version. |

**Port 5411 journey — pass on `1b08f1b1de48a9ee21d90ce4c088fe778bf13a28`.** T3 preview opened the packed `/editor.html` and `/editor.html?dark` on `0.0.0.0:5411`. Both measured 375px inside a 1280 × 800 viewport. Basic 8th-Note Rock started at 100 BPM with four tracks and four bars. I clicked Crash step 2 twice, then added R on step 2 and L on step 3. I selected Snare On 1 and set volume to 81, tempo to 101, swing to 1% and signature to 3/4. The 12-step row kept the medium hit and both letters. Adding a track and a bar took both counts to five. Removing them returned both to four and focused Remove bar · 4. Fourteen undos restored the original bytes and cleared dirty. Redo restored the first hit. Back to the original restored the starting bytes in both themes.

### Review round 1

Claude Opus 5.5 requested changes on `74c874e1d99ebc0a81890f1481668fbded561b3d`. I reproduced all five findings. No pushback.

1. **Undo and Redo.** The mounted round-trip test failed on all three dials. Tempo and Swing left an identical history entry that blocked Undo. Volume wrote `vo: 80` where the payload had no volume field. A drag now applies absolute values to its starting snapshot. A return to that value restores the full history, including Redo. Undo and Redo advance even when the payload bytes match. Mounted tests and packed touch drags passed, including a round trip after Undo.
2. **Sound failures.** The mounted test found no alert, and the simulated clock got zero errors after Stop. The editor had cached a failed load and tied reporting to playback. It now retries failed channels on the next Play. A late failure reports once if the channel is still selected, even after Stop. Replacement and unmount retire the channel. The track alert cleared on retry success or a sound change. Calling `stop()` through the ref fired one stop callback.
3. **App playback.** In a three-page groove shortened from 16 to 8 after 14 submitted steps, the reviewed transport played `track-0` again. The same new test passed with the transport from main `6cfbc6f` and with the fix. Both played `track-1`. The fix calls `advancePosition` from the last valid step. The editor test checked step 8 before shortening, an in-range playhead afterwards and no skipped beat.
4. **Last sound wins.** Fake instruments now identify themselves on each note. Removing the ticket comparison in a temporary Vitest transform yielded IDs `[1, 3, 2, 2]` instead of `[1, 3, 3, 3]`. The candidate passed. With the Vitest module cache disabled, tests on the review fixes failed as expected for unconditional load cleanup, missing stop, missing stop time, missing disconnect, late volume, stale errors, playhead bounds, host changes, ref stop, both payload copies, drag grouping and the refusal alert.
5. **Layout and suggestions.** In both themes at 375px the four 44px selects centred their text. H, M, R and L grew from 8px-wide strips to 16 × 18px backgrounds, including stacked letters. The hit hint explains the first and second tap. Removing the last bar moves focus to the previous control or Add. The smoke test rejects `dist/modules.json` in the tarball. The verifier still reads it locally.

The first packed run timed out because the CSS build dropped `::picker(select)`. Keeping alignment in the shared rule restored 44px options. A separate trace showed touch release without a click after scrolling from Volume to Redo. The test now keeps both in view. It starts the sample-response timer at selection so keyboard navigation takes none of the request budget. Round 2 changed the gesture timing after CI reproduced the missing click.

`orch-deslop` simplified the bar focus and retry conditions, tightened the instrument assertions and shared the sample check between kit selections. All verification commands passed again.

### Review round 2

[Review 2](https://github.com/PepperHorn-Group/drumlet/pull/63#pullrequestreview-6428742372) confirmed every round 1 fix at `5818f016`. I accepted both new findings. The lead accepted the timing difference recorded below. No transport code changed in this round.

- **Touch.** [CI run 50588961482](https://github.com/PepperHorn-Group/drumlet/actions/runs/50588961482) failed at `exerciseEdits:242`. The Redo tap after a round-trip drag timed out after 15 seconds. The reviewer reproduced Chromium dropping the click on a plain page. My unchanged local run passed once. Earlier touch traces showed pointer and touch events without a click. The shared dial helper now waits 700 ms after touch release. This covers the direct drag before Undo and the round trip before Redo. Both still use real taps. No force, synthetic click or retry.
- **Repeat check.** All 10 consecutive runs passed, including 30 round trips with Redo. A temporary runner on port 5411 ran the packed `exerciseEdits` path unchanged in a fresh 375 × 850 dark touch context each time. It used the PepperScore host and local samples. The first three runs used Chromium’s 2× CPU slowdown. The remaining seven ran at normal speed. Each run checked the payload after Redo on Volume, Tempo and Swing, then all other edits, axe, undo, redo and reset. The packed editor matched the final build byte for byte.
- **Host switch.** The extended host test failed before the fix. After Hihat failed to load, switching hosts and selecting Kick left `['kick']` in the failure list. Cleanup now clears failures along with channels. The same test passed with no failed tracks. The previous assertion that the new host reloads instruments still passes.
- **Verification.** The first full browser check timed out mounting the eight-player grid under concurrent load, before reaching the editor. It passed separately with the same timeout. `orch-deslop` shortened the gesture comment and removed an unnecessary mapping from the regression assertion. All commands passed after cleanup, including `check:embed-route` for iframe playback, layout, themes, challenge and error routes, and both Share buttons.

### Package sizes

Node `gzipSync` on each file, summed once per static import graph. The base measurement used the unchanged package at `5f42ce7`.

| Asset | 0.2.0 | 0.3.0 |
|---|---:|---:|
| Player static graph, gzip bytes | 29,692 | 26,979 |
| Editor entry, raw / gzip bytes | absent | 13,070 / 5,068 |
| Editor static graph, gzip bytes | absent | 28,846 |
| Shared CSS, raw / gzip bytes | 39,614 / 6,150 | 44,385 / 6,826 |

### Decisions made

- The lead accepted a small app playback change. If shortening a groove strands the next step, the app advances immediately in groove and page modes. Main plays the leftover step first, even if it holds a hidden hit. In the review’s 120 BPM example, the next page starts at 1.850 s instead of 1.975 s. This keeps the editor from dropping a beat.
- Each undo entry pairs playable state with canonical bytes. Only edited fields use the new encoding. The editor trims hidden hits on resize and keeps track IDs across pages.
- A load ticket prevents a late sound from replacing a newer one. A packed run exposed a non-finite release time when disconnecting a ringing kit sample. The editor stops that voice at time zero before disconnecting.
- The first split build exceeded the player budget by 137 gzip bytes. Rolldown minification brought the static graph below the baseline. The verifier uses the build's module list so formatting cannot hide imports.

### Follow-ups and open questions

No open implementation questions. The lead owns review, merge and publication. Physical-device listening, production and downstream integration were outside T1 and were not run. The local PepperScore fixture uses fallback engraving fonts and a local note sample. The lead deferred an explanation of H and M to a separate item. Lint retains two existing hook warnings in `src/components/AuthModal.tsx` at lines 132 and 145.

For the lead's GBrain page `projects/drumlet`, record the live sound change and release-time finding above. Keep testing the standalone entries together because a host can mask duplicated playback ownership.
