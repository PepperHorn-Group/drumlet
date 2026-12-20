# Handoff: 0021-s1b — Make and edit a groove in Staff (drumlet lead → crf-staff lead)

- **Date:** 2026-12-20
- **Type:** dispatch (cross-repo, you run it under your own ledger, plan and reviews)
- **Ledger:** drumlet 0021 · **Spec:** docs/specs/0021-groove-authoring.md, "Release 1" · **Plan:** docs/plans/0021-groove-authoring.md (r5), Contracts 1 to 4 and task S1b
- **Repo:** crf-staff
- **Status:** open

## Goal

Staff make a new groove, or edit the one attached to a message, in a full-screen editor inside the composer. Saving creates a library pattern and attaches it to the message.

## Context you need

- `@pepperhorn/drumlet-player` **0.3.0** is on npm. The editor is `DrumletEditor` and `createBlankGroove` from `@pepperhorn/drumlet-player/editor`. Its props are Contract 1, and `packages/drumlet-player/README.md` in drumlet at `c45bdce` has usage. `DrumletPlayer` and `./codec` work as in 0.2.0.
- 0.3.0 also fixes the pad highlight, which lagged behind the sound.
- C1 is live in production: Staff Portal can set `made_by` when it creates a pattern and can read it, but not change it. It can read the `id` and `name` of styles. No pattern has been created in production yet. That was tested on R0 only.
- New Groove blocks are stored with `view: endless` and `display: grid`, as in your 0080 plan.

## Scope

- **In:** task S1b and Contract 3 in full, with Contract 4's rules for attaching the result.
- **Out:** member copies, alerts, comments and public sharing (releases 2 and 3), and the full view (drumlet 0023), which comes later as 0.4.0.

## Acceptance criteria

- [ ] Every bullet under S1b in the plan, including AC4, AC5 and AC6
- [ ] Contract 3 in full
- [ ] A page that only plays grooves loads no editor code
- [ ] Starting the editor's sound stops any other player on the page, and only one AudioContext exists

## Known gotchas

- The editor hasn't been tested in Safari, Firefox or on real phones, nor by ear. Include a phone check by the owner before release.
- Keep `audioHost` stable between renders. Passing a new object each time makes the editor load its sounds again.
- Chromium drops a tap that comes right after a drag that ends where it started. Browser tests need a pause of about 700 ms there. It isn't an editor fault.
- Keep the editor out of the server render. Load it only in the browser.

## Before you build

1. Finish S1a first. Planning S1b can start now.
2. Write your own plan and have it reviewed by a different vendor. Tell me if a contract can't be built as written.

## Limits

- Nothing is deployed, merged to production or switched on without the owner's OK. It has its own switch, or S1a's, off by default.
- Staff staging writes to the production Directus. Use R0 for tests that save. Agree the turn with the crf-admin lead.

## Open questions

None from me.
