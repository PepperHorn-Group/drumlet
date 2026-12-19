# Plan 0017 — Drumlet block: groove patterns from crf-admin, played in becreative (r24)

- **Spec:** ../specs/0017-drumlet-block.md (approved 2026-12-18; amended after plan review r1: host-audio adapter, AC6 sharpened, crf-staff preserve path, AC9)
- **Base:** main @ 566fb19 (r1) → r2 committed on main
- **Verification (whole item):** each repo's verify command (below), then I1 as a **pre-merge** gate on the B1 candidate (becreative preview build) against production crf-admin, using a staff-only test message.
- **r1 → r2:** all 9 findings of plan review r1 were accepted (dispositions in the ledger log).
- **r4 → r5:** the 4 findings of plan review r4 were accepted: the R0 sequence is explicit, R0 bootstraps the permission configuration, the 0019 save goes through `messages.blocks`, and `nv`/`sv` are restricted to note values.
- **r23 → r24 (I1 launcher review r4, 2026-12-19):** a Staff save replaces the message's channel link row, so I1 reads the link rows after the save and cleans up both. Confirmed on the A7 message: row 11232 kept its channel with no message, and 11233 replaced it.
- **r22 → r23 (I1 launcher share mode, 2026-12-19):** the production launcher runs without a family or member, and "existing messages unchanged" is proved on R0 and by #241's gate-off comparison, never by opening a real family's message.
- **r21 → r22 (R0 preview run 1, 2026-12-19):** the draft-interest route can't show the card, because becreative draws Messages only for enrolment channels. The member page is proved on R0 with an enrolment and session, and production I1 no longer creates a family, member or interest. The C2 hook also sends every refusal's reason to the top of the Studio form (handoff Amendment r11).
- **r20 → r21 (sticking evidence, 2026-12-19):** the sticking line is proved on R0 only, because no stock pattern has sticking and production I1 publishes no pattern of its own.
- **r19 → r20 (crf-admin S106, 2026-12-19):** `share_code` and `drumlet` get a fixed `validation_message`, as a small follow-up PR before production C1a.
- **r18 → r19 (Staff push, 2026-12-19):** I1 publishes in Studio, never in Staff, and the channel and message have no staff recipients.
- **r17 → r18 (crf-admin side-effects report, 2026-12-19):** the I1 fixture avoids the AI summary job, the shared first-name list and the stage-name reminder, and cleanup removes join rows before their parents.
- **r16 → r17 (I1 launcher review r3, 2026-12-19):** the member reaches the test channel through a draft interest (to be proved on R0 before the owner is asked), the test channel has notifications off, and the admin email that a new family triggers is expected.
- **r15 → r16 (I1 launcher review r2, 2026-12-19):** the I1 write list names every block and every cleanup step, and the R0 fallback runs come before any production step.
- **r14 → r15 (I1 launcher review r1, 2026-12-19):** production I1 needs an owner OK that names its writes, notification checks after the publish and the Staff save, a published control for AC7, and no uploaded score file in the fixture.
- **r13 → r14 (fallback identities, 2026-12-19):** fallback cases (a) and (b) are proved on R0 with two fixture-only identities, not against production, because no production identity reads messages without the Drumlet grants.
- **r12 → r13 (C2 review r1, 2026-12-19):** C2 adds 23 owner-approved groove styles as their own insert-only stage before the seed, `sticking` becomes a `text` field, and the hook refuses a fractional BPM.
- **r11 → r12 (becreative intake, 2026-12-19):** B1 owns the gate's env name in `server-env.ts`, the PDF omits every Drumlet block, and the two-ID analytics contract covers the event body.
- **r10 → r11 (2026-12-19):** C1b revoke and re-apply are defined: a revoke removes the staff block grants and keeps the m2a target, and the zero-count rule guards the first C1b only.
- **r9 → r10 (C1 findings on R0, 2026-12-19; attachment choice by the owner):** leaving `block_drumlet` out of the m2a targets stops Studio and nested writes only, so every stage checks for stray junctions. The tiers-on query shapes are expected to return 403 until `access_tier` exists.
- **r8 → r9 (handoff review r3, 2026-12-19):** the C1b evidence flag is required for `--apply` only. Production I1 blocks view-receipt writes. A named Studio administrator runs the pre-grant AC3 probes. AC9 evidence is split the same way as AC5.
- **r7 → r8 (handoff review r2, 2026-12-19):** the fixture is pinned to becreative `65caeb76` with the sort and both access-tier variants. The C1 merge gate is separated from the full R0 record. The R0 policies come from the permission export, and R0 runs the real feedback hook. The I1 evidence is split (inline family playback is proved on R0 with a broadcast; production stays non-broadcast). B1 filters gated junctions before every derived output, PDF included.
- **r6 → r7 (handoff review r1, 2026-12-19):** C1 owns the canonical query fixture (both query variants), and B1 copies it. R0 follows the production stage order and starts with a permission-parity feasibility check. The drumlet lead coordinates R0 across the three repos.
- **r5 → r6:** Contract 3 amended after the B0 spike: a lazy `getAudio()` with the host `master`, a gesture-time `resume`, a claim before loading with identity-safe release, and a deferred `smplr` import.
- **r3 → r4 (owner decisions, 2026-12-18):**
  - Every crf-admin step is **rehearsed on a disposable Directus** (crf-admin 0137 precedent) before production.
  - The Staff data-loss fix is a **separate, urgent crf-staff item (drumlet 0019)**, and this plan depends on it.
  - All 6 findings of plan review r3 were accepted.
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
     | `nv`, `sv` | one of the app's `NOTE_VALUES` keys: `1/32`, `1/16`, `1/8`, `1/4`, `d1/4`, `1/2` (`sequencerReducer.ts:25`). Any other value would render empty notation, so it is rejected. |
     | `bb` | positive integer |
     | `pm` | object or null |

   - **Tracks:** `t` holds at least 1 track. Each track has:
     - `n`, a string
     - optional `vm`, `vo` and `rv`
     - voice fields as the encoder writes them: `st: "dm"` with `i`/`g`, `st: "sf"` with `sf`, or `st: "k"` with `ki`/`ks`. A track with no `st` uses the decoder's default voice and is accepted, because the encoder emits that form for some tracks.
   - **Pages:** `pg` holds at least 1 page. Each page has:
     - optional `n` (page name; the encoder omits default names)
     - optional `h`: an array of `[step, label]` tuples
     - `s`: one entry per track. An entry is either numeric `0` (a silent track on this page) or a string of **exactly `sp` step tokens**. A token is one velocity digit, or a parenthesised multi-hit group such as `(3,0,3)`, which counts as one step.
     - optional `k`, as in 0018: `0` or exactly `sp` symbols from `RLB-`. Sticking may mark rests (ledger S40).
   - **Canonical bytes:** `encodeV4` writes keys in the encoder's own order, so encoding a payload whose keys were reordered gives the same code.
   - **Deliberate import restriction:** a payload is playable only if every non-silent track resolves to a voice the player can load. `validateV4` checks this against the player's voice tables, with a `voice` error otherwise.
   - **Required to pass `validateV4`:** the actual encoder output for all 98 stock rhythms, plus a teacher fixture set that covers soundfont voices, split steps, section headings, 24 BPM, numeric-`0` silent tracks and sticking.
