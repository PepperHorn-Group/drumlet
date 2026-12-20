# Handoff: 0021-c1 — "made by" on patterns, and style names for Staff (drumlet lead → crf-admin lead)

- **Date:** 2026-12-20
- **Type:** dispatch (cross-repo, you run it under your own ledger, plan and reviews)
- **Ledger:** drumlet 0021 · **Spec:** docs/specs/0021-groove-authoring.md, "Release 1" · **Plan:** docs/plans/0021-groove-authoring.md (r5), Contracts 2 and 3 and task C1
- **Repo:** crf-admin
- **Status:** open

## Goal

Two small changes for the Staff app's groove features:
1. **Style names.** Staff Portal can read `id` and `name` on `groove`. crf-staff 0080 (pick a groove) needs this first.
2. **Made by.** `groove_pattern.made_by` records which staff member made a pattern. Making grooves in Staff (S1b, later) needs it.

## Scope

- **In:** Contract 2 exactly: one field, one relation, two changed grants and one new grant.
- **Out:** collections for member copies and comments (release 2), public sharing (release 3), and the `drumlet-pattern` hook.

## Acceptance criteria

- [ ] Every point under C1 in the plan
- [ ] The style grant can be applied by itself, before the rest
- [ ] The existing grant planner accepts both the old and the new field lists
- [ ] The slug in Contract 3 fits the field's current rules. Tell me if it doesn't

## Limits

- Rehearse on R0 first, with rollback and reapply.
- **Production needs the owner's OK on each dry run.** Send me the dry run, and I'll ask.
- R0 and its licence stay up until S1a's tests are done.

## Open questions

None from me.
