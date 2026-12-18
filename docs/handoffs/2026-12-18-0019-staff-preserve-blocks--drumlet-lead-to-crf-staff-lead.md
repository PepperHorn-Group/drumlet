# Handoff: 0019 — Staff message saves must not delete blocks they can't edit (drumlet lead → crf-staff lead)

- **Date:** 2026-12-18
- **Type:** dispatch to the `pepperhorn/crf-staff` lead (cross-repo, urgent)
- **Ledger:** drumlet 0019 (tracking only). The crf-staff lead records it in the crf-staff ledger and owns spec, plan, review and merge there.
- **Why urgent:** this looks like live data loss today, independent of Drumlet. The owner made it a separate item ahead of drumlet 0017 on 2026-12-18.
- **Branch / worktree / PR:** the crf-staff lead chooses them and records them in the crf-staff ledger.
- **Status:** open

## Goal

Saving a message in the Staff editor never removes, reorders or replaces a block that the editor can't author, and never removes a block that someone attached in Studio while the editor was open. Blocks the editor can author keep working exactly as now.

## Context you need

Evidence comes from drumlet 0017 plan reviews r1–r3 (`/home/shaun/drumlet/docs/wip/LEDGER.md`, log lines for 2026-12-18), checked against crf-staff at `abffa68e`:

- **Hydration.** `src/pages/messages/[id]/edit.astro` (`hydrateBlocks`, around lines 130–260) only produces drafts for collections it has a `case` for. There's no `block_score` or `block_tickle_me` case, so those blocks never reach the composer.
- **Projection.** `src/lib/data/message-fields.ts:46` and `src/lib/data/messages-page-data.ts:272` don't project item ids for every block collection.
- **Save.** `src/pages/api/messages/update.ts`:
  - It reads the stored junctions independently (around line 561).
  - It builds `blockPayload` from the submitted drafts and sends it as a full-replacement M2A `blocks` value (around lines 688–740). Directus deletes every junction that isn't in that payload.
  - Only `block_wwwo` has a `preserve` path (lines 88, 245, 582–595).
  - The composer maps the response back to drafts in request order (`src/components/message/MessageComposer.tsx:853`), and existing WWWO toolkit actions depend on that.
- **Race.** Even with a server-side preserve, a junction that Studio adds between the read (~561) and the PATCH is deleted by the full replace.

**Probable live impact:** a Staff edit of any message that has a PepperScore (`block_score`) or Tickle Me (`block_tickle_me`) block removes that block. Confirm this first, without writing to production. Use the code path, a fixture, or a read-only count of messages that have those blocks and were edited in Staff after the block was attached (compare `messages_blocks` against the revision history).

Upcoming dependency: drumlet 0017 adds a `block_drumlet` collection that Staff can't author (`/home/shaun/drumlet/docs/specs/0017-drumlet-block.md`, AC9). Its grant to attach blocks waits for this fix.

## Scope

- **In:**
  - Confirm and size the existing data loss. If messages have lost blocks, list them for the owner; Directus revisions may allow a restore. Don't restore anything without the owner's OK.
  - Change the save so a text-only save doesn't send `blocks`.
  - When the composer's editable blocks change, the save sends a **nested change set on `messages.blocks`**, using Directus's detailed M2A form `{ create: [...], update: [...], delete: [junction ids] }` inside the `messages` PATCH. It does **not** write `messages_blocks` directly, because direct junction writes would bypass the feedback-rule hook on `messages` (`crf-admin/extensions/feedback/src/hook.ts:48`). The change set covers only junctions whose collection the editor can author. Junctions of any other collection are never in the delete set. Sort values stay as they are, and editable blocks are placed around the stored order of non-editable ones.
  - Show non-editable blocks in the composer as read-only "kept as is" cards, so staff can see them. Project their ids and collections.
  - Keep the response mapping in request order for the WWWO toolkit actions and deferred video uploads (`MessageComposer.tsx:819`). Both map the response back to drafts by index.
  - Add `block_drumlet: 'Groove'` to `src/lib/feedback-rules.ts` labels. It's harmless before the collection exists.
- **Out:** authoring Score, Tickle Me or Groove blocks in Staff.
- **Files:** decided by the crf-staff lead. They will include `src/pages/api/messages/update.ts`, `src/pages/messages/[id]/edit.astro`, `src/lib/data/message-fields.ts`, `src/lib/data/messages-page-data.ts`, `src/components/message/MessageComposer.tsx` and the block registry, and their tests.

## Acceptance criteria

- [ ] A1: Take a message with blocks `general`, `score`, `wwwo`, `tickle_me`, `general`. A Staff save that only changes text sends no `blocks` and leaves every junction id, item id and sort as it was.
- [ ] A2: A Staff save that edits, adds or removes an editable block changes only the editable junctions. Non-editable junctions keep their ids, items and sort.
- [ ] A3: **Race.** A junction that Studio attaches after Staff's read and before its write survives the save (a test with a fake Directus that inserts between the read and the write).
- [ ] A4: A client draft that references a non-editable item not attached to this message is rejected with 409 before any write.
- [ ] A4b: On a **disposable Directus** with the Staff Portal (scoped) policy imported from production (`crf-admin/policies/crf-staff/create_policies.py:91` grants read, create and update on `messages_blocks`, but no delete), the **scoped Staff identity** can add, update and remove an editable block through the nested change set. If Directus needs a delete grant on `messages_blocks` for nested removal, report it for the crf-admin lead to grant, limited to that path. Don't widen grants yourself.
- [ ] A4c: A save that the feedback-rule hook refuses leaves every junction unchanged.
- [ ] A5: `block_wwwo` preserve, the WWWO toolkit actions and their response mapping are unchanged (existing tests plus a new mixed-block case).
- [ ] A6: The existing data loss is confirmed or ruled out, with evidence, and reported to the owner.

## Verify with

```bash
pnpm exec astro check && VITEST_MAX_WORKERS=2 pnpm test && pnpm build
```

Then A4b and A4c on the disposable Directus (crf-admin `docs/evidence/0137/t1-postgres-fixture.md` shows the container setup; drumlet 0017's R0 fixture can be shared once it exists). Then, on Staff staging against production Directus, using a **synthetic test message that reaches no real family** (a test channel with no members, `is_broadcast_message=false`, not published, so no notifications go out): attach a Score block in Studio, edit the text in Staff, and confirm the junction is unchanged. Archive the test message afterwards.

## Known gotchas / decisions already made

- Directus 12.x full-replace M2A semantics (`api/src/services/payload.ts`, around L833–868) delete omitted junctions. That is the root cause.
- GBrain: `projects/crf-admin` (Directus gotchas), `projects/drumlet`.

## Open questions

None blocking. If explicit M2A changes don't fit the composer's current shape, propose an alternative that still meets A3 in the return handoff before building it.

---
## Receiver ack

---
## Return
