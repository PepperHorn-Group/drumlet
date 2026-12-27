# 0032 — Centre the letters on the pads

- Return handoff from Codex to lead, 2026-12-28
- Dispatch [0032 quick lane](2026-12-28-0032-centre-pad-letters--lead-to-codex.md)
- Draft [PR #72](https://github.com/PepperHorn-Group/drumlet/pull/72)
- Branch `orch/0032-centre-pad-letters`
- Base `bd193d21305bb5abbbcf281480331c81090e8a28`
- Browser baseline `fadd10ca8d481d30683a6cf2759f9b1392669d62` (dispatch acknowledgement only)
- Tested code `e2950ff612645de98163fd938d0c4eecfd61549b`
- Worktree `/home/shaun/.t3/worktrees/drumlet/t3-fd301540-9205924837da75c1`

## Scope and outcome

Outcome **done**.

The app's Paged and Endless views, the player and the editor centre velocity labels. The patch uses cap-height bounds for capitals and the dot, and flex centring for the lowercase labels. The spin uses the resting label's alignment and overlays its outgoing and incoming marks. The package now supplies the same 200 ms animation as the app.

42 lines changed outside docs, all in the three owned source files. Note glyphs, pad styling and the player version were outside scope.

## Proof of done

Chromium headless shell 1248 on the local preview used 390 × 844 and 1280 × 900 CSS px viewports at device scale 3. The app loaded a shared test groove through its URL and dismissed the start overlay. The player and editor used built library exports and the scoped stylesheet, with a system monospace fallback.

1. **Standalone marks and split pads passed.** Offsets below use the midpoint of the rendered glyph's changed pixel rows after removing its shadow. Positive means below the pad midpoint. The app's `pp` line box moved from +7.19 px to 0 px in Paged at both widths and is at 0 px in Endless, the player and the editor. The screenshots show its descenders. I clicked the split pad in Paged and measured all three expanded labels. Their maximum absolute offset was 0.50 px at both widths.
2. **Paired labels passed.** The combined `R` and velocity ink in Paged and Endless measured −0.50 px at both widths. The player and editor also measured −0.50 px. The Paged baseline measured −0.17 px at both widths.
3. **Spin handover passed.** I clicked standalone and paired hits to change their velocity in the app and editor. The probe finished the incoming CSS animation and compared the label centre with its resting centre after the animation node disappeared. The Paged and Endless baseline jumps were 10 px and 7 px respectively at both widths. The candidate measured 0 px in Paged, Endless, and the editor, including paired labels, across eight checks.
4. **Screenshots captured.** App at 390 px [before](/tmp/drumlet-0032/before-app-390.png) and [after](/tmp/drumlet-0032/after-app-390.png). App at 1280 px [before](/tmp/drumlet-0032/before-app-1280.png) and [after](/tmp/drumlet-0032/after-app-1280.png). Library [player](/tmp/drumlet-0032/after-package-player-1280.png) and [editor](/tmp/drumlet-0032/after-package-editor-1280.png).

| View | Width | S before → after | M before → after | H before → after | ● before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Paged | 390 | +7.00 → 0.00 | +6.83 → −0.17 | +6.83 → −0.17 | +8.33 → +0.33 |
| Paged | 1280 | +7.00 → 0.00 | +6.83 → −0.17 | +6.83 → −0.17 | +8.33 → +0.33 |
| Endless | 390 | +4.83 → −0.17 | +4.83 → −0.17 | +4.83 → −0.17 | +6.33 → +0.33 |
| Endless | 1280 | +6.83 → −0.17 | +6.83 → −0.17 | +6.83 → −0.17 | +8.33 → +0.33 |

Across all 54 measured marks, the largest required offset was 0.83 CSS px. Evidence files are on this host. [Baseline 390](/tmp/drumlet-0032/baseline-390.json), [baseline 1280](/tmp/drumlet-0032/baseline-1280.json), [app measurements](/tmp/drumlet-0032/after.json), [library measurements](/tmp/drumlet-0032/after-package.json), [browser probe](/tmp/drumlet-0032/measure.cjs).

## Verification

```sh
npm ci && npm run typecheck && npm run lint && npm run build && npm run build:lib && npm run verify:lib && npm test
```

Used Node 24.24.0 to match CI and `VITEST_MAX_WORKERS=2` for the loaded host. The first run without the worker cap timed out in one Full View test. The capped run passed all 439 tests across 31 files. Lint reported two existing hook-dependency warnings in `AuthModal.tsx`.

`orch-deslop` tightened the handoff prose and kept the source diff intact. [Full verification log](/tmp/drumlet-0032/verify-final.log).

## Decisions made

- Cap-height alignment handles both JetBrains Mono and the library host’s monospace fallback. The dot shifts up 1 px relative to those bounds. The hand and velocity pair shifts down 0.5 px to balance its two rows.
- The player stylesheet scopes the animation names during its build. The static player graph is 30,711 gzip bytes against a 30,716-byte budget.
- GBrain context came from `projects/drumlet`, which records the package CSS scoping requirement.

## Follow-ups

None.
