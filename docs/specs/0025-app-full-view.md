# Spec 0025: Full view in the Drumlet app

- **Status:** approved. The owner asked on 2026-12-24: "Can you incorporate full screen mode into the stock drumlet app too", and answered "yes to both" to playing and reading only at first.
- **Ledger:** 0025 · **Builds on:** 0023 (full view), 0024 (notation in a worker)

## Problem

On drumlet.app, someone playing a groove on a phone sees part of a bar or one page at a time, with the header, controls and tabs taking up the screen. The groove player now has a full view with bars stacked down the page. The app should have it too.

## What people get

- A **Full view** button in the app, beside the controls that choose how the groove is shown. It uses the same icon as the player.
- It opens the same view: play or stop, tempo, loop, Grid or Notation, and Close, with one bar per row on an upright phone and rows that follow the music.
- It shows the groove as it is now, unsaved edits included. Tempo and loop changes carry back to the app.
- Tapping a beat moves playback there. **Pads can't be edited in the full view** (first version). It's for playing along and reading ahead, and a tap while scrolling would change the groove by accident.
- Closing returns to the same page, scroll position and display as before, with playback still running.

## Decision (owner, 2026-12-24)

The first version is for playing and reading only. Editing there is a separate item if it's wanted later.

## Acceptance criteria

- **AC1:** On a 375 px wide phone, the button is visible without scrolling the toolbar sideways, and opens the view in one tap, playing or stopped.
- **AC2:** Playback carries on through opening, changing display, turning the phone and closing. No late notes at normal speed with 64 or 1,024 pads.
- **AC3:** Pages, mutes, loop range, tempo, sticking and split pads match the app's state. Changing tempo or loop in the view changes the app.
- **AC4:** Close, Escape and Android Back return to the same page, scroll position and display. Undo history has no new entries apart from tempo or loop changes, which behave as they do in the app.
- **AC5:** The app's keyboard shortcuts for playback still work in the view. Shortcuts that edit the groove do nothing there.
- **AC6:** Light and dark themes, upright and sideways. It follows DESIGN.md.
- **AC7:** With the view closed, the app looks and behaves as before apart from the button. The `?embed=1` page is unchanged.
- **AC8:** The groove player package doesn't change in behaviour, and its static entry stays under the size limit. One exception, accepted by the lead on 2026-12-24: its full view now dims muted tracks too, because both share `StackedGrid.tsx`.

## Out of scope

Editing pads, the scoring game, and downloading notation from the full view.
