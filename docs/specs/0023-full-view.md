# 0023 — Full view for the groove player

- **Status:** approved by the owner, 2026-12-20
- **Ledger:** 0023 · **Plan:** ../plans/0023-full-view.md
- **Author:** lead · **Date:** 2026-12-20
- **Repos:** drumlet (the player), then becreative and crf-staff (version update)
- **Builds on:** [0017](0017-drumlet-block.md)

## Problem

In a lesson message the player sits in a card inside a section. On a phone held upright that leaves room for about five pads, so a player can't see what is coming. The owner asked for a full view that uses the height of the phone, without making the message itself longer.

## Goals

1. One tap opens the groove over the whole screen, with bars stacked down the page.
2. The player can see the current row and what comes next.
3. The message keeps its current size until someone opens the view.

## Non-goals

- Editing in full view.
- Forcing the phone to rotate.
- Changing the app's own grid or notation pages.
- Changing the Paged and Endless views inside the message.

## User-visible behaviour

- **Opening:** an expand icon, named "Full view" for screen readers, sits at the top right of the player. It shows with `full` and `minimal` controls and not with `none`.
- **Layout:** the groove fills the screen. Play, tempo, Loop, Grid/Notation and Close stay fixed at the top in one compact bar. The rest scrolls up and down, never sideways.
- **Grid:** each row holds one bar on a phone held upright, or two bars where they fit. Pads shrink to fit the width. Track names show in full at the side where there's room, and as short labels otherwise. A bar too long to read in one row breaks at a beat.
- **Notation:** the same rows, one or two bars to a line.
- **Following:** while playing, the current row stays in the upper part of the screen with the next rows below it. The view moves only when the playhead reaches a new row. Scrolling by hand pauses following, and tapping the current row resumes it, as in Endless.
- **Seeking:** tapping a pad moves the playhead there, as it does now.
- **Playback carries over:** opening or closing never stops or restarts the sound, and keeps the position, tempo, Loop and Grid/Notation choice.
- **Closing:** the Close button, Escape, or the Back button on an Android phone returns to the same place in the message. Swiping back on an iPhone, or the browser's own Back arrow, leaves the message as usual (owner, 2026-12-20).
- **Screen:** it covers the page with an overlay, because iPhones don't let ordinary page content use the browser's own full-screen mode.

## Constraints

- Follows `DESIGN.md` and works in light and dark.
- Keyboard focus stays in the view while it's open and returns to the expand icon.
- Pads and controls don't sit under a notch or the phone's home bar.
- The host page's sticky headers and banners, such as the raffle banner, don't cover it.
- Styles stay inside the player. The host page's scroll position doesn't move.
- The highlight must keep up at 200 BPM with the longest stock groove (1,024 pads) on a slowed-down test browser.
- The public player props stay compatible. Hosts get the button by updating the package, with an option to hide it.

## Acceptance criteria

- [ ] AC1: At 375 px wide, a 4/4 groove in sixteenths shows one whole bar per row with no sideways scrolling, and at least two rows are visible for a four-track groove.
- [ ] AC2: During playback the current row and the next one are both visible, except at the end of the groove. This covers grooves of up to eight tracks on a screen at least 375 px high. With more, the next row may be partly hidden.
- [ ] AC3: Opening and closing during playback causes no gap, restart or tempo change. One short skip is accepted when the view opens in notation, or changes to it, during playback (owner, 2026-12-20). In paged view on a slow device, closing after a page turn and a change to notation may also skip once (owner, 2026-12-21, until S55).
- [ ] AC4: Close, Escape and Android's Back button each return to the same scroll position in the message.
- [ ] AC5: Grid and notation both work, in light and dark, upright and sideways, on an iPhone and an Android phone.
- [ ] AC6: The message's layout is the same height as before, apart from the icon.
- [ ] AC7: An automated accessibility check reports no serious issue with the view open.

## Open questions

None. The owner approved these defaults with the spec:
1. One bar per row on an upright phone, two where they fit. A bar of sixteenths already makes pads about 18 px wide at 375 px.
2. The button shows on every groove, for staff and members.
