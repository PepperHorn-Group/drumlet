# Handoff: 0018 — Sticking in the v4 codec and pads (codex → lead)

- **Date:** 2026-12-18
- **Type:** return
- **Ledger:** 0018 · **Spec:** [crf-admin 0154](https://github.com/pepperhorn/crf-admin/blob/main/docs/specs/0154-promote-attachment-scan.md) · **Plan:** [dispatch handoff](2026-12-18-0018-sticking--lead-to-codex.md)
- **Branch:** `orch/0018-sticking` · **Worktree:** `/home/shaun/.t3/worktrees/drumlet/t3-3a4da9d7-d760616b906d3d98`
- **PR:** none
- **Base commit:** `d88af59`
- **Port:** `5380`
- **Status:** blocked

## Goal

Carry per-page, per-track sticking through v4 shares and `.dottl` projects. Display it on the pads in both app views and in the player, with undoable keyboard editing in the app.

## Scope

Blocked: AC4 requires a change to [`src/App.tsx`](../../src/App.tsx), which is outside the dispatch handoff’s **Files you own**. The app wires both grids to the sequencer’s undoable dispatch. Its share import also removes `#s=` on load, so the address-bar check in the handoff needs an app-level change. The existing Share dialog generates links from current state when opened.

## Acceptance criteria and proof of done

| Criteria | Result |
|---|---|
| AC1–AC3 | Pending. Implementation stopped before codec and stock-rhythm comparison work. |
| AC4 | Blocked. Source inspection found the grid callback wiring and share-hash lifecycle in [`App.tsx`](../../src/App.tsx#L514). |
| AC5–AC7 | Pending. No feature candidate was available for browser, project or build verification. |

## Verify with

The [dispatch handoff](2026-12-18-0018-sticking--lead-to-codex.md#verify-with) lists the local checks, base comparison and browser walkthrough for the resumed task.

## Context

GBrain `projects/drumlet` records the shared v4 track table, scoped player CSS and Vitest timeout. The repo and the [crf-admin wire contract](https://github.com/pepperhorn/crf-admin/blob/main/docs/specs/assets/0154/contracts.md#drumlet-v4) define the feature.

## Open questions for the lead

- Add `src/App.tsx` to the owned files. Confirm whether AC4 requires a live address-bar update for an imported share, or whether a new link from the existing Share dialog satisfies it.
- Clarify “copy page.” The app and reducer expose add and remove, with `ADD_PAGE` creating blank steps. A new copy-page control would need additional scope. The existing add-page action can start with blank sticking alongside blank steps.

## Return

- **Outcome:** blocked
- **Commits:** acknowledgement `b70edea` and this handoff
- **Decisions made:** deferred the app integration and implementation until ownership is resolved
