# Handoff: 0018 — Sticking (R/L/B) in the v4 codec and snare row (lead → codex)

- **Date:** 2026-12-18
- **Type:** dispatch
- **Ledger:** 0018 · **Spec:** crf-admin `docs/specs/0154-promote-attachment-scan.md` §Drumlet + `docs/specs/assets/0154/contracts.md` §Drumlet v4 (local checkout `/home/shaun/crf-admin`) · **Plan:** this handoff (single task; crf-admin 0154-t1)
- **Branch:** orch/0018-sticking · **Worktree:** created by T3
- **PR:** <url once opened>
- **Base commit:** d88af59
- **Port (if running a server):** 5380
- **Status:** closed (amended 2026-12-18, see "Amendment r1")

## Goal

Drumlet can carry drum sticking. A share code can hold, for each page and track, a string of hand symbols (`R` right, `L` left, `B` both, `-` unspecified). The paged grid, the endless grid and the embeddable player show the symbol in the step pads, and the user can edit it with the keyboard. Old share codes and old decoders keep working. Then crf-transcribe's scan worker and crf-admin's groove library can produce sticking that Drumlet plays and shows.

## Context you need

Wire format, copied from the crf-admin v1 contract so it's unambiguous:

> The v4 codec stores shared track metadata in `t` and each page's steps in `pg[].s`. Put optional `pg[].k` next to `s`, with an entry for each track in `t` order. Use `0` for no sticking on that track, or a string of exactly `sp` symbols from `R`, `L`, `B`, `-`. Scan-created grooves put sticking on the snare track. Omit `k` when a page has no sticking. Distinct pages can have different sticking for the same track. Existing v1–v4 payloads must decode as before. Older v4 readers can render the velocity steps.

```json
{
  "v": 4, "b": 90, "sw": 0, "st": "8th", "hu": 0,
  "sp": 16, "nv": "1/4", "bb": 4, "sv": "1/16", "pm": null,
  "t": [{"n":"Kick"}, {"n":"Snare"}, {"n":"Hi-hat"}],
  "pg": [{"s":["3000000030000000", "0000300000003000", "2020202020202020"], "k":[0, "----R-------L---", 0]}]
}
```

- Codec: `src/state/shareCodec.ts` (`EncodedPage`, `encodeState`, `decodePayload`), tests in `src/state/shareCodec.test.ts`.
- State: `src/state/sequencerReducer.ts`, `.dottl` serializer `src/state/projectSerializer.ts`.
- Pads: `src/components/Cell.tsx` (velocity label + spin animation), `Grid.tsx`, `EndlessGrid.tsx`, `TrackRow.tsx`; the player in `src/player/` reuses these.
- Design rules: `DESIGN.md`. Every element gets a contextual class name first (CLAUDE.md).
- Downstream consumers, for awareness only: crf-admin spec 0154 and drumlet spec `docs/specs/0017-drumlet-block.md` (stores the decoded v4 JSON including `k`).

## Scope

- **In:**
  - Optional sticking per page per track in `SequencerState`. Undo/redo behaves like steps; add page starts with blank sticking (there is no copy-page action, so none is added). Changing step count or page length truncates or pads with `-`.
  - v4 encode/decode of `pg[].k` exactly as above. Omit `k` when a page has none. Reject a malformed `k` (wrong length or symbol) by ignoring `k` for that page, not by failing the whole decode.
  - `.dottl` project save/load keeps sticking.
  - Pad display: the hand letter shows in the pad (any track that has sticking, not only snare) without hiding the velocity state. Unspecified (`-`) shows nothing. Screen-reader name gains "right hand" / "left hand" / "both hands".
  - Keyboard editing on a focused pad: `R`, `L`, `B` set the hand, and `-` or `Backspace` clears it. Mouse editing is optional (long-press or modifier). Say which you chose in the return handoff.
  - Paged grid, endless grid and `<DrumletPlayer>` (read-only in `chrome="minimal"`/`"none"`).
  - A portable fixture `src/state/__fixtures__/sticking-v4.json`: multi-page, the same track with different sticking per page, plus the share code it encodes to. Also export a short note of supported kick/snare/hi-hat track names for the scan worker, in the return handoff.
