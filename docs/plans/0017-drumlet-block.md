# Plan 0017 — Drumlet block: groove patterns from crf-admin, played in becreative (r3)

- **Spec:** ../specs/0017-drumlet-block.md (approved 2026-12-18; amended after plan review r1: host-audio adapter, AC6 sharpened, crf-staff preserve path, AC9)
- **Base:** main @ 566fb19 (r1) → r2 committed on main
- **Verification (whole item):** each repo's verify command (below), then I1 as a **pre-merge** gate on the B1 candidate (becreative preview build) against production crf-admin, using a staff-only test message.
- **r1 → r2:** all 9 findings of plan review r1 were accepted (dispositions in the ledger log).
- **r2 → r3:** all 7 findings of plan review r2 were accepted. **crf-admin has no dev Directus**: the only instance is production (`directus-crfadmin`). Every crf-admin step therefore targets production and follows the house pattern: dry run, snapshot, owner-approved apply, additive changes only. The integrated check uses a staff-only test message in production while becreative runs as a preview build with the gate on. Families see nothing until the production gate is turned on at the end.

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

1. **Canonical pattern JSON (`V4Payload`)**. This is the decoded drumlet v4 payload, **exactly as `encodeState` emits it** (`src/state/shareCodec.ts`). `validateV4` accepts everything the encoder can produce and rejects anything it can't. The grammar comes from the encoder, not the other way round:
   - **Top-level fields:**

     | Field | Rule |
     |---|---|
     | `v` | `4` |
     | `b` | the app's range, 20–300 (`SET_BPM` clamp). The block's own 30–240 override is validated separately in becreative. |
     | `sw`, `hu` | numbers |
     | `st` | `"8th"` or `"16th"` |
     | `sp` | positive integer |
     | `nv`, `sv` | strings |
     | `bb` | positive integer |
     | `pm` | object or null |

   - **Tracks:** `t` holds at least 1 track. Each track has:
     - `n`, a string
     - optional `vm`, `vo` and `rv`
     - voice fields as the encoder writes them: `st: "dm"` with `i`/`g`, `st: "sf"` with `sf`, or `st: "k"` with `ki`/`ks`. A track with no `st` uses the decoder's default voice and is accepted, because the encoder emits that form for some tracks.
   - **Pages:** `pg` holds at least 1 page. Each page has:
     - optional `n` (page name; the encoder always writes it)
     - optional `h`: an array of `[step, label]` tuples
     - `s`: one entry per track. An entry is either numeric `0` (a silent track on this page) or a string of **exactly `sp` step tokens**. A token is one velocity digit, or a parenthesised multi-hit group such as `(3,0,3)`, which counts as one step.
     - optional `k`, as in 0018: `0` or exactly `sp` symbols from `RLB-`. Sticking may mark rests (ledger S40).
   - **Canonical bytes:** `encodeV4` writes keys in the encoder's own order, so encoding a payload whose keys were reordered gives the same code.
   - **Deliberate import restriction:** a payload is playable only if every non-silent track resolves to a voice the player can load. `validateV4` checks this against the player's voice tables, with a `voice` error otherwise.
   - **Required to pass `validateV4`:** the actual encoder output for all 98 stock rhythms, plus a teacher fixture set that covers soundfont voices, split steps, section headings, 24 BPM, numeric-`0` silent tracks and sticking.
2. **Codec API** (`@pepperhorn/drumlet-player/codec`, 0.2.0):
   - **Packaging:** ESM, with no React, DOM, audio or verovio imports. It runs on Node 20 or later.
   - `validateV4(x: unknown): { ok: true; payload: V4Payload } | { ok: false; errors: { path: string; message: string }[] }`. This is the strict validator.
   - `decodeShare(codeOrUrl: string): V4Payload | null`. Decodes with the app decoder, then re-encodes to canonical form.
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
4. **Directus shape that becreative reads**. Both message routes already request `blocks.item.*`. Directus ignores collection-scoped M2A paths (`blocks.item:block_drumlet.…`) next to that wildcard: see `becreative/src/lib/wwwo-view.ts:53`, checked live on 2026-10-25. So:
   - The block's scalar fields (`title, caption, chrome, view, display, bpm, show_sticking, pattern`) arrive through the existing `blocks.item.*`.
   - The pattern is expanded with **generic nested paths**: `blocks.item.pattern.id`, `.label`, `.drumlet`, `.sticking`, `.bpm`, `.time_sig` and `.status`. Only `block_drumlet` has a `pattern` field, so the paths expand only there, the same way WWWO's `songs` paths do.
   - These paths live in one exported constant, `DRUMLET_BLOCK_FIELDS`, in `becreative/src/lib/drumlet-blocks.ts`. A JSON fixture of the full query (`src/lib/__fixtures__/drumlet-message-query.json`) is the shared contract: C1's readback replays that fixture.
   - Grants: the BeCreative App reads the `block_drumlet` scalar fields, **including the parent `pattern`**, and only published `groove_pattern` rows.
