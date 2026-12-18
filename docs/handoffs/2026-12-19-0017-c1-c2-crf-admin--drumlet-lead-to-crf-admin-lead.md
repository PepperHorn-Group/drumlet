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
- Plan r6: `/home/shaun/drumlet/docs/plans/0017-drumlet-block.md`:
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

## Open questions

None known. If the plan conflicts with what you find in crf-admin, follow the code, record the deviation, and tell the drumlet lead.
