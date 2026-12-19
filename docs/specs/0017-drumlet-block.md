# 0017 — Drumlet block: groove patterns from crf-admin, played in becreative

- **Status:** approved (owner, 2026-12-18)
- **Ledger:** 0017 · **Plan:** ../plans/0017-drumlet-block.md
- **Author:** lead · **Date:** 2026-12-18
- **Repos:** drumlet (this spec, the player), crf-admin (schema, grants, seed), becreative (block), crf-staff (block label only)

## Problem

Teachers can put a PepperScore score in a lesson message (`block_score`), but they can't put in a drum groove that plays. crf-admin's `groove` collection is a list of 22 styles (Swing, Bossa, Funk 16ths…) with descriptions and no notes. Drumlet has 98 stock rhythms and a published embeddable player (`@pepperhorn/drumlet-player@0.1.0`), but nothing connects the two. becreative has no Drumlet dependency.

## Goals

1. A **groove pattern library** in crf-admin: each row is a playable Drumlet pattern stored as JSON and linked to a `groove` style.
2. A **`block_drumlet`** lesson block that links to a pattern, the same way `block_score` links to a score source.
3. becreative renders the block with `<DrumletPlayer>`, the way `BlockScore.astro` renders `ScoreEmbed`/`PepperScore`.
4. The library starts with Drumlet's 98 stock rhythms, and teachers can add their own patterns from a drumlet.app share link.

## Non-goals

- Sticking (R/L) in the codec and snare row. That is crf-admin 0154-t1, tracked here as 0018. This spec only stores sticking it's given.
- Practice-sheet grooves, WWWO groove rows and attachment scanning (crf-admin 0154, becreative 0154-t5). They may link to `groove_pattern` later (see Follow-ups).
- Play-along scoring, recording or editing patterns inside becreative.
- A crf-staff editor for patterns. Directus Studio is the editor for v1.

## Design

Modelled on PepperScore: crf-admin `block_score` → becreative `src/components/blocks/BlockScore.astro` maps fields via `src/lib/score-blocks.ts` → `src/components/score/ScoreEmbed.tsx`, a `client:visible` island around the npm `PepperScore`, which is registered in `src/pages/family/member/[id].astro` and `src/pages/message/share/[sharedSecret].astro`.

### Pattern format

The canonical stored form is the **decoded Drumlet v4 payload as JSON**: the same object crf-admin 0154 already specifies as `drumlet_v4` (`v`, `b`, `sp`, `t`, `pg[].s`, optional `pg[].k`). One format serves the library, 0154 scan output and the player.

### crf-admin

**`groove_pattern`** (new):

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `status` | published \| draft \| archived | Only published rows are readable by becreative |
| `label` | string, required | e.g. "Basic 8th-Note Rock" |
| `slug` | string, unique | |
| `groove` | m2o → `groove`, nullable | style taxonomy |
| `drumlet` | json, required | v4 payload, validated on save |
| `share_code` | string, nullable, write helper | paste a drumlet.app link or code; a hook decodes it into `drumlet`, then clears it |
| `sticking` | text, nullable | readable copy derived from `drumlet` (e.g. `R L R R L R L L`) |
| `bpm` | integer | default tempo, copied from the payload; a payload with a fractional tempo is refused with a field error |
| `time_sig` | string | e.g. `4/4` |
| `level` | beginner \| intermediate \| advanced, nullable | |
| `description`, `tip` | text, nullable | |
| `stock_id` | string, nullable, unique | Drumlet stock rhythm id for seeded rows (idempotent reseed) |
| `sort`, `date_created`, `date_updated` | | |

`groove.patterns` is the o2m alias.

**`block_drumlet`** (new block, added to the lesson-message blocks m2a next to `block_score`):

| Field | Type | Notes |
|---|---|---|
| `title`, `caption` | string / text, nullable | title falls back to the pattern label |
| `pattern` | m2o → `groove_pattern`, required | |
| `chrome` | full \| minimal \| none, default minimal | maps to `PlayerChrome` |
| `view` | paged \| endless, default paged | |
| `display` | grid \| notation, default grid | |
| `bpm` | integer, nullable | overrides the pattern bpm (30–240) |
| `show_sticking` | boolean, default true | prints the sticking line under the player when present |

**Grants:** BeCreative App policy reads `block_drumlet` and published `groove_pattern` with an explicit field list (as 0087 did for `schedule`). Staff can create and edit both. Nobody but admin deletes patterns; they are archived.

**Seed:** an idempotent, insert-only script converts Drumlet's 98 stock rhythms to v4 JSON and creates only the rows whose `stock_id` is missing (it never updates or un-archives an existing row) and links `groove` through a reviewed mapping table (stock id → groove code; unmapped stays null). Dry run by default, `--apply` takes a snapshot first.

### drumlet (`@pepperhorn/drumlet-player` 0.2.0)

- `GrooveInput` accepts a decoded v4 payload object (`{ v: 4, … }`) directly, so becreative passes `pattern.drumlet` without re-encoding.
- A Node-safe subpath export `@pepperhorn/drumlet-player/codec` with pure functions: `encodeV4(payload) → share code`, `decodeShare(codeOrUrl) → payload | null`, `validateV4(payload)`, `stockRhythmsAsV4() → [{ id, name, genre, level, timeSignature, bpm, description, tip, payload }]`. No React, DOM or audio imports. crf-admin's hook and seed script use it.
- Release `player-v0.2.0` through the existing tag workflow.