5. **Effective grant matrix (C1)**. Every cell is verified by readback with the real identity:

   | Identity | `groove_pattern` | `block_drumlet` | `messages_blocks` (m2a `item` → `block_drumlet`) |
   |---|---|---|---|
   | BeCreative App | read Contract 4 fields, published only (direct and nested) | read Contract 4 fields | read, existing fields unchanged |
   | Staff Portal (scoped) and the Staff Studio role | read all fields and statuses, create, update; **no delete** | read, create, update, delete (grant **C1b**, see below) | m2a target `block_drumlet`: create and update (grant **C1b**) |
   | any other non-admin | none | none | unchanged |

   `messages_blocks.item` keeps all its existing allowed collections. `block_drumlet` is appended to them.

   **Grants come in two stages.** **C1a**, with the schema, grants the BeCreative App reads and the staff reads and writes on `groove_pattern`. **C1b** grants the staff write access to `block_drumlet` and the ability to attach it through `messages_blocks`. C1b is applied only after S1 is deployed to Staff production and AC9 passes there. Until then, no non-admin identity can attach a Drumlet block, so Staff's full-replace save has nothing to drop.

## Verification risks

- **B0 spike, before the T1 API is frozen and before any C1 apply.** One implementer (route `arch`) works in two throwaway branches that are never pushed:
  - drumlet `spike/0017-b0`: a minimal `audioHost` path in `useAudioEngine.ts` and the player, packed into a local tarball
  - becreative `spike/0017-b0`, created by the implementer as a separate `git worktree` of `/home/shaun/becreative`

  On one becreative page, with 3 Drumlet players from the spike tarball wired to `pepperscore/audio` (`getSharedAudio`, `claimPlayback`/`releasePlayback` with one stable owner object per player, `resumeAudio` on the user gesture) and the real `ScoreEmbed`, B0 measures:
  1. whether the SSR `pnpm build` and `astro check` pass
  2. CSS isolation in both directions
  3. AudioContext constructions (wrapped constructor): **target 1**, and a context created only lazily, on first play
  4. preemption Drumlet → PepperScore and PepperScore → Drumlet, both after load and while samples are deliberately delayed (a throttled fetch)
  5. jsDelivr kit fetches under the current CSP (report-only `connect-src`)
  6. a baseline run of the same page with stock 0.1.0 and no adapter, for comparison

  The return handoff records counts, logs and screenshots, and confirms or amends Contract 3. The becreative lead is told about the branch, which is deleted afterwards.
- **Boundary T1 → C2.** C2 imports the published codec and starts only after `player-v0.2.0` is on npm. C2 owns the integrated check: 98 payloads round-trip `encodeV4` → `decodeShare`, the musical content (tracks, steps, sticking, bpm) matches the stock catalogue, and the packed import works on Node 20.
- **Boundary C1 → B1 (production safety).**
  - B1 adds `DRUMLET_BLOCK_FIELDS` to the message queries only when the server-side gate `DRUMLET_BLOCKS_ENABLED` is on. It defaults to off.
  - With the gate on, the query runs through a bounded fallback built on the existing `requestWwwoMessages` retry. If Directus refuses a drumlet field, or the `block_drumlet` collection can't be read, the query retries without the drumlet fields. Existing WWWO retry behaviour is kept.
  - B1 tests, using a fake client and a mixed-block message: (a) a refused nested `pattern` field, (b) an unreadable `block_drumlet` collection, and (c) a WWWO field refusal at the same time. In every case, legacy content comes back unchanged. When the junction is still visible, Drumlet blocks render the "Groove unavailable" card.
  - I1 repeats (a) and (b) against production Directus (by temporarily querying with an identity that lacks the grant) before B1 merges.
- **Boundary C1/C2 → S1 (data loss).** The C1b grant (staff attach) waits for S1 in Staff production plus AC9 passing there. Studio admins could attach a block before that. The runbook tells admins not to, and I1 uses a staff-only test message.
- **Recovery (C1).** The runbook, modelled on `docs/runbooks/0165-apple-music.md`, covers:
  - **Before apply:** a drift check against the plan.
  - **Partial apply:** a re-plan shows only the remaining steps, and apply resumes with a new snapshot.
  - **Dropping collections:** allowed only with a separate owner approval, and only after a fresh check shows `groove_pattern`, `block_drumlet` and every `messages_blocks` row with `collection = block_drumlet` are **all empty**. After C2 seeds, `groove_pattern` is never empty, so in practice this path is closed after seeding.
  - **Rollback once any data exists:** keep the schema. Turn off the becreative gate, revoke C1b, and if needed revoke the BeCreative App drumlet reads.

