# Handoff: 0039 — Track buttons that push down and light up (lead → claude)

- **Date:** 2026-12-29
- **Type:** dispatch (quick item)
- **Ledger:** 0039 · **Spec:** none; this brief defines it
- **Branch:** orch/0039-latching-track-buttons, from `main` · **Worktree:** created by T3 · **Port:** 5590
- **Status:** sent

## Goal

The mute, solo and velocity buttons on each track work and look like the pads. The owner, 2026-12-29: "Instead of the circle can the track control buttons work like our pads. If we need to differentiate look the whole thing lights up but make the action like pushing down a button that holds (analog toggle)."

"The circle" is the small LED in the corner of each button (`hw-led`). It goes. The whole button lights instead.

## Context you need

- The buttons: `src/components/TrackControls.tsx`, once for wide screens (`track-msvl`, 24 px) and once in `TrackMobilePanel` (36 px).
- The pads: `.pad` in `src/styles/hardware.css`, with their dome, side wall and `--pad-press`. The buttons today: `.hw-btn` at about line 206. `.hw-btn` and `.hw-led` are also used by the transport and the player, which don't change here, so give these buttons their own class.
- Muted tracks fade their pads and name but not their controls (0029). A faded control means "locked": PR #77 (0037, open, probably merges first) locks solo and velocity during a challenge at 50%, and leaves mute working. It edits `TrackControls.tsx` too, so keep your changes there small.

## Build

1. Off: a raised, unlit rubber button from the same family as the pads, with a dome and a side wall. It has to look different enough that nobody takes it for a step.
2. Pressing pushes it down at once, under the finger, before release. On: it stays down and the whole button lights in its colour (mute `--color-stop`, solo `--color-amber`, velocity `--color-lavender`). Pressing again releases it and it comes back up. The action stays on click, so a drag off the button cancels it.
3. Velocity has three states (1, 3 and 7 levels), so it can't simply latch. My proposal: up and unlit at 1, down and softly lit at 3, down and fully lit at 7. If that reads badly, choose better and say why.
4. Letters read at 4.5:1 or better in every state, light, dark and registered themes. On and off must differ by more than colour: the pressed depth does that.
5. Follow the pads' timing, and drop the travel under `prefers-reduced-motion`. No layout shift when pressed. Keep `aria-pressed`, and give velocity a name that says its level.

## Scope

- **Files you own:** `src/components/TrackControls.tsx`, `src/styles/hardware.css`, their tests, `DESIGN.md` (one row), `CHANGELOG.md`, your handoff files.
- **Do not touch:** `src/components/EndlessGrid.tsx`, `src/index.css` and `src/player/**` (0040 is changing them now), `src/App.tsx`, `src/state/**`, `src/plugins/**`. If you need one, stop and say so.
- **Out:** the transport, page and header buttons. If you think they should follow, add it as a follow-up.

## Acceptance criteria

- [ ] Before and after pictures, light and dark, at 390 and 1280 px, with every state and a close-up at 3x, in `~/.local/state/drumlet-0039-preview/shots/`.
- [ ] Mouse, touch and keyboard: press, hold, drag off, release, and both directions of the toggle, in Chromium and WebKit.
- [ ] Contrast measured for each button and state.
- [ ] Toggling while a groove plays gives no late notes beyond `main`'s own noise, in alternated runs. Don't rewrite CSS rules while it plays: that alone makes notes late.
- [ ] A trial merge with `origin/orch/0037-challenge-bar`: locked, muted and pressed are easy to tell apart. Don't push the merge.
- [ ] `verify:lib` passes. The static entry has about 10 bytes to spare once #77 merges, so say what yours costs.
- [ ] An app build of your branch in `~/.local/state/drumlet-0039-preview/build/`, which will be served to the owner on 5517. Build elsewhere, then swap.

## Verify with

`npm ci`, then typecheck, lint, `npm run build`, `npm run build:lib && npm run verify:lib`, `npm test` (`VITEST_MAX_WORKERS=2` helps under load). Leave the full `check:embed` to CI. Run independent checks in parallel, but no more than two heavy jobs at once on this shared machine. Browser checks need `NODE_PATH=$HOME/piano-invaders/node_modules`, `PLAYWRIGHT_CORE_PATH=$HOME/piano-invaders/node_modules/playwright-core` and `CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. WebKit 2359: `~/ph-vexflow-view/node_modules/playwright-core`. Block `apps.pepperhorn.com` in browser checks. Leave other previews' ports alone (5431, 5450, 5512 to 5518, 5530, 5531, 5540 to 5580, 6833).

## Return

Open a draft PR against `main`, and write `docs/handoffs/2026-12-29-0039-latching-track-buttons--claude-to-lead.md` on your branch with the evidence for each criterion.

---
## Receiver ack

**Acked** 2026-12-29, claude (opus), on `orch/0039-latching-track-buttons` from 2341364.

Each track's mute, solo and velocity buttons lose their corner LED and become rubber buttons with a dome and a side wall, like the pads. A press pushes the button down under the finger. Mute and solo then stay down and light all over until the next click brings them back up. Velocity has three levels, so it goes up and unlit (1), down and softly lit (3), down and fully lit (7), unless that reads badly on screen. The action stays on click, so dragging off cancels it.

They get their own class. `.hw-btn` and `.hw-led` stay as they are for the transport and the player. The edits to `TrackControls.tsx` stay small because PR #77 changes it too. I change only the files listed as mine.

No questions. GBrain: read `projects/drumlet`; its lesson from 0022 applies (no transition on anything that must follow the beat or a press).
