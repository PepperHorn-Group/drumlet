# 0017 production check I1

- **Result:** pass, run 2, 2026-12-20
- **Approval:** the owner, in the drumlet lead's thread: "Run the production check" (run 1), and "1 yes. 2 ok 3 start and make it astra" (the permission change and run 2)
- **Candidate:** becreative 460c0962c20315be7663bfbdb22573d3c32ac01c (PR #241), dist digest f79acdc3…, rechecked before the runs
- **Launcher:** becreative 4c4ed9d8dcb1e8ea2677f6939073a3b015ab89b5 (PR #242), `--production`
- **Staff:** 0807c8e9d08e3a9c281433bf965fa4f44f3d0ff2, deploys held throughout
- **Page check:** `i1-prod.mjs` in this folder, headless Chromium

## Run 1: failed, no effect on users

The launcher's canonical family query got 403 as the BeCreative App, so the share page was never opened. The only refused field of 90 was `note` on `block_wwwo_scales`, which isn't a Drumlet field. The app drops optional fields and retries, but the launcher doesn't. The fixture was cleaned up by 04:16:55Z. No Staff save was made.

The owner approved adding `note` to the BeCreative App's read on that collection (permission 2111), applied at 04:51:17Z. The full query then returned 200. This should also bring back linked chords, scales and song notes in about 16 published messages. Nobody has confirmed that on a live page yet.

## Run 2: passed

| Check | Result |
|---|---|
| Fixture published in Directus, 04:54:17Z | Every readback passed. Family query: 200, the message, 3 readable grooves |
| Grooves on, before the Staff save | 9 of 9: no redirect, text and score shown, three players, no AudioContext before Play, each start stops the last (groove, groove, score, groove), one AudioContext, kit files 200, no page errors |
| Draft pattern as the BeCreative App | Refused. The published control loaded |
| The owner's Staff edit, 05:34:37Z | "apple" became "pear" and nothing else in the text changed. Same five junctions, items and sort. The grooves, their patterns and the 90 BPM override were untouched |
| Link rows after the save | Exactly two: 11235 without its message, and 11236 linking both |
| Grooves on, after the save | 9 of 9 again |
| Grooves off | 5 of 5: text and score shown, no Groove block |
| Launcher records | Both `passed`, exit status 0. The only refused requests were `/assets` reads, which the preview blocks by design |
| Notifications | `notified_at` empty. Notification, email and push-send counts unchanged |
| Cleanup, 05:36:15Z to 05:36:36Z | Message and draft pattern archived, both links and the channel removed, a final link read gives no rows. One save token, the sender row and the five blocks stay with the archived message |

The readbacks, counts and cleanup are the crf-admin lead's report. The page checks and launcher records are mine.

## Not covered

- Real phones and tablets, audible sound, and browsers other than Chromium
- The signed-in member page in production. It was proved on the test Directus only
- Adding a Groove block by hand in Studio in production. The fixture was made through the Directus API as an administrator
