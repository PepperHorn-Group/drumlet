# Handoff: 0028 — [quick] The full view always closes soon after Close (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0028 · **Dispatch:** [lead to claude](2026-12-24-0028-close-limit--lead-to-claude.md)
- **Branch:** orch/0028-close-limit · **Worktree:** /home/shaun/.t3/worktrees/drumlet/t3-7752b978-4f00a591ac336543
- **PR:** none. The brief asks for one once the checks pass, and there is no code to check
- **Base commit:** a7857ec
- **Status:** open

## Return

- **Outcome:** blocked. The limit must be longer than normal closing in all four cases and at most 2 s. With 1,024 pads at 4x, normal closing takes 2.2 to 5.5 s, so no limit does both. The handoff says to stop there. No code is committed.

### Question for the lead

May the 1,024-pad case at 4x hit a 2 s limit?

- **A. Yes, use 2 s (my recommendation).** The slowest close in the other three cases took 1.1 s. In the 1,024-pad case at 4x, notes are already late before anyone presses Close, and a cut at 2 s didn't add late notes (below).
- **B. No, use about 7 s.** Normal closing never hits it, but S63 measured 7 to 9 s in WebKit, so it would hardly help there.
- **C. No limit.** Only a second press closes at once.

A also passes criterion 5 as `check:embed` is written. Its regular cases are 1,024 pads at 1x and 64 at 4x. `--stress` adds 1,024 pads at 4x, but there it only times closing after Notation, which took 0.8 s.

### Closing times

From the click on Close to the dialog closing, in ms. Packed player built from a7857ec, Chromium headless shell 1248, 375 × 812, playing at 200 BPM. The machine was busy: 8 to 40% idle, load 15 to 28, so these are higher than on a quiet one.

| Case | No change | After Notation | After Grid | Notation, Grid, Notation, then Close at once |
|---|---|---|---|---|
| 64 pads, 1x (3 runs) | 94 to 174 | 100 to 110 | 184 to 392 | 129 to 366 |
| 1,024 pads, 1x (3 runs) | 239 to 790 | 187 to 356 | 300 to 1,057 | 309 to 442 |
| 64 pads, 4x (2 runs) | 517 to 821 | 162 to 202 | 517 to 702 | 267 to 483 |
| 1,024 pads, 4x | **2,170 to 2,840** (5 runs) | 829 (1 run) | **4,328 to 5,478** (5 runs) | 1,613 (1 run) |

A busy machine doesn't explain the last row. The four slowest closes after Grid (5,290 to 5,478) ran at 27 to 40% idle, and took 40 to 48 frames each.

The first run of the script reached its 5-minute limit during the 64-pad case at 4x, before printing it. The repeat finished. I didn't find out why.

### Notes with a cut at 2 s

1,024 pads at 4x on the same build. The cut sends the dialog a `cancel` event that can't be cancelled, 2 s after Close, which runs today's `dismiss()`. "Before" is the latest note in the 800 ms before Close. Positive means late.

| Close | Cut | View gone (ms) | Before (ms) | Late notes | Latest (ms) |
|---|---|---|---|---|---|
| After Grid | no | 4,197 | 128 | 97 of 232 | 503 |
| After Grid | no | 3,692 | 96 | 101 of 220 | 323 |
| After Grid | 2 s | 2,888 | 119 | 72 of 182 | 689 |
| After Grid | 2 s | 2,722 | 12 | 92 of 184 | 516 |
| No change | no | 2,656 | -10 | 71 of 168 | 525 |
| No change | no | 2,371 | 0 | 79 of 166 | 278 |
| No change | 2 s | 2,329 | -16 | 78 of 165 | 440 |
| No change | 2 s | 2,076 | 8 | 73 of 150 | 184 |

After Grid, the cut had fewer late notes, but its latest note was later. Two runs each on a busy machine is weak evidence. By the timing check's own rule (40 ms to spare before the action), none of these runs would count.

### Acceptance criteria

All seven are **not run**, because there is no candidate. The WebKit times before the change are also still to do. The `Verify with` commands were not run, apart from `npm run build:lib` on a7857ec, which passed.

### Decisions made

None committed. The draft below passes `typecheck` and `eslint` with a 2 s limit. It has not been run in a browser or a unit test.

- **An early close has to go through the dialog's close event.** 0025's `AppFullView.tsx` wraps `onDismiss` and `onClosed` to forget a beat tapped while stopped. If the hook calls its own `dismiss()`, the view unmounts and neither callback runs, so Play could start on another page. The draft shows the message, then closes the dialog, and its event calls `onClosed` as usual.
- **The grid's missing tracks are drawn at once.** The message adds one track per frame after a change to Grid, so an early close would show only some of them.

```diff
diff --git a/src/player/useFullView.ts b/src/player/useFullView.ts
index 9a8c9f4..8a63846 100644
--- a/src/player/useFullView.ts
+++ b/src/player/useFullView.ts
@@ -1,3 +1,3 @@
 // SPDX-License-Identifier: MIT
-import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
+import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from 'react';
 import { flushSync } from 'react-dom';
@@ -13,2 +13,5 @@ let again = false;
 
+/** The longest that closing may wait for slow frames, in ms. Normal closing is quicker. */
+const CLOSE_LIMIT = 2000;
+
 /** WebKit remembers that a module failed to load, so the next try needs another address. */
@@ -58,2 +61,3 @@ export function useFullView({ surface, button, enabled, display, active, trackCo
   const [previewDrawn, setPreviewDrawn] = useState(false);
+  const closing = phase === 'closing' || phase === 'uncovered' || phase === 'leaving';
   const covered = phase === 'open' || phase === 'closing';
@@ -123,2 +127,9 @@ export function useFullView({ surface, button, enabled, display, active, trackCo
 
+  const stopWaiting = useEffectEvent(finish);
+  useLayoutEffect(() => {
+    if (!closing) return;
+    const timer = setTimeout(() => stopWaiting(), CLOSE_LIMIT);
+    return () => clearTimeout(timer);
+  }, [closing]);
+
   function open() {
@@ -158,2 +169,3 @@ export function useFullView({ surface, button, enabled, display, active, trackCo
   function close() {
+    if (closing) return finish();
     if (phase !== 'open') return;
@@ -163,2 +175,14 @@ export function useFullView({ surface, button, enabled, display, active, trackCo
 
+  /** Skips the rest of the steps. The dialog's own close event still reports that the view has gone. */
+  function finish() {
+    const dialog = surface.current?.parentElement?.querySelector<HTMLDialogElement>('.full-view[open]');
+    if (!dialog) return;
+    restore(surface.current, latest.current);
+    flushSync(() => {
+      setDrawnTracks(Infinity);
+      setPhase('leaving');
+    });
+    dialog.close();
+  }
+
   /** The browser closes the dialog at once, as after a second Escape. */
```

### Out-of-scope issues found

None.

### Follow-ups

- After an answer: finish the draft, add the slow-frames and second-press checks, and take the WebKit times before and after.
- The static entry has 109 gzip bytes left once 0025 is in (30,716 less 30,579 and 28). The draft's size is not measured.

### For GBrain (lead to promote)

- GBrain pages used: `gotchas/drumlet-playing-pad-visibility-on-dialog-close`, `projects/drumlet`.
