# Plan 0021 — Groove authoring and member copies

- **Spec:** ../specs/0021-groove-authoring.md (approved 2026-12-20)
- **Revision:** r5
- **r4 → r5 (crf-staff lead, 2026-12-20):** Contract 4 states the result for overlapping saves instead of a lock, and AC14 has one exception for messages that already have a Groove. T1 and Contract 1 are unchanged.
- **r3 → r4 (plan review r3, 2026-12-20, both remaining findings accepted):** a limit on split-step notes next to the pad limit (T1), and Staff saves of one message run one at a time (S1a, S1b). Not reviewed again: three rounds are the limit. The owner approved starting T1 on r4 on 2026-12-20, with astra as the implementer.
- **r2 → r3 (plan review r2, 2026-12-20, nine findings, all accepted, one fixed by a smaller scope):** a firm size limit instead of rendering huge grids, real bar counts, headings can't be stranded, edit timing is per step, a style read grant, retry matching on the whole saved pattern, unclear message saves are checked before a retry, and stale edits are caught by item id.
- **r1 → r2 (plan review r1, 2026-12-20, all nine findings accepted):** edits keep untouched payload fields exactly, output is checked before it's emitted, the edit-while-playing promise matches the scheduler, T1 owns the transport, C1 changes two grants, S1 replaces changed blocks instead of updating them, S1 has a retry contract and is split in two, the release switch covers the server, and AC2 and AC3 need real evidence.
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
- **Only what was edited changes.**
  - Until the first edit, `getPayload()` returns `canonicalV4(groove)`. `dirty` compares canonical bytes with that.
  - History stores the canonical payload next to the playable state. Undo and redo restore the stored payload, never a fresh encode.
  - An edit changes only the payload fields it concerns. Everything else keeps its exact form, including explicit defaults (`vm:3`, `vo:80`, `rv:20`), null voice keys, default page names, empty headings, written-out silent rows and all-rest sticking. Rows follow their track when tracks move.
  - Fields with no control survive: `pm`, `hu`, `st`, `vm`, `rv`, page names, section headings and split steps. "Back to the original" replaces the whole payload, `pm` included, and undo restores it.
- **Output is always valid.** The editor runs `validateV4` on each edit's result before it's kept. An edit that would fail is refused with a short message, and nothing changes. An invalid `groove` prop shows the player's error state and calls `onError`.
- **Unavailable sounds.** A silent track can carry a sound the player can't load. Tapping a pad on it asks for a sound to be chosen first.
- **Hits and accents.** Tapping a pad steps through the track's velocity levels, as in the app. Tapping a split step changes its first sub-hit, as the app's endless view does.
- **Sticking.** A "Hits / Sticking" switch makes a tap step through none, R, L and B. The keyboard keys R, L, B, `-` and Backspace work in both modes.
- **Tracks.** Add, remove, move up and move down with buttons. Sound is a kit choice and a sound choice, using native selects with the built-in sounds that `validateV4` accepts. Choosing a sound sets the track's name. There is no text input anywhere in the editor.
- **Bars.** Adding and removing works on whole payload pages. The buttons name the real length, worked out from `sp`, `bb`, `nv` and `sv`: "Add bar", "Add 4 bars", or "Add page" when a page isn't a whole number of bars. A new page is empty and goes at the end. Any page can be removed.
- **Limits.** At least one track and one page. Adding stops at 16 tracks or 32 pages. No edit may take the groove over **4,096 pads** (steps × tracks × pages), including a time signature change. Nor may it take the groove over **16,384 notes to draw**, counting a split step as its number of parts and any other step as one, which leaves room for every pad to be split in four. Both limits are checked before anything is drawn. A groove already over either one doesn't open: the editor shows "This groove is too big to edit here" and calls `onError`. A groove within both limits but with more than 16 tracks or 32 pages opens and keeps everything.
- **Tempo** edits give whole numbers from 20 to 300.
- **Time signature.** It offers the app's `TIME_SIGNATURES`. The new step configuration is worked out first, then every row is resized once from the groove before the change:
  1. Use the configurations of the new signature that have the current step value. If there are none, use the default one.
  2. Among several, pick the one with as many bars per page as now, otherwise the one with the fewest steps.
  3. Hits and sticking keep their step number, new steps are empty, and steps past the new end are dropped. One undo restores them.
  4. If a section heading sits on a step that would be dropped, the change is refused with a message that names the heading, and nothing changes. Otherwise the heading would show up in the next page.
