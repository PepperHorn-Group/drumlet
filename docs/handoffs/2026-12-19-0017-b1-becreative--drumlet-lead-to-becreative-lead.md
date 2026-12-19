# Handoff: 0017 B1 — `block_drumlet` (Groove) block in becreative (drumlet lead → becreative lead)

- **Date:** 2026-12-19
- **Type:** dispatch to the `Creative-Ranges-Foundation/becreative` lead (cross-repo). Plan task **B1**. Kind: ui. Risk: high (master auto-deploys to production).
- **Ledger:** drumlet 0017 (tracking only). The becreative lead records it in the becreative ledger and owns dispatch, review and merge there.
- **Branch / worktree / PR:** the becreative lead chooses them.
- **Status:** open. **Start condition:** crf-admin C1 merged (the Directus shape and `drumlet-message-query.json`). Until then, read and plan only. The drumlet lead relays the C1 merge.

## Goal

A message block `block_drumlet` (label "Groove") renders a Drumlet player for its linked `groove_pattern` on the family member page and the shared-message page. It shares one AudioContext and one "who is playing" slot with PepperScore blocks. Everything sits behind the server-side gate `DRUMLET_BLOCKS_ENABLED`, which defaults to off.

## Read these (source of truth)

- Spec: `/home/shaun/drumlet/docs/specs/0017-drumlet-block.md`: AC5–AC8 (and AC6 one-context/preemption), the SSR rule.
- Plan r12: `/home/shaun/drumlet/docs/plans/0017-drumlet-block.md`:
  - Contract 3 (amended `audioHost`) and Contract 4 (Directus shape, `DRUMLET_BLOCK_FIELDS`, generic `blocks.item.pattern.*` paths)
  - Verification risks: Boundary C1 → B1, fallback cases (a)–(c), the R0 rehearsal, the production test fixture
  - Task **B1** (owned files, analytics, acceptance, verify) and **I1** (the pre-merge gate)
- B0 measurements on becreative: `git -C /home/shaun/drumlet show origin/orch/0017-b0-spike-report:docs/handoffs/2026-12-18-0017-b0-host-audio-spike--codex-to-lead.md`, sections "Decisions made" and "1–6".

## What changed since the plan was written

