# Handoff 0021-t1 — DrumletEditor 0.3.0

- **Date** 2026-12-20
- **Type** Return from Codex gpt-6.3-astra high to the Drumlet lead
- **Ledger** 0021 · [Spec](../specs/0021-groove-authoring.md) · [Plan r4, Contract 1 and T1](https://github.com/PepperHorn-Group/drumlet/blob/5f42ce78149df7d609f2bdda7f80316b36fe2f87/docs/plans/0021-groove-authoring.md) · [Dispatch](2026-12-20-0021-t1-drumlet-editor--lead-to-codex.md)
- **Branch** `orch/0021-t1-drumlet-editor`
- **Worktree** `/home/shaun/.t3/worktrees/drumlet/t3-f4b7263a-24bbf5c15d6fd7d0`
- **Base** `5f42ce78149df7d609f2bdda7f80316b36fe2f87`
- **Port** 5411, stopped after the check
- **PR** [Draft #63](https://github.com/PepperHorn-Group/drumlet/pull/63) against main
- **Status** Ready for review

## Goal and scope

The editor opens a v4 groove and reports validated edits to the host. The host saves. This branch owns only the [T1 files](../plans/0021-groove-authoring.md#t1--drumleteditor-package-030-this-repo) and the two T1 handoffs. The app keeps its existing undo behaviour through the extracted history functions. No changes to the codec, notation, app screens, other repos, grants or deployment. No tags or npm publication.

## Acceptance and verification

Run these from the repository root. The two browser paths below point to existing local installations.

```bash
export PLAYWRIGHT_CORE_PATH="$HOME/piano-invaders/node_modules/playwright-core"
export CHROMIUM_PATH="$HOME/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell"
npm ci
npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed
git diff --stat main...HEAD
```

## Return

**Outcome** Done. Commits `d3116bb` through `d36fbe2c4199f3f9e139a3328c6f47a5c5383b43`. The playback and payload tests passed at `48534f2` before the interface commit. The first full run at `6be5cdf` passed 346 tests. The cleanup removed type assertions and simplified undo, sound selection and size checks.

### Proof of done

Every result below covers the package committed as `d36fbe2c4199f3f9e139a3328c6f47a5c5383b43` on WSL2 Linux 6.6.87.2, Node 26.12.0, npm 11.20.0 and React 19.2.4. Browser checks used Playwright Core 1.64.1 and headless Chromium 158.0.8127.18 unless marked T3. Only the handoff changed after that commit. The port 5411 check used the same package before the last test-only touch timing change.

| Criterion | Result | Check and observation |
|---|---|---|
| AC1, exact payload | Pass | Vitest mounted all 98 stock grooves. Each ref returned the canonical bytes before editing and after one hit and Undo. On every groove, each edit type passed `validateV4` and matched `resolveGroove` by encoded state and actual step arrays. |
| Contract 1, defaults and history | Pass | `src/editor/model.test.ts` compared exact bytes for explicit defaults, null voice keys, names, headings, written rests, split steps, sticking, metadata and moved rows. Reset replaced different `pm` through undo and redo. Mounted tests checked host rerenders, stable pad identity, callbacks, dirty state, 50 undos and held keys. |
| Contract 1, limits and signatures | Pass | Vitest rendered 4,096 buttons. At 4,097 and at 17 pads with one 125,000-part split the alert and error callback fired with no pads mounted. Tests refused additions past either limit and a longer signature past the pad limit. A small groove with 17 tracks and 33 pages opened intact. Tests refused an unavailable first hit and named the stranded Coda on page two. Going from 4/4 to 2/2 preserved sticking at step 16. |
| Contract 1, playback | Pass | Simulated clock in `src/editor/playback.test.ts` kept the submitted split at 0.10, 0.35 and 0.60 seconds. The edit sounded at 0.85. Tests covered rapid out-of-order loads, late failure with the other track playing, first hits, new voices, volume undo, page reuse, shortening without a gap and losing ownership during loading. |
| AC2, graph and SSR | Pass | `verify:lib` followed static and dynamic chunk edges and checked bundled source names. Neither path reached editor code. Both entries imported with throwing browser globals. The codec stayed dependency-free. |
| Must not break | Pass | In a temporary Vite build a transform appended `export { DrumletEditor } from "../editor/index.js"` to the player entry in memory. The same verifier exited 1 as expected with `Player reaches editor source editor/model.ts in editor-DfEeFfQC.js`. On the unmodified package it exited 0. |
| AC2, audio | Pass | `check:embed` observed one AudioContext on each packed page. Every transition between editor, player and real PepperScore 0.4.1 stopped the previous owner through PepperScore's audio host. The standalone pair also stopped each other. The score loaded the local C note. The harness counted scheduled sample starts, intercepted machine and MIDI requests with local audio and blocked outside traffic. |
| AC3 | Pass | Both 375 × 850 runs measured 375px for editor width, scroll width and document width. Touch taps and drags, then keyboard alone, covered accents, sticking, kits, sounds, volume, tempo, swing, signature, track moves both ways, track and bar additions and removals, undo, redo and reset. Two drags undid separately. Axe-core 4.10.3 found zero serious or critical editor issues on each run. |
| App and package | Pass | All commands above passed. Vitest passed 348 tests in 28 files including the unchanged app suite. Existing player checks passed all 12 host isolation probes, notation loading and shared audio. No dependency changed. Only the temporary host installs PepperScore and axe. |
| Scope | Pass | `git diff --check` passed. The diff from the common base contains only T1-owned paths. Outside docs, 1,494 lines were added and 101 removed. The lockfile changes only the package version. |

**Port 5411 journey — pass on d36fbe2c4199f3f9e139a3328c6f47a5c5383b43.** T3 preview opened the packed `/editor.html` on `0.0.0.0:5411` in a 1280 × 800 viewport with a measured 375px editor. Basic 8th-Note Rock opened at 100 BPM with four tracks and four bars. Two taps on Crash step 2 changed 0 → 1 → 2. Sticking added R. I chose Snare On 1, set volume to 81, tempo to 101, signature to 3/4 and swing to 1%. The row had 12 steps and kept the R. Adding a track and bar took both counts to five. Removing them returned both to four. Twelve undos restored the initial bytes and cleared dirty. Redo restored the first hit. Back to the original returned the initial bytes again.

### Package sizes

Node `gzipSync` on each file, summed once per static import graph. The base measurement used the unchanged package at `5f42ce7`.

| Asset | 0.2.0 | 0.3.0 |
|---|---:|---:|
| Player static graph, gzip bytes | 29,692 | 26,939 |
| Editor entry, raw / gzip bytes | absent | 12,447 / 4,794 |
| Editor static graph, gzip bytes | absent | 28,534 |
| Shared CSS, raw / gzip bytes | 39,614 / 6,150 | 43,874 / 6,765 |

### Decisions made

- Each undo entry pairs playable state with canonical bytes. Only edited fields use the new encoding. The editor trims hidden hits on resize and keeps track IDs across pages.
- A load ticket prevents a late sound from replacing a newer one. A packed run exposed a non-finite release time when disconnecting a ringing kit sample. The editor stops that voice at time zero before disconnecting.
- The first split build exceeded the player budget by 137 gzip bytes. Rolldown minification brought the static graph below the baseline. The verifier uses the build's module list so formatting cannot hide imports.

### Follow-ups and open questions

No open implementation questions. The lead owns review, merge and publication. Physical-device listening, production and downstream integration were outside T1 and were not run. The local PepperScore fixture uses fallback engraving fonts and a local note sample. One touch rerun timed out on Undo after a dial drag. The test now waits for release and scrolls Undo into view before tapping. The full rerun passed. Lint retains two existing hook warnings in `src/components/AuthModal.tsx` at lines 132 and 145.

For the lead's GBrain page `projects/drumlet`, record the live sound change and release-time finding above. Keep testing the standalone entries together because a host can mask duplicated playback ownership.
