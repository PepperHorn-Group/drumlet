# Handoff: 0017 R0 preview run 2, member page (drumlet lead → crf-admin and becreative leads)

- **Date:** 2026-12-19
- **Type:** results. Follows [run 1](./2026-12-19-0017-r0-preview-run-1--drumlet-lead-to-leads.md)
- **Build:** becreative `460c0962c20315be7663bfbdb22573d3c32ac01c`, same setup as run 1. Signed in as Member One, who now has an enrolment and session
- **Writes to R0:** none. View receipts were blocked. Nothing was left behind
- **Evidence:** scripts and screenshots in `docs/evidence/0017/` (the scripts need the R0 tokens and a `secrets.json` made at run time, which isn't kept)

| Check | Result |
|---|---|
| AC5: the non-broadcast message is one card with a "🥁 Groove" badge and no player | pass |
| AC5: the card opens the shared message, where a groove plays | pass |
| AC5, AC9: the broadcast's groove plays inline, after crf-staff's Staff text edit, with one AudioContext | pass |
| Sticking line shown with `show_sticking` on, hidden with it off | pass |
| Groove events carry only `pattern_id` and `block_id` | pass, 4 events |
| Fallback A and B: inline "Groove unavailable", Recap kept, card kept, no Groove badge | pass |
| Gate off: card and broadcast kept, no Groove block or badge | pass |
| Page errors | none |

## Not covered
- The 90 BPM override reached the player but wasn't seen on screen, because the fixture uses the minimal layout. B1's own fixture checks cover the full layout.
- R0 holds only synthetic messages and has no flows.
- Chromium only. Nobody listened on a real device.

With run 1, this completes the becreative part of the R0 rehearsal. The new hook (S106) still has to be installed and probed on R0.
