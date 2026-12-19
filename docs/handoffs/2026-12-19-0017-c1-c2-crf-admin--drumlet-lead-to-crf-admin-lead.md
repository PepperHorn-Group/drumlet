# Handoff: 0017 C1 + C2 — groove pattern library, grants, seed and share-code hook (drumlet lead → crf-admin lead)

- **Date:** 2026-12-19
- **Type:** dispatch to the `pepperhorn/crf-admin` lead (cross-repo). Two plan tasks, in order: **C1**, then **C2**.
- **Ledger:** drumlet 0017 (tracking only). The crf-admin lead records both tasks in the crf-admin ledger and owns dispatch, review and merge there.
- **Branch / worktree / PR:** the crf-admin lead chooses them (suggested: `orch/<crf-admin id>-c1-drumlet-schema`, `…-c2-drumlet-seed-hook`).
- **Status:** open

## Goal

crf-admin gets a `groove_pattern` library (drumlet v4 JSON, linked to the existing `groove` styles), a `block_drumlet` message block that points at a pattern, the grants for BeCreative and Staff, the 98 stock rhythms seeded, and a hook that turns a pasted Drumlet share link into stored JSON. Every production step is rehearsed first on a disposable Directus (R0) and needs the owner's OK.

## Read these (source of truth)

- Spec: `/home/shaun/drumlet/docs/specs/0017-drumlet-block.md` (approved 2026-12-18): AC1–AC3, AC9, the field list, and the crf-staff preserve section.
- Plan r13: `/home/shaun/drumlet/docs/plans/0017-drumlet-block.md`:
  - Contracts 1, 2, 4 and 5 (grammar, codec API, Directus shape, grant matrix)
  - Verification risks: the R0 rehearsal, the permission bootstrap, the production test fixture, Recovery
  - Tasks **C1** and **C2** (owned files, acceptance, verify), I1, and the merge order
