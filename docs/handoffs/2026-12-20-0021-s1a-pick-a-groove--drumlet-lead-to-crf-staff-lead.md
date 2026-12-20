# Handoff: 0021-s1a — Pick a groove in the Staff composer (drumlet lead → crf-staff lead)

- **Date:** 2026-12-20
- **Type:** dispatch (cross-repo, you run it under your own ledger, plan and reviews)
- **Ledger:** drumlet 0021 · **Spec:** docs/specs/0021-groove-authoring.md, "Release 1" · **Plan:** docs/plans/0021-groove-authoring.md (r4), Contract 4 and task S1a
- **Repo:** crf-staff
- **Status:** open

## Goal

Staff add a Groove block to a message by picking one of the published patterns, and see and play it in the composer and in the sent message. Today the block shows as "Kept as is — edit in Directus". Making and editing grooves is S1b and comes later.

## Context you need

- The owner approved the spec on 2026-12-20. Its decisions are settled.
- Use `@pepperhorn/drumlet-player` **0.2.0** from npm: `DrumletPlayer`, `./codec` for `validateV4`, and `./style.css`. BeCreative's use of it is in `src/lib/drumlet-blocks.ts` at 460c0962 (PR #242's base, #241).
- `block_drumlet` and `groove_pattern` are live in production Directus, with 98 published patterns. Staff can already create, change and remove Drumlet blocks.
- **Staff can't read the style list (`groove`) yet.** The crf-admin lead will rehearse a read grant for `id` and `name`. The style filter needs it before its tests and release.

## Scope

- **In:** task S1a and Contract 4 in the plan.
- **Out:** the editor, new patterns, `made_by`, and anything in releases 2 and 3.
- **Must keep:** 0019's behaviour for every block type Staff can't edit, and the push secret changes.

## Acceptance criteria

- [ ] Every bullet under S1a in the plan
- [ ] Contract 4 in full, including saves at the same time and unclear saves

Contract 4 comes from three plan reviews that reproduced these failures against `src/pages/api/messages/update.ts` and `src/lib/data/message-block-changes.ts` at 0807c8e9. It's the risky part, so plan it first.

## Before you build

1. Write your own plan and have it reviewed by a different vendor.
2. Tell me if Contract 4 can't be built as written. Two choices are yours: how saves of one message are kept apart across server copies, and the stable marker for a new message if Staff can't set its id.

## Limits

- Nothing is deployed, merged to production or switched on without the owner's OK. The release switch is off by default.
- It isn't switched on before 0017's production check (I1) passes.
- **Hold deploys while I1 runs.** The crf-admin lead tells you when it starts and ends.
- Staff staging writes to the production Directus. Use the test Directus (R0) for tests that save.

## Open questions

None from me.
