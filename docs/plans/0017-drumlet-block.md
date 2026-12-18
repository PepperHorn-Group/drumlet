# Plan 0017 — Drumlet block: groove patterns from crf-admin, played in becreative

- **Spec:** ../specs/0017-drumlet-block.md (approved 2026-12-18)
- **Base:** main @ 4dcdd97 (0018 sticking merged)
- **Verification (whole item):** each repo's own verify command (below), then the integrated check (I1) on becreative preview against crf-admin dev data.

| Repo | Verify | Default branch | Lead |
|---|---|---|---|
| drumlet | `npm run typecheck && npm run lint && npm run build && npm test` (+ `npm run build:lib && npm run verify:lib && npm run check:embed` for package changes) | main | this lead |
| crf-admin | per task: the script's or extension's own `npm test` (repo-level `git diff --check`) | main | crf-admin lead |
| becreative | `pnpm test && pnpm exec astro check && pnpm build` | master (auto-deploys to production on merge) | becreative lead |
| crf-staff | `pnpm exec astro check && VITEST_MAX_WORKERS=2 pnpm test && pnpm build` | dev | crf-staff lead |

## Approach

The work follows the PepperScore path. A crf-admin block row links to a library row. becreative maps the block fields to props and renders a `client:visible` React island around an npm player.

- **drumlet** ships `@pepperhorn/drumlet-player@0.2.0`. The player accepts a decoded v4 payload object as `groove`, and a new `./codec` subpath gives Node code pure encode, decode, validate and stock-catalogue functions. The crf-admin seed and paste hook import that subpath, so the stored JSON and the player can't drift apart.
- **crf-admin** adds `groove_pattern` and `block_drumlet` through a schema and grants script, modelled on `scripts/series` (dry run by default, a `0600` snapshot before `--apply`, permission readback). The seed and the share-code hook come after the schema is applied.
- **becreative** adds `BlockDrumlet.astro`, `drumlet-blocks.ts` and `DrumletEmbed.tsx`, then registers the block in both block switches and in the queries in `directus.ts`.
- **crf-staff** adds one block label.

Each repo's lead runs its own tasks in its own repo, ledger and review loop. This plan sets the contracts between them. Cross-repo tasks are handed over with handoff docs in their repo, written by this lead from this plan.

## Contracts