- Read them on drumlet `origin/main` (this handoff's commit or later).

## What changed since the plan was written

- **T1 is done.** `@pepperhorn/drumlet-player@0.2.0` is on npm (published 2026-12-19, by hand, without provenance). `@pepperhorn/drumlet-player/codec` exports `validateV4`, `decodeShare`, `encodeV4`, `stickingLine` and `stockRhythmsAsV4`, and imports on Node 20 with no DOM. C2 can start once C1a exists on the R0 fixture.
- **Comparing codes (ledger S45).** `encodeV4` sorts the `pm` (plugin metadata) keys, but the app encoder keeps insertion order. For a plugin-challenge share the bytes can differ while the data is the same. Stock rhythms have no `pm`. In the seed and hook tests, **compare decoded content, not raw share strings**.
- **0019 (crf-staff 0074/0076)** is merged to Staff `dev` and on staging, but **not yet in Staff production**. C1b stays blocked until it is, and needs the deployed evidence path for `--staff-preserve-verified`. The crf-staff lead found that nested removal needs **no new delete grant** on `messages_blocks`: the junction relation nullifies instead of deleting. Keep Contract 5's grant for `messages_blocks` as written (create and update for the `block_drumlet` target) and don't add a delete.
- **crf-admin has only a production Directus** (`directus-crfadmin`). `scripts/deploy-extension.sh` defaults `DEPLOY_SIDECAR` to `root@directus-crfadmin`. Everything is rehearsed on R0 first (precedent: `docs/evidence/0137/t1-postgres-fixture.md`). Never run Directus 12.6.0; the fixture uses the production version.

## Scope

In: plan tasks C1 and C2 exactly as written (owned files listed there), the R0 fixture and its evidence in `docs/evidence/0017/`, and the runbook `docs/runbooks/0017-drumlet-blocks.md`.

Out:
- becreative (B1 belongs to the becreative lead) and crf-staff (0019).
- Turning on any becreative gate.
- Any production write without the owner's explicit OK for that stage.

## Production steps (each needs the owner's OK, in this order)

1. R0 rehearsal record committed in `docs/evidence/0017/`.
2. Production dry run, then **C1a** (schema plus reads; no m2a target).
3. **C2 hook deploy** plus the AC3 Studio probes (on synthetic rows, archived afterwards).
4. **C1c** (staff pattern writes), only after the probes pass.
5. **Seed** `--apply`, then a rerun that shows 0 writes.
6. **C1b** (the m2a target plus staff block writes), only after 0019 is in Staff production.

Before each step, ask the owner whether it is dev or prod. Only prod exists here, so say so. Secrets come from Infisical (`shared-env` skill). Never print them.

## Acceptance

Plan C1 and C2 acceptance, verbatim. In addition:
- The seed content check compares **decoded** payloads with `stockRhythmsAsV4()` (S45).
- The owner reviews `stock-groove-map.csv` in the C2 PR. It maps the 98 stock ids to the 22 `groove` styles, and unmapped rows stay null.

## Verify with

- crf-admin's own verify, plus `cd scripts/drumlet-blocks && npm ci && npm test`, and the extension's `npm test`.
- R0 evidence for every stage. Production readbacks are recorded in the runbook.

## Report back

When C1a, the hook, C1c, the seed and C1b are each done in production (or blocked), write a return handoff to the drumlet lead in crf-admin (`…--crf-admin-lead-to-drumlet-lead.md`). Give PR URLs, merge SHAs, which production stages are applied, and the evidence paths. B1 starts once **C1 is merged** (it needs the shape and the query fixture), so report the C1 merge as soon as it happens.

## Amendment r1 (2026-12-19, after the cross-vendor handoff review)

These override anything above that they conflict with. Plan r7 carries the same changes.

1. **The canonical query fixture is yours (C1).** Write `scripts/drumlet-blocks/fixture/drumlet-message-query.json` from becreative's current queries in `/home/shaun/becreative/src/lib/directus.ts`. Include **both** variants: the family member messages and the shared message by secret, each with its own filter, field list and limit, plus `DRUMLET_BLOCK_FIELDS` (Contract 4). C1's readback replays it. Return its path and blob SHA with the C1 merge SHA: that is B1's start signal, and B1 copies the file byte-for-byte.
2. **R0 starts with a permission-parity feasibility check.** The 0137 fixture proved schema behaviour only. Your 0073 handoff records that field-limited permissions need a Directus licence. Do the schema-only import, the separate read-only permission export, the synthetic identities, then the baseline effective-permission check. If the fixture can't reproduce the production grants, **stop and escalate** to the drumlet lead and the owner. Don't treat the fixture's grant results as proof.
3. **R0 runs in the production order:** C1a → hook + AC3 probes → C1c → seed (plus a 0-write rerun) → C1b (fixture evidence: a Staff build of crf-staff `dev` containing 0074 and 0076, passing 0019 A1–A4 against the fixture) → nested readback → B1 preview → I1. The drumlet lead coordinates R0 and runs I1. You build the fixture and share its loopback URL and synthetic identities (Infisical `dev`, never in git) with the drumlet lead and the becreative and crf-staff leads.
4. **Production readbacks per stage.** After C1a, read back only what can be read before any attachment (direct pattern reads per identity). The nested junction readback runs after C1b. Every stage starts with the reviewed dry run and a `0600` snapshot.
5. **Hook rollback order.** If the hook has to be rolled back after C1c, revoke C1c first, then remove the hook.
6. **C1b also waits on the Staff promotion gates:** the crf-staff A7 staging click-through and the owner's promotion OK, then deployed evidence from Staff production.
7. **Verify, from a cold checkout** (crf-admin `docs/verification.md`): run `git diff --check` at the root. In `scripts/drumlet-blocks`, run `npm ci && npm test`. In `extensions/drumlet-pattern`, run `npm ci && npm test -- --maxWorkers=2 && npm run typecheck && npm run build`, because `scripts/deploy-extension.sh` needs the built `dist/` and `package.json`. In the runbook, separate the R0 install (copy into the fixture's extensions folder) from the production ship (an explicit `DEPLOY_SIDECAR=root@directus-crfadmin`, then the Directus restart the script prints, with the owner's OK).

## Amendment r2 (2026-12-19, after handoff review r2; plan r8)

These override r1 and the body where they conflict.

1. **Canonical fixture details.** Pin it to becreative `65caeb76` (`src/lib/directus.ts`). Keep each query's sort (the family query sorts by `-date_created`). Include both `PUBLIC_ACCESS_TIERS` variants (off and on), so the file holds 4 labelled query shapes.
2. **C1 merge gate vs the full R0 record.** C1 merges after: the unit tests; the R0 permission-parity feasibility check passing; and C1a, C1c and C1b dry runs plus C1a applied on the fixture with direct readback. The full cross-repo R0 record (every stage in production order, the B1 preview, fixture I1) is required before **production** C1a.
3. **R0 policies come from the read-only permission export**, not the schema snapshot. Any exception to R0-before-production (for example, if parity can't be reached) needs a plan amendment the owner approves. Don't settle for "live readback only" on your own.
4. **Real feedback hook on R0.** Build `extensions/feedback` and install it into the fixture's extensions folder. Seed synthetic copies of its rule data, so the Staff A4c and Recap parity checks run against the real hook.
5. **R0 needs a broadcast fixture message too.** becreative renders blocks inline on the family page only for broadcasts, so add one synthetic broadcast message with a Drumlet block on the fixture, alongside the non-broadcast test channel message. Production stays non-broadcast.

## Amendment r3 (2026-12-19, after handoff review r3; plan r9)

1. **C1b dry run.** Only `--stage c1b --apply` requires `--staff-preserve-verified`. The c1b dry run (GET/SELECT only) runs without it and reports the missing apply prerequisite. That's how the C1 merge gate gets all three dry runs.
2. **AC3 probe actor.** Before C1c, Staff can only read, so an existing Studio **administrator** runs the pre-grant AC3 probes (create and update on synthetic rows), on R0 and in production. After C1c, check the paste-only save again with the scoped Staff Studio identity. Don't open Staff writes early.

## Amendment r4 (2026-12-19, C1 findings on R0; plan r10)

1. **Attachment before C1b (owner decision: accept and check).** Leave the live `messages_blocks` grants alone and add no database constraint. Every stage's dry run, apply start and readback counts `messages_blocks` rows with `collection = block_drumlet`. Before C1b is applied the count must be 0; otherwise stop and report the rows, and don't delete them. The C1b probe checks nested writes only and records that scalar-id writes are accepted.
2. **Extra R0 check.** After C1a on the fixture, add one synthetic stray junction and replay both tiers-off queries as the BeCreative App identity. They must still return 200 with the other blocks unchanged. Remove the synthetic row afterwards. If the read breaks, stop and report.
3. **Query fixture results.** Keep all 4 shapes. A replay passes when adding `DRUMLET_BLOCK_FIELDS` changes nothing except the Drumlet data. Tiers-off shapes must return 200 through the existing fallback. Tiers-on shapes are "expected 403 until `access_tier` exists".

## Amendment r5 (2026-12-19, C1b revoke and re-apply; plan r11)

This narrows Amendment r4 item 1.

1. **Revoke** deletes only the six staff `block_drumlet` grants. Keep the m2a target, the C1a reads and all attached blocks.
2. **The zero-count rule** applies only while the m2a target is absent. Once it is present, report the count and continue.
3. **Every C1b `--apply`, re-applies included,** still needs the owner's OK and a current `--staff-preserve-verified` path for the Staff production build running at that time.
4. **Full R0 record (not a C1 merge gate):** apply C1b, attach a block, revoke, then save a text edit and an editable-block reorder through the Staff build. The Drumlet block must survive both. Then re-apply.

## Amendment r6 (2026-12-19, C2 decisions; plan r13)

1. **23 new groove styles: yes, in C2.** An insert-only script with a reviewed CSV, run as its own stage **after C1c and just before the seed**, with its own owner OK in production. Match on `code`; never update or delete. Stop before any write if a code is ambiguous or a new name already exists under another code. Put any description or other public text in the CSV for the owner's review.
2. **`groove_pattern.sticking` becomes `text`.** C2 owns that one field change in `schema.mjs` and its test. Update R0's column, then show an empty C1a replan. Test a pattern with more than eight 16-step pages. Never truncate.
3. **Fractional BPM is refused by the hook** with an inline field error ("BPM must be a whole number"), on `share_code` or `drumlet`. Never round. `validateV4` doesn't change.
4. The review's runbook finding is accepted (`npm ci` in `scripts/drumlet-blocks` before C1c), and so are the empty-string `share_code` and `.gitignore` clean-ups. All of it goes in one fix round with a fresh review.

## Amendment r7 (2026-12-19, fallback identities; plan r14)

On R0 only, after C1b and with the broadcast and non-broadcast fixture messages in place, add two identities that copy the BeCreative App's reads:

- **(a)** without the `groove_pattern` read.
- **(b)** without the `groove_pattern` and `block_drumlet` reads.

Put their tokens in Infisical `apps`, env `dev`, `/crf-admin`, as `DRUMLET_R0_FALLBACK_A_TOKEN` and `DRUMLET_R0_FALLBACK_B_TOKEN`. Nothing like this is created in production.

## Amendment r8 (2026-12-19, how the test member reaches the channel; plan r17)

On R0 only, after the C2 fix round and in your own write turn, add one **draft** `interests` row whose `this_channel` is "R0 Drumlet", and one `member_interests` row linking it to Member One. Then report:

1. Whether the BeCreative App identity reads `member_interests.interests_id.this_channel.id` for that member while the interest is a draft, and whether production's stored grant is the same.
2. Every flow and extension hook that fires in production when a family, member, channel, interest, `member_interests` or message row is created, updated or deleted the way plan r17's I1 list does.
3. The delete rules on every relation to `interests`, `member`, `family` and `channel`, and whether the I1 cleanup order works.

## Amendment r9 (2026-12-19, fractional BPM message)

This relaxes Amendment r6 item 3. The save must be refused, the right field (`share_code` or `drumlet`) marked invalid, and the form summary must say "BPM must be a whole number". The field's own text may be Directus's standard message. Record it as a known limit in PR #220 and check it once in Studio on R0.

## Amendment r10 (2026-12-19, S106 field messages; plan r20)

Approved as a small reviewed PR, merged before production C1a. Set a fixed `validation_message` on `groove_pattern.share_code` and `groove_pattern.drumlet` in `schema.mjs`, with its test. Field settings only: no type, permission or hook change.

- The text must be true for every way the field can be refused (bad code, invalid v4 data, fractional BPM), and point to the form summary for the exact reason.
- Update R0 only in your own write turn, not during crf-staff's. Then show an empty C1a replan and check both fields once in Studio.

## Amendment r11 (2026-12-19, hook reasons and the member page rows; plan r22)

**S106: the small hook change is approved.** This replaces Amendment r10's "no hook change".

1. Every refusal also sends its reason as `validation_message`, so it shows at the top of the form. What is accepted or refused must not change.
2. A new pattern with no link and no data says "Paste a Drumlet link in Share Code".
3. The `drumlet` field text becomes "Pattern data is missing or can't be used. See the reason at the top of the form." The `share_code` text stays.
4. Tests cover all six refusals and an unchanged accept path. `dist/` is rebuilt, the PR gets a fresh review, and it merges before production C1a. On R0: install the bundle, restart once, repeat the hook probes, and check the messages in Studio.

**R0 rows for the member page.** becreative draws Messages only for enrolment channels, so the draft interest isn't enough. On R0 only:

1. One session with `session_comms_channel` = "R0 Drumlet" (not one the page treats as holding, `pending-enrolments`), one enrolment for Member One, and the `session_enrolment` row joining them.
2. One Drumlet block with `show_sticking=false` that uses the sticking pattern, on the non-broadcast message.

Production I1 creates **no** family, member, interest, enrolment or session, so no side-effect research is needed for those rows.

## Amendment r12 (2026-12-19, cleanup after a Staff save; plan r24)

A Staff save replaces the message's `messages_channel` row: the old row keeps its channel with `messages_id` null, and a new row links both. The earlier cleanup rehearsal had no Staff save. On R0, with throwaway records: create the fixture, publish it, have the crf-staff lead save one text edit through the Staff build in a written turn, read the link rows by message and by channel, then remove both rows and the channel and read everything back. `message_update_nonce` rows stay.

## Open questions

None known. If something you find conflicts with the plan or this handoff and it affects behaviour, permissions, the shared query fixture or file ownership, **don't choose on your own**. Stop that part, tell the drumlet lead, and wait until the plan and both handoffs are amended. Record your destination branch and base in your local dispatch.
