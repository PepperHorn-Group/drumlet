# 0017-b0 — Host audio spike (Codex → lead)

**Done. Amend Contract 3.** Three Drumlet islands and a real ScoreEmbed shared one lazily created AudioContext and one playback slot. Stock 0.1.0 created two contexts and let both engines play together. The adapter prevented overlap and late starts in both directions.

| Return | Details |
| --- | --- |
| Date and implementer | 2026-12-18 · Codex gpt-6.3-astra, xhigh |
| Task | [Ledger 0017-b0](../wip/LEDGER.md) · [Spec AC6](../specs/0017-drumlet-block.md) · [Plan r5, B0 and Contract 3](../plans/0017-drumlet-block.md) · [Dispatch and ack](2026-12-18-0017-b0-host-audio-spike--lead-to-codex.md) |
| Report | `orch/0017-b0-spike-report` from `origin/main` at `11d340e83572c255c78aa4a0b04b27351e8734df` in the T3 checkout. Only the ack (`490103f`) and this return. No PR. |
| Local code | Drumlet `d2d6c95` → ack `a72d0f6` → `3999fab578113bf861c5871fabf53f1f9e5b1823`. BeCreative `origin/master` at `97a8e2103ecfcd7e5b433b3ab8d214ec687f6bd2` → stock fixture `12003d8c` → adapter fixture `e99f10f3`. Both used local `spike/0017-b0`. |
| Goal and scope | Measure SSR, CSS, audio ownership, preemption and public sample delivery on a local fixture against stock. Only the throwaway implementations and the two handoffs were in scope. No production data, release, default-branch edits or code pushes. |
| Known context | GBrain `projects/drumlet` (shared context and scoped CSS) and `projects/becreative` (host project). Repo plan and installed PepperScore 0.4.1 README and declarations governed this test. |

## Decisions made and T1 recommendation

Keep the prop optional. Pass an adapter with **synchronous lazy acquisition**, access to the host master and the host's bounded resume function. A required concrete `context` complicates SSR and first-click creation, and cannot convey the compressor or resume result.

```ts
type Owner = { stop(): void }
interface AudioHost {
  getAudio(): { context: AudioContext; master: AudioNode } | null
  resume(context: AudioContext): Promise<boolean>
  claim(owner: Owner): void
  release(owner: Owner): void
}

// In BeCreative's React island, using pepperscore/audio
const audioHost: AudioHost = {
  getAudio: getSharedAudio,
  resume: resumeAudio,
  claim: claimPlayback,
  release: releasePlayback,
}
```

- **`src/player/usePlayerPlayback.ts`** — Create one stable owner per mounted audible player. Claim synchronously before the first await, including before instrument loads. The owner's `stop()` must cancel the transport and invalidate the play request immediately. Release the same object on stop, end, error or unmount. Keep the request checks after resume, preparation and transport start. Clear prepared work on unmount. Never let an old completion release a newer claim. Keep the local slot for standalone players.
- **`src/audio/useAudioEngine.ts`** — On the first play get the graph and connect a private gain to `master`. Call the host's `resume` directly in each Play gesture. The transport calls `ensureRunning` again after loading, so reuse the first success and check the state. On null, false or rejection, release and report an error without creating a fallback context. Mute and stop only this player's voices. Disconnect its nodes on teardown and discard late results by graph identity. Keep the adapter stable for the graph lifetime, or tear down and remount when changing hosts.
- **`src/audio/sharedAudioContext.ts`** — The spike added only the host type here. Host graphs bypass acquisition, active IDs, transition waits and holder release entirely. Keep all existing standalone ownership logic. Never suspend or close a borrowed context. Thread `audioHost?: AudioHost` through `DrumletPlayerProps` and export the type.
- **B1** — Construct the adapter inside the React island so Astro only serializes data. Use the same PepperScore installation as ScoreEmbed. Keep the jsDelivr default and existing CSP. Retest the published 0.2.0 URLs before B1 ships.

## Proof of done

### 1 and 6 — SSR and the stock control

Both runs served the same on-demand `/dev/b0-spike` on localhost:5370, with BeCreative's middleware, global and custom styles, Poppins, a real snippet playing nine bars of ABC at 90 BPM, and three `client:visible` players (600 px margin, `rock-basic-8ths`, minimal, paged). Only the player package and adapter wiring changed. No client-only rendering or SSR bundler workaround. The adapter tarball retained 0.1.0 so both runs used the same published samples. Its SHA-256 was `df0cd976fea6c05f1457cddfe3cab63ebf5c9b41fad243285b913db9c9f1add4`.

| Check | Published 0.1.0, no host | Packed spike with host |
| --- | --- | --- |
| Astro check | 964 files, 0 errors, 0 warnings, 37 hints | Same |
| Build tail | `[build] Server built in 7.15s` · `[build] Complete!` | `[build] Server built in 13.81s` · `[build] Complete!` |
| SSR response before hydration | HTTP 200, 3 loading roots, 1 score frame | Same |
| BeCreative tests | 3,918 Vitest passed. Node 131 passed, 1 Docker check skipped | Same |

