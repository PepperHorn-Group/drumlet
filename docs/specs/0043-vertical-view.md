# 0043 — Vertical view: every bar, stacked down the screen

- **Status:** approved (owner, 2026-12-30: "Paged should be vertical", then "Vertical is dependent on viewport. If you can put 2-4 bars on one row do it.")
- **Ledger:** 0043 · **Plan:** none, one task; this spec and its handoff define it
- **Author:** lead · **Date:** 2026-12-30

## Problem

The app's Paged view shows one page at a time. To see or edit the next bar you press its tab. The owner wants the bars laid out down the screen, with several on a row where there's room.

## Goals

- The Paged view becomes **Vertical**: every bar of the groove is on the page, in reading order, wrapping onto new rows.
- The width decides how many bars share a row: as many as fit, from one to four.
- Everything Paged can do today still works, on any bar, without pressing its tab first.

## Non-goals

- The player package and its Paged button (S101), the full view's own layout, and Endless.
- The embed route (`isEmbedMode()`): it keeps showing one page, as today, because host pages gave it a fixed height.
- The stored value `paged` in `viewMode`, share links, projects and the page model.
- What Play does. Loop still repeats the selected bar and Chain still plays them all.

## User-visible behaviour

- **Button:** "Vertical", beside "Endless". Someone who had Paged saved gets Vertical.
- **Rows:** use the largest number of bars, up to four, whose pads stay comfortable: at least 28 px with a mouse and today's phone minimum on touch. Pads may shrink from today's size to that floor to fit another bar, and grow again up to today's size. Whole bars only. On a phone, where a bar doesn't fit on a line, it wraps by beats as it does today. A page that holds two bars counts as two.
- Prefer rows that read musically (1, 2 or 4 bars) over 3 when the pads stay the same size or the last row would be a stub.
- **Bar names:** each bar carries its label, "Bar 3" or the person's own name, from `src/state/bars.ts`. Section headings stay where they are.
- **Track names and controls:** at the start of every row, so the pads line up. The full controls (mute, solo, velocity, reorder, sound, delete) appear on the first row. Later rows use the slim form that wrapped rows have now. Tools, "Add Track" and the hint appear once.
- **Selected bar:** always visible, but quiet. Touching a pad, a step number or a heading slot in a bar selects it, and that isn't an undo step. Tools that act on "this bar" (clear, split, copy, paste, section heading) act on the selected one.
- **Bar tabs:** they stay. Pressing one selects the bar and scrolls to it.
- **Playing:** the playhead shows in the bar that's playing. While it plays, the view scrolls to keep that row in sight, unless the person has scrolled away, using the same rule as the full view and Endless (`useMeasuredAutoFollow`). It must not fight a person who's editing another bar.
- **Full view and notation, opened from Vertical:** they show the whole groove from the selected bar's place, not one page.
- **Tracks:** they're the same on every page, so a track's control applies as it does today.
- One bar: looks like today's view.

## Constraints

- `DESIGN.md`, light and dark, 390 to 2560 px. No sideways scroll of the page.
- Keyboard and screen readers: pads are named with their bar, and the reading order is bar by bar or row by row, consistently.
- **Sound comes first.** The note scheduler shares the main thread. A long groove must not draw all its pads at once, or redraw bars the playhead isn't in. Draw rows near the screen, as `StackedGrid` does, and never change CSS custom properties or layout on the whole view per step.
- The player's static entry has 13 bytes left. Nothing here may grow it.

## Acceptance criteria

- [ ] AC1 — 1, 2 or more bars per row at 390, 768, 1280, 1920 and 2560 px, in 4/4 with 8, 16 and 32 steps, 3/4 and 12/8. Give a table of bars per row and pad size.
- [ ] AC2 — every edit works on a bar that wasn't selected: hit, velocity, split and its parts, sticking, probability and nudge or whatever the open controls offer, headings, copy, cut, paste, clear, and undo. Undo puts back only the edit.
- [ ] AC3 — tabs scroll to the bar; adding, removing and renaming bars works; loop repeats the selected bar; chain follows the music down the page; scrolling away stops the follow.
- [ ] AC4 — tap-pad mode, a running challenge (locked), delete mode, dragging tracks and dropping sounds all work.
- [ ] AC5 — the embed route is unchanged.
- [ ] AC6 — 64 bars with 8 tracks: opens without a frame over 200 ms on this machine in WebKit, and while playing, no late notes and CPU per frame within 10% of `main`'s Paged view, with `main` run twice as a control.
- [ ] AC7 — before and after pictures at 390, 1280 and 1920 px, light and dark, stopped and playing.

## Open questions

None. The owner judges the look on the preview.
