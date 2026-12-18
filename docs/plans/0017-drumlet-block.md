# Plan 0017 — Drumlet block: groove patterns from crf-admin, played in becreative (r2)

- **Spec:** ../specs/0017-drumlet-block.md (approved 2026-12-18; amended after plan review r1: host-audio adapter, AC6 sharpened, crf-staff preserve path, AC9)
- **Base:** main @ 566fb19 (r1) → r2 committed on main
- **Verification (whole item):** each repo's verify command (below), then I1 as a **pre-merge** gate on the B1 candidate against crf-admin dev.
- **r1 → r2:** all 9 findings of plan review r1 were accepted (dispositions in the ledger log).

| Repo | Verify | Default branch | Lead |
|---|---|---|---|
| drumlet | `npm run typecheck && npm run lint && npm run build && npm test`, plus `npm run build:lib && npm run verify:lib && npm run check:embed` for package changes | main | this lead |
| crf-admin | the script's or extension's own `npm test`, plus `git diff --check` | main | crf-admin lead |
| becreative | `pnpm test && pnpm exec astro check && pnpm build` | master (**auto-deploys to production on merge**) | becreative lead |
| crf-staff | `pnpm exec astro check && VITEST_MAX_WORKERS=2 pnpm test && pnpm build` | dev | crf-staff lead |

## Approach

This follows the PepperScore path. A crf-admin block row links to a library row. becreative maps the block's fields to props and renders a `client:visible` React island around an npm player.

1. A **spike (B0)** measures the two-audio-engine problem before anything is frozen.
2. **drumlet (T1)** ships `@pepperhorn/drumlet-player@0.2.0` with three additions:
   - a strict v4 payload input
   - a Node-safe `./codec` subpath with a strict validator, kept separate from the lenient legacy app decoder
   - an optional `audioHost` adapter, so a host page shares one AudioContext and one playback slot
3. **crf-admin (C1, C2)** adds the schema and grants with a full effective-permission matrix and a recovery runbook, then an insert-only seed and a deployed share-code hook.
4. **becreative (B1)** adds the block behind a default-off query gate, so existing messages can't disappear if the new fields are refused.
5. **crf-staff (S1)** preserves blocks it can't edit.
6. The integrated check **I1** runs before B1 merges.

Each repo's lead runs its own tasks in its own repo, ledger and review loop. This lead writes their handoff docs from this plan, and they are committed in the receiving repo.

## Contracts

1. **Canonical pattern JSON (`V4Payload`)**. This is the decoded drumlet v4 payload, with a strict grammar enforced by `validateV4`:
   - **Top-level fields:**

     | Field | Rule |
     |---|---|
     | `v` | `4` |
     | `b` | integer 30–300 |
     | `sw` | 0–100 |
     | `st` | `"8th"` or `"16th"` |
     | `hu` | 0–100 |
     | `sp` | integer 1–64, steps per page |
     | `nv` | e.g. `"1/4"` |
     | `bb` | integer 1–16, beats per bar |
     | `sv` | e.g. `"1/16"` |
     | `pm` | object or null |

   - **Tracks:** `t` holds 1–32 tracks. Each track has a name `n` (string, 1–40 chars) and **playable voice metadata**, one of:
     - `st: "k"`, `ki`, `ks`: kit sample keys present in the kit manifest
     - `st: "dm"`, `i`, `g`: drum-machine instrument and group
   - **Pages:** `pg` holds 1–256 pages. Each page has:
     - `s`: one string per track, each exactly `sp` characters long. Each character is a velocity digit, or a parenthesised multi-hit group, as the encoder writes it.
     - optional `k`: one entry per track, either `0` or a string of exactly `sp` characters from `RLB-`. Sticking may mark rests (ledger S40).
     - optional `n` (page name) and `h` (section heading), if the encoder emits them. T1 lists the full canonical key set in the package README.
   - **Canonical bytes:** `encodeV4` writes keys in a fixed order. Encoding a payload whose keys were reordered gives the same code.
   - Payloads without voice metadata (e.g. the 0154 contracts example) fail `validateV4` with a `voice` error. crf-transcribe must add the voice keys listed in the 0018 return handoff.
