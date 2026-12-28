# 0033 — Printable groove sheet

- **Status:** draft (scope confirmed by the owner 2026-12-28; approval waits for the trial, T0)
- **Ledger:** 0033 · **Plan:** ../plans/0033-groove-sheet.md
- **Author:** lead · **Date:** 2026-12-28

## Problem

People can only make a groove in Drumlet on a screen. The owner wants someone to print a grid of the tracks they have set up, write a groove on paper, photograph it, and hear Drumlet play it. It suits classrooms and anyone who thinks better with a pencil.

## Goals

- G1: Print an empty grid that matches the tracks, meter and steps of the open groove.
- G2: Turn a phone photo of a filled-in sheet into a groove that plays with the right sounds and tempo, on any device.
- G3: Make reading mistakes easy to see and quick to fix.
- G4: Keep the photo on the person's device.

## Non-goals

- Reading loudness, letters, hands (R/L/B), splits or anything written outside the boxes. Accents are added in the app.
- Reading sheets or grids that Drumlet didn't print.
- An AI service, or any upload of the photo.
- BeCreative, crf-staff, the player package and its editor. They may follow once this works in the app.
- Printing a groove with its hits already filled in.
- A live camera view that finds the sheet by itself. The phone's own camera or a chosen picture is enough.

## User-visible behaviour

### Printing

- "Print sheet" sits with Import and Export, on desktop and in the phone's "More" menu. It asks for A4 or US Letter (Letter first when the browser's language is `en-US` or `en-CA`, otherwise A4), then downloads a PDF.
- The PDF has one landscape sheet for each page of the groove, in order. Hits already in the groove aren't printed.
- Each sheet shows:
  - the groove's name, the page name, the meter and the tempo
  - every track on that page, muted ones included, in grid order, with its name as it reads in the app
  - one empty rounded square per step, separate from its neighbours like the pads in the app, with counts along the top and a heavier outline where beats and bars start
  - a short line: "Mark a box for a hit. Then open drumlet.app and choose Scan sheet."
  - marks for finding the corners, and a QR code
- It prints well in black and white. Track colours are a small swatch beside the name and never fill a box.
- Boxes are square, with at least 6 mm clear inside. The gap between them is 2 mm, or less where a page has many steps. If a page has too many tracks for that, Drumlet says so and gives the most it can print.
- The QR code holds a sheet version, what's needed to rebuild that page without its hits (the same fields as a share link), its page number and the number of pages, and an id shared by all sheets of one PDF. It holds nothing about the person.

### Reading a photo

- "Scan sheet" sits next to "Print sheet". On a phone it offers the camera or a saved picture; on a computer it opens a file picker.
- Any mark in a box counts as a hit: a fill, a tick, a cross, a ring, a dot or a single stroke, in pen, pencil or coloured pencil, however small or off-centre. A stroke that runs out of its box counts only for the box it came from. A hit is medium (`M`, or its nearest equal when the track uses another level setting).
- Drumlet works out which way up the photo is and corrects for its angle.
- When it has read the sheet, it opens the result as a **new groove**: the tracks, sounds, meter, steps, tempo, swing and humanize come from the QR code. If the open groove has unsaved changes, it asks first and offers to save.
- Each box it isn't sure about is highlighted, holding its best guess, and a message gives the number ("3 boxes to check"). Changing or tapping a highlighted box, or choosing "All good", clears the highlight. The highlight isn't colour alone, and a screen reader hears "check this step".
- Nothing plays until the person presses Play. Play works while boxes are still highlighted.
- "Add another sheet" puts the next photo into the same groove. A sheet from the same PDF goes to its own page number. A sheet from another PDF is refused with a message, because its tracks may differ. Photographing the same page again replaces it, after asking.
- When it can't read the sheet, it says which of these is wrong and offers another try, leaving the open groove alone: no sheet found, a corner is out of the picture, the code can't be read, the picture is too blurred or dark, or the sheet is from a newer version of Drumlet.
- Sounds that aren't available behave as they do for a share link.

## Constraints

- The photo is read in the browser. No network request carries the photo or anything read from it.
- The PDF and photo code loads only when someone uses it. The app's first load grows by no more than 2 KB gzipped, and what loads for Print or Scan stays under 1 MB gzipped each. That rules out OpenCV (14.7 MB unpacked).
- New dependencies need the owner's OK, and a licence that allows use in an MIT-licensed app.
- The sheet format has a version from the first release, because printed sheets last.
- Follow DESIGN.md. Every element has a contextual class name.
- Current Chrome on Android, Safari on iPhone and iPad, and desktop Chrome, Safari, Firefox and Edge.

## Acceptance criteria

- [ ] AC1 — For a 4/4 groove with 16 steps and 8 tracks, a 32-step one with 16 tracks, a 12/8 one and one with three pages, the PDF has the right number of sheets, names, boxes and counts, in A4 and in Letter, and every box is at least 6 mm each way.
- [ ] AC2 — The QR code on a printed sheet of 16 tracks can be read from a photo of the whole page taken with a 12-megapixel phone camera.
- [ ] AC3 — Over the owner's trial photos taken in ordinary light with the whole sheet in view, at least 9 in 10 are read, at least 99% of their boxes are right, and at most 1 box in 200 is wrong without being highlighted.
- [ ] AC4 — A filled sheet photographed on a device that has never seen the groove opens with the right tracks, sounds, meter, steps, tempo, swing and hits, and plays.
- [ ] AC5 — A blank sheet gives an empty grid with no hits.
- [ ] AC6 — Photos turned by 90, 180 and 270 degrees give the same result as the upright one.
- [ ] AC7 — Each failure in "Reading a photo" shows its own message, and the open groove is unchanged.
- [ ] AC8 — With unsaved changes, cancelling at the question leaves the open groove as it was.
- [ ] AC9 — Unsure boxes are highlighted, counted, and clear as described, by mouse, touch and keyboard.
- [ ] AC10 — Three sheets of one PDF, photographed in any order, make one groove with its pages in order. A sheet from another PDF is refused.
- [ ] AC11 — From choosing a photo to the grid takes under 4 s on a mid-range phone.
- [ ] AC12 — During a scan the browser's network log shows no request that carries the photo or its contents.
- [ ] AC13 — The size limits under Constraints hold, measured on the production build.

## Open questions

- None on scope. AC2, AC3 and AC11 are targets that the trial (plan T0) tests. If it misses them, the lead brings the owner the choice before the spec is approved.
