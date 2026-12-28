# Handoff: 0037 — Play a challenge by tapping the pads (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0037 · **Brief:** [lead to claude](2026-12-28-0037-challenge-bar--lead-to-claude.md)
- **Branch:** orch/0037-challenge-bar
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/77
- **Status:** open

## Return

- **Outcome:** partial. Everything asked for works. One gap: the window still has serious colour contrast violations in its existing palette, which I left alone (see the accessibility entry).
- **Code tested:** `da77a7717a4532ef54baa4a2b21ba6ddc624af17`, with `origin/main` merged at 75170a4 (#68, #74 and #75 included). Later commits touch only docs. After #75 merged I reran verify, the light layout and axe checks, and Rhythm Challenge's pad checks. The other browser checks ran on `215d661`, whose own code is the same but which lacks #75, a change of colours.
- **What changed**
  - `src/components/ChallengeBar.tsx` is the bar. `PluginModal.tsx` shows it in place of the window and backdrop from the count-in to the end.
  - `usePluginSession.ts` has `stopPluginSession`, and the rhythm and scoring clock fixes you approved in the thread.
  - `App.tsx` passes the two new props, and hides the save prompt during a session because it lay over the pads.
  - DESIGN.md has a decision row, and CHANGELOG.md has entries.

### Proof of done

Browser checks ran on the production build in headless Chromium 1248, with everything but the app and Google Fonts blocked. The baseline is a build of `54720df`, `main` before this work. The check scripts are not in the repo, because `scripts/` isn't in my files.

- **Every pad, from the count-in to the end — pass.** 8 pads, in each of Practice Follow, Rhythm Challenge and Telephone, by touch at 390 × 844 and by mouse at 1280 × 800, starting in and out of Play mode. In all 12 cases 8 of 8 sounded in the count-in, 8 of 8 in the run, and 8 were scored. On the baseline all 12 fail: the first tap closes the window and 7 of 8 sound.
- **Keyboard and microphone — pass.** A, S, D and F sound in the count-in and the run, and score. With a fake microphone that hears a burst on each note, the hits were timed 30 to 68 ms after the notes in two runs, against 125 to 133 ms on the baseline. The microphone track ends with the run and on Stop.
- **Stop and Escape — pass.** Each was tried in the count-in and in the run: no score, the Loops setting kept, silence from 1 s after (peak 0.0000; I didn't measure the first second), and a new session started at once ran to a score. On the baseline, closing the window in the count-in leaves its clicks sounding (peak 0.116).
- **No page jump, nothing needed covered — pass.** Scroll position and grid position were identical before, in the count-in, in the run and after Stop at 320 × 568, 390 × 844, 812 × 375 and 1280 × 800, in both themes. At the top of the page the 53 px bar covers only the app header. When the page is scrolled it covers whatever is under it, like any fixed bar.
- **Result window, share link, Retry — pass.** Retry shows the bar again and plays all 16 notes. The share link is there and Done closes the window.
- **Focus and announcements — pass.** The three announcements were "Practice Follow is starting. Count-in.", "Last beat." and "Practice Follow finished. 0%." Focus goes to the bar with pads and to Stop with the microphone, then to the result.
- **axe — bar: pass. Window: fail, existing colours.** The bar has no serious or critical violations at the four sizes in both themes. The window has only `color-contrast`: `muted` text and white on `sky`. In the light theme with Practice Follow, the settings have 6 at 390 and 1280, the same as the baseline. The results have 16 and 12, against 0 and 6, because the baseline's results were partly off the screen, where axe can't judge them. DESIGN.md sets those colours, so changing them needs the owner. I fixed the window's one critical violation, an unnamed Close button.
- **Full view, after merging #68 — pass.** With a session running and the full view open, pad keys play, the first Escape closes only the view, and the second stops the session.
- **WebKit 2359 — quick pass.** Pads, a run, Retry and Escape worked without errors at 390, before the last timing change. With reduced motion the progress line is hidden.
- **Unit tests.** 22 new tests. Run against `main`'s `usePluginSession.ts`, all 12 session tests that existed then failed, including your four cases: ends by itself, Retry, started while playing, and Play during the count-in. I added three more afterwards, for tempos of 20, 120 and 300, and didn't run those against `main`.
- **Verify.** Typecheck passes. Lint has 0 errors and the 2 warnings in `AuthModal.tsx` that aren't from this branch. Build passes. 488 tests pass in 34 files.

Screenshots: 390 [light](2026-12-28-0037-challenge-bar--390-light-run.png), [dark](2026-12-28-0037-challenge-bar--390-dark-run.png) and [count-in](2026-12-28-0037-challenge-bar--390-light-count.png); 1280 [light](2026-12-28-0037-challenge-bar--1280-light-run.png) and [dark](2026-12-28-0037-challenge-bar--1280-dark-run.png).

### Preview

`~/.local/state/drumlet-0037-preview/build/` holds a production build of `da77a7717a4532ef54baa4a2b21ba6ddc624af17`: this branch alone, which includes #68, #74 and #75 through `main`. I made no merge worktree.

### Not tested

- A real phone, a notch, a real microphone, or a screen reader.
- Clicks by ear. The unit tests check that nothing is cut off before it has faded.
- The end of a run on an overloaded machine. The rhythm stops 12 to 75 ms, depending on tempo, before the next loop is submitted. If a timer is later than that, the loop's first hit is faded out in about 40 ms and may be faintly heard. At a load of about 30 on 12 cores, 8 of 8 runs in one check never submitted it. In a later check with several browsers at once, 1 run did.

### Decisions made

- **Rhythm fix (approved by the lead).** A run stops the groove and starts it from the first step. The scoring clock starts at the first note, about 0.1 s later than before, so a pad played with the sound now rates as perfect: 100% in the unit test, against 25% on `main`. Scores will be higher than people are used to. Pads up to 0.1 s early on the first beat now count as early, not as on time.
- **Runs end by the audio clock.** Under load, timers ran up to 0.5 s ahead of the sound and cut a run short.
- **Fading.** smplr's own `stop` cuts kit samples dead, or throws if they're already sounding. Stop fades the instruments over 30 ms first.
- **Count-in clicks.** They are scheduled together and can't be cancelled, so each session gets its own output that Stop disconnects, through a small `Proxy` on the audio context. It would be simpler inside `audioFollowCore.ts`, which isn't mine.
- **Settings.** The window used to reset its settings whenever it returned to setup, so Stop would have lost them. Now only picking another mode resets them.
- **Taps after the end.** For 0.7 s after the window returns it ignores taps, or a last tap meant for a pad would close it and lose the score. Keys still work.
- **Opening Plugins during a session** ends that session, now that the button can be reached.
- **Window height.** On a phone the share link pushed the score and buttons off the screen (Retry was at 1549 px on an 844 px screen). The window now fits the screen, and the link scrolls in its own box.

### Out-of-scope issues found

- If the person refuses the microphone, the session waits for ever. The bar stays on "Count in 1" until Stop. From reading `startAudioCapture`, not tried.
- Scoring expects every page in order (`buildExpectedHits` in `src/plugins/timeline.ts`), but Paged without chaining repeats one page. A challenge on a pattern with several pages can't be scored fairly there. From the code, not tried.
- The first beat sounds about 0.1 s after the count-in leads you to expect it, because the transport starts that much after Play.
- The app header is wider than an 812 px screen, by 369 px on `main`, so the page scrolls sideways.
- A result that arrives while the full view is open waits behind it until the view is closed.

### For GBrain (lead to promote)

- smplr 0.20: `Sampler` without `decayTime` has no release time, so `stop()` on a sounding note throws, and `stop({ time: 0 })` clicks. Fade `instrument.output.input.gain` first.
- Under load, headless Chromium's audio clock and `setTimeout` drift apart by up to 0.5 s. End anything musical by `AudioContext.currentTime`.

GBrain pages read: projects/drumlet.