2. **Codec API** (`@pepperhorn/drumlet-player/codec`, 0.2.0):
   - **Packaging:** ESM, with no React, DOM, audio or verovio imports. It runs on Node 20 or later.
   - `validateV4(x: unknown): { ok: true; payload: V4Payload } | { ok: false; errors: { path: string; message: string }[] }`. This is the strict validator.
   - `decodeShare(codeOrUrl: string): V4Payload | null`
     - Accepts a bare code, `#s=…`, or a full drumlet.app URL.
     - Upgrades v1–v3 codes to v4 and fills in default voices.
     - Returns null unless the result passes `validateV4`.
   - `encodeV4(p: V4Payload): string`. Canonical; output is byte-identical to the app encoder for every stock rhythm.
   - `stickingLine(p: V4Payload): string | null`. Returns the first track that has any `k`, with its symbols joined across pages and separated by spaces, or null.
   - `stockRhythmsAsV4(): Array<{ id, name, genre, level, timeSignature, bpm, description, tip, payload }>`. Returns 98 entries, and every one passes `validateV4`.
   - The app's lenient decoder (`decodePayload`) keeps its current behaviour, with its own tests.
3. **Player API (0.2.0)**:
   - `groove` accepts a `V4Payload`, which plays the same as `{ share: encodeV4(payload) }`.
   - New optional prop `audioHost?: { context: AudioContext; claim(owner: { stop(): void }): void; release(owner: { stop(): void }): void }`.
     - With `audioHost`, the player schedules into `context`, calls `claim` on play and `release` on stop or unmount, and stops when the host calls `owner.stop()`.
     - With `audioHost`, the player never creates, suspends or closes a context.
   - Without `audioHost`, behaviour is unchanged.
4. **Directus shape that becreative reads** (BeCreative App policy, explicit fields):
   - `messages_blocks.item:block_drumlet.{id,title,caption,chrome,view,display,bpm,show_sticking,pattern}`
   - `block_drumlet.pattern.{id,label,drumlet,sticking,bpm,time_sig,status}`
   - The parent `pattern` field must be in the `block_drumlet` read grant.
   - `groove_pattern` reads are filtered to `status = published`.
5. **Effective grant matrix (C1)**. Every cell is verified by readback with the real identity:

   | Identity | `groove_pattern` | `block_drumlet` | `messages_blocks` (m2a `item` → `block_drumlet`) |
   |---|---|---|---|
   | BeCreative App | read Contract 4 fields, published only (direct and nested) | read Contract 4 fields | read, existing fields unchanged |
   | Staff Portal (scoped) and the Staff Studio role | read all fields and statuses, create, update; **no delete** | read, create, update, delete | read, create, update, delete as for existing block collections |
   | any other non-admin | none | none | unchanged |

   `messages_blocks.item` keeps all its existing allowed collections. `block_drumlet` is appended to them.

## Verification risks

- **B0 spike, before the T1 API is frozen and before any C1 apply.** Throwaway becreative branch, never merged. Using `@pepperhorn/drumlet-player@0.1.0` beside `pepperscore@0.4.1` on one page with 3 Drumlet players and 1 PepperScore snippet, it measures:
  1. whether the SSR `pnpm build` and `astro check` pass
  2. CSS isolation in both directions
  3. the number of AudioContext constructions (wrap `window.AudioContext`)
  4. whether starting each player stops the other, Drumlet → PepperScore, PepperScore → Drumlet, and while samples are still loading
  5. kit manifest and sample fetches from jsDelivr under the current CSP (report-only `connect-src`)

  Expected today: 2 contexts and no preemption between the two engines. That confirms the `audioHost` adapter. If B0 finds a different blocker (SSR or CSS), T1 is replanned before dispatch.
- **Boundary T1 → C2.** C2 imports the published codec and starts only after `player-v0.2.0` is on npm. C2 owns the integrated check: 98 payloads round-trip `encodeV4` → `decodeShare`, the musical content (tracks, steps, sticking, bpm) matches the stock catalogue, and the packed import works on Node 20.
- **Boundary C1 → B1 (production safety).**
  - B1 reads drumlet fields only behind a server-side gate, `DRUMLET_BLOCKS_ENABLED`, which defaults to off.
  - With the gate on, the drumlet fields are queried in a bounded fallback: if Directus refuses them, the message query retries without them, as `src/lib/wwwo-message-query.ts` does for WWWO.
  - On the retry, existing messages and blocks are returned unchanged and Drumlet blocks render "Groove unavailable".
  - B1 tests this with a fake client that refuses the new fields on a mixed-block message.
  - I1 proves it against dev Directus with the BeCreative App identity **before B1 merges**.
