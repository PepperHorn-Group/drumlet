# Handoff: 0023-b1 — Full view in BeCreative's groove block (drumlet lead → becreative)

- **Date:** 2026-12-24
- **Type:** dispatch
- **Repo:** ~/becreative, base `origin/master`
- **Spec:** /home/shaun/drumlet/docs/specs/0023-full-view.md · **Plan:** task B1 in /home/shaun/drumlet/docs/plans/0023-full-view.md
- **Branch:** orch/drumlet-full-view · **Port:** 6871
- **Status:** open

## Goal

On BeCreative, a member taps the expand icon on a groove and it fills the screen, with bars stacked down the page. The owner asked on 2026-12-24: "Also check that the becreative block for drumlet has full screen mode".

## Context you need

- The full view is on by default in `@pepperhorn/drumlet-player` 0.4.0. That version isn't on npm yet.
- **Release candidate:** /home/shaun/.local/state/drumlet-player-rc/pepperhorn-drumlet-player-0.4.0.tgz (sha256 0a48d1ee2d0814330c4b71dc5e3fe38a47b8afca4b50bd2dc7a21b3757303733). The only planned change before release is a narrower Verovio range, `>=6.2.0 <6.5.0`. Its README and CHANGELOG are inside.
- This update can't be a version change alone. From reading the code, `BlockDrumlet.astro` styles the inside of the 0.3.0 player, and 0.4.0 has a different structure:
  - The player's children now sit inside `.drumlet-player-surface`, so the `.drumlet-player > …` rules no longer match.
  - The transport now holds two groups (`.drumlet-player-main-controls` and `.drumlet-player-view-controls`), so the 6-column phone layout breaks.
  - The expand button is positioned over the top right of the transport and needs room there.
  - Rules for `.notation-view` (fixed height, `overflow: auto`, padding) and `.endless-*` also reach the full view's dialog, because it's inside `.drumlet-player`. A fixed-height score there would stop it following the music.

## Scope

- **In:** the version change, `BlockDrumlet.astro`, `src/components/drumlet/**`, reserved heights, and their tests.
- **Out:** other blocks, the message layout, turning anything on or off in production, merging, and changes to the player. If the player itself is wrong, report it.

## Acceptance criteria

- [ ] AC1. On the share page and the family page, at 360, 390 and 412 px wide and on a desktop, the expand button is visible, covers nothing, and opens the full view in one tap, playing or stopped.
- [ ] AC2. The full view covers everything, including the sticky header and the raffle banner. It shows Grid and Notation properly and follows the music in both.
- [ ] AC3. The sound carries on through opening, changing display and closing, using the site's shared audio. Starting another groove or a score still stops this one.
- [ ] AC4. Close and Escape return to the same scroll position, with nothing in the message moved.
- [ ] AC5. The groove in the message looks as it does today apart from the new button, and its reserved height is right in Grid, Notation, Endless and Paged. No layout shift when it loads.
- [ ] AC6. The notation worker loads from the site's own origin with no content-security report. The fallback isn't downloaded when the worker works.
- [ ] AC7. Silent grooves (`chrome="none"`) still have no player controls. Printing and the overview still work. The page stays within its own size checks.

## Verify with

This repo's own commands in its AGENTS.md, plus a browser run of AC1 to AC6 at the widths above, with synthetic data only. For AC5, compare screenshots with `origin/master`.

## Rules

- Follow this repo's AGENTS.md and DESIGN.md. Synthetic data only: never open a real family's message or share secret, and never point a local server at production.
- Don't commit the tarball. Install it locally to build and test. Commit the pin as `0.4.0`. The lock file can't be finished until 0.4.0 is on npm, so **leave the PR as a draft and say so in it**.
- Merging puts it live, so only the owner decides that.
- Leave the existing preview services and their ports alone (6833 and the `messages-layout-*` services).
- Leave your own preview running with HTTPS on the tailnet name make-1.piranha-bitterling.ts.net for the owner's phone check, if this repo's fixtures make that possible. Give the link.

## Receiver ack

---
## Return
