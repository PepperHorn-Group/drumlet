# 0023-t1 Full view review round 2 (Codex → lead)

- Date 2026-12-21, return, open. Codex gpt-6.3-astra high.
- [PR 65](https://github.com/PepperHorn-Group/drumlet/pull/65), local `orch/0023-t1-full-view-r4`, remote `orch/0023-t1-full-view`.
- Worktree `/home/shaun/.t3/worktrees/drumlet/t3-222743f4-627e4efdc762f3ef`. Loopback fixtures only. The lead's HTTPS service on 5431 still serves the older build.
- [Dispatch and ack](2026-12-20-0023-t1-full-view--lead-to-claude.md), [previous return](2026-12-20-0023-t1-full-view--claude-to-lead.md), [spec on main](https://github.com/PepperHorn-Group/drumlet/blob/7f382731699319d67454e43a62ecfb87fc81e273/docs/specs/0023-full-view.md), [r4 plan](../plans/0023-full-view.md). GBrain `projects/drumlet` supplied host context.

## Goal and scope

Address the five accepted findings on `5f81c4d906dbe69bd7eecd13db5c9e4dc32fbf61`. Keep T1's AC1–7 and A1–8. Ownership is T1 plus its handoffs. No audio, editor, other app components, hosts, preview service, release or deployment changes. S59 stays separate.

## Return and decisions made

**Outcome — partial.** All ten commands passed across runs. Cold start and stress timing still need the owner’s decision. The PR stays draft.

I verified FETCH_HEAD and both recovery checksums. I committed the replacement ack in 0c6d1f2 and cherry-picked 77b60c9 and 9a13459 as 056d39a and dbe491b. I applied the unfinished patch, kept the timing work and removed the global wait between players.

1. **C1, accepted.** The frozen score still listened to Grid scrolling. When the score has no width it disconnects from the dialog. It keeps the SVG and resumes when visible. On the pinned tarball at 375 × 812 the playhead was outside the view for 301 of 301 sampled frames. The packed test switches from step 8 and returns after step 40 once Grid has scrolled and samples at least three lines in both orientations.
2. **C2, accepted.** The inline score engraved separately after the modal. At dbe491b, 64 pads at 4×, one warm trial submitted two steps 8 and 83 ms early between late bursts. During playback the message now copies that player's rendered SVG and positions. It follows the current line and scrolls horizontally inside the message. Stop restores the usual toolbar and Paged or Endless score. If closed before the score loads, Grid keeps playing until Stop and Notation stays selected. This temporary display is documented in the package README.
3. **C3, accepted.** Non-cancellable Escape and disable bypassed the staged close. Restore the height and pad visibility before paint, with synchronous dismissal for native cancel. The pinned build missed playing pads in 2 of 118 frames and moved from scrollY 1491 to 1343 on disable.
4. **C4, accepted.** The old 900 ms snapshot missed a close delayed by 1 s with a 260 ms stall. It reported 80 ms spare when notes were 167 ms late. The revised check waits for actual restoration plus a later note submission. It rejected the injection at 201 ms late on the same build. Three usable trials per action, nonempty controls and zero late Grid notes remain mandatory. The warm switch rejects a new burst after any timely submission.
5. **C5, accepted.** Project names must be strings. Trim before excluding blanks and the default. All six new cases failed on the pinned source, including the object that React could not render.

**Suggestions.** P1 taken. Report the range of usable opens and gate the worst long task. A MutationObserver also requires an intermediate pad count. An all-at-once local build of 5f81c4d failed this assertion despite 18 ms spare. P2 is S59, already present in 0.3.0 per review. No change here.

## C3 follow-up on 22 December

[Actions check on 7f0363e](https://github.com/PepperHorn-Group/drumlet/actions/runs/50685681302/job/156401100218) reported missing playing pads in 2 of 31 frames after Notation → Grid → Close. This continues round 2. The fresh review could not start because of the provider usage limit. The GBrain lookup was unavailable on resumption. The scope and timing questions below still apply.

- I reproduced the gap on a packed 12-track, four-page groove at 200 BPM and 375 × 812. When playback wrapped from 63 to 0, all 12 active buttons were present and measured 36 × 36. The browser still skipped their previously offscreen page under `content-visibility: auto` for two frames. Checking visibility without the auto option missed it.
- The player now clears that property on the playing column as React commits during dismissal and staged release. Clearing it alone still missed a frame in two of three probes. One layout read after changing the column applied it before the next observation. The other pages still return one column per frame. The work ends when release finishes.
- The eighth close case seeks to the last page, closes, seeks to the first on the first observed frame and verifies both pages were reached. Every Grid case now requires all 12 playing pads from the first frame. The check retains both visibility options. On the pinned package, the added case failed in 2 of 122 frames under Chromium 1248. Three separate jump probes on the candidate found no skipped pads in 36 frames. The scheduler checks, workflow and original close actions are unchanged.

### Follow-up results

- AC4/A4. Three consecutive Chromium 1248 runs passed all eight packed close cases at 375 × 812. These include double Escape and disabling Full View in both directions. The full Chromium 1254 suite passed scroll, display, focus, playback, accessibility and the same eight cases.
- AC3/A3. The full suite rejected the delayed close at 143 ms late. At 1,024 pads 1×, Grid close had 54–80 ms spare and close after switching to Grid had 63–77 ms spare. At 64 pads 4× those ranges were 49–61 and 35–62 ms. The warm change to Notation was on time at 1× and 41–51 ms late in one burst at 4×. These results do not clear the cold, stress or intermittent Grid risks below.
- A7. All ten commands passed with 414 tests and the same two AuthModal lint warnings. Static entry 30,504 of 30,716 gzip bytes. The local packed fixture below matches the verified library. I left the HTTPS service alone. This follow-up used Chromium only. Phone audio, safe areas and Android Back still need device checks.
- Cleanup and scope. I dropped the prototype's `:has()` selector and found each page from its playing pad. I kept the diagnostic layout read out of the assertion. Verification passed on that code. Only `parkPads.ts`, `useFullView.ts`, `player-embed.check.mjs` and this return changed since 7f0363e. The diff passed whitespace checks.

## Verify with

```bash
export NODE_PATH=$HOME/piano-invaders/node_modules
export PLAYWRIGHT_CORE_PATH=$NODE_PATH/playwright-core
export CHROMIUM_PATH=$HOME/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell
npm ci && npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route
```

## Proof of done before the C3 follow-up

Player code e405750, tests bff7524, Chromium headless 1254. The only changes since the first timing comparison moved the SVG copy to the player so it doesn't retain the dialog, supplied all pages for preview counts and kept the preview if playback pauses behind the dialog. Final results below take precedence.

- AC7 and A1. Chromium passed axe with target-size on (the score SVG contrast exclusion is unchanged), opt-out, chrome none and loading checks. The complete Chromium pack suite passed in isolation, including playback, focus, page keys, history, Strict Mode, removal and host audio. WebKit coverage in this round was focused on following and forced exits. The full cross-browser and Firefox runs are from the previous return and review.
- AC1, AC2 and A8. The Grid row layout and focus code are unchanged. The revised follow test waits for Grid to scroll with pads in the playing row. It failed on the pinned build in 293 of 298 frames and passed in Chromium at 375 × 812 and 812 × 375. In a separate desktop WebKit 2359 run I played in Notation, tapped Grid and returned to Notation. At steps 67–165 the landscape line stayed at y=71–72 as scrollTop grew from 288 to 696. In portrait the line stayed visible down to the last rows. The initial WebKit run exceeded 15 seconds waiting for all visible Grid rows.
- AC3 and A3. See timing below. Browser submission times measure scheduling, not audible output. The 50–91 ms Paged exception in the main spec only covers a slow close after a page turn and a change to Notation.
- AC4 and A4. Chromium's seven close cases passed, including no missing frames in either direction on double Escape and disable. WebKit also returned with the same scrollY on double Escape and disable in both directions (1349 and 1497). Android Back still needs a phone.
- AC5 and A5. Packed Chromium with 2 players, delay and failure of the font request. Close returned to playing Grid with Notation still pressed. The other player rendered a score. Stop displayed the selected score. In minimal chrome, both views followed seeks to 0, 48 and 96 on the prepared score. Stop restored the toolbar and the selected layout. The shared font loader still applies. No cross-player wait was added.
- AC6 and A2. Packed npm 0.3.0 versus candidate, stock rock, 264/320/375/500/768 px. Identical heights for full (410/362/362/362/328) and minimal (274/274/274/274/290). The earlier broken build grew 48 px at 520 per the previous return.
- A6. Prior proof in the linked return covers all four paint comparisons. The last review saw 128 of 128 within 50 ms at 1×. I did not rerun the full paint trace matrix. This round leaves Grid painting and audio alone.
- A7. 30,415 gzip bytes of 30,716, scoped CSS, SSR and pack smoke passed. 414 tests passed. Lint has two existing AuthModal hook warnings. The iframe route tests passed. No changes outside T1 and its handoffs. The cleanup pass removed the global queue and stale two-score comments and simplified the delayed-close negative. `git diff --check main...HEAD` passed.

## Preview after review only

The packed host is at `node_modules/.drumlet-r4/candidate/dist` under the worktree above. Its entry matches the verified library. The fixture is temporary and npm ci removes it. To regenerate into an empty local folder from this branch after building the library, run this in the repo root.

```bash
node --input-type=module -e "import {withPackedHost} from './scripts/pack-smoke.mjs'; import {cp} from 'node:fs/promises'; await withPackedHost(dir => cp(dir + '/dist', 'drumlet-0023.local', {recursive:true}))"
```

After review, if the lead's service still serves `~/.local/state/drumlet-0023-preview`, refresh the static files with `cp -a drumlet-0023.local/. ~/.local/state/drumlet-0023-preview/`. Recheck the served asset names. I did not run that copy. Check the sound, safe areas and Back on real phones before release.

## For GBrain

The lead can record that sampling through the next note after actual restoration caught stalls a fixed timing window missed. The prepared SVG and its step positions allow the player to show the playing line without a second engraving.

## Packed check before the C3 follow-up

The unchanged `npm run check:embed` passed on bff7524 in isolation. The delayed close failed as expected at 166 ms late. The judge required at least three qualifying trials per action. No opening long task was observed. The range below is ms spare, except the last column, which shows peak lateness with at most one burst.

| Pads and slowdown | Open | Close | Close after Notation | Change to Grid | Close after Grid | Warm Notation lateness |
|---|---|---|---|---|---|---|
| 1024 at 1× | 66–82 | 17–65 | 54–78 | 54–81 | 44–63 | 0–73 |
| 64 at 4× | 36–58 | 2–63 | 32–63 | 57–78 | 55–65 | 49–68 |

## Timing and open questions

Results are from packed Chromium at 375 × 812 and 200 BPM on a shared machine. Numbers are peak submission lateness in ms. Negative means early. Each comparison row is one cold and one later switch per build. Switch time starts at the Notation tap and includes 1.2 s after the modal SVG appears. Close includes 1 s after removal. These measurements include the engine loading. The CI gate separately tests the warm switch and both close directions.

| Pads and slowdown | 0.3.0 inline cold / warm | Full view cold / warm | Full view late bursts cold / warm | Close cold / warm |
|---|---|---|---|---|
| 64 at 1× | 887 / −35 | 573 / −78 | 3 / 0 | −77 / −78 |
| 64 at 4× | 3404 / 222 | 2468 / 109 | 3 / 1 | −65 / −63 |
| 1024 at 1× | 963 / 42 | 400 / −10 | 2 / 0 | −71 / −63 |
| 1024 at 4× | 3073 / 642 | 4262 / 617 | 5 / 2 | 124 / 269 |

- The 64 at 4× cold control had only 33 ms spare. Both 0.3.0 controls at 1024 at 4× missed the 40 ms margin too. Those numbers are descriptive. The shared machine load varied. The final stress case overlapped package setup. These comparisons do not prove a performance improvement.
- One cold switch can have several bursts separated by early notes while the engine starts. The count was 3, 2, 1 and 4 in the 0.3.0 column, in table order. The accepted one-skip limit is **not proven cold**. The 1024-pad 4× stress result also exceeds it warm and had late closes. These are Endless measurements, outside the Paged exception. There is no second engine call for the inline score. Moving the engine off the main thread remains S55.
- Grid timing varied too. A focused run at 1024 at 1× caught two notes less than 1 ms late on Close. A whole run caught 35 ms on that action. Another whole run reached 64 at 4× and caught 25 ms on Close after changing to Grid. Six isolated 1024-pad Grid open/close pairs had no late notes, with at least 41 ms spare. The judge remains strict for every usable trial. A clean run cannot rule out these failures.
- **Owner decision before merge.** The two original warm targets can reuse notation without the recovered coordinator's second engraving. Keep this draft pending review of cold startup and the heavy slowdown case. If single-burst timing must hold there, defer release for S55. Do not extend the Paged exception implicitly.