The first build blocked unrelated catalogue fetches and entered Directus retries. I stopped it and ran both builds with a Node preload returning empty data for those GETs (28 per build), refusing other external server fetches. Browser assets came from the real CDN. Both builds warned about missing `src/icons`, large chunks, prerender headers and Vite externalizing Verovio's `node:module` import.

**SSR caveat.** Imports succeeded with throwing getters for browser globals. Node's `registerHooks` resolution probe saw `smplr` on player import and `pepperscore/audio` in the adapter. It saw no Verovio import or context construction. The spike therefore passes SSR but leaves the spec's ban on module-load audio imports open. To meet it, defer the static `smplr` import in T1 and load the adapter client-side in B1 before enabling Play. Keep the actual resume call in the click handler.

### 2 — CSS in both directions

Chromium 158.0.8127.18, 1240 × 1400 CSS px, 960 px column. I waited for the score notes, fonts and layout to settle, then toggled the separate player stylesheet and compared 23 computed properties on seven site/score elements. I restored it and toggled the host and score stylesheets for six Drumlet elements. Both packages gave identical results.

| Probe | Computed with and without the other side's CSS |
| --- | --- |
| Site button and heading | Button 108 × 48 px, Noto Sans 16 px, white text. Heading Poppins 18 px. |
| Score play and frame | Play 36 × 36 px, grid, background `rgb(52, 86, 66)`. Frame 940 px wide, white, 14 px radius. |
| Drumlet play and pad | Play 44 × 44 px, flex, 12 px radius, `rgb(34, 197, 94)`. Pad 40 × 40 px, JetBrains Mono 12 px. |

Player → host changed **0/161** values. Host → player changed **2/138**. The play SVG's box sizing changed from content-box to border-box and its top border colour from `rgb(26, 26, 46)` to `rgb(222, 217, 225)`. It stayed 16 × 16 px with a 0 px border. Sampling before engraving finished gave a frame-height difference that disappeared on settled runs. Both full-page ready screenshots had SHA-256 `78b7f31b7d43ec896c6c7a9fdcfe6f8b98f2105bd7db22c53003203996dd228a`.

### 3 — Construction, resume and release

A pre-navigation wrapper counted `new AudioContext`, native lifecycle calls and connections. Both pages had 0 contexts and 0 scheduled sources after hydration. D1 means the first Drumlet and S means the score.

| Normal run | Stock | Adapter |
| --- | --- | --- |
| Contexts at D1 → S → D2 → D3 | 1 → 2 → 2 → 2 | 1 → 1 → 1 → 1 |
| First click / construction, ms from navigation | 6620 / 6661 | 9400 / 9489 |
| Output | Drumlet gains direct to destination, score via its own compressor | Four gains into one compressor on context 0 |
| Native suspend / close calls | 6 / 1, Drumlet closed after final removal | 0 / 0, host still running |

With the adapter the five Drumlet claims used owner identities `1, 2, 3, 1, 1`, with five matching releases, three graph acquisitions and five gesture-time resume calls. PepperScore can return true without a native resume on a running context. A separate test deliberately suspended the context from the host, then Play invoked one native resume under activation and sound returned.

```text
[B0] claim 1
[B0] getAudio true
[B0] resume true running
[B0] 1 play
[B0] release 1
[B0] 1 stop
```

Injected null acquisition and false resume separately. Each released owner 1, reset the button to Play and produced zero kit requests and zero starts. The callbacks reported `Host audio unavailable` and `Host resume failed` respectively. S then played with one context in each case.

### 4 — Who kept playing

I recorded button labels, callbacks, and Web Audio source starts by context and call site (Fluid player versus smplr). Numbers below are **Drumlet / score** starts. For warm switches I counted from the actual click to the next click. Stock needed an explicit stop of the overlapping player before testing the reverse. For delayed switches I held the real requests with Playwright routing, let the second player claim, then continued the requests. I counted from release to the settled snapshot at least 1.8 seconds later. Delays are measured from the first held request.

| Sequence | Stock | Adapter |
| --- | --- | --- |
| Warm D1 → S | 5 / 2, both show Stop | 0 / 2, only S active |
| Warm S → D1 | 6 / 1, both show Stop | 6 / 0, only D1 active |
| D1 loading → S, hold all four Ogg files | 1,473 ms, 9 / 3. D1 started late | 1,537 ms, 0 / 3. D1 released before loading finished |
| S playing → D1, hold all four Ogg files | 408 ms, 9 / 3. S kept playing | 418 ms, 9 / 0. S returned to Play while D1 was loading |
| S loading → D1, hold piano soundfont JSON | 1,364 ms, 9 / 4. S started late | 1,518 ms, 9 / 0. S remained stopped |
| D1 loading → remove D1 → S, hold four Ogg files | 1,511 ms, 0 / 3. D2 then made a third context and overlapped S | 1,495 ms, 0 / 3. No late D1 play. D2 reused context 0 and stopped S |

