# Plan 0021 — Groove authoring and member copies

- **Spec:** ../specs/0021-groove-authoring.md (approved 2026-12-20)
- **Revision:** r1
- **Base:** main @ 85170d5
- **Verification (this repo):** `npm ci && npm run typecheck && npm run lint && npm run build && npm test`, then `npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed`

## Approach

The work runs in the spec's three releases. This revision plans release 1 in detail. Releases 2 and 3 are outlined, and each gets its own revision and plan review before dispatch, because their schema depends on what release 1 ships.

Release 1 has three tasks:
1. **T1 (drumlet)** adds `DrumletEditor` to `@pepperhorn/drumlet-player` at `./editor`.
2. **C1 (crf-admin)** adds a "made by" field to `groove_pattern`. Staff create access to patterns already exists (0017 C1c), and the `drumlet-pattern` hook already validates payloads on every save.
3. **S1 (crf-staff)** adds Groove to the message composer, with pick, make and edit.

The editor reuses the existing sequencer reducer, `EndlessGrid` (already has `editable`), `Knob`, `usePlayerPlayback` and the codec. It doesn't reuse the app's `Grid`, `TrackControls`, `SoundPicker` or `Transport`, which carry drag and drop, VexFlow, text editing and app-only features.

## Contract 1 — `@pepperhorn/drumlet-player/editor` (T1 → S1 and release 2)

```ts
export interface DrumletEditorProps {
  /** Loaded once per `key`. A later change to this prop doesn't replace the edits. */
  groove: V4Payload;
  /** Target of "Back to the original". Defaults to `groove`. */
  original?: V4Payload;
  /** Called after every change that alters the payload, including undo and redo. */
  onChange?(payload: V4Payload, info: { dirty: boolean }): void;
  onPlay?(): void;
  onStop?(): void;
  onError?(error: GrooveError | Error): void;
  theme?: 'light' | 'dark';
  assetBaseUrl?: string;
  audioHost?: AudioHost;
  className?: string;
}
export interface DrumletEditorHandle {
  getPayload(): V4Payload;
  isDirty(): boolean;
  stop(): void;
}
export const DrumletEditor: ForwardRefExoticComponent<DrumletEditorProps & RefAttributes<DrumletEditorHandle>>;
export function createBlankGroove(): V4Payload;
```

- **The host saves.** The editor has no save, name or close control, and makes no request except for kit samples.
- **Unedited means unchanged.** Until the first edit, `getPayload()` returns the canonical form (`canonicalV4`) of `groove`. `dirty` compares the canonical current payload with the canonical `groove`, so undoing every edit makes it clean again.
- **Output is always valid.** Every payload it emits passes `validateV4`. An invalid `groove` shows the player's error state and calls `onError`.
- **Nothing is lost.** Fields the editor has no control for survive an edit: `pm`, `hu`, `st`, each track's `vm`, `rv` and voice keys, page names, section headings and split steps. Tapping a split step changes its first sub-hit, as the app's endless view does.
- **Hits and accents.** Tapping a pad steps through the track's velocity levels, as in the app.
- **Sticking.** A "Hits / Sticking" switch makes a tap step through none, R, L and B. The keyboard keys R, L, B, `-` and Backspace work in both modes.
- **Tracks.** Add, remove, move up and move down with buttons. Sound is a kit choice and a sound choice, using native selects with the built-in sounds that `validateV4` accepts. Choosing a sound sets the track's name. There is no text input anywhere in the editor.
- **Bars.** One "bar" is one payload page. When a page holds more than one bar, the buttons say "Add 2 bars". A new one is empty and goes at the end. Any one can be removed.
- **Limits.** At least one track and one page. Adding stops at 16 tracks and 32 pages. Bigger grooves still open and keep everything.
- **Time signature.** It offers the app's `TIME_SIGNATURES`. Changing it keeps the step value when the new signature has a step configuration with that value, and otherwise uses the default. Hits keep their step number, and steps past the new end are dropped from the payload. One undo restores them.
- **Undo.** At least 50 steps. One drag of a tempo, swing or volume control is one step. "Back to the original" is also one step, so it can be undone.
- **Edits while playing** are heard from the next pass of the step. A changed or added sound loads without stopping playback, and stays silent until it has loaded. If it can't load, `onError` is called, the edit stays and the rest keeps playing.

## Contract 2 — pattern author (C1 → S1)

- `groove_pattern.made_by`: nullable many-to-one to `directus_users`, "set null" on delete. Existing rows stay null.
- The Staff server sets it from the signed-in staff user, and never from the request body. If Staff writes as a service identity, `user_created` can't be used for this.
- It isn't added to the BeCreative App's or the public's readable fields.
- Field names, permission rows and the rollback come from the crf-admin lead's dry run.

## Verification risks

