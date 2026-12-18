# Handoff 0018 — Sticking in v4 shares and pads

- **Date** 2026-12-18
- **Type** Return from Codex to lead
- **Implementer** Codex `gpt-6.2-sol` with high reasoning effort
- **Ledger** 0018 · **Spec** [crf-admin 0154](https://github.com/pepperhorn/crf-admin/blob/main/docs/specs/0154-promote-attachment-scan.md) · **Plan** [dispatch handoff with Amendment r1](2026-12-18-0018-sticking--lead-to-codex.md)
- **Branch** `orch/0018-sticking` · **Worktree** `/home/shaun/.t3/worktrees/drumlet/t3-3a4da9d7-d760616b906d3d98`
- **PR** [#58, draft](https://github.com/PepperHorn-Group/drumlet/pull/58)
- **Base** `ae9346f` (Amendment r1 on main) · **Codec compatibility base** `d88af59`
- **Port** `5380`
- **Outcome** Done

## Goal and scope

Carry sticking with each page and track through v4 shares, project files and the pad UI. The app owns editing and undo through its existing dispatch. The player shows sticking through the shared grid. See the [dispatch handoff](2026-12-18-0018-sticking--lead-to-codex.md#scope) for file ownership and exclusions.

## Proof of done

Code tested at `dceb836`. The [fixture](../../src/state/__fixtures__/sticking-v4.json) carries both the decoded wire payload and its share code.
The branch diff contains the two handoffs and the owned source and test files. `src/App.tsx` only wires the edit callbacks.

| Criterion | Evidence |
|---|---|
| AC1 | The fixture code decodes to the fixture JSON and re-encodes byte for byte. Page 1 snare is `----R-------L---` and page 2 is `----B-------R---`. A test also covers a reordered and later-only track. |
| AC2 | Existing v1–v4 tests pass. The actual decoder from `d88af59` accepted the new fixture and produced byte-identical velocity arrays on both pages. A malformed `k` drops sticking for its page and preserves the velocities and sticking on other pages. |
| AC3 | Encoded all 98 stock rhythms from `d88af59` and the candidate. `cmp` matched all 96,684 bytes of ordered `[id, code]` pairs. Both sets had SHA-256 `113e9c5f31e15421189fd96d4f42838b7f312d5c822ddb8d0d4a8bf482430ec9`. The test pins that digest and checks that a page of all dashes omits `k`. |
| AC4 | Chromium at 1280×800. Focused the hard snare pad, set L, R and B, cleared with Backspace and dash, and used Ctrl+Z and Ctrl+Y. The pad stayed pressed and kept velocity label H. The Share dialog encoded `----B-------L---` for page 1 while retaining its velocity string. In endless view, step 21 on page 2 accepted L and undo restored B. At 320×700, a split snare pad kept both lit segments while its master pad changed from R to L. |
| AC5 | Chromium showed R/L on page 1, B/R on page 2, and R/L/B/R in the endless player. Real key presses left both `chrome="minimal"` and `chrome="none"` unchanged. At 320×700, the two 14 px legends fit inside 47×47 px paged pads and 36×36 px endless pads with distinct rows. |
| AC6 | Chromium exported the project, then re-imported the same JSON as a `.dottl` file. The imported app showed L/L on page 1 and B/R on page 2, including both active split segments. Tests cover shared IDs, fresh IDs from Add Page and a legacy project. |
| AC7 | Verification output recorded below. |

## Verify

```bash
npm ci && npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run check:embed
```

Both chains exited 0 after `orch-deslop`. Lint reported two existing React Hook warnings in `AuthModal.tsx` and zero errors. The notation tests passed on the first run of the final chain.

```text
 Test Files  24 passed (24)
      Tests  284 passed (284)
dist OK: scoped CSS, lazy notation, declarations and 28 matching acoustic1 samples.
SSR import passed with browser globals unavailable.
```

The packed build passed all 15 embed checks, including the fresh React host, CSS isolation, playback handoff and eight players sharing one AudioContext.

## Decisions made

- Keyboard editing only. Add Page starts blank and Clear Page removes sticking. Resizing truncates sticking when a step is removed and pads new steps with dashes.
- Project files key sticking to each page's track IDs. The serializer records page-specific track sources when IDs or track order differ from page one, so sticking and velocities survive reopening a newly added page.
- The scan worker can use display names `Kick`, `Snare`, and `Hi-hat` as in the fixture. For actual TR-808 sound selection, set `st: "dm"`, `i: "TR-808"`, and `g` to `kick`, `snare`, or `hihat-close` (`hihat-open` for open hat). For Acoustic Kit 1, use `st: "k"`, `ki: "acoustic1"`, and `ks` set to `kick`, `snare-on1`, or `hh-closed1` (`hh-open` for open hat). Those are sample keys in the kit manifest.

## Environment and context

- Plain HTTP on the tailnet hostname gives Chromium an insecure context, where the existing codec's `crypto.randomUUID()` is unavailable. The localhost preview ran the full app journey. A separate Chromium run marked only `http://make-1.piranha-bitterling.ts.net:5380` as secure for that session and passed the paged edits, Share dialog, endless edit and embed checks at 1280×800.
- GBrain `projects/drumlet` records the shared v4 track table, scoped player CSS and Vitest timeout. The [crf-admin wire contract](https://github.com/pepperhorn/crf-admin/blob/main/docs/specs/assets/0154/contracts.md#drumlet-v4) defines the payload.
- No open scope questions.