2. **Codec API** (`@pepperhorn/drumlet-player/codec`, 0.2.0):
   - **Packaging:** ESM, with no React, DOM, audio or verovio imports. It runs on Node 20 or later.
   - `validateV4(x: unknown): { ok: true; payload: V4Payload } | { ok: false; errors: { path: string; message: string }[] }`. This is the strict validator.
   - `decodeShare(codeOrUrl: string): V4Payload | null`. **Validates first, then normalises.**
     - A v4 code is base64-decoded to raw JSON, and `validateV4` runs on that raw JSON **before** any normalisation, so invalid input (BPM 0, `RX--` sticking, a `3x000` step) returns null instead of being silently repaired.
     - v1–v3 codes are upgraded version by version, then validated.
     - Both ingress paths (share code and direct JSON) enforce the same grid bound as the app decoder (`shareCodec.ts:194`).
     - Accepts a bare code, `#s=…`, or a full drumlet.app URL.
     - Upgrades v1–v3 codes to v4 and fills in default voices.
     - Returns null unless the result passes `validateV4`.
   - `encodeV4(p: V4Payload): string`. Canonical; output is byte-identical to the app encoder for every stock rhythm.
   - `stickingLine(p: V4Payload): string | null`. Returns the first track that has any `k`, with its symbols joined across pages and separated by spaces, or null.
   - `stockRhythmsAsV4(): Array<{ id, name, genre, level, timeSignature, bpm, description, tip, payload }>`. Returns 98 entries, and every one passes `validateV4`.
   - The app's lenient decoder (`decodePayload`) keeps its current behaviour, with its own tests.
