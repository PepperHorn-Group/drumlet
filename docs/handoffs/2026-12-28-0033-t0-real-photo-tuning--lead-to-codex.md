# Handoff: 0033-t0 round 2 — Tune the sheet reader on the owner's first real photo (lead → codex)

- **Date:** 2026-12-28
- **Type:** dispatch (trial, nothing merges)
- **Ledger:** 0033 · **Spec:** [draft](../specs/0033-groove-sheet.md) · **Plan:** [T0](../plans/0033-groove-sheet.md)
- **Branch:** `orch/0033-t0-sheet-trial`, head `03f566209b3b6b2928c377ad73be8e49beff9d4e` · **Worktree:** created by T3 · **Port:** 5531
- **Status:** open

## Goal

The owner printed the A4 sheet with 8 tracks and 16 steps, filled it in with **red pencil** and photographed it on their lap. The sheet was found and read in 1.7 s on their phone, but 6 of 128 boxes were wrong and 40 were highlighted. Fix the causes, not this one photo.

## Context you need

- Read the round 1 return on the branch: `docs/handoffs/2026-12-28-0033-t0-sheet-trial--codex-to-lead.md`. The reader is `src/sheet/read.ts` and `src/sheet/locate.ts`.
- The photo and what the reader made of it: `~/.local/state/drumlet-0033-trial/photos/scan-54th29vi/` (`photo.jpg`, `reading.json`). Other photos may appear beside it, so use them too. **Private: never commit, upload or copy one into the repo, a PR or a handoff, and don't delete any.** Refer to boxes by number only.
- Hits on the paper, read by the lead from the photo (0-based, row × 16 + step): `0 2 3 17 23 28 30 41 47 52 61 65 70 74 79 82 94 104 118 121`.
- Wrong: `2 17 23 65` missed, `31 86` false. All six were highlighted. The owner's own corrections also list 4 and 96, which are blank on the paper, and leave out 2. Trust the list above.

## What the lead thinks went wrong (check it)

1. **Printed lines inside the boxes.** Every blank box in columns 1 to 5 scored 0.70, the "strong marks away from the centre" branch. The page curls, so the vertical lines land inside the sampled area there. `alignRows` corrects rows, and nothing does the same for columns.
2. **Colour is thrown away.** Red pencil is light once the picture is grey, though it's obvious in colour. Use colour as evidence of a mark, relative to the local paper colour, so that yellowish or bluish light doesn't count.
3. **Strokes that run into the next box** gave `31` and `86`. A stroke that belongs to a neighbour should at most highlight a box.

Also: the owner tapped two wrong boxes when correcting. Check that the overlay lines up with a curled page, and that a small box is easy to hit and to tell from its neighbour on a phone.

## Build

1. Fix the reader for the causes you confirm. Keep "any mark is a hit": fill, tick, cross, ring or dot, in pen, pencil or coloured pencil.
2. Add coloured pencils (red, blue, green, orange, yellow) and curl in both directions to the made-up photos, with different seeds from the ones you tune on.
3. Print square boxes: the pitch is the smaller of the width and height available, on A4 and Letter, at any number of tracks. The owner asked for this. Sheets already printed must still read, so record the change in the sheet's version, or show that it can't be misread.
4. Improve the check screen if the overlay or tapping is at fault.
5. Update the served trial when your checks pass: replace `~/.local/state/drumlet-0033-trial/site/` only, and keep the old one beside it as `site-r1/`. Don't touch `photos/`, `serve.py`, the certificate files or the service.

## Acceptance criteria

- [ ] On the owner's photo: at least 127 of 128 boxes right, none wrong without a highlight, and no more than 8 highlighted. Say how much of that comes from tuning on it.
- [ ] On fresh made-up photos: no worse than round 1 (99.32% right, 0.114% wrong without a highlight, blanks empty), given separately for each kind of pencil and for curled pages. Give the mean number of highlighted boxes per sheet too.
- [ ] Every blank sheet reads as empty.
- [ ] Reading time for a 12-megapixel photo is no more than 10% slower than round 1 in alternating runs.
- [ ] A round 1 PDF and a new PDF both read correctly, in A4 and Letter, with 4, 8 and 16 tracks. Boxes are square within 0.1 mm and at least 6 mm.
- [ ] Typecheck, lint, build and `npm test` pass.

## Verify with

`npm ci`, then the commands above and `scripts/sheet-trial/check.sh`. The machine is shared: no more than two heavy jobs at once. Leave ports 5431, 5450, 5512 to 5515, 5530, 5540, 5550 and 6833 alone.

## Return

Commit to the branch and push it. No PR. Write `docs/handoffs/2026-12-28-0033-t0-real-photo-tuning--codex-to-lead.md` with the evidence. Report the head SHA and what the owner should photograph next.

---
## Receiver ack

I’ll check the reported errors locally against the lead's box numbers, tune the reader and correction view, and preserve the layout of earlier sheets when reading them. I’ll measure new square PDFs, unseen synthetic photos and alternating 12 MP scans. Once checks pass I’ll replace only the private trial site, keeping round 1 beside it. No owner image will be copied or sent anywhere. I’ll push this branch with the results and open no PR.

The lead added two checks after dispatch. I’ll print separate rounded squares, compare them with the original ruled PDFs under matched conditions, and report the gap and size limits. I’ll test small, thin, uneven and off-centre children's marks, including marks at an edge. The target is at least 99% detected, every miss highlighted, and no hits on blanks.
