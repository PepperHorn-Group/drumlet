# 0032 — Centre the letters on the pads

- Return handoff from Codex to lead, 2026-12-28
- Dispatch [0032 quick lane](2026-12-28-0032-centre-pad-letters--lead-to-codex.md)
- Draft [PR #72](https://github.com/PepperHorn-Group/drumlet/pull/72)
- [Round two review](https://github.com/PepperHorn-Group/drumlet/pull/72#pullrequestreview-6523711268) at `98d4304f2c97f56d563f7efd47fdf25d20dd0f6b`
- Tested code `d39d2dbe2abe2c6e04f11f3415507bdf609009c4`
- Branch `orch/0032-centre-pad-letters`
- Worktree `/home/shaun/.t3/worktrees/drumlet/t3-fd301540-9205924837da75c1`

## Outcome

Done. Removed cap-height trimming and used the same label class for each velocity mode. The pad’s velocity mode identifies the dot for a 1 px lift. The app uses its original spacing for hand-and-velocity pairs. The package moves paired labels and standalone editor capitals down one third of a pixel to keep the fallback font within tolerance. All 36 changed lines outside docs are in the three owned source files.

## Browser proof

Chromium headless shell 1248 at 390 × 844 and 1280 × 900 CSS px. The app opened a shared test groove and dismissed its start overlay. The standalone player and editor used built library exports in a static host. Drawn offsets come from visible pixel rows with text shadows suppressed. Positive offsets are below the pad midpoint.

| View | Width | S | M | H | ● | R + M midpoint | R–M ink gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Paged | 390 | 0.00 | −0.17 | −0.17 | 0.33 | −0.17 | 3.67 |
| Endless | 390 | −0.17 | −0.17 | −0.17 | 0.33 | −0.17 | 3.67 |
| Embed | 390 | 0.00 | −0.17 | −0.17 | 0.33 | −0.17 | 3.67 |
| Player | 390 | 0.00 | −0.17 | −0.17 | 0.33 | 0.17 | 3.67 |
| Editor | 390 | −0.17 | −0.33 | −0.33 | −0.17 | 0.17 | 8.67 |
| Paged | 1280 | 0.00 | −0.17 | −0.17 | 0.33 | −0.17 | 3.67 |
| Endless | 1280 | −0.17 | −0.17 | −0.17 | 0.33 | −0.17 | 3.67 |
| Embed | 1280 | 0.00 | −0.17 | −0.17 | 0.33 | −0.17 | 3.67 |
| Player | 1280 | 0.00 | −0.17 | −0.17 | 0.33 | 0.17 | 3.67 |
| Editor | 1280 | 0.83 | 0.67 | 0.67 | 0.83 | 0.17 | 8.67 |

- On the reviewed head, the app and player gap was 1.67 px and the editor gap was 6.67 px. The fix restores the 3.67 px app and player gap and the 8.67 px editor gap. The largest paired offset across both fonts was 0.83 px. [Reviewed-head measurements](/tmp/drumlet-0032-round2/reviewed.json).
- The editor chips for S, M, H, ● and pp through ff are all 18 px tall at both widths. On the reviewed head, capitals and the dot were 14.22 px while the lowercase chips were 18 px.
- The standalone glyphs with JetBrains Mono were within 0.83 px. The Paged baseline on `fadd10c` was 7 px low for S, 6.83 px for M and H, and 8.33 px for the dot at both widths. The `pp` line box is now centred. The expanded split labels were within 0.50 px.
- The accepted fallback limit is 1.50 px above centre. The worst fallback capital was 1.33 px above centre in the 390 px editor. Fallback measurements used device scale 6. [Fallback measurements](/tmp/drumlet-0032-round2/final-fallback.json).
- The app and editor had 0 px jump in all eight spin checks. I clicked standalone and paired hits and compared the finished animation position to the resting label after the animation node disappeared. The app baseline jumped 10 px in Paged and 7 px in Endless at both widths.

[390 px measurements](/tmp/drumlet-0032-round2/final-390.json), [1280 px measurements](/tmp/drumlet-0032-round2/final-1280.json), [browser probe](/tmp/drumlet-0032-round2/measure.cjs).

App 390 px [before](/tmp/drumlet-0032/before-app-390.png) and [after](/tmp/drumlet-0032-round2/final-390-app-390.png). App 1280 px [before](/tmp/drumlet-0032/before-app-1280.png) and [after](/tmp/drumlet-0032-round2/final-1280-app-1280.png). Library [player](/tmp/drumlet-0032-round2/final-1280-player-1280.png) and [editor](/tmp/drumlet-0032-round2/final-1280-editor-1280.png).

## Build and CI

```sh
npm ci && npm run typecheck && npm run lint && npm run build && npm run build:lib && npm run verify:lib && npm test
```

- Static player graph **30,682 gzip bytes** on the candidate. A disposable worktree merged `06df25ba7c430aa446c04ede4db346916dd29597` into the candidate and passed `npm run build:lib && npm run verify:lib` at **30,700 bytes**, 16 below the 30,716-byte cap. Merge `48e2abc37b170ba2c0013ad221b660cdfd2c5ce0`. The worktree was removed and the merge stayed local. [Merge verification](/tmp/drumlet-0032-round2/merge-verify.log).
- The failed GitHub assertion at `scripts/player-embed.check.mjs:1058` compared the failure message after waiting for any status text, so the loading message satisfied the wait. A controlled local probe held and then rejected the Full View import. It observed loading with `aria-busy=true` at the original predicate, then the expected failure message with `aria-busy=false`. The failed commit and the previous passing commit differ only in the handoff. The pad CSS does not control the import or status, and the CI log showed matching height and modal count. [CI failure](https://github.com/PepperHorn-Group/drumlet/actions/runs/52168089007/job/161316467022), [local probe](/tmp/drumlet-0032-round2/full-view-race.log).
- On Node 24.24.0, the first run passed through library verification. With two Vitest workers, 437 of 439 tests passed. The Full View close test reached its wait limit before all inline sizes cleared, and the stock-groove editor test exceeded its 90 second limit. After `orch-deslop` reviewed the source diff and tightened the handoff prose, the full serial rerun passed all 439 tests with the same timeouts. Lint reported two existing hook-dependency warnings in `AuthModal.tsx`. [First verification](/tmp/drumlet-0032-round2/verify-first.log), [serial verification](/tmp/drumlet-0032-round2/verify-final.log).

GBrain context came from `projects/drumlet`, which records the package CSS scoping requirement.
