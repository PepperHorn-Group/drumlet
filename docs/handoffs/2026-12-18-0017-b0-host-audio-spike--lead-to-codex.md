# Handoff: 0017-b0 — Spike: host audio, SSR, CSS, CSP (lead → codex)

- **Date:** 2026-12-18
- **Type:** dispatch
- **Ledger:** 0017 · **Spec:** docs/specs/0017-drumlet-block.md · **Plan:** docs/plans/0017-drumlet-block.md (task B0, "Verification risks" first bullet)
- **Branch:** drumlet `spike/0017-b0` (local only, never pushed or merged) · becreative `spike/0017-b0` (local only, in a separate becreative worktree that you create)
- **Worktree:** created by T3 (drumlet). For becreative: `git -C /home/shaun/becreative worktree add <your scratch dir>/becreative-b0 -b spike/0017-b0 origin/master`
- **PR:** none. This is a spike. Push the return handoff only, on branch `orch/0017-b0-spike-report` (docs only).
- **Base commit:** see `git log -1` at dispatch (main after plan r5)
- **Port:** 5370 (becreative preview)
- **Status:** open

## Goal

Find out, with measurements, whether `<DrumletPlayer>` can share PepperScore's AudioContext and "who is playing" slot on a becreative page through the `audioHost` adapter in plan Contract 3, and whether the player builds and styles cleanly inside becreative. Confirm Contract 3 or propose a change to it. Nothing you build here ships: T1 builds the real thing from your findings.

## Context you need

- Plan Contract 3 (player API, `audioHost`) and the six B0 measurements under "Verification risks".
- Drumlet audio: `src/audio/sharedAudioContext.ts` (page-global context with holders, which closes when the last holder releases), `src/audio/useAudioEngine.ts` (acquire, resume, stop, teardown), `src/player/claimPlayback.ts` and `src/player/usePlayerPlayback.ts` (module-local playback owner).
- PepperScore 0.4.1 in becreative: `node_modules/pepperscore/README.md` §"Shared audio engine (`pepperscore/audio`)" and `node_modules/pepperscore/dist/lib/audio-engine.d.ts`. The API is `getSharedAudio()` (`{context, master}` or null), `resumeAudio(ctx)` (from a user gesture), `claimPlayback(owner)` / `releasePlayback(owner)`, with owner identity by object.
- becreative: `src/components/score/ScoreEmbed.tsx` (a real PepperScore island), `src/lib/security-headers.ts` (CSP, report-only `connect-src`), verify `pnpm test && pnpm exec astro check && pnpm build`.

## Scope

- **In:**
  - On drumlet `spike/0017-b0`, a minimal `audioHost` path:
    - lazy context acquisition on first play
    - scheduling into the host context
    - `claim` on play, `release` on stop and unmount
    - stop when the host calls `owner.stop()`
    - never `close`/`suspend` a host context
    - one stable owner object per player instance

    Build and pack it (`npm run build:lib`, `npm pack` in `packages/drumlet-player`).
  - On becreative `spike/0017-b0`, a throwaway page, e.g. `src/pages/dev/b0-spike.astro`, that sets things up for both runs:
    - **adapter run:** 3 Drumlet players from your tarball, wired to `pepperscore/audio`, plus one real `ScoreEmbed` snippet
    - **baseline run:** the same page with stock `@pepperhorn/drumlet-player@0.1.0` and no adapter
  - Measure, in Chromium (`playwright-core` with the cached browser, as drumlet's `scripts/player-embed.check.mjs` does):
    1. SSR `pnpm build` and `astro check` pass
    2. CSS isolation in both directions (player styles don't change PepperScore or site elements, and the reverse), with computed-style samples
    3. AudioContext constructions, using a wrapped `window.AudioContext`: the adapter target is 1, created lazily on first play
    4. preemption Drumlet→PepperScore and PepperScore→Drumlet, after load and while samples are deliberately delayed (route-intercept the kit fetches with a delay)
    5. jsDelivr kit manifest and sample fetches succeed with no CSP report
    6. the baseline numbers for the same checks
- **Out:** anything merged or pushed besides the report branch, production data, and edits to `main` in either repo.
- **Files you own:** everything on the two local spike branches, plus `docs/handoffs/2026-12-18-0017-b0-host-audio-spike--codex-to-lead.md` on `orch/0017-b0-spike-report`, plus this handoff's Receiver ack.
- **Do not touch:** drumlet `main`, becreative `master`, and any remote branch except `orch/0017-b0-spike-report`.

## Acceptance criteria
- [ ] Each of the six measurements is recorded with evidence: counts, console output, the build tail, and screenshots or computed-style values.
- [ ] A clear recommendation: confirm Contract 3, or a specific amendment (prop shape, owner lifetime, lazy acquisition, resume behaviour, unmount during load), with the reason.
- [ ] A note of the changes `useAudioEngine.ts`, `sharedAudioContext.ts` and `usePlayerPlayback.ts` needed, so T1 can do them properly.
- [ ] Both scratch worktrees removed at the end, and the becreative spike branch deleted locally.

## Verify with
```bash
# becreative worktree, spike branch
pnpm install && pnpm exec astro check && pnpm build && pnpm preview --host 0.0.0.0 --port 5370
# then your Chromium measurement script against http://localhost:5370/dev/b0-spike
```

## Known gotchas / decisions already made
- GBrain `projects/drumlet`: one shared AudioContext per page (task 8b), scoped unlayered player CSS (PR #44), and Vitest's timeout raised to 15 s on this loaded host.
- Over plain HTTP on the tailnet hostname, Chromium has an insecure context and `crypto.randomUUID` is missing (0018 return handoff). Measure on localhost.
- becreative master auto-deploys to production. Never push to it.

## Open questions
None.

---
## Receiver ack

2026-12-18 · Codex (gpt-6.3-astra, xhigh). I’ll compare the packed host adapter and stock 0.1.0 in the same local BeCreative SSR fixture with three players and a real ScoreEmbed. I’ll measure CSS, CSP and kit requests, context creation and both playback directions under normal and delayed loads. I’ll recommend a Contract 3 shape and record T1 changes. Both code branches stay local. I’ll remove both scratch worktrees and BeCreative’s spike branch, then push only this acknowledgement and the report on `orch/0017-b0-spike-report`. No PR or production access. No open questions.

---
## Return