3. **Player API (0.2.0)**:
   - `groove` accepts a `V4Payload`, which plays the same as `{ share: encodeV4(payload) }`.
   - New optional prop `audioHost?: AudioHost` (amended after B0, see the [B0 return](../handoffs/2026-12-18-0017-b0-host-audio-spike--codex-to-lead.md) on `orch/0017-b0-spike-report`):
     ```ts
     type Owner = { stop(): void }
     interface AudioHost {
       getAudio(): { context: AudioContext; master: AudioNode } | null  // lazy, synchronous
       resume(context: AudioContext): Promise<boolean>                // called in the Play gesture
       claim(owner: Owner): void
       release(owner: Owner): void
     }
     ```
     becreative passes PepperScore's `getSharedAudio`, `resumeAudio`, `claimPlayback` and `releasePlayback` directly.
     - One stable owner per mounted player. `claim` runs synchronously on Play, **before** any await (sample loading included). `owner.stop()` cancels the transport and invalidates the pending play at once. `release` uses the same owner on stop, end, error or unmount, and a stale completion never releases a newer claim.
     - On first play the player gets the graph and routes a private gain into `master`. It calls `resume` in each Play gesture. A null graph, a `false` resume or a rejection releases the claim and reports an error; the player never falls back to its own context.
     - With `audioHost`, the player never creates, suspends or closes a context. It stops only its own voices and disconnects its own nodes on teardown.
     - Importing the package doesn't load `smplr` at module load: that import is deferred to first play (the SSR rule in the spec).
   - Without `audioHost`, behaviour is unchanged.
4. **Directus shape that becreative reads**. Both message routes already request `blocks.item.*`. Directus ignores collection-scoped M2A paths (`blocks.item:block_drumlet.…`) next to that wildcard: see `becreative/src/lib/wwwo-view.ts:53`, checked live on 2026-10-25. So:
   - The block's scalar fields (`title, caption, chrome, view, display, bpm, show_sticking, pattern`) arrive through the existing `blocks.item.*`.
   - The pattern is expanded with **generic nested paths**: `blocks.item.pattern.id`, `.label`, `.drumlet`, `.sticking`, `.bpm`, `.time_sig` and `.status`. Only `block_drumlet` has a `pattern` field, so the paths expand only there, the same way WWWO's `songs` paths do.
   - These paths live in one exported constant, `DRUMLET_BLOCK_FIELDS`, in `becreative/src/lib/drumlet-blocks.ts`. **C1 owns the canonical query fixture**, `crf-admin/scripts/drumlet-blocks/fixture/drumlet-message-query.json`. It holds both becreative query variants as they are today (family member messages and the shared message by secret, with their own filters, field lists and limits), each with `DRUMLET_BLOCK_FIELDS` added. It is pinned to becreative `65caeb76` (`src/lib/directus.ts`), keeps each query's sort (the family query sorts by `-date_created`), and has both `PUBLIC_ACCESS_TIERS` variants (off and on), so it holds 4 query shapes, each labelled. C1's readback replays it. **Expected results:** a replay passes when its result with `DRUMLET_BLOCK_FIELDS` matches its result without them, apart from the Drumlet data. Both tiers-off shapes must return 200 through becreative's existing `requestWwwoMessages` fallback. Both tiers-on shapes are recorded as "expected 403 until `access_tier` exists", since neither `messages_blocks` nor `sheets` has that field in production. B1 copies it byte-for-byte into `becreative/src/lib/__fixtures__/drumlet-message-query.json`, and a test checks that its queries match. Any change goes through the drumlet lead and updates both copies.
   - Grants: the BeCreative App reads the `block_drumlet` scalar fields, **including the parent `pattern`**, and only published `groove_pattern` rows.
5. **Effective grant matrix (C1)**. Every cell is verified by readback with the real identity:

   | Identity | `groove_pattern` | `block_drumlet` | `messages_blocks` (m2a `item` → `block_drumlet`) |
   |---|---|---|---|
   | BeCreative App | read Contract 4 fields, published only (direct and nested) | read Contract 4 fields | read, existing fields unchanged |
   | Staff Portal (scoped) and the Staff Studio role | read (C1a); create, update (C1c); **never delete** | read (C1a); create, update, delete (C1b) | m2a target `block_drumlet`: create and update (C1b) |
   | any other non-admin | none | none | unchanged |

   `messages_blocks.item` keeps all its existing allowed collections. `block_drumlet` is appended to them.

   **Grants come in three stages, each applied and read back on its own:**
   - **C1a**, with the schema:
     - creates `groove_pattern` and `block_drumlet`, **but does not add `block_drumlet` to the `messages_blocks.item` targets yet**, so Studio and nested writes can't attach it. A direct API write with a scalar item id still can (see the stray-junction check below)
     - grants the BeCreative App its reads
     - grants staff **read only** on both collections
   - **Stray-junction check (owner decision, 2026-12-19).** Directus 12.7.0 accepts a direct `messages_blocks` write with `collection: "block_drumlet"` and a scalar item id, whatever the m2a target list says, because Staff, Staff Portal (scoped) and MCP already hold unrestricted create and update grants there. The owner accepted this rather than change the live grants or add a database constraint. So the C1a, C1c and C1b dry runs, the start of each apply, and each readback count `messages_blocks` rows with `collection = block_drumlet`. While the `block_drumlet` m2a target is **absent**, the count must be 0 before C1b is applied. Otherwise the stage stops and reports the rows; it never deletes them. Once the target is **present**, stages report the count and continue, because real blocks are then expected. R0 also proves that a stray junction doesn't break either message query after C1a, as the BeCreative App identity.
   - **Revoking and re-applying C1b.** A revoke deletes only the six staff `block_drumlet` grants (create, update and delete, for the two staff identities) and keeps the m2a target, the C1a reads and every attached block. Staff then can't create, edit or delete Drumlet blocks, and existing ones keep working. The scalar-id limit stays. Every C1b `--apply`, a re-apply included, still needs the owner's OK and a current `--staff-preserve-verified` path showing that the Staff production build **now running** has the 0019 fix. R0 proves the cycle: apply, attach a block, revoke, save a text edit and an editable-block reorder through the Staff build (the Drumlet block survives both), then re-apply.
   - **C1c**, after the C2 hook is deployed and its valid and invalid write probes pass in that environment:
     - grants staff create and update on `groove_pattern`
     - checks existing rows with `validateV4` first
     - if the hook is rolled back, C1c is revoked again
   - **C1b**, only after drumlet 0019 (the Staff preserve fix) is in Staff production:
     - appends `block_drumlet` to the `messages_blocks.item` targets
     - grants staff block writes
     - before granting, an effective-permission probe confirms that **nested** junction writes to `block_drumlet` are refused, and records that scalar-id writes are accepted (a known limit of the existing `messages_blocks` grants)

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
  - **R0 repeats (a) and (b) against real Directus 12.7.0** before B1 merges, with two fixture-only identities made by the crf-admin lead. Both copy the BeCreative App's reads. For (a), only the `groove_pattern` read is missing. For (b), the `block_drumlet` read is missing too. No identity or grant is created or changed in production for this.