- **Edits during playback** are the main unknown. `usePlayerPlayback` prepares instruments once and caches the promise (`src/player/usePlayerPlayback.ts`), so an added or changed sound would stay silent. T1 proves this slice first: add a track and change a sound during playback, with a fake host and then the real engine, before building the rest of the interface.
- **Shared audio across two entry points.** `index.js` and `editor.js` must import the same chunk for `sharedAudioContext` and `claimPlayback`. A duplicate would break "starting one stops the others". T1 checks this in the packed build with an editor and a player on one page.
- **T1 → S1 boundary.** S1 owns the integrated check: a groove made in the real Staff composer is saved through the hook on the test Directus, reopened unchanged, and played by the BeCreative preview. Failure case: the hook refuses the save, and the composer keeps the edits and attaches nothing.

## Release 1 tasks

### T1 — DrumletEditor, package 0.3.0 (this repo)
- **Depends on:** —
- **Kind:** impl
- **Risk:** high (public API, audio)
- **Route:** implement (default), codex sol high, by the owner's instruction on 2026-12-20
- **Owns:**
  - `src/editor/**` (new)
  - `src/state/history.ts` (new) and tests, `src/state/SequencerContext.tsx` (use the extracted history only)
  - `src/player/usePlayerPlayback.ts`, `src/player/DrumletPlayer.tsx` (only to share code with the editor), `src/player/styles/**`, and their tests
  - `src/components/EndlessGrid.tsx`, `src/components/Cell.tsx` and tests (optional props only; app behaviour unchanged)
  - `src/audio/useAudioEngine.ts` and tests, only if loading during playback needs it
  - `packages/drumlet-player/**`, `package-lock.json` (version only)
  - `scripts/pack-smoke.mjs`, `scripts/player-embed.check.mjs`, `scripts/editor-embed.check.mjs` (new, optional)
  - `CHANGELOG.md`
- **Acceptance:** AC1, AC2 and AC3, plus:
  - Contract 1 in full.
  - Opening each of the 98 stock grooves and calling `getPayload()` gives its canonical payload byte for byte. For each one, an edit followed by its undo does too.
  - A fixture that carries every field without a control keeps those fields after each kind of edit.
  - The app's undo, endless view and stored state behave as before, with existing tests unchanged.
  - Importing `./editor` on the server touches no browser global. `index.js` reaches no editor module through static or dynamic imports.
  - No new dependency. `index.js`'s static graph grows by at most 1 KB gzipped, and the return handoff reports the size of `editor.js` and `style.css` before and after.
- **Verify:** the item's verification above.

### T1-release — publish 0.3.0 (lead)
- **Depends on:** T1 merged, and the owner's OK to tag
- The tag must match the package version. The owner fixes npm trusted publishing first, or gives a token as for 0.2.0.

### C1 — "made by" on patterns (crf-admin lead)
- **Depends on:** Contract 2. Can run alongside T1.
- **Acceptance:** rehearsed on the test Directus with a dry run, replan 0 and rollback. Staff's write identity can create a pattern with `made_by` and read it back. BeCreative's identity can't read it. Existing rows and grants are unchanged. Production waits for the owner's OK.

### S1 — Groove in the Staff composer (crf-staff lead)
- **Depends on:** T1 published and C1 on the test Directus. **Pick a groove** and the sent-message player need only 0.2.0, so they can start now.
- **Acceptance:** AC4, AC5, AC6 and AC14, plus:
  - "Groove" appears in the **Add block** menu and the quick-add row, only when the release switch is on.
  - A picked pattern must be published, checked again on the server at save.
  - New patterns are validated with `validateV4` on the server, and created once even if the save is retried.
  - Attaching a new pattern can't leave another message changed, and a failed message save reports whether the pattern was created.
  - Studio-made Groove blocks keep their sort and every field the composer doesn't show.
  - The spec's integrated check passes on the test Directus.
- **Production:** off by default. It goes live after 0017's I1 passes, with the owner's OK.

## Merge order

T1 → T1-release → S1. C1 is applied in production before S1 is switched on.

## Releases 2 and 3 (outline, not dispatchable)

- **Release 2:** crf-admin collections for copies and staff comments, with one copy per member and block enforced by a unique key. BeCreative: **Make it mine**, server-side access checks, **My grooves**. crf-staff: the alert, its single unread row with retry, and the copy page with comments. Covers AC7–AC10.
- **Release 3:** crf-admin share fields with a random token, BeCreative's family-only switch and public page, and the staff turn-off. Covers AC11–AC13.

## Risks

- The npm trusted publisher is still broken, so publishing 0.3.0 needs the owner.
- 0017's I1 can still change the block's behaviour. It doesn't change Contract 1.
- BeCreative stays on 0.2.0 until release 2. Both versions read the same payload.