- **`@pepperhorn/drumlet-player@0.2.0` is on npm** (jsDelivr serves `dist/kits/acoustic1/` at 0.2.0, checked HTTP 200). It was published by hand, without provenance.
- **Adapter (Contract 3 as amended):** pass `audioHost={{ getAudio: getSharedAudio, resume: resumeAudio, claim: claimPlayback, release: releasePlayback }}` from `pepperscore/audio`, using the **same PepperScore install as `ScoreEmbed`**.
  - Build the adapter **once per React island** (module constant or `useMemo` with no deps). A new object on each render stops playback and drops loaded samples (PR #61 review finding 2).
  - Construct it inside the island, so Astro serialises only data. Load the adapter client-side before enabling Play, and keep the actual resume call in the click handler (B0 SSR caveat).
- **B0 results on becreative (stock vs adapter):** two contexts that overlap vs one context with preemption in both directions, including during loads. CSS leak from player to host: 0/161 values. CSS leak from host to player: 2/138 (cosmetic, on the play SVG). There were 0 CSP reports with the existing `connect-src https://cdn.jsdelivr.net`. Retest these on 0.2.0 in your verify.
- **AC9 / Staff:** crf-staff 0019 (0074/0076) is merged to Staff `dev`, not yet in production. You don't need it for B1 work, but I1 (pre-merge) does.

## Scope

In: plan task B1 exactly as written, including its owned files list (`package.json`/`pnpm-lock.yaml` for `@pepperhorn/drumlet-player@0.2.0`, `src/lib/drumlet-blocks.ts`, `src/lib/drumlet-message-query.ts`, the query fixture, `src/components/drumlet/**`, `BlockDrumlet.astro`, the two page routes, `directus.ts` gate wiring, `security-headers.ts` if needed, `analytics-privacy.ts`).

Out:
- Turning the production gate on (owner OK, after I1 and after C1, C2 and 0019 are in production).
- Any crf-admin or crf-staff change.

## Acceptance

Plan B1 acceptance and verify, verbatim. Key points:
- With the gate off, queries and rendering are byte-identical to `master` (snapshot test).
- With the gate on, fallback cases (a)–(c) keep all legacy content, and Drumlet blocks show "Groove unavailable".
- The analytics events `groove_play` and `groove_stop` go through the sanitizer allowlist (`pattern_id`, `block_id` only).
- One AudioContext and preemption in both directions, checked with a wrapped constructor.
- Lighthouse mobile CLS: at most 0.1, and no more than 0.02 above the `master` baseline.
- Built and tested against the R0 fixture first (the crf-admin lead's disposable Directus). **I1 in production on the synthetic test family is a pre-merge gate**, run by the drumlet lead.

## Verify with

becreative's verify (`pnpm test && pnpm exec astro check && pnpm build`), then `pnpm preview` plus the B1 click-through listed in the plan.

## Report back

Write a return handoff to the drumlet lead in becreative (`…--becreative-lead-to-drumlet-lead.md`) when the B1 candidate is ready for I1. Give the PR URL, the head SHA, the preview build, and the evidence. **Don't merge B1 before the drumlet lead reports I1 passed.**

## Amendment r1 (2026-12-19, after the cross-vendor handoff review)

These override anything above that they conflict with. Plan r7 carries the same changes.

1. **The start signal is the C1 code merge plus the canonical query fixture.** C1 owns `crf-admin/scripts/drumlet-blocks/fixture/drumlet-message-query.json` (both query variants). The drumlet lead relays its path, blob SHA and the C1 merge SHA. Copy it byte-for-byte to `src/lib/__fixtures__/drumlet-message-query.json`, and test that your built queries match it.
2. **Fixture-safe preview.** `directusAdminUrl()` falls back to production (`src/lib/server-env.ts`). For R0, run the preview with `DIRECTUS_ADMIN` set to the fixture's loopback URL and a fixture-only identity, from Infisical `dev` (shared by the crf-admin lead). Never run an R0 preview with the default.
3. **The gate is read at request time, server-only**, and is off when unset. Test unset, `off` and `on`.
4. **Test with a real `block_drumlet` junction present.** The existing `blocks.item.*` query can return a Drumlet junction even when the gate is off. With the gate off, the renderer and the family block labels must skip Drumlet blocks, and the page must be byte-identical to `master`. Cover **every caller**, including the shared-message PDF (`src/pages/message/share/[sharedSecret]/pdf.astro` through `getMessageBySecret`). The PDF must keep its legacy output under a field refusal. In the degraded case, show "Groove unavailable" only when the junction is still visible.
5. **Analytics.** Copy ScoreEmbed's first-play *timing* only. ScoreEmbed collects ancestor context, and the generic sanitizer accepts `message`, `member` and other keys, while the final scrubber can add a family identifier. Enforce the two-ID contract (`pattern_id`, `block_id`) at **final send**. Test both Groove events with valid ancestor and family identifiers plus arbitrary extra fields, and check that only the two IDs leave. Keep the existing event tests passing.
6. **Merge and gate approvals.** I1 is run by the drumlet lead, and its production fixture writes need the owner's OK. Merging B1 to `master` (which auto-deploys) needs the owner's OK, with the gate off. Turning the gate on in production is a separate owner OK.

## Amendment r2 (2026-12-19, after handoff review r2; plan r8)

These override r1 and the body where they conflict.

1. **Fixture details.** The canonical fixture is pinned to becreative `65caeb76`, keeps each query's sort, and has 4 labelled shapes (`PUBLIC_ACCESS_TIERS` off and on, for each of the 2 queries). Test the variant that matches the runtime setting.
2. **Gate-off comparison, precisely.** The candidate with a Drumlet junction attached and the gate off must equal `master` rendering the **same message without that junction**. Filter gated or unreadable Drumlet junctions out **before** deriving previews (`previewText` uses the first block), family badges and labels, block indexes and tier notices.
3. **The PDF route is yours:** `src/pages/message/share/[sharedSecret]/pdf.astro` is added to your owned files. Apply the same filter before its tier checks and collection dispatch. Its output under a refused or unreadable Drumlet field equals its legacy output.
4. **"Groove unavailable"** shows only when the junction is still visible but its pattern can't be read. That is part of acceptance.
5. **Analytics, the whole payload.** The test asserts the entire outgoing request for `groove_play` and `groove_stop`, not only `data`. The current scrubber keeps the family identifier in top-level `id` and `data.family`. Groove events must carry only `pattern_id` and `block_id` as event data, with no family identifier in either place. If that needs a per-event exception in the scrubber, it's in your owned file.
6. **AC5 evidence split (for I1, which the drumlet lead runs).** Production I1 stays non-broadcast: the family feed shows the right card and "Groove" label, and the block plays on the restricted shared-message page. Inline family-page playback, which becreative renders only for broadcasts, is proved on R0 with a broadcast fixture message. Your preview must support both.

## Amendment r3 (2026-12-19, after handoff review r3; plan r9)

1. **No view receipts during production I1.** The synthetic member's feed also shows real broadcasts, and viewing their cards posts receipts (`src/lib/message-viewport.ts` → `recordMessageViews`). The I1 browser session blocks those POSTs. Make sure the preview build allows that, for example through request interception, without changing production behaviour.
2. **AC9 evidence split** (run by the drumlet lead): on R0, the broadcast block plays inline on the family page after a Staff text edit is saved. In production, it plays through the non-broadcast card's share link after the save.

## Amendment r4 (2026-12-19, C1 findings on R0; plan r10)

1. **Access tiers.** `messages_blocks.access_tier` and `sheets.access_tier` don't exist in production, so the two tiers-on shapes return 403 today, before any Drumlet field is added. Test tiers-on against a fake client. **Don't turn on `PUBLIC_ACCESS_TIERS`**: it would break both message queries until those fields exist.
2. **Stray junctions.** A `block_drumlet` junction can exist before the feature is live, through a direct API write. The gate-off filter in Amendment r2 item 2 must cover it, including one whose item can't be read.

## Amendment r5 (2026-12-19): start signal, C1 is merged

1. **Start now.** C1 is merged: crf-admin `2fcb97c48d44e339683919d39896b9f0dc610d04` (PR pepperhorn/crf-admin#219). The canonical query fixture is `scripts/drumlet-blocks/fixture/drumlet-message-query.json`, blob `39d78972a6c260e75085afab2af5fb5e1016e4a8`. After copying it, check that `git hash-object` gives the same SHA. It is pinned to becreative `65caeb76`, which was still `origin/master` at dispatch.
2. **R0 state.** The fixture Directus runs at `http://127.0.0.1:6901` on this machine, with **C1a only**: the collections and reads exist, but the m2a target doesn't. Build and unit-test B1 against a fake client first. The R0 preview click-through waits until C2, C1c, the seed and C1b are applied there. The drumlet lead will say when.
3. **R0 is shared and the crf-admin lead owns it.** Use the BeCreative App identity from Infisical `dev`, and ask the crf-admin lead for any rows you need. Don't write to R0, restart it or tear it down.

## Amendment r6 (2026-12-19, becreative intake questions; plan r12)

1. **`src/lib/server-env.ts` is added to your owned files**, limited to adding `DRUMLET_BLOCKS_ENABLED` to the `ServerEnvName` union.
2. **The PDF leaves out every Drumlet block in v1**, readable or not, in every gate state. Its output equals the legacy output. This replaces "gated or unreadable" in Amendment r2 item 3. It matches `block_score`, which the PDF route has no case for.
3. **Analytics contract = the JSON body.** Amendment r2 item 5's "entire outgoing request" means the whole body: assert all of it, with no family identifier in `id` or `data.family`. The shared visit through Umami's `x-umami-cache` header is documented and accepted. Don't change `src/pages/u/api/send.ts`. Note the limit in a code comment beside the Groove rule, and don't call these events anonymous.

## Amendment r7 (2026-12-19, fallback identities; plan r14)

Fallback cases (a) and (b) run on R0 only, with two fixture identities made by the crf-admin lead: (a) lacks the `groove_pattern` read, (b) also lacks the `block_drumlet` read. Production I1 uses only the normal BeCreative App token. Keep the launcher's `--token-env`, because the R0 runs need it, and move cases (a) and (b) to the R0 part of the runbook.

## Amendment r8 (2026-12-19, member page on R0 only; plan r22)

1. **Production I1 creates no family, member, interest, enrolment or session.** The member page (card, badge, inline broadcast) is proved on R0, where Member One gets an enrolment and session.
2. **Production covers** the shared message page, playback, AC6, AC7, gate on and off, the Staff edit, and one read-only run of the canonical family query for the test channel.
3. **The runbook** follows the shorter write list and cleanup in plan r22, I1. No admin email is expected any more, and no notification of any kind is allowed.
4. The `channelIds.length > 0` guard stays as it is in #241. Changing it is a separate owner decision.

## Amendment r9 (2026-12-19, launcher share mode; plan r23)

1. **Share mode approved as proposed:** `--family` and `--member` both left out, one alone refused, and the only mode `--production` allows. `--channel` runs the canonical family query through the GET-only proxy, using #241's fixture copy.
2. **That query's output:** HTTP status, whether the test message came back, and how many of its Groove blocks did. The result holds real messages, so never print, log or save anything else from it, error bodies included.
3. **Existing messages unchanged** is proved on R0 and by #241's comparison. Production checks only the fixture's own legacy blocks.
4. **The canonical query is also limited to the test message's id:** `_and` of the fixture's unchanged filter and the id. Fields, sort and identity stay the same. A test proves that the channel condition still decides the result (a wrong channel returns nothing). This shows grants and fields, not behaviour across the whole live feed, and the evidence should say so.
5. The launcher change needs tests for each refusal and a fresh review with the runbook. #241's head doesn't change.

## Amendment r10 (2026-12-19, link rows after the Staff save; plan r24)

Accepted as proposed, and confirmed on live data: the owner's A7 save left `messages_channel` 11232 with `messages_id` null and created 11233 with the same channel. Both foreign keys are `SET NULL` on delete. The runbook follows plan r24, I1 write 4, write 5 and the cleanup rule. The owner's write list names the replaced link row and the `message_update_nonce` rows, which stay.

## Open questions

None known. If something you find conflicts with the plan or this handoff and it affects behaviour, permissions, the shared query fixture or file ownership, **don't choose on your own**. Stop that part, tell the drumlet lead, and wait until the plan and both handoffs are amended. Record your destination branch and base in your local dispatch.