### becreative

- Add `@pepperhorn/drumlet-player@^0.2.0`.
- `src/lib/drumlet-blocks.ts`: pure mapping and coercion from the block item to player props (Directus may send numbers as strings), like `score-blocks.ts`.
- `src/components/drumlet/DrumletEmbed.tsx`: an island around `<DrumletPlayer>`, `client:visible` with a 600px root margin, a loading state from the shared `LoadingOverlay`, and the site theme. Play/stop analytics are tracked like `ScoreEmbed`.
- `src/components/blocks/BlockDrumlet.astro`: renders the embed, the caption and the sticking line.
- Register `block_drumlet` in both block switches (label "Groove", icon 🥁) and add the `blocks.item.*` fields (including `pattern.drumlet`, `pattern.label`, `pattern.sticking`, `pattern.bpm`) to the queries in `src/lib/directus.ts`.
- Kit samples load from the package's default `assetBaseUrl` (jsDelivr), or a becreative-hosted copy if CSP requires it. Update `security-headers.ts` as needed.

### crf-staff

Add `block_drumlet: 'Groove'` to the block labels in `src/lib/feedback-rules.ts:328`. The Staff message editor must keep a Drumlet block it can't edit. Today its edit page hydrates only the collections it knows (`src/pages/messages/[id]/edit.astro`), and its save replaces the whole block list (`src/pages/api/messages/update.ts`), so an edit made in Staff would drop a block added in Studio. Staff extends its existing `preserve` path (used for `block_wwwo`) to every block collection it can't author, starting with `block_drumlet`. (Added 2026-12-18 after plan review r1, finding 3.)

## Constraints

- One AudioContext and one "who is playing" slot per page, shared by Drumlet and PepperScore. becreative passes PepperScore's shared audio (`pepperscore/audio`: `getSharedAudio`, `claimPlayback`, `releasePlayback`) into the player through an optional host-audio adapter. The player never suspends or closes a host-owned context. Without the adapter the player keeps its own shared context, as it does today.
- Player CSS stays scoped under `.drumlet-player` and must not leak into becreative's styles (it is unlayered by design, PR #44).
- The SSR build must not import audio or verovio at module load.
- Grants are explicit field lists, not wildcards. Family pages only see published patterns.
- No schema change in crf-admin without the owner's OK on the dry run (crf-admin's own rule).

## Acceptance criteria

- [ ] AC1 — The `groove_pattern` and `block_drumlet` schema is applied, with grants verified by an effective-permission readback (BeCreative App reads published patterns only; a draft pattern isn't returned).
- [ ] AC2 — The seed creates 98 patterns, a rerun writes 0 rows, and each seeded `drumlet` payload decodes and plays in drumlet.app (round-trip test in the seed's suite).
- [ ] AC3 — Pasting a drumlet.app share link into `share_code` stores the decoded payload in `drumlet` and fills `sticking`, `bpm` and `time_sig`. A bad code is rejected with a field error and nothing is saved.
- [ ] AC4 — `<DrumletPlayer groove={v4Payload}>` plays the same as `{ share: encodeV4(v4Payload) }` (unit test). `@pepperhorn/drumlet-player/codec` imports in plain Node with no DOM.
- [ ] AC5 — A family member page (inline for broadcasts; a card linking to the share page otherwise) and a shared-message page with a `block_drumlet` show the player. Tapping play sounds the groove at the block bpm (or the pattern bpm), and the sticking line shows when present.
- [ ] AC6 — A message with 3 Drumlet blocks and 1 PepperScore block uses one AudioContext. Starting any player stops the one playing, in both directions (Drumlet → PepperScore and back) and while samples are still loading.
- [ ] AC7 — A family-facing direct request for a draft or archived pattern returns nothing.
- [ ] AC9 — A Drumlet block added in Studio survives an unrelated text edit saved from the Staff message editor, and it still plays for the family (inline on the family page for a broadcast message, proved on R0; through the restricted share link for the non-broadcast production fixture; see plan I1).
- [ ] AC8 — becreative and drumlet verify commands pass. Lighthouse on a lesson page with one block shows no CLS regression from the island.

## Amendment (2026-12-19)

The owner reviewed the stock mapping and approved 23 new `groove` styles next to the existing 22, so all 98 stock rhythms have a style. The list is in crf-admin `docs/handoffs/2026-12-19-0170-t2-c2-decisions--crf-admin-lead-to-drumlet-lead.md`. The new styles also become choices for songs, sheets and artists, and show on becreative's public Grooves page after its next rebuild.

## Open questions

None. Resolved by the owner on 2026-12-18, all with the proposed defaults:
1. A crf-admin hook extension decodes a pasted `share_code`, not a flow.
2. The owner reviews the stock-to-style mapping as a CSV in the seed PR.
3. Kit samples load from jsDelivr in v1.

## Follow-ups (not in this item)

- 0154 WWWO grooves could link a `groove_pattern` row instead of duplicating JSON once 0154-t5 lands.
- becreative's groove style pages (`library-taxonomy-helpers.ts`) could list each style's patterns with a minimal player.