On D2 → D3 → D1 the outgoing Drumlet returned to Play each time in both versions. The adapter had one active player throughout completed switches. The stock control reproduced the cross-engine failure in every switch case.

**Signal check.** I tapped the two gain outputs before the shared compressor with AnalyserNodes. After 280 ms settling time, 32 samples of 2,048 frames at 25 ms intervals gave peak amplitudes (D1, S) of (0, 0.02172) after switching to S and (0.45400, 0) after switching back. Stop and removing a playing D1 each yielded (0, 0). S then played again at (0, 0.02172). This measures browser audio, with physical output and mobile autoplay still untested.

### 5 — Public kit and CSP

In each normal run the first play fetched `kit.json` four times and four Ogg samples (Crash, HHClosed1, SnareOn1, Kick) once each. The second player repeated three sample requests. All 11 responses were 200. Across the five paired scenarios per version there were **20 manifest and 26 sample responses**, all 200, from `https://cdn.jsdelivr.net/npm/@pepperhorn/drumlet-player@0.1.0/dist/kits/acoustic1/`. These counts include browser cache hits where present.

The real report-only header included `https://cdn.jsdelivr.net` in `connect-src`. The enforced header contained only `frame-ancestors`, `object-src` and `base-uri`. Zero securitypolicyviolation events, console CSP reports, uncaught page errors or failed requests in either run. The unrelated console warning was `Error with Permissions-Policy header: Unrecognized feature: 'bluetooth'.`

Follow-up for ledger S5 — [customKits.ts](../../src/audio/customKits.ts) caches the manifest only after fetch. Concurrent misses can replace the buffer map. Deduplicate in-flight manifest loads per directory separately from the host change.

## Verify with

Node 26.12.0, pnpm 10.32.1, playwright-core 1.64.1, cached chromium_headless_shell-1254. Use separate local worktrees as in the dispatch. Local evidence is temporary at `/tmp/drumlet-0017-b0.fsMTpguc/evidence/`. It includes both rendered screenshots per version, scenario JSON, the two fixture components, Astro page, offline preload, logs and runner. The measurements above stand alone after temporary files expire.

```bash
# Drumlet local spike
npm ci --no-audit
npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run check:embed
(cd packages/drumlet-player && npm pack --pack-destination ../../..)

# BeCreative scratch, with the evidence directory as a sibling
pnpm install --frozen-lockfile
cp ../evidence/b0-spike.astro src/pages/dev/
# Stock
pnpm add --save-exact @pepperhorn/drumlet-player@0.1.0
cp ../evidence/baseline.tsx src/components/B0.tsx
# For the second run, stop the preview and replace the two stock steps with
# pnpm add ../pepperhorn-drumlet-player-0.1.0.tgz
# cp ../evidence/adapter.tsx src/components/B0.tsx
pnpm install --frozen-lockfile
VITEST_MAX_WORKERS=4 NODE_OPTIONS="--require=$(realpath ../evidence/offline.cjs)" pnpm test
export NODE_OPTIONS="--require=$(realpath ../evidence/fixture.cjs) --max-old-space-size=8192"
pnpm exec astro check && pnpm build
NODE_OPTIONS="--require=$(realpath ../evidence/offline.cjs)" pnpm preview --host 0.0.0.0 --port 5370

# From a copy of the evidence folder with playwright-core installed,
# use the matching line against each preview, then run the assertions.
node measure.mjs baseline normal kitD kitS piano unmount
node measure.mjs adapter normal kitD kitS piano unmount nullhost noresume
node meters.mjs
node check.cjs baseline-*.json adapter-*.json
# Back in BeCreative after each run
pnpm exec astro preview stop
```

## Return and cleanup

- **Acceptance** — All six measurements, the Contract 3 recommendation and T1 changes are above. The local spike is complete. Production integration and mobile listening remain B1 checks.
- **Verification** — Drumlet passed typecheck, lint, app build, 284 tests, library build, SSR verification and the packed embed checks. The standalone control still shared one context across eight players and suspended at idle. Both BeCreative versions passed the checks above. After reviewing the diff and removing repeated prose, I reran Drumlet verification, the adapter install, Astro check and build (8.97 s), all seven adapter browser cases and the meter test. All passed.
- **Cleanup** — Stopped the preview and verified port 5370 was free. Removed both temporary worktrees and deleted BeCreative's local spike branch. Drumlet's spike remains local at `3999fab`. The T3 checkout holds the docs-only report branch.
- **For the lead** — Relay the typed adapter and SSR caveat to T1 and the BeCreative lead. For GBrain, the important detail is that both players must claim before awaiting samples, with identity-based release. A shared context alone would still let them overlap.
- **Open questions** — None for B0. The lead records receipt in the ledger.
