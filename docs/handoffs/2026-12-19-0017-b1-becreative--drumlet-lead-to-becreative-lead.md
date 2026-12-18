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
- Plan r6: `/home/shaun/drumlet/docs/plans/0017-drumlet-block.md`:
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

## Open questions

None known. If the Directus shape from C1 differs from Contract 4, follow C1's merged fixture and tell the drumlet lead.