- **Disposable Directus rehearsal (R0, before any production write).**
  - Directus at the production version, on loopback, with PostgreSQL, following crf-admin `docs/evidence/0137/t1-postgres-fixture.md`.
  - It is loaded with a **schema-only** snapshot of production (`schema snapshot`, no customer rows) plus synthetic rows: a test family, members, channel and messages with mixed blocks.
  - **Permission bootstrap.** Schema snapshots don't carry permission configuration. A read-only export from production (`GET /roles`, `/policies`, `/access`, `/permissions`) covers the BeCreative App and Staff Portal (scoped) policies, the Staff Studio role, and the policies on the `messages` feedback rules. It is imported into the fixture and bound to synthetic local users, one per identity. Before any 0017 stage runs, a **baseline effective-permission check** confirms that each synthetic identity reads and writes exactly as its production counterpart for `messages`, `messages_blocks` and the existing block collections. The export contains no user rows or tokens.
  - **Feasibility first.** Field-limited permissions need a Directus licence (crf-admin 0073 handoff), so the disposable instance may not reproduce effective grants. The baseline effective-permission check is a go/no-go gate. If it fails, the crf-admin lead stops and escalates to the drumlet lead and the owner, who decide how to verify grants (for example, a licence key on the fixture). Any exception to the R0-before-production rule needs a plan amendment approved by the owner.
  - **Feedback hook on R0.** Install the built crf-admin `extensions/feedback` hook into the fixture's extensions folder and seed synthetic copies of its rule data, so 0019's A4c and the Recap parity check run against the real hook. A permission export alone can't exercise it.
  - **R0 sequence** (all on the fixture, in the **production order**):
    1. C1a, using the C1 scripts from the C1 PR branch
    2. C2: the hook installed into the fixture's extensions folder, and its AC3 probes
    3. C1c
    4. the new groove styles, then the seed, each with a rerun showing 0 writes
    5. C1b, using `--staff-preserve-verified` with **fixture** evidence: a Staff build of crf-staff `dev` that contains 0074 and 0076, run against the fixture, passes 0019's A1–A4
    6. the nested Drumlet readback with each identity
    7. the B1 candidate as a local preview build pointed at the fixture (loopback URL and fixture-only identity, never the production default), with the gate on
    8. the full I1 check, including AC9 through that Staff build
  - **Coordination.** The drumlet lead coordinates R0. The crf-admin lead builds the fixture and shares its loopback URL and synthetic identities (stored in Infisical `dev`, never in git) with the becreative and crf-staff leads and the drumlet lead.

  Only the production C1b requires **deployed** 0019 evidence (Staff production). After C1b, the nested readback runs again in each environment.
  - C1a, C2 (hook and seed), C1c and C1b all run there first, with the same scripts and identities (the policies come from the read-only permission export, not the schema snapshot).
  - The full I1 check runs there too, against the becreative preview pointed at the fixture, including the Studio paste-only save.
  - Production steps start only after the rehearsal record is committed in crf-admin `docs/evidence/0017/`.