- **Boundary C1/C2 → S1.** Studio authoring stays off for staff (no announcement or training) until S1 is deployed and AC9 passes in that environment.
- **Recovery (C1).** The runbook, modelled on `docs/runbooks/0165-apple-music.md`, covers:
  - **Before apply:** a drift check against the plan.
  - **Partial apply:** a re-plan shows only the remaining steps, and apply resumes with a new snapshot.
  - **Rollback while unpopulated:** with no `block_drumlet` rows, remove the m2a target and grants and drop the collections.
  - **Rollback while populated:** never drop. Turn off the becreative gate, keep the schema, and revoke only the BeCreative read grant.

## Tasks

### B0 — spike: audio, SSR, CSS, CSP (becreative, throwaway)
- **Depends on:** —
- **Kind:** arch
- **Risk:** high (decides the T1 API)
- **Owns:** a throwaway becreative branch `spike/0017-b0`, which is never merged, and its return handoff
- **Acceptance:** each of the five measurements in Verification risks is recorded with evidence (counts, console logs, screenshots, build output), plus a recommendation that confirms or changes Contract 3.
- **Verify:** becreative verify on the spike branch, plus the Chromium measurements
- **Route:** run by this lead as a drumlet-side task with read and install access to a becreative worktree. The becreative lead is told about the branch.

### T1 — drumlet-player 0.2.0: strict codec, payload input, `audioHost` (drumlet)
- **Depends on:** B0 result (Contract 3 confirmed or amended)
- **Kind:** impl
- **Risk:** high (public package API, two consuming repos)
- **Owns:**
  - `src/codec/**` (new)
  - `src/state/shareCodec.ts` + tests: exporting helpers, and canonical key order if needed. Legacy decode behaviour is unchanged and covered by its own tests.
  - `src/state/stockRhythms.ts`, only if exporting the catalogue needs it
  - `src/player/**`: `resolveGroove`, `DrumletPlayer`, `usePlayerPlayback`, `claimPlayback`, `index`, plus their tests
  - `src/audio/sharedAudioContext.ts` + tests: host-context path, never closing a host context
  - `packages/drumlet-player/**`: version `0.2.0`, `exports["./codec"]`, README with the canonical key set and the `audioHost` docs
  - `scripts/verify-lib*`, `scripts/pack-smoke.mjs`, `scripts/player-embed.check.mjs`: codec and `audioHost` checks
  - `CHANGELOG.md`
- **Acceptance:** spec AC4, plus:
  - On Node 20, with no `window` or `document`, `import('@pepperhorn/drumlet-player/codec')` from the **packed tarball** works, and calls to `decodeShare`, `encodeV4`, `validateV4`, `stockRhythmsAsV4` and `stickingLine` give the expected results.
  - `validateV4` rejects: malformed steps, the wrong step length, bad `k` symbols or length, empty `pg`, empty `t`, a track without voice metadata, and out-of-range numbers. Each rejection has a path-specific error.
  - `decodeShare` handles a bare code, `#s=`, a full URL, and v1, v2 and v3 codes (upgraded, with voices that pass validation). Garbage returns null.
  - The playable 0154-style fixture (the 0018 fixture with voice keys) validates and plays.
  - Encoding a payload whose keys were reordered gives the same code.
  - The 98 stock share codes stay byte-identical (the existing digest test).
  - `<DrumletPlayer groove={payload}>` and `{share: encodeV4(payload)}` produce the same resolved state (unit test).
  - `audioHost` tests with a fake host:
    - one context
    - `claim` on play, `release` on stop and unmount
    - the host's `owner.stop()` stops playback
    - no `close` or `suspend` calls on the host context
  - Packed-tarball embed check: 3 players sharing one host context, and switching between them stops the previous one.
- **Verify:** drumlet verify, then `npm run build:lib && npm run verify:lib && npm run check:embed`
- **Release:** after merge, the lead tags `player-v0.2.0` (owner OK) and checks `npm view @pepperhorn/drumlet-player@0.2.0`.