## Tasks

### B0 — spike: host audio, SSR, CSS, CSP (drumlet + becreative, throwaway)
- **Depends on:** —
- **Kind:** arch
- **Risk:** high (decides the T1 API)
- **Owns:** drumlet branch `spike/0017-b0` and becreative branch `spike/0017-b0` (local only, never pushed or merged), plus the B0 return handoff in drumlet
- **Acceptance:** the six measurements in Verification risks, each recorded with evidence, plus a recommendation that confirms or amends Contract 3 (prop shape, owner lifetime, lazy acquisition, resume).
- **Verify:** becreative `pnpm build` and `astro check` on the spike branch, plus the Chromium measurements
- **Route:** dispatched by this lead to the `arch` route in a drumlet worktree. The implementer creates the becreative worktree itself with `git -C /home/shaun/becreative worktree add`, edits only that spike branch, and removes the worktree at the end.

### T1 — drumlet-player 0.2.0: strict codec, payload input, `audioHost` (drumlet)
- **Depends on:** B0 result (Contract 3 confirmed or amended)
- **Kind:** impl
- **Risk:** high (public package API, two consuming repos)
- **Owns:**
  - `src/codec/**` (new)
  - `src/state/shareCodec.ts` + tests: exporting helpers, and canonical key order if needed. Legacy decode behaviour is unchanged and covered by its own tests.
  - `src/state/stockRhythms.ts`, only if exporting the catalogue needs it
  - `src/player/**`: `resolveGroove`, `DrumletPlayer`, `usePlayerPlayback`, `claimPlayback`, `index`, plus their tests
  - `src/audio/sharedAudioContext.ts` and `src/audio/useAudioEngine.ts` + tests: the host-context path (lazy acquisition, resume through the host, stop and teardown that never close or suspend a host context)
  - `packages/drumlet-player/**`: version `0.2.0`, `exports["./codec"]`, README with the canonical key set and the `audioHost` docs
  - `scripts/verify-lib*`, `scripts/pack-smoke.mjs`, `scripts/player-embed.check.mjs`: codec and `audioHost` checks
  - `CHANGELOG.md`
- **Acceptance:** spec AC4, plus:
  - On Node 20, with no `window` or `document`, `import('@pepperhorn/drumlet-player/codec')` from the **packed tarball** works, and calls to `decodeShare`, `encodeV4`, `validateV4`, `stockRhythmsAsV4` and `stickingLine` give the expected results.
  - `validateV4` accepts the encoder output for all 98 stock rhythms and for the teacher fixture set in Contract 1.
  - `validateV4` rejects: a malformed step token, the wrong token count, bad `k` symbols or length, empty `pg`, empty `t`, an unloadable voice, and BPM outside 20–300. Each rejection has a path-specific error.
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
  - It applies Contract 5, stage C1a only. `grants.mjs --stage c1b` applies C1b as a separate, separately approved command.
  - **Readback** runs with the real BeCreative App identity and the Staff identity (not only by checking the permission rows):
    - published, draft and archived patterns, read directly and nested through `block_drumlet` and `messages_blocks`
    - B1's query fixture (`drumlet-message-query.json`, copied from Contract 4 until B1 exists), run on a mixed-block staff-only test message
    - a check that no non-admin identity can delete patterns
  - A second plan run is empty.
  - The runbook has the Recovery steps above.
- **Verify:** `cd scripts/drumlet-blocks && npm ci && npm test`, then a production dry run. Apply C1a with the owner's OK. Apply C1b later, after S1 is in Staff production and AC9 passes, with a second OK.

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
  - **Deploy:** `scripts/deploy-extension.sh drumlet-pattern` targets the production sidecar (`DEPLOY_SIDECAR` defaults to `root@directus-crfadmin`), the only instance. It needs the owner's OK, an explicit `DEPLOY_SIDECAR` on the command line, and the Directus restart the script prints afterwards. The runbook records the command, the rollback lines the script prints, and the hook readback (extension listed, and a create with a bad `share_code` returns the field error).
  - **AC3 in Studio (production, test rows):** paste a share link into a new draft pattern, save, and see the decoded fields. Paste a bad code and see the field error. Archive the test row afterwards. Record both.
  - The seed runs only after the hook readback passes.
- **Verify:** the seed and extension `npm test`, then the production deploy and readback, the seed `--apply` (owner OK) and a rerun showing 0 writes.