- **Undo.** At least 50 steps. One drag or key-hold of a tempo, swing or volume control is one step, and two separate drags are two.
- **Edits while playing:**
  - An edit is heard from the next **step** that hasn't been scheduled yet. Steps are scheduled up to about 100 ms before they start, each with all of its split and swung notes, and those may still sound as they were.
  - If the groove gets shorter, the playhead moves to a step that exists and no beat goes missing.
  - Playback covers the whole groove, as in `DrumletPlayer`.
  - A changed or added sound loads without stopping playback, and that track stays silent until it has loaded. The old sound never plays for the new choice. With several quick changes, the last one wins.
  - Volume follows edits, undo and redo straight away.
  - If a sound can't load, `onError` is called, the edit stays and the rest keeps playing.
  - Added pages reuse their tracks' ids, so no sound loads twice.

## Contract 2 — pattern author (C1 → S1b)

- `groove_pattern.made_by`: nullable many-to-one to `directus_users`, "set null" on delete. Existing rows stay null.
- C1 adds `made_by` to the Staff Portal policy's existing **create** and **read** field lists on `groove_pattern`. It also adds one new grant: Staff Portal can read `id` and `name` on `groove`, the style list, which it can't read today. No other grant changes. Update, Studio, BeCreative and public access stay as they are, so BeCreative can't read it.
- The Staff server sets it from the signed-in staff user and ignores any value in the request.
- The grant planner must accept both the old and the new field lists, so that older stages can still be rerun.

## Contract 3 — creating a pattern from Staff (S1b)

- **Key.** A random creation key belongs to one exact version of the pattern: author, name, style, level and payload. The composer makes it at the first save and keeps it for retries of that same version. Any later change to one of those makes a new key, and a pattern that was already created is no longer attached for it. The server derives the unique `slug` from the key, and never from the name, so two patterns can share a name.
- **Create.** The server checks the payload with `validateV4`, refuses one over 256 KB as JSON or with a tempo that isn't a whole number, sets `status` to `published` and `made_by` itself, then creates the row.
- **Retry.** On a slug conflict or an unclear response, the server reads the row by slug. If the author, name, style, level and canonical payload all match and the row is still `published`, it returns that row. Otherwise it refuses and reports a conflict.
- **Two steps, reported apart.** Creating the pattern and attaching it to the message are separate. If only the first succeeds, the composer keeps the pattern's id and says the groove is in the library but not in the message. Saving the same version again attaches it and creates nothing.

## Contract 4 — changing a Groove block that is already in a message (S1a and S1b)

- Staff's save route updates block items before its final message write, so a refused final write would leave an attached groove changed. Groove blocks don't use that path.
- A changed Groove block is **replaced**: the server creates a new `block_drumlet` item with the changed fields, copies every field the composer doesn't show from the old item, and points the same junction at it in the final message write. The junction keeps its id and sort.
- **Stale edits.** For every Groove block it loaded, the composer sends the junction id **and** the item id, including for blocks the user removed. The server compares both before it plans any replacement or removal, and again just before the final write. A difference stops the save with the existing conflict message, so a stale removal can't delete someone else's replacement.
- **Saves at the same time.** Two Staff saves of one message that overlap can't both be written. The later one fails as a whole, changes nothing and shows the conflict message. A late or repeated write also changes nothing. This holds across every running copy of the Staff server. crf-staff 0080 does it with a save number that is claimed in the same Directus transaction as the message write. Edits made in Directus Studio at the same moment are outside this rule.
- **With the switch off (AC14),** messages that already have a Groove block keep this protection, so two overlapping saves can show a conflict message. Messages without one save exactly as before.
- **Unclear message saves.** When the final message write fails, the server separates a refusal from an unknown result, such as a lost response. After an unknown result it reads the message back before anything is retried:
  - A replaced or added Groove block is recognised by the new item's id, which is recorded before the write.
  - For a new message, the composer sends a random id for the message itself, and a retry finds that id instead of creating a second message. If Directus doesn't let Staff set the id, the crf-staff lead proposes another stable marker before building.
  - If the write went through, the save is reported as done. If the result still can't be read, the composer says so and doesn't offer a plain retry.