### C1 — schema, grants, runbook (crf-admin)
- **Depends on:** B0 (no schema change until the player approach is confirmed). It can run alongside T1.
- **Kind:** impl
- **Risk:** high (schema, grants, live Directus)
- **Owns (crf-admin):**
  - `scripts/drumlet-blocks/schema.mjs`, `scripts/drumlet-blocks/grants.mjs`, `scripts/drumlet-blocks/test/schema*.test.mjs`, `scripts/drumlet-blocks/test/grants*.test.mjs`
  - `scripts/drumlet-blocks/package.json` and its lockfile (C2 adds dependencies later in its own PR)
  - `scripts/drumlet-blocks/README.md`
  - `docs/runbooks/0017-drumlet-blocks.md`
- **Acceptance:** spec AC1, plus:
  - The dry run sends only GETs and SELECTs. `--apply` writes a `0600` snapshot first.
  - It creates:
    - `groove_pattern` with the spec fields: `status` defaults to draft, `drumlet` is required, `slug` and `stock_id` are unique
    - the `groove.patterns` o2m alias
    - `block_drumlet` with the spec fields
  - It appends `block_drumlet` to the `messages_blocks.item` allowed collections and keeps the existing ones.
  - It applies Contract 5 exactly.
  - **Readback** runs with the real BeCreative App identity and the Staff identity (not only by checking the permission rows):
    - published, draft and archived patterns, read directly and nested through `block_drumlet` and `messages_blocks`
    - an exact copy of B1's M2A message query, run on a mixed-block fixture message
    - a check that no non-admin identity can delete patterns
  - A second plan run is empty.
  - The runbook has the Recovery steps above.
- **Verify:** `cd scripts/drumlet-blocks && npm ci && npm test`, then a dry run against dev. Apply to dev, then prod, each with the owner's OK.

### C2 — insert-only seed + share-code hook, deployed (crf-admin)
- **Depends on:** T1 published, C1 applied to the target
- **Kind:** impl
- **Risk:** low
- **Owns (crf-admin):**
  - `scripts/drumlet-blocks/seed.mjs`, `scripts/drumlet-blocks/test/seed*.test.mjs`, `scripts/drumlet-blocks/stock-groove-map.csv`
  - the dependency additions to `scripts/drumlet-blocks/package.json` and its lockfile
  - `extensions/drumlet-pattern/**` (new hook extension)
  - `docs/runbooks/0017-drumlet-blocks.md`: hook deploy section only
- **Seed policy: insert-only.**
  - The seed creates a stock row only when no row has that `stock_id`. It never updates or un-archives an existing row, so staff edits and archive choices stand.
  - New rows are `published`, with `bpm`, `time_sig`, `level`, `description`, `tip` and `sticking` (via `stickingLine`) filled.
  - `groove` is linked from the CSV, which the owner reviews in this PR. Unmapped rows stay null.
- **Hook:**
  - It runs on `groove_pattern` create and update.
  - When `share_code` is set, it decodes the code into `drumlet` and clears `share_code`. This makes paste-only creation work even though `drumlet` is required.
  - On any write that changes `drumlet`, directly or through `share_code`, it recomputes `sticking`, `bpm` and `time_sig`.
  - A partial update that doesn't touch either field leaves the derived fields alone.
  - Invalid input throws `InvalidPayloadError` with the field path, and the row is unchanged.
