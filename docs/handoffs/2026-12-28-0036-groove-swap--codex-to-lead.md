# Handoff for 0036 · Drumlet player groove swaps

- **Outcome** Done · draft for review
- **Date** 2026-12-28
- **Type** Return from Codex to lead
- **Ledger** 0036 · [Dispatch and acceptance criteria](2026-12-28-0036-groove-swap--lead-to-codex.md)
- **Branch** `orch/0036-groove-swap` · [Branch PR](https://github.com/PepperHorn-Group/drumlet/pulls?q=is%3Apr+head%3Aorch%2F0036-groove-swap)
- **Base** `aa3fec47f6e329a5820208e9095293aaa2a1bd3d` · **Implementation** `845e85a257fc2c0de7690a6935a603c0eb7ace23`
- **Worktree** T3 worktree `t3-76371534-d2040e0dab755164` · **Preview** 5560

## Goal and scope

A mounted `DrumletPlayer` follows a change to its host's `groove` prop. Changes are in the player, its regression suite, the changelog and the handoffs. The editor, Full View renderer, pad layout, styles and package version stayed outside the patch.

## Cause and decisions

React DOM 19.2.4 commits Effect Event updates for plain function components and skips the `forwardRef` case. [React issue #34818](https://github.com/facebook/react/issues/34818) was fixed by [PR #34831](https://github.com/facebook/react/pull/34831) and shipped in [React 19.3.0](https://github.com/facebook/react/releases/tag/v19.3.0). In an isolated React/jsdom probe, the same effect reported `first, second` in a function component and `first, first` inside `forwardRef`. The player did commit “Loading groove…” and tear down the old UI. Its resolver and name Effect Events still read the previous prop, so the newly mounted player showed the previous groove. The packed browser reproduced 128 pads before and after a direct swap to a 96-pad target. Mounting the target again produced 96 pads.

The player captures the input with its existing content key and displays only the result for that request. It reports each shown resolution once using the current host callbacks. A swap stops through the old playback handle before the child tears down. A plain unmount with built-in audio already stopped sound without calling `onStop`. Hosted audio already called `onStop` if it had started. The patch preserves both plain-unmount behaviors and calls `onStop` once for a swap from a playing groove.

Background consulted in GBrain includes `projects/drumlet` and `gotchas/drumlet-playing-pad-visibility-on-dialog-close`. The source, tests and packed host provide the evidence for this issue.

## Verify with

```sh
npm ci
npm run typecheck
npm run lint
npm run build
npm run build:lib && npm run verify:lib
VITEST_MAX_WORKERS=2 npm test
VITEST_MAX_WORKERS=2 npm test -- --testTimeout 30000
npm test -- src/player/DrumletPlayer.test.tsx -t 'reloads a changed stock groove'
```

The preview exercise used the packed `/message.html` fixture on port 5560 with Chromium 1248 at 390 × 844. The probe drove the host setter and the visible playback and Full View controls. It observed Web Audio source starts and stops.

## Proof of done

- **Groove changes and invalid inputs** — Pass in packed Chromium. The host swapped from a synthetic 128-pad groove through 16, 32, 256, 96 and 16 pads, then the invalid-share error and the recovered 32-pad groove. The matrix ran stopped, playing with built-in audio in Strict Mode, and playing with host audio. Two quick changes ended on the 256-pad rock groove. A unit test also superseded a pending invalid share and checked that errors reached the replacement callback.
- **Full View** — Pass. The open dialog detached on the first swap, the banner was again the hit target, and the page scrolled. Reopening in Notation after a later swap showed “Basic 8th-Note Rock”. No uncaught page errors.
- **Audio and callbacks** — Pass. The browser observed old sample sources stop and no more sample starts for 350 ms after each playing swap. Pressing Play in the replacement scheduled samples again. Each playing pass reported six stops for six playing swaps, and the stopped pass reported zero. Unit tests check one `onReady` per resolved groove and continuous playback across equivalent objects and changes to `bpm`, `view`, `display` and callbacks.
- **Regression test** — Pass on the branch and reproduced on the pinned main-line base. The new stock swap assertion failed on the base because it found 96 pads after the second `onReady` where 256 were expected. The test passes with the request snapshot.
- **Library budget** — Pass. The standalone build was 30,644 gzip bytes. The combined tree with [PR #68](https://github.com/PepperHorn-Group/drumlet/pull/68) at `159751ceea50a0d4f1f3e149a16b413a9f7b478c` was 30,670 gzip bytes, 46 under the 30,716-byte limit. `git merge-tree --write-tree` produced `ec6d3d3f41e649ec83414b296017129c223428d4`. Both trees passed `build:lib` and `verify:lib`.

## Checks and limitations

Typecheck, lint, the app build, library build and verification passed. Lint reported two existing hook-dependency warnings in `AuthModal.tsx`. On the shared machine the default full suite passed 441 of 442 tests. The existing editor key-repeat test hit the 15-second timeout while the packed host was building. It passed on its own with the default timeout on Node 24.24.0. The full suite passed all 442 tests with a 30-second runner timeout on Node 26.12.0.

The orch-deslop pass removed the remaining Effect Event from resolution reporting and checked the diff and handoff wording. Verification was rerun after the cleanup. The focused packed-browser exercise used browser audio source events. Physical-device listening is unverified. The full `check:embed` run is left to CI as requested.

## Review round 1

[The review](https://github.com/PepperHorn-Group/drumlet/pull/76#pullrequestreview-6529836094) found that the alert can appear before the passive effect sends `onError`. Both test sites now wait for the callback after finding the alert. The other positive callback assertions already wait for the callback, flush updates through `act`, or await the playback rejection that follows the callback.

The branch merged `origin/main` at `a9b79c1a52fa74c2d8902b4561ec60e6ccd355dc`, which includes #68 and #74. On Node 24.24.0, the three affected cases passed 300 repetitions each in a temporary test file that used the updated assertions. All 113 tests in the eight tracked player test files passed. Typecheck, lint, app build, library build and `verify:lib` passed. The static player entry was 30,671 gzip bytes, 45 under the 30,716-byte limit. The full suite and packed embed suite run in CI.
