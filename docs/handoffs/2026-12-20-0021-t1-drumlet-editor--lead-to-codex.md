# Handoff: 0021-t1 — DrumletEditor, package 0.3.0 (lead → codex)

- **Date:** 2026-12-20
- **Type:** dispatch
- **Ledger:** 0021 · **Spec:** docs/specs/0021-groove-authoring.md · **Plan:** docs/plans/0021-groove-authoring.md (task T1, Contract 1)
- **Branch:** orch/0021-t1-drumlet-editor · **Worktree:** created by T3
- **PR:** —
- **Base commit:** main at dispatch (`git log -1 origin/main`)
- **Port:** 5411
- **Status:** open

## Goal

Add a `DrumletEditor` React component to `@pepperhorn/drumlet-player`, exported from `@pepperhorn/drumlet-player/editor`. It takes a v4 payload, lets someone edit the groove by touch or keyboard, plays it, and reports a valid v4 payload back. The crf-staff app uses it first, and BeCreative later, so the host app does the saving. Set the package version to 0.3.0. The lead tags and publishes it after the merge.

## Context you need

- **Plan Contract 1 (plan r4) is the specification.** The spec section "The shared editor (drumlet)" gives the behaviour in user terms.
- Reuse:
  - `sequencerReducer` (`src/state/sequencerReducer.ts`), which already has every edit action
  - the undo history inside `src/state/SequencerContext.tsx`. Extract it to `src/state/history.ts` and keep the app on it
  - `EndlessGrid` with `editable`, `onToggleStep` and `onSetSticking`
  - `Knob`, `usePlayerPlayback`, and `encodeStatePayload` / `hydratePayload` / `canonicalV4`
- `src/App.tsx:185` shows how the app routes an endless-view tap to `TOGGLE_CELL`, which acts on the current page.
- `DrumletPlayer.tsx` shows the root class, theme attribute, host audio and error state to match.
- `DESIGN.md` for all visual choices. Every element needs a contextual class name first (`drumlet-editor-…`).

## Scope

- **In:** plan task T1.
- **Out:** crf-staff, becreative, crf-admin, publishing, tags, and any new feature in the Drumlet app.
- **Files you own:** the **Owns** list of plan task T1, plus your own 0021-t1 handoff files.
- **Do not touch:** `src/App.tsx`, other `src/components/**`, `src/notation/**`, `src/codec/**`, `.github/**`, the ledger, specs and plans. If you need one of these, stop and say so in the return handoff.

## Order of work

1. Prove the two risky parts first, with tests and no interface: edits during playback, and keeping untouched payload fields exactly. If either can't meet Contract 1, stop and report what you found.
2. The rest of the editing state and undo. Keep it in `src/editor/**`, on top of the existing reducer.
3. Interface, package entry and styles.
4. Packed-build browser checks.

## Acceptance criteria

- [ ] AC1, AC2 and AC3 from the spec
- [ ] Contract 1 in full
- [ ] Every extra bullet under T1 "Acceptance" in the plan

## Verify with

```bash
npm ci
npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed
```

| Criterion | Check |
|---|---|
| AC1 | Vitest over all 98 stock grooves and the every-field fixture. Each kind of edit produces a payload that passes `validateV4`, and `resolveGroove` gives it the same playable state as the editor's |
| AC2 | `verify-dist` walks the graph from `index.js`. Two packed pages. One has an editor, a player and a real PepperScore score (`pepperscore@0.4.1`, the version BeCreative uses) on one `audioHost`. The other has an editor and a player with no `audioHost`. On each: one AudioContext, and starting any one stops the others |
| AC3 | Packed build in Chromium, in a container that is really 375px wide, once with touch and once with keyboard only. Cover every edit, including moving a track. `axe-core` must report no serious or critical issue |
| Journey | Serve the demo on `0.0.0.0:5411`. Open a stock groove, change hits, an accent, sticking, a sound, volume, tempo, time signature and swing, add and remove a track and a bar, undo everything, redo, go back to the original. Record what you saw |