- The old item is never edited or deleted. An unused new item after a refused write is harmless and is logged by id.

## Verification risks

- **Edits during playback** are the main unknown. `usePlayerPlayback` prepares instruments once and caches the promise, `useAudioEngine` drops a second load for the same track, and `useTransport` can run past the end of a shortened groove. T1 proves playback and payload preservation first, before building the interface.
- **Shared audio across two entry points.** `index.js` and `editor.js` must import the same chunk for `sharedAudioContext` and `claimPlayback`. A duplicate would break "starting one stops the others". T1 checks this in the packed build with an editor and a player on one page and **no** `audioHost`, because a host hides the problem. The kit URL that `verify-dist` looks for in `index.js` will move into the shared chunk, so that check must follow the import graph.
- **T1 → S1b boundary.** S1b owns the integrated check on the test Directus, for both a picked and a newly made groove: save in the real Staff composer, reopen unchanged, and play in the BeCreative preview. Failure cases: the hook refuses the pattern, and Directus refuses the final message write. In both, the composer keeps the edits, and every Groove item and every block link that was already attached is unchanged. Text and other block types still save as they do today, which is outside this item.

## Release 1 tasks

### T1 — DrumletEditor, package 0.3.0 (this repo)
- **Depends on:** —
- **Kind:** impl
- **Risk:** high (public API, audio)
- **Route:** codex astra high (gpt-6.3-astra), by the owner's instruction on 2026-12-20. Reviewed by Claude Opus (different vendor)
- **Owns:**
  - `src/editor/**` (new)
  - `src/state/history.ts` (new) and tests, `src/state/SequencerContext.tsx` (use the extracted history only)
  - `src/player/usePlayerPlayback.ts`, `src/player/DrumletPlayer.tsx` (only to share code with the editor), `src/player/styles/**`, and their tests
  - `src/components/EndlessGrid.tsx`, `src/components/Cell.tsx` and tests (optional props only; app behaviour unchanged)
  - `src/audio/useTransport.ts`, `src/audio/useAudioEngine.ts` and tests (app behaviour unchanged)
  - `packages/drumlet-player/**`, `package-lock.json` (version only)
  - `scripts/pack-smoke.mjs`, `scripts/player-embed.check.mjs`, `scripts/editor-embed.check.mjs` (new)
  - `CHANGELOG.md`
- **Acceptance:** AC1, AC2 and AC3, plus:
  - Contract 1 in full.
  - Opening each of the 98 stock grooves and calling `getPayload()` gives its canonical payload byte for byte. For each one, an edit followed by its undo does too.
  - A fixture with every field and explicit default listed in Contract 1 keeps them after each kind of edit, and an edit followed by its undo gives the same bytes. The same holds for a reset to an original with different `pm`, through undo and redo.
  - These edits behave as Contract 1 says: a first hit on a silent track with an unavailable sound; an edit that would pass 4,096 pads, by adding a track, a page or a longer time signature; opening a groove with 4,096 pads in the mounted editor, and one just over; opening a 17-pad groove with one 125,000-part split, which must show the "too big" message and not crash; shortening a two-page groove with a heading on a dropped step; and 4/4 to 2/2 in sixteenths with sticking on step 16.
  - Playback tests with a simulated clock cover an edit during a long split step, quick sound changes, a late load failure, a first hit on a silent track, an added page, a shorter time signature, undo of a volume change, and being stopped by another player while loading.
  - The app's undo, endless view and stored state behave as before, with existing tests unchanged.
  - Importing `./editor` on the server touches no browser global. No editor source module is reachable from `index.js` through static or dynamic imports, checked from the build's module list, so editor code folded into a shared chunk is caught too.
  - No new dependency. `index.js`'s static graph grows by at most 1 KB gzipped, and the return handoff reports the size of `editor.js` and `style.css` before and after.