- **Boundary → drumlet 0019 (data loss).** Studio and nested writes can't attach a `block_drumlet` until C1b. A deliberate scalar-id API call can, which the stray-junction check in Contract 5 covers. C1b waits for 0019 in Staff production. The race between a Studio attach and a Staff save is 0019's acceptance A3.
- **Production test fixture.** Production checks use a **synthetic test channel and message** that are verified before use (no family or member, see I1):
  - zero real members or recipients
  - `is_broadcast_message=false`
  - the message stays unpublished except during the preview check, and notifications follow the I1 rule
  - the share secret is used only inside the restricted preview test

  Afterwards, the fixture message is archived, its share link is read back as invalid, the draft pattern is archived, and the synthetic channel is removed (cleanup rule in I1).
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
  - `validateV4` rejects: an `nv` or `sv` outside `NOTE_VALUES`, a malformed step token, the wrong token count, bad `k` symbols or length, empty `pg`, empty `t`, an unloadable voice, and BPM outside 20–300. Each rejection has a path-specific error.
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
- **Depends on:** B0 (no schema change until the player approach is confirmed). It can run alongside T1. Every production apply follows a passing R0 rehearsal of the same stage.
- **Kind:** impl
- **Risk:** high (schema, grants, live Directus)
- **Owns (crf-admin):**
  - `scripts/drumlet-blocks/schema.mjs`, `scripts/drumlet-blocks/grants.mjs`, `scripts/drumlet-blocks/test/schema*.test.mjs`, `scripts/drumlet-blocks/test/grants*.test.mjs`
  - `scripts/drumlet-blocks/package.json` and its lockfile (C2 adds dependencies later in its own PR)
  - `scripts/drumlet-blocks/README.md`
  - `docs/runbooks/0017-drumlet-blocks.md`
  - `scripts/drumlet-blocks/fixture/**`: the R0 disposable Directus setup (containers, production schema-only snapshot import, synthetic family, channel and messages, teardown) and `docs/evidence/0017/`