- **Acceptance:** spec AC2, AC3, plus:
  - **Seed tests (fake Directus):**
    - the first run makes 98 creates
    - a second run makes 0 mutation calls
    - an interrupted run resumes and finishes without duplicates
    - an archived or edited stock row is left untouched
    - the seeded content (tracks, steps, sticking, bpm) matches `stockRhythmsAsV4`
  - **Hook tests:** each case in the hook rules above.
  - **Deploy:** the built `dist` is installed in dev with `scripts/deploy-extension.sh` (with the owner's OK), and a readback confirms the hook is loaded.
  - **AC3 in Studio on dev:** paste a share link into a new pattern, save, and see the decoded fields. Paste a bad code and see the field error. Record both.
- **Verify:** the seed and extension `npm test`, then the dev deploy, the dev seed `--apply` (owner OK) and a rerun showing 0 writes.

### B1 — `block_drumlet` in becreative (becreative)
- **Depends on:** T1 published, C1 merged. I1 (dev) is a **pre-merge** gate.
- **Kind:** ui
- **Risk:** high (production auto-deploys)
- **Owns (becreative):**
  - `package.json` and `pnpm-lock.yaml`: add `@pepperhorn/drumlet-player@0.2.0`
  - `src/lib/drumlet-blocks.ts` + test
  - `src/lib/drumlet-message-query.ts` + test: the gate and the bounded fallback
  - `src/components/drumlet/**`
  - `src/components/blocks/BlockDrumlet.astro`
  - `src/pages/family/member/[id].astro` and `src/pages/message/share/[sharedSecret].astro`: the `block_drumlet` cases and labels
  - `src/lib/directus.ts`: the drumlet field wiring through the gate only
  - `src/lib/security-headers.ts`, if CSP needs it
  - `src/lib/analytics.ts`: allowlist entries for the Groove events, plus its test
- **Analytics:**
  - `groove_play` fires on the first play per block per page view, like `ScoreEmbed`'s first-play report.
  - `groove_stop` fires when a play ends after at least 1 s.
  - Both carry `{ pattern_id, block_id }` and no personal data.
- **Acceptance:** spec AC5, AC6, AC7 and AC8, plus:
  - With the gate off, the message queries and rendering are byte-for-byte the same as `master` (snapshot test).
  - With the gate on, a fake client that refuses the drumlet fields returns every existing message and block unchanged, and Drumlet blocks show "Groove unavailable".
  - Numbers sent as strings are coerced.
  - The `audioHost` adapter is wired to `pepperscore/audio`.
- **Verify:**
  - becreative verify, then `pnpm build && pnpm preview` (the SSR build with 0.2.0), then the click-through. Using a fixture message with 3 Drumlet blocks and 1 Score block, check:
    - both routes (family member page and shared message)
    - a pattern bpm of 100 against a block override of 140, heard and shown in the transport
    - `show_sticking` on and off
    - one AudioContext (wrapped constructor) and preemption in both directions
    - jsDelivr kit fetches succeeding with no CSP report
  - Lighthouse, mobile preset: CLS on a one-block lesson page against the same page on `master`. Pass means CLS ≤ 0.1 and no more than 0.02 above the baseline.

### S1 — preserve non-editable blocks + label (crf-staff)
- **Depends on:** C1 merged
- **Kind:** impl
- **Risk:** high (data loss path)
- **Owns (crf-staff):**
  - `src/pages/messages/[id]/edit.astro`: hydration of unknown block collections as preserve-only drafts
  - `src/pages/api/messages/update.ts`: generalise `preserve` from `block_wwwo` to any stored block collection the editor can't author, with the existing "must be attached to this message" check
  - `src/lib/feedback-rules.ts`: `block_drumlet: 'Groove'`
  - the tests for all three
- **Acceptance:** spec AC9.
  - A message holding a `block_drumlet` (and, to cover the general case, a `block_score`) keeps both junction rows and items through a Staff edit of unrelated text.
  - A preserve entry for a block that isn't attached to the message returns 409.
  - The `block_wwwo` behaviour is unchanged.
- **Verify:** crf-staff verify, plus a dev click-through: attach in Studio, edit in Staff, confirm the junction rows and that the family page plays the block.
- **Note:** blocks Staff can't author today, such as `block_score`, may already be dropped by Staff edits. The crf-staff lead checks this first and reports it as a separate pre-existing bug if so.

### I1 — integrated check, pre-merge for B1 (this lead)
- **Depends on:** C2 deployed and seeded on dev, S1 on dev, B1 candidate (preview build) pointed at dev Directus with the gate on
- **Checks:**
  - AC5–AC7 and AC9 end to end with real identities: a teacher adds a `block_drumlet` in Studio to a dev lesson message, then edits the message in Staff.
  - The family page and the shared-message page play the block, and the sticking line shows.
  - The draft pattern is refused.
  - Existing messages render unchanged with the gate on and off.
  - Results go in this repo's ledger and GBrain.
- **Gate:** B1 merges only after I1 passes. The production gate is turned on afterwards, with the owner's OK and after C1, C2 and S1 are in production.

## Merge order
B0 → T1 → release 0.2.0 → C1 (can merge before or with T1, after B0) → C2 → S1 → I1 → B1 → production gate on

## Risks
- becreative master auto-deploys. B1 ships with `DRUMLET_BLOCKS_ENABLED` off. Until it is on, production queries don't change.
- The `audioHost` contract couples the player to the host's playback slot. If PepperScore changes `pepperscore/audio`, becreative's adapter (a few lines) absorbs it.
- The stock-to-groove mapping is a judgement call, so the owner reviews the CSV.