- **Out:** sticking in notation (staff) rendering; MIDI export; play-along scoring; anything in crf-admin, becreative or the player's public API beyond what's needed to display sticking.
- **Files you own:** `src/state/shareCodec.ts`, `src/state/shareCodec.test.ts`, `src/state/sequencerReducer.ts` (+ its tests), `src/state/projectSerializer.ts` (+ tests), `src/state/types*` if sticking types need a home, `src/state/__fixtures__/**`, `src/components/Cell.tsx`, `src/components/TrackRow.tsx`, `src/components/Grid.tsx`, `src/components/EndlessGrid.tsx`, `src/player/**` only for passing sticking through to pads, `src/App.tsx` only to wire sticking edits through the existing undoable dispatch to both grids, and your own handoff files for key 0018.
- **Do not touch:** `packages/drumlet-player/package.json` version, release workflow, `src/notation/**`, `docs/wip/LEDGER.md`, specs.

## Acceptance criteria

- [ ] AC1: Encoding a multi-page state with different snare sticking per page, then decoding it, returns identical sticking. The fixture's share code decodes to the fixture JSON.
- [ ] AC2: Every existing v1–v4 fixture/test still decodes the same. A payload with `k` decodes in the *previous* decoder (simulate by stripping unknown keys or running the base commit's decoder on the new code) with identical velocity steps.
- [ ] AC3: Pages without sticking encode with no `k` key. Share codes for groove states without sticking are byte-identical to `main`.
- [ ] AC4: On a focused snare pad, pressing `R`/`L`/`B`/`Backspace` updates the pad, a link from the existing Share dialog then carries the sticking, and undo reverts it. The `#s=` hash lifecycle on load stays as it is.
- [ ] AC5: Opening a share link with sticking in the app shows the letters in the paged and endless grids, and `<DrumletPlayer groove={{share}}>` shows them too.
- [ ] AC6: `.dottl` save → load keeps sticking.
- [ ] AC7: Verify passes.

## Verify with

```bash
npm ci && npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run check:embed
```

AC4 and AC5: run `npm run dev -- --host 0.0.0.0 --port 5380`, open `http://make-1.piranha-bitterling.ts.net:5380/#s=<fixture code>`, check both views, edit a snare pad by keyboard, open the Share dialog and confirm the new link decodes with the edited sticking. Record what you saw (and the viewport) in Proof of done. Must not break: AC3's byte-identical share codes for the 98 stock rhythms. Write a test that encodes all stock rhythms on the base and on your branch, and compare.

## Known gotchas / decisions already made

- GBrain `projects/drumlet`: the shared track table in v4 (PR #29), the onset-based notation durations, and that Vitest's timeout is raised to 15 s because this host is loaded.
- `src/notation/renderStaff.test.ts` has been flaky under load. A timeout there isn't yours, but say so if you see it.
- Package CSS must stay unlayered and scoped under `.drumlet-player` (PR #44). New pad styles go through `src/player/styles/tailwind.css` `@source` if they are new files.

## Amendment r1 (2026-12-18, answers the blocked return at 65f3680)

- `src/App.tsx` is added to Files you own, limited to wiring sticking edits into both grids through the existing undoable dispatch. No other App changes.
- AC4 doesn't need a live address-bar update. A fresh link from the existing Share dialog is enough. Leave the hash-clearing on load alone.
- "Copy page" is dropped: there is no such action. `ADD_PAGE` starts with blank sticking alongside blank steps.

## Open questions

None blocking. If the pad is too small for a letter plus the velocity label on mobile, propose a layout in the return handoff instead of shrinking text below DESIGN.md minimums.

---
## Receiver ack

I’ll carry sticking with each page’s steps through v4 shares and `.dottl` files, and show it in the paged grid, endless grid, and player. I’ll verify keyboard edits and undo in the app, read-only pads in the player, and byte-for-byte share code compatibility for all 98 stock rhythms against `d88af59`. I’ll work within the listed files on `orch/0018-sticking` and return a draft PR with the evidence. No open questions.

---
## Return (implementer → lead; fill in when done, or in a separate …-to-lead.md)