- **Acceptance:** spec AC1, plus:
  - The dry run sends only GETs and SELECTs. `--apply` writes a `0600` snapshot first.
  - It creates:
    - `groove_pattern` with the spec fields: `status` defaults to draft, `drumlet` is required, `slug` and `stock_id` are unique
    - the `groove.patterns` o2m alias
    - `block_drumlet` with the spec fields
  - It appends `block_drumlet` to the `messages_blocks.item` allowed collections and keeps the existing ones.
  - It applies Contract 5 in stages: `--stage c1a` (schema plus reads, no m2a target), `--stage c1c` (staff pattern writes) and `--stage c1b` (m2a target plus staff block writes). Each stage is a separate command with its own approval and readback. `c1b --apply` refuses to run unless it is given `--staff-preserve-verified <0019 evidence path>`. The c1b dry run (GET/SELECT only) runs without it and reports the missing apply prerequisite.
  - **Studio field config:** `drumlet` is NOT NULL in the database, but its field meta is `required: false`, so Studio submits a paste-only form and the hook fills `drumlet` before the insert. `share_code` is a nullable input placed above `drumlet`.
  - **Readback** runs with the real BeCreative App identity and the Staff identity (not only by checking the permission rows):
    - published, draft and archived patterns, read directly and nested through `block_drumlet` and `messages_blocks`
    - the canonical query fixture (Contract 4; C1 writes it from becreative's current `src/lib/directus.ts` queries), run on a mixed-block staff-only test message
    - a check that no non-admin identity can delete patterns
  - A second plan run is empty.
  - The runbook has the Recovery steps above.
- **Verify:**
  1. `cd scripts/drumlet-blocks && npm ci && npm test`
  2. R0 evidence in `docs/evidence/0017/`: the feasibility check and C1a for the merge, then every stage for the full record (step 3).
  3. **C1 merge gate:** step 1, the R0 permission-parity feasibility check passing, and C1a, C1c and C1b dry runs plus C1a applied on the fixture with direct readback. The full cross-repo R0 record (every stage, the B1 preview and fixture I1) is required before **production** C1a, not before the C1 merge.
  4. A production dry run, then C1a (owner OK). C1c comes after C2's production hook probes (OK). C1b comes after 0019 is in Staff production (OK).

### C2 — insert-only seed + share-code hook, deployed (crf-admin)
- **Depends on:** T1 published. C1a applied to the fixture for R0, and to production before the production steps.
- **Kind:** impl
- **Risk:** low
- **Owns (crf-admin):**
  - `scripts/drumlet-blocks/seed.mjs`, `scripts/drumlet-blocks/test/seed*.test.mjs`, `scripts/drumlet-blocks/stock-groove-map.csv`
  - `scripts/drumlet-blocks/styles.mjs`, `scripts/drumlet-blocks/new-groove-styles.csv`, `scripts/drumlet-blocks/test/styles*.test.mjs` (new)
  - `scripts/drumlet-blocks/schema.mjs` and its test: only the `groove_pattern.sticking` type change from `string` to `text`
  - the dependency additions to `scripts/drumlet-blocks/package.json` and its lockfile
  - `extensions/drumlet-pattern/**` (new hook extension)
  - `docs/runbooks/0017-drumlet-blocks.md`: hook deploy, styles, seed and dependency-install sections
- **New groove styles: insert-only, a separate stage just before the seed.**
  - The owner approved the 23 styles on 2026-12-19. That approves the list, not the production write, which needs its own owner OK after the R0 run.
  - The script matches on `code`, never updates or deletes an existing style, is a GET-only dry run by default, and writes a `0600` snapshot and the list of created ids on `--apply`. It stops before any write if a code is ambiguous, or if a new style's name already exists under another code.
  - Any description or other public text for a new style is in the CSV and reviewed by the owner, because it shows on becreative's public Grooves page.
  - Rollback never deletes a style that anything references. The runbook lists the created ids and the reference check.
- **Seed policy: insert-only.**
  - The seed creates a stock row only when no row has that `stock_id`. It never updates or un-archives an existing row, so staff edits and archive choices stand.
  - New rows are `published`, with `bpm`, `time_sig`, `level`, `description`, `tip` and `sticking` (via `stickingLine`) filled.
  - `groove` is linked from the CSV, which the owner reviews in this PR. With the new styles, all 98 rows are mapped. The seed stops before any write if a mapped code is missing.
- **Hook:**
  - It runs on `groove_pattern` create and update.
  - When `share_code` is set, it decodes the code into `drumlet` and clears `share_code`. This makes paste-only creation work even though `drumlet` is required.
  - On any write that changes `drumlet`, directly or through `share_code`, it recomputes `sticking`, `bpm` and `time_sig`.
  - A partial update that doesn't touch either field leaves the derived fields alone.
  - A payload whose `b` isn't a whole number is refused with a field error (the reason may show only in the form summary, handoff Amendment r9), on `share_code` or `drumlet` depending on the input. The hook never rounds, because the column would then disagree with the payload. `validateV4` keeps accepting fractions.
  - `sticking` is stored in full, never truncated. Tests cover a pattern with more than eight 16-step pages.
  - Invalid input throws Directus `FailedValidationError`s (one per field, with `field` and `type` set), which Studio shows inline. The row is unchanged.
  - The hook validates raw input with `validateV4` before any normalisation (Contract 2), so a well-formed share code carrying invalid v4 data is rejected.
- **Acceptance:** spec AC2, AC3, plus:
  - **Seed tests (fake Directus):**
    - the first run makes 98 creates
    - a second run makes 0 mutation calls
    - an interrupted run resumes and finishes without duplicates
    - an archived or edited stock row is left untouched
    - the seeded content (tracks, steps, sticking, bpm) matches `stockRhythmsAsV4`
  - **Hook tests:** each case in the hook rules above.
  - **Deploy:** `scripts/deploy-extension.sh drumlet-pattern` targets the production sidecar (`DEPLOY_SIDECAR` defaults to `root@directus-crfadmin`), the only instance. It needs the owner's OK, an explicit `DEPLOY_SIDECAR` on the command line, and the Directus restart the script prints afterwards. The runbook records the command, the rollback lines the script prints, and the hook readback (extension listed, and a create with a bad `share_code` returns the field error).
  - **AC3 in Studio, first on R0, then on production after deploy:**
    - paste a valid share link into a new draft pattern and save; the decoded fields appear
    - a bad code shows an inline field error
    - a well-formed code with invalid v4 data (BPM 0) shows an inline field error
    - a direct JSON edit recomputes the derived fields
    - a partial update leaves the derived fields alone

    **Actor:** before C1c, Staff has read access only, so these pre-grant probes are run by an existing Studio **administrator** on synthetic rows, in R0 and in production. After C1c, the paste-only save is checked again with the scoped Staff Studio identity.

    Production test rows are archived afterwards. All results are recorded. These probes gate C1c.
  - The seed runs only after the hook readback passes.
- **Verify:** `git diff --check`; `cd scripts/drumlet-blocks && npm ci && npm test`; `cd extensions/drumlet-pattern && npm ci && npm test -- --maxWorkers=2 && npm run typecheck && npm run build`; then the production deploy and readback, the seed `--apply` (owner OK) and a rerun showing 0 writes.

### B1 — `block_drumlet` in becreative (becreative)
- **Depends on:** T1 published, and C1 merged (the shape and the query fixture). It is built and tested against the R0 fixture first. I1 in production (synthetic test fixture) is a **pre-merge** gate.
- **Kind:** ui
- **Risk:** high (production auto-deploys)
- **Owns (becreative):**
  - `package.json` and `pnpm-lock.yaml`: add `@pepperhorn/drumlet-player@0.2.0`
  - `src/lib/drumlet-blocks.ts` + test
  - `src/lib/drumlet-message-query.ts` + test: the gate, and the fallback built on `requestWwwoMessages`
  - `src/lib/__fixtures__/drumlet-message-query.json`, a byte-for-byte copy of C1's canonical fixture
  - `src/components/drumlet/**`
  - `src/components/blocks/BlockDrumlet.astro`
  - `src/pages/family/member/[id].astro` and `src/pages/message/share/[sharedSecret].astro`: the `block_drumlet` cases and labels
  - `src/pages/message/share/[sharedSecret]/pdf.astro`: leave out **every** Drumlet junction in v1, readable or not, before its tier checks and collection dispatch. The PDF equals the legacy output in every gate state, the same way it has no case for `block_score` today.
  - `src/lib/server-env.ts`: add `DRUMLET_BLOCKS_ENABLED` to the `ServerEnvName` union, nothing else
  - `src/lib/directus.ts`: the drumlet field wiring through the gate only
  - `src/lib/security-headers.ts`, if CSP needs it
  - `src/lib/analytics-privacy.ts`: the Groove events and `pattern_id`/`block_id` in its allowlist and sanitizer, plus tests
- **Analytics:**
  - `groove_play` fires on the first play per block per page view, like `ScoreEmbed`'s first-play report.
  - `groove_stop` fires when a play ends after at least 1 s.
  - Both carry `{ pattern_id, block_id }` and no personal data. **Scope:** the contract covers the event's JSON body, with no family identifier in `id` or `data.family`. Umami's own `x-umami-cache` header still puts the event in the same visit as the page's other events, so it can be joined to a family inside the Umami database. That is documented and accepted: the spec asks for tracking like `ScoreEmbed`, whose events already name the family. These events are therefore not anonymous, and nothing may describe them as such. A test sends both events through the final sanitizer with valid IDs plus extra fields, and the extra fields are dropped.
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

### S1 — Staff preservation (now drumlet 0019, crf-staff)
- Moved out of this plan by owner decision on 2026-12-18. See `docs/handoffs/2026-12-18-0019-staff-preserve-blocks--drumlet-lead-to-crf-staff-lead.md`.
- 0019 makes Staff saves send explicit M2A changes for editable junctions only, so a text-only save omits `blocks`, races are covered, and the `block_drumlet` label is added. It also checks the existing data loss for `block_score` and `block_tickle_me`.
- **This plan depends on it:** C1b requires 0019 in Staff production. I1 re-checks spec AC9 with a real `block_drumlet`.

### I1 — integrated check, pre-merge for B1 (this lead)
- **Depends on:** the R0 rehearsal passed, C2 deployed and seeded in production, C1c and C1b applied, 0019 in Staff production, and the B1 candidate as a preview build pointed at production Directus with the gate on
- **Checks:**
  - AC5–AC7 and AC9 end to end with real identities, on the verified **synthetic test channel and message** (see Verification risks), with the member page parts on R0 only: a teacher adds a `block_drumlet` in Studio, then edits the message in Staff.
  - Fallback cases (a) and (b), **on R0 only**, with the two fixture identities in Verification risks (Boundary C1 → B1). Each case records whether Directus **refused** the request (and the retry ran) or **succeeded with the unreadable block filtered out**. Both outcomes must leave legacy content intact.
  - The fixture cleanup readback.
  - **Owner OK for the production writes.** The launcher is read-only, but the I1 procedure writes. Before I1, the owner approves exactly this list, and nothing outside it is written:
    1. Create the synthetic channel, message and one draft pattern, with the `messages_channel` row that links them. No family, member, interest, enrolment or session is created, and the channel has no `channel_channel_links` rows.
       - **Channel:** `new_message_notification=false`, and `channel_always_include` empty.
       - **Message:** `is_broadcast_message=false`, no staff cc, and a `message_from` row for the staff user who makes the Staff edit. `this_tldr` is set to a short synthetic text in the create, so the half-hourly AI summary job skips it. Read it back as non-empty before the publish and after the Staff save. If it's empty, clean up at once.
    2. In Studio, before publishing, add 5 blocks to the message: 1 legacy text block, 3 Drumlet blocks and 1 PepperScore block (inline ABC). The Drumlet blocks and the AC7 control use seeded stock patterns, so no published pattern is created.
    3. Publish the message **in Studio, never in Staff**: Staff sends its own push when its save is what publishes a message (crf-staff `src/pages/api/messages/update.ts:873`). As a second guard, the channel is created with `channel_always_include` empty and the message has no staff cc. Read both back before publishing.
    4. Save one text edit in Staff. The save also replaces the `messages_channel` row (the old row stays, with `messages_id` null) and adds `message_update_nonce` rows (Staff's one-time save tokens) that reference the message. Straight after the save, and also if its outcome is uncertain, read every `messages_channel` row whose message is the fixture message **or** whose channel is the fixture channel. Expect exactly two: the recorded row with no message, and one new row linking both. Record the new id. If anything else appears, stop, clean up and report it.
    5. Clean up straight after the gate-off run: archive the message (its blocks stay on it), archive the draft pattern, then remove both `messages_channel` rows and the channel. The `message_update_nonce` rows stay, because they reference the archived message.
  - **Cleanup rule.** Remove rows only by ids recorded at creation or by the read after the Staff save. Before each removal, read what references the row and the relation's delete rule. If removing it would change or delete anything except the fixture's own join rows, leave it unlinked and report it. Read every recorded id back at the end. The crf-admin lead tests this order on R0 with throwaway records first, after a real Staff save by the crf-staff build. Details: crf-admin `docs/handoffs/2026-12-19-0170-r8-i1-side-effects--crf-admin-lead-to-drumlet-lead.md`.
  - **Order.** The R0 fallback runs finish before any production step, so the message is never left published while something waits. If any step or check fails after the first row is created, published or not, clean up first, then investigate.
  - **Proof of the archive:** read the message back by id and see `status=archived`. The share page's redirect alone isn't proof, because it redirects the same way when a read fails.
  - **Member page (AC5 card and inline, AC9 inline): R0 only.** becreative draws the Messages section only when the member has an enrolment channel (`src/pages/family/member/[id].astro:697` on `master`), so R0's Member One gets an enrolment and session pointing at "R0 Drumlet". Production instead runs the canonical family query read-only, as the BeCreative App, for the test channel, and checks that the message and its Groove blocks come back.
  - **The list above isn't put to the owner until the R0 member page checks pass.**
  - **Notifications.** None may be sent: no email, SMS or push. Before the start, read back `new_message_notification=false` on the channel, which keeps "Notify staff+admin on channel message (published)" from sending. After the publish and after the Staff save, read back that `notified_at` is empty. If anything was sent, stop and clean up.
  - **AC7 uses two pattern ids:** a real draft, which must be refused, and a published control, which must load. Read both back by id first, so a mistyped id can't pass as a refusal.
  - **AC6:** the fixture's score block uses no uploaded file, because the preview refuses asset requests.
  - **No view receipts in production I1.** Only the member page posts them, and production I1 doesn't open it.
  - **Evidence split for AC5 and AC9.** For AC9 on R0, the broadcast fixture block plays inline on the family page **after** the Staff text edit is saved. In production, the junction is still there after the Staff save, and the block plays on the non-broadcast message's restricted share page.
  - **Evidence split for AC5.** R0 proves the member page: the card with the "Groove" label for a non-broadcast message, and inline playback for a broadcast. Production I1 keeps the message non-broadcast (isolation) and proves that the block plays on the restricted shared-message page. The sticking line, with `show_sticking` on and off, is proved on R0 with a synthetic published pattern, because none of the 98 stock patterns has sticking.
  - The draft pattern is refused.
  - **Existing messages unchanged, gate on and off.** Proved on R0 and by #241's reviewed gate-off comparison (39 of 39). In production, the check is the fixture message's own text and score blocks with the gate on and off. No real family's message or share secret is opened.
  - **Launcher.** `--production` allows only the share mode, with no family, member or sign-in. The canonical family query runs inside the launcher, through its GET-only proxy, with its own filter kept whole and the test message's id added by `_and`, so no real message leaves Directus. It records only the HTTP status, whether the test message came back, and how many of its Groove blocks did. Nothing about any other message is logged or saved.
  - Results go in this repo's ledger and GBrain.
- **Gate:** B1 merges only after I1 passes. The production gate is turned on afterwards, with the owner's OK and after C1, C2 and S1 are in production.

## Merge order
0019 (crf-staff, now, in parallel) · B0 → T1 → release 0.2.0 → C1 merged (unit tests, R0 feasibility, C1a on fixture) → C2 and B1 candidates built → **full R0 rehearsal** (permission bootstrap and feedback hook, then C1a → hook + probes → C1c → new styles → seed → C1b with fixture 0019 evidence → nested readback → B1 preview → I1 incl. broadcast inline playback) → production: C1a → C2 hook deploy + probes → C1c → new styles → seed → (0019 in Staff prod) → C1b → I1 → B1 merged (gate off) → production gate on (owner OK)

## Risks
- becreative master auto-deploys. B1 ships with `DRUMLET_BLOCKS_ENABLED` off. Until it is on, production queries don't change.
- The `audioHost` contract couples the player to the host's playback slot. If PepperScore changes `pepperscore/audio`, becreative's adapter (a few lines) absorbs it.
- The stock-to-groove mapping is a judgement call, so the owner reviews the CSV.