1. **Pattern JSON** is the decoded drumlet v4 payload (`v`, `b`, `sw`, `st`, `hu`, `sp`, `nv`, `bb`, `sv`, `pm`, `t`, `pg[].s`, optional `pg[].k`), as in crf-admin `docs/specs/assets/0154/contracts.md` §Drumlet v4. `validateV4` from `@pepperhorn/drumlet-player/codec` is the only validator. Sticking can mark a rest step (PR #58 review, ledger S40). The readable `sticking` copy keeps those symbols as they are.
2. **Codec API** (`@pepperhorn/drumlet-player/codec`, 0.2.0). It is ESM, has no React, DOM, audio or verovio imports, and runs on Node 20 or later:
   - `decodeShare(codeOrUrl: string): V4Payload | null`. Accepts a bare code, `#s=…`, or a full drumlet.app URL. v1–v3 codes are upgraded to v4.
   - `encodeV4(p: V4Payload): string`. Its output matches the app's encoder byte for byte.
   - `validateV4(p: unknown): { ok: true; payload: V4Payload } | { ok: false; error: string }`
   - `stickingLine(p: V4Payload): string | null`. Gives the first track with any `k` entry, joined across pages with spaces between symbols, or null.
   - `stockRhythmsAsV4(): Array<{ id; name; genre; level; timeSignature; bpm; description; tip; payload: V4Payload }>`. Returns 98 entries.
3. **Player input**: `<DrumletPlayer groove={payload}>`, where `payload` is any object that passes `validateV4`. It plays the same as `{ share: encodeV4(payload) }`.
4. **Directus shape** that becreative reads (BeCreative App policy, explicit fields): `block_drumlet.{id,title,caption,chrome,view,display,bpm,show_sticking}` and `block_drumlet.pattern.{id,label,drumlet,sticking,bpm,time_sig,status}`. Only `status = published` patterns can be read.

## Verification risks

- **Smallest check before wider dispatch (B1 step 0, spike):** install `@pepperhorn/drumlet-player@0.1.0` in a becreative branch, render `<DrumletPlayer groove={{stock:'rock-basic-8ths'}}>` in a throwaway page, and run `pnpm build` plus `astro check`. Confirm the SSR build passes, the player's unlayered CSS leaves PepperScore and site styles alone, and a PepperScore snippet and the player on one page both play, one after the other, in Chromium. If the build or styles conflict, stop and come back to this lead: the fix belongs in drumlet T1 before any crf-admin apply.
- **CSP:** samples load from `cdn.jsdelivr.net/npm/@pepperhorn/drumlet-player@0.2.0/dist/kits/`. B1 checks that `src/lib/security-headers.ts` allows `media-src`/`connect-src` for that origin, which PepperScore sounds already use.
- **Boundary T1 → C2:** C2 imports the published codec. C2 does not start until `player-v0.2.0` is on npm. Integrated check: C2's seed test round-trips all 98 payloads through `encodeV4` → `decodeShare`.
- **Boundary C1 → B1:** B1 develops against fixtures shaped like Contract 4 and pins its field list in a test. I1 checks it against the applied schema. Failure case: a field that is missing from the grant comes back `undefined`, and B1 must show its "groove unavailable" state instead of throwing.
- **Recovery:** the crf-admin schema apply is snapshot-first. A bad apply is reverted from the snapshot by the crf-admin lead, and becreative only renders blocks whose pattern loads.

## Tasks

### T1 — drumlet-player 0.2.0: v4 payload input + `./codec` subpath (drumlet)
- **Depends on:** — (0018 merged)
- **Kind:** impl
- **Risk:** high (public package API, consumed by two repos)
- **Owns:** `src/codec/**` (new; pure re-exports and wrappers over `src/state/shareCodec.ts` and `stockRhythms.ts`, with no DOM), `src/player/resolveGroove.ts`, `src/player/resolveGroove.test.ts`, `src/player/index.ts`, `packages/drumlet-player/**` (version 0.2.0, `exports["./codec"]`, README), `packages/drumlet-player/vite.config.ts`, `scripts/verify-lib*` and `scripts/pack-smoke.mjs` (codec checks), `CHANGELOG.md`
- **May read:** anything. If a codec function needs a change in `src/state/shareCodec.ts`, keep it to exporting helpers, with no behaviour change, and list it in the return handoff.
- **Acceptance:** spec AC4, plus:
  - `node -e "import('@pepperhorn/drumlet-player/codec')"` works on the packed tarball, with no `window` or `document` defined.
  - The 98 stock share codes stay byte-identical (the existing digest test still passes).
  - `stockRhythmsAsV4()` returns 98 entries, and each passes `validateV4`.
  - `decodeShare` handles a bare code, `#s=`, a full URL, a v3 code and garbage (returns null).
  - Sticking survives decode → encode.
- **Verify:** drumlet verify + `npm run build:lib && npm run verify:lib && npm run check:embed`
- **Notes:** release `player-v0.2.0` with the existing tag workflow after merge. The lead pushes the tag with owner OK.

### C1 — schema and grants: `groove_pattern`, `block_drumlet` (crf-admin)
- **Depends on:** — (can run alongside T1)
- **Kind:** impl
- **Risk:** high (schema, grants, live Directus)
- **Owns (in crf-admin):** `scripts/drumlet-blocks/**` (new: `schema.mjs`, `grants.mjs`, tests with a fake Directus and SQL runner like `scripts/series`), `docs/` items the crf-admin lead assigns
- **Acceptance:** spec AC1, plus:
  - The dry run sends only GETs and SELECTs.
  - `--apply` writes a `0600` snapshot first.
  - It creates `groove_pattern` (spec fields, `status` default draft, unique `slug` and `stock_id`), the `groove.patterns` o2m alias, `block_drumlet` (spec fields), and adds `block_drumlet` to the lesson-message blocks m2a allowed collections.
  - BeCreative App gets the exact Contract 4 field list, with a `status = published` filter on `groove_pattern`.
  - Staff gets create and update, with no delete on `groove_pattern`.
  - A second plan run is empty, and a readback checks the effective permissions, including a draft pattern being denied.
- **Verify:** `cd scripts/drumlet-blocks && npm ci && npm test`
- **Notes:** a dev or prod `--apply` needs the owner's OK, as in crf-admin's own rule.

### C2 — seed + share-code paste hook (crf-admin)
- **Depends on:** T1 published (`player-v0.2.0` on npm), C1 applied to the target
- **Kind:** impl
- **Risk:** low
- **Owns (in crf-admin):** `scripts/drumlet-blocks/seed.mjs` + tests, `scripts/drumlet-blocks/stock-groove-map.csv`, `extensions/drumlet-pattern/**` (new hook extension)
- **Acceptance:** spec AC2, AC3, plus:
  - The seed upserts on `stock_id`, sets `status = published`, and fills `bpm`, `time_sig`, `level`, `description`, `tip` and `sticking` (via `stickingLine`).
  - It links `groove` from the CSV, and unmapped rows stay null. The owner reviews the CSV in this PR.
  - The hook runs on `groove_pattern` create and update. When `share_code` is set, it decodes the code into `drumlet`, derives `sticking`, `bpm` and `time_sig`, and clears `share_code`. A bad code throws a field-level `InvalidPayload`, and an edited `drumlet` is re-validated with `validateV4`.
- **Verify:** seed and extension `npm test`, then the dry-run seed against dev (owner OK for `--apply`)

### B1 — `block_drumlet` in becreative (becreative)
- **Depends on:** T1 published (it can start on 0.1.0 for the spike and fixtures, then bump), C1 merged (shape)
- **Kind:** ui
- **Risk:** high (production auto-deploys on merge)
- **Owns (in becreative):** `package.json`/`pnpm-lock.yaml` (adds `@pepperhorn/drumlet-player`), `src/lib/drumlet-blocks.ts` + test, `src/components/drumlet/**`, `src/components/blocks/BlockDrumlet.astro`, the `block_drumlet` cases and labels in `src/pages/family/member/[id].astro` and `src/pages/message/share/[sharedSecret].astro`, the `blocks.item.*` drumlet fields in `src/lib/directus.ts`, and `src/lib/security-headers.ts` if CSP needs it
- **Acceptance:** spec AC5, AC6, AC7 (fixture level) and AC8, plus:
  - Step 0 spike results go in the return handoff.
  - Numbers sent as strings are coerced, and a missing or unpublished pattern shows a quiet "Groove unavailable" card, never a throw.
  - Only one player sounds at a time across Drumlet and PepperScore blocks.
  - Play and stop are tracked like `ScoreEmbed`.
  - DESIGN.md is followed, and every element has a contextual class name.
- **Verify:** becreative verify + a preview click-through on a fixture message with 3 Drumlet blocks and 1 Score block
- **Notes:** keep the feature behind the block's presence. With no `block_drumlet` rows in production, nothing changes for families.

### S1 — block label (crf-staff)
- **Depends on:** C1 merged
- **Kind:** impl (quick lane in crf-staff)
- **Risk:** low
- **Owns (in crf-staff):** `src/lib/feedback-rules.ts` (`block_drumlet: 'Groove'`) + its test
- **Verify:** crf-staff verify

### I1 — integrated check (this lead)
- **Depends on:** C2 seeded on dev, B1 on becreative preview
- **Checks:** spec AC5–AC7 end to end. A teacher adds a `block_drumlet` to a dev lesson message, the family page and the shared-message page play it, the sticking line shows, and a draft pattern is refused. Record the result in this repo's ledger and in GBrain.

## Merge order
T1 → (release 0.2.0) → C1 → C2 → B1 → S1 → I1. C1 can merge before T1. B1 merges last among the code tasks, because becreative master goes to production.

## Risks
- becreative master auto-deploys. B1 must render nothing new until crf-admin has `block_drumlet` rows, which it doesn't until a teacher adds one.
- Two npm audio players on one page (PepperScore and Drumlet) each own an AudioContext. The spike checks this, and if it's a problem a shared-context bridge becomes its own item.
- The stock-to-groove mapping is a judgement call: the owner reviews the CSV.