- **Verify:** the item's verification above.

### T1-release — publish 0.3.0 (lead)
- **Depends on:** T1 merged, and the owner's OK to tag
- The tag must match the package version. The owner fixes npm trusted publishing first, or gives a token as for 0.2.0.

### C1 — "made by" on patterns (crf-admin lead)
- **Depends on:** Contract 2. Can run alongside T1.
- **Acceptance:** rehearsed on the test Directus with a dry run, replan 0, rollback and reapply. The dry run shows one field, one relation, two changed grants and one new grant, and nothing else. Staff's write identity can create a pattern with `made_by`, read it back, and read style names. The style grant may be applied first, by itself, for S1a. BeCreative's identity can't read `made_by`. Existing rows are unchanged. Production waits for the owner's OK on the dry run.

### S1a — pick a groove, and play it in Staff (crf-staff lead)
- **Depends on:** Contract 4, and C1's style grant before its tests and release. It uses the published 0.2.0 player, so building can start now.
- **Acceptance:**
  - "Groove" appears in the **Add block** menu and the quick-add row, with **Pick a groove** (search by name, filter by style and level, play before choosing).
  - The server checks at save that the picked pattern is published.
  - Title, caption and tempo can be set. Changes to an attached block follow Contract 4.
  - The composer and the sent message play the groove in `DrumletPlayer`.
  - **The release switch covers the server too (AC14).** With it off, the API routes, editable block list, fields read, hydration and rendering all behave as they do now, including the kept card from 0019. An unreadable groove also shows the kept card.
  - Tests: save with the switch on, then edit the text with it off, then submit from a page loaded before the change, then reopen with it on. Junction ids, targets, sort and pattern data are unchanged throughout.
  - Two messages that share a pattern, and two junctions that share a block item, stay independent when one is changed (AC5). A refused final write leaves every existing Groove item and block link as it was (AC6).
  - Two editors replacing and removing the same Groove block: the second is stopped. The same holds when both saves reach the final check before either one writes. A lost response after a new message, an added block or a replaced block was saved creates no duplicate.
  - The integrated check under "Verification risks", for a picked groove.

### S1b — make and edit a groove in Staff (crf-staff lead)
- **Depends on:** S1a, T1 published, and C1 on the test Directus.
- **Acceptance:** AC4, AC5 and AC6, plus:
  - Contract 3 in full, tested with duplicate names, a changed style or level between retries, a pattern archived before the retry, an edit after the pattern was created, two retries at once, a response lost after the row was created, and a refusal at the pattern write and at the message write.
  - **Edit** always creates a new pattern, named "<original name> (edited)" to start with, and the original row is unchanged.
  - Closing the editor with unsaved changes asks first.
  - The integrated check under "Verification risks" passes.

**Production for S1a and S1b:** deployed with the switch off. It's turned on after 0017's I1 passes, with the owner's OK. S1a may be turned on before S1b exists.

## Merge order

T1 → T1-release → S1b, and S1a → S1b. S1a doesn't wait for T1. C1 is applied in production before S1b is deployed.

## Releases 2 and 3 (outline, not dispatchable)

- **Release 2:** crf-admin collections for copies and staff comments, with one copy per member and block enforced by a unique key. BeCreative: **Make it mine**, server-side access checks, **My grooves**. crf-staff: the alert, its single unread row with retry, and the copy page with comments. Covers AC7–AC10.
- **Release 3:** crf-admin share fields with a random token, BeCreative's family-only switch and public page, and the staff turn-off. Covers AC11–AC13.

## Risks

- The npm trusted publisher is still broken, so publishing 0.3.0 needs the owner.
- 0017's I1 can still change the block's behaviour. It doesn't change Contract 1.
- BeCreative stays on 0.2.0 until release 2. Both versions read the same payload.