**Must not break (both results needed before merge):** a player without the editor loads no editor code. Make a temporary local fixture that imports the editor from the player entry and show that the new `verify-dist` assertion fails on it, then show that it passes on the candidate.

Install `pepperscore` and `axe-core` at pinned versions in the temporary packed host that `scripts/pack-smoke.mjs` creates, never in this repo's or the package's dependencies. The existing host page is 640px wide and the browser check blocks outside requests, so add a narrow layout and serve small local sample fixtures for each sound family you use (`assetBaseUrl` only redirects the acoustic kit). Record the size of `index.js`'s static graph on the base before you change anything.

If a required check can't run, report it as not run with the reason. Real-device audio isn't expected from you.

## Known gotchas / decisions already made

- Don't call `hydratePayload` again after your own `onChange`. It creates new track ids, which drops loaded instruments and focus.
- `usePlayerPlayback` caches its prepared instruments for the life of the component. `useAudioEngine` ignores a second load for a track that is already loading, and plays whatever instrument currently has that track's id. `useTransport` schedules each step up to about 100 ms before it starts, with all of its split and swung notes at once. Contract 1 accepts that, so don't add note cancelling.
- `canonicalV4` orders fields but doesn't add or drop defaults. A hydrate and encode round trip does, so it can't be used to get an unedited payload back. The codec itself doesn't need to change.
- `ADD_PAGE` gives the new page's tracks new ids. In the editor they must keep the existing ids, as `hydratePayload` does.
- `verify-dist.mjs` looks for the kit URL in `index.js` and follows static imports only. Both need to change (plan, "Verification risks").
- `SET_TIME_SIG` always resizes to the default step count, so following it with `SET_STEPS_PER_PAGE` loses sticking. Work out the final size first and resize once. A heading past the new end would appear in the next page, so Contract 1 refuses that change.
- `SET_CURRENT_PAGE` followed by `TOGGLE_CELL` is one undo step, because page selection isn't recorded.
- `encodeStatePayload(state)` sets `pm` to null unless you pass the original metadata.
- Tempo, swing and humanize already merge into one undo step. Volume doesn't yet. Two separate drags of the same control should be two steps.
- `EndlessGrid` mounts a button for every pad, so the 4,096-pad limit replaces any windowing. Don't build windowing. A split step draws one element per part, and `masterVelocity` crashes on a very long split, so check the 16,384-note limit before mounting the grid.
- Every bundled source file needs the MIT SPDX header on line 1, and every bundled `.tsx` needs an `@source` line in `src/player/styles/tailwind.css`. The build fails otherwise.
- The scoped stylesheet only styles elements inside `.drumlet-player`, so the editor's root needs that class too. `rem`, viewport units, `position: fixed` and viewport media queries are refused by `verify-dist`.
- Kit URLs in a built package point at the published version on jsDelivr. 0.3.0 isn't published yet, so use `assetBaseUrl` in checks.
- Playwright and its browser aren't in this repo. Use `PLAYWRIGHT_CORE_PATH` and `CHROMIUM_PATH` as `scripts/player-embed.check.mjs` does. A copy is in `~/piano-invaders/node_modules`.
- `src/notation/renderStaff.test.ts` sometimes fails under load. Report it if you see it.
- GBrain `projects/drumlet`: one shared AudioContext per page, and importing the package must not touch browser globals.

## Open questions

None. If Contract 1 conflicts with what the code can do, stop and write the question in the return handoff.

---
## Receiver ack
Accepted on 5f42ce7 by Codex gpt-6.3-astra high. I will test live scheduling and exact v4 preservation before building controls, then share undo with the app and ship the editor as a separate 0.3.0 entry in the T1 files only. I will check both packed audio setups, 375px touch and keyboard, the broken import fixture and the port 5411 journey. The host saves. The lead handles release.

---
## Return
See `docs/handoffs/2026-12-20-0021-t1-drumlet-editor--codex-to-lead.md`, written by the implementer.