### B1 — `block_drumlet` in becreative (becreative)
- **Depends on:** T1 published, C1a applied. I1 (production crf-admin, staff-only test message) is a **pre-merge** gate.
- **Kind:** ui
- **Risk:** high (production auto-deploys)
- **Owns (becreative):**
  - `package.json` and `pnpm-lock.yaml`: add `@pepperhorn/drumlet-player@0.2.0`
  - `src/lib/drumlet-blocks.ts` + test
  - `src/lib/drumlet-message-query.ts` + test: the gate, and the fallback built on `requestWwwoMessages`
  - `src/lib/__fixtures__/drumlet-message-query.json`, the shared query contract
  - `src/components/drumlet/**`
  - `src/components/blocks/BlockDrumlet.astro`
  - `src/pages/family/member/[id].astro` and `src/pages/message/share/[sharedSecret].astro`: the `block_drumlet` cases and labels
  - `src/lib/directus.ts`: the drumlet field wiring through the gate only
  - `src/lib/security-headers.ts`, if CSP needs it
  - `src/lib/analytics-privacy.ts`: the Groove events and `pattern_id`/`block_id` in its allowlist and sanitizer, plus tests
- **Analytics:**
  - `groove_play` fires on the first play per block per page view, like `ScoreEmbed`'s first-play report.
  - `groove_stop` fires when a play ends after at least 1 s.
  - Both carry `{ pattern_id, block_id }` and no personal data. A test sends both events through the final sanitizer with valid IDs plus extra fields, and the extra fields are dropped.
- **Acceptance:** spec AC5, AC6, AC7 and AC8, plus:
  - With the gate off, the message queries and rendering are byte-for-byte the same as `master` (snapshot test).
  - With the gate on, cases (a), (b) and (c) in Verification risks return every existing message and block unchanged, and Drumlet blocks show "Groove unavailable".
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
- **Depends on:** C1a applied
- **Kind:** impl
- **Risk:** high (data-loss path)
- **Approach: preserve on the server.** On save, `update.ts` reads the message's stored junctions independently. It keeps every junction whose collection the editor can't author, with the same junction id, item id and relative sort position, whatever the client sends. Client `preserve` drafts become a display hint, not a requirement. This covers older clients and omitted or stale preserve entries.
- **Owns (crf-staff):**
  - `src/pages/api/messages/update.ts`: the server-side preserve, and including the stored junction primary key in the full-replacement payload
  - `src/lib/data/message-fields.ts` and `src/lib/data/messages-page-data.ts`: project the item `id` and `collection` for every block, so the editor can list non-editable blocks
  - `src/pages/messages/[id]/edit.astro`, `src/components/message/MessageComposer.tsx` and the block registry it uses: show non-editable blocks as read-only "kept as is" cards
  - `src/lib/feedback-rules.ts`: `block_drumlet: 'Groove'`
  - tests for all of the above
- **Acceptance:** spec AC9.
  - A message with a `block_drumlet` and a `block_score` between two editable blocks keeps the same junction ids, item ids and order through a Staff edit of unrelated text, both with and without client preserve entries.
  - A client draft that references a non-editable item not attached to this message returns 409 before any write.
  - The `block_wwwo` behaviour is unchanged.
- **Verify:** crf-staff verify, then on Staff staging against production Directus with a staff-only test message: attach in Studio as admin, edit in Staff, and confirm the junction rows and that a family-route preview plays the block. Then deploy to Staff production and repeat. AC9 passing in production unlocks C1b.
- **Note:** `block_score` and `block_tickle_me` are probably dropped by Staff edits today. The crf-staff lead confirms this first and, if so, ships the server-side preserve as its own urgent fix ahead of the label.

### I1 — integrated check, pre-merge for B1 (this lead)
- **Depends on:** C2 deployed and seeded (production), S1 in Staff production, C1b applied, B1 candidate as a preview build pointed at production Directus with the gate on
- **Checks:**
  - AC5–AC7 and AC9 end to end with real identities, on a staff-only test message in a test channel: a teacher adds a `block_drumlet` in Studio, then edits the message in Staff.
  - Fallback cases (a) and (b), using an identity without the drumlet grant.
  - The family page and the shared-message page play the block, and the sticking line shows.
  - The draft pattern is refused.
  - Existing messages render unchanged with the gate on and off.
  - Results go in this repo's ledger and GBrain.
- **Gate:** B1 merges only after I1 passes. The production gate is turned on afterwards, with the owner's OK and after C1, C2 and S1 are in production.

## Merge order
B0 → T1 → release 0.2.0 → C1 (merge and apply C1a after B0, alongside T1) → C2 (deploy hook, seed) → S1 (preserve fix may go first) → C1b → I1 → B1 (gate off) → production gate on (owner OK)

## Risks
- becreative master auto-deploys. B1 ships with `DRUMLET_BLOCKS_ENABLED` off. Until it is on, production queries don't change.
- The `audioHost` contract couples the player to the host's playback slot. If PepperScore changes `pepperscore/audio`, becreative's adapter (a few lines) absorbs it.
- The stock-to-groove mapping is a judgement call, so the owner reviews the CSV.
