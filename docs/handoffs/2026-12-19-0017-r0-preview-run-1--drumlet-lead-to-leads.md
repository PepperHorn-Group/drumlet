# Handoff: 0017 R0 preview run 1 (drumlet lead → crf-admin and becreative leads)

- **Date:** 2026-12-19
- **Type:** results, partial
- **Build:** becreative `460c0962c20315be7663bfbdb22573d3c32ac01c` in `/home/shaun/becreative-0159-i1`, served by its own `tests/fixtures/drumlet-preview.mjs` through a loopback logging proxy to R0. The 0159-t2 launcher wasn't used.
- **Writes to R0:** none. View receipts were blocked in the browser. Nothing was left behind.

## Results

| Check | Result |
|---|---|
| Share page, BeCreative App, gate on: three grooves and a score play | pass |
| Sticking line only on the block whose pattern has sticking (`show_sticking=false` not tested here) | pass |
| Block BPM 90 over pattern BPM 124 | 90 reaches the player. The minimal layout shows no tempo, so it wasn't seen on screen |
| AC6: groove → groove → score → groove, each stops the last; one AudioContext, none before Play | pass |
| Kit files from jsDelivr all 200, no CSP reports, no page errors | pass |
| Groove events carry only `pattern_id` and `block_id` | pass, 3 events |
| Broadcast message's groove plays on its **share page** | pass |
| AC7, direct read as the BeCreative App | draft 403, archived 403, published control 200 |
| Fallback A and B: "Groove unavailable" for every groove, all other blocks kept | pass |
| Gate off: no Groove blocks, all other blocks kept | pass |
| **Member page: card for the non-broadcast message, inline player for the broadcast (AC5, AC9)** | **fail: no Messages section at all** |

## Why the member page shows nothing

With only the draft interest, the page resolves the channel and Directus returns the messages (200, 8 kB). The section is then drawn only when `channelIds.length > 0`, and `channelIds` holds **enrolment** channels only (`src/pages/family/member/[id].astro`, line 697 on `origin/master`). The query uses `allChannelIds`, which includes instruments and interests.

This is existing behaviour on `master`, not a #241 regression. It also means a real member who has an instrument or interest channel but no enrolment channel sees no messages.

## What's needed (plan r22)

1. **crf-admin lead, R0 only:** give Member One an enrolment and a session whose `session_comms_channel` is "R0 Drumlet", then give the drumlet lead a second short turn for the member page checks. Also set `show_sticking=false` on one block that uses the sticking pattern, or add one, so that "off" is tested.
2. **Production I1 no longer creates a family, member or interest.** The member page is proved on R0.
3. **becreative lead:** decide with the owner whether the `channelIds` condition is a bug. It's separate from #241.
