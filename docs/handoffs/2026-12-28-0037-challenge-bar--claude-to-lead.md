# Handoff: 0037 — Play a challenge by tapping the pads (claude → lead)

- **Date:** 2026-12-28
- **Type:** return
- **Ledger:** 0037 · **Brief:** [lead to claude](2026-12-28-0037-challenge-bar--lead-to-claude.md)
- **Branch:** orch/0037-challenge-bar
- **PR:** https://github.com/PepperHorn-Group/drumlet/pull/77
- **Status:** open

## Fix round 5 (review of c4bd5ad)

- **Outcome:** both points are fixed. #80 hasn't merged, so `main` isn't merged again.
- **Code tested:** `268ebac85f7034daa17765589ad48dbc7dd57b6a`. Later commits touch only docs.

### What changed

- **First-beat window.** Pads tapped before the rhythm's timer fires are kept with their time on the audio clock, and judged once the start is known. The start is the count-in's planned one. A tap up to 100 ms before the first beat is heard counts and an earlier one doesn't, however late the timer is.
- **Late rhythm.** If the timer comes after the planned start, the whole rhythm now starts then, and the scoring moves with it. Before, only the first note was late and the scoring stayed on the plan.
- **`waitForSounds`.** The session has an `AbortController`, which replaces the session number. When the session ends, the pending pause is cleared and the wait settles. The signal is also checked before every load and after every answer, so nothing loads after Stop, Escape, the timeout or an unmount.

### Every other await and timer in `usePluginSession.ts`

I read each one for work that carries on after the session has ended. None needed a change.

| Where | After the session ends |
|---|---|
| `startAudioCapture` | A microphone that opens late is stopped at once. An error is ignored. |
| `waitForSounds`, its pause and 20 s timer | Fixed above. The 20 s timer is cleared when the wait settles. |
| `startCountIn` | It can still schedule its clicks if Stop comes while the audio context resumes. They go to the session's own output, which Stop has disconnected, so they're silent. The session check after it stops the rest. |
| "Getting ready…" timer | Cleared by `endSession`. |
| `waitUntil` timers: rhythm start and score | Cleared by `endSession`. `finalizePluginRun` also needs a live session. |
| `silence`, 40 ms after Stop or Start | Runs on by design. It stops notes that are still sounding and resets the volume. It loads and starts nothing. |
| `createMutableEngine.ensureRunning` | Only resumes the audio context. |
| `fail` | Does nothing if the session has ended. |
| `handleRetryPlugin` | Starts a new session, which ends the previous one first. |
| Unmount | Runs `endSession`, so all of the above applies. |

### Evidence

- **Tests that fail on c4bd5ad.** Taps at −110 and −90 ms with the timer 95 ms late, with 0 and 80 ms of delay: only the second counts. The rhythm 200 ms late: all four notes play and score 100%. No request after Stop in a pause or after an unmount. With the real audio engine, Stop in a pause and then a dropped sample: the pad plays the new sample. A test for Stop while a request is out passes on both.
- **Browser, production build, headless Chromium 1248.** A key handled before the rhythm's timer and stamped 90 ms early counts, and one stamped 110 ms early doesn't, with 0 and 80 ms of delay, twice each. On c4bd5ad the 90 ms ones are lost. A 4/4 challenge from the count-in to the score, Stop and Escape in a pause, Retry, the held sound file and the fake microphone pass.
- **Verify.** Typecheck, build, `build:lib` and `verify:lib` (30,706 of 30,716 bytes) pass. Lint has 0 errors and the same 2 warnings. 573 tests pass in 37 files.
- **Not tested:** as in round 3.

### Follow-ups, from reading other files

- `useAudioEngine.ts`: a sample dropped while the track's old sound is still loading isn't loaded, because the engine skips a track that's loading. The pad plays the old sound until the next Play. This can happen without a challenge, as on `main`.
- `audioFollowCore.ts`: if the microphone opens and the audio context then fails to resume, nothing stops the microphone.
- The microphone is still listened to only from the rhythm's timer, so a late timer can miss an early first hit there.

## Fix round 4 (review of dca6483)

- **Outcome:** both items are done. #80 hasn't merged, so `main` isn't merged again.
- **Code tested:** `80628644110dcff7d28276c1dd6d825dcacca831`. Later commits touch only docs.

### What changed

- **Silent scored run (P2).** `loadTrackInstrument` gives null for a sound that's already loading, and the app took that as ready. A run now asks again every 0.1 s until every sound it needs is there. After 20 s it takes the failed-load path: unlock, settings, message. Stop and Escape work while it waits. The fix is on the app's side, so the player's entry is still 30,706 of 30,716 bytes.
- **"Getting ready…"** shows in the bar when the microphone or the sounds take longer than 0.3 s, and is announced once. A normal start is faster, so it doesn't flash.
- **First beat (finding 1).** Left as built, on the lead's decision: a tap up to 100 ms early on the first beat counts, because every other beat accepts early taps too. A test showed that the limit was 100 ms plus the reported output delay. A tap 110 ms early counted with 80 ms of delay. I added one line to `recordPadEvent` that keeps it at 100 ms. The microphone path is unchanged.

### Decisions

- **Only the sounds a run plays are needed.** A muted or empty track no longer holds up or fails a run.
- **A sample file that's gone stops the run at once.** Sample files aren't saved, so after a reload such a track has no sound, and waiting can't help. The message names the track and says to drop the file again or mute the track. Before, it was silent and scored.

### Evidence

- **Tests.** `appChallengeSounds.test.tsx` (new) runs the app with the real audio engine and a held sound request: released after 7 s, never released, and stopped while waiting. All 3 fail at dca6483. Taps 90 and 110 ms early are tested with 0 and 80 ms of delay.
- **Browser, production build, headless Chromium 1248.** With the snare's file held: no click while waiting, then the count-in, 8 of 8 notes, the score and a Retry with 8 more. With the file never released: the message after about 20 s, then a new try and Stop. "Getting ready…" fits at 320 and 390. The 4/4 count-in to the score, Stop in a pause, Retry and the fake microphone pass again.
- **Verify.** Typecheck, build, `build:lib` and `verify:lib` pass. Lint has 0 errors and the same 2 warnings. 566 tests pass in 37 files.
- **Not tested:** as in round 3.

### Follow-up

- A dropped sample belongs to the track on one page. Pages added earlier can have their own track ids, so a run over several pages can now ask for the file on a page where the track is silent. The message doesn't name the page.

## Fix round 3 (review of 9d97684, and the two-bar count-in)

- **Outcome:** both P2 findings, the mute line and the count-in are done.
- **Code tested:** `42a9378772786ad8861af029260ba2a404dfeaca`, with `origin/main` merged at f7cb692 (#78 and #79 included). Later commits touch only docs. Only CHANGELOG.md conflicted, and I kept both sides.

### Findings

- **Sample drops (P2).** `handleDrop` checked the lock only after decoding, so a file still decoding at Stop changed the track, and one whose decoding ended in the run vanished. A drop during a session is now refused at once with a message. If a session starts while a file is decoding, a message names the file and says to drop it again. I chose that over holding the file, because by the end the track or page may be gone and the person may not expect the change. The track is found by id, so a reorder or removal while decoding can't change another one, and a message says when the track has gone. The message stays until 6 s after the session ends.
- **Errors before the run (P2).** Only the microphone and the sounds had a catch. Now everything from the moment the session takes the transport until the rhythm starts goes through the same path: unlock, stop timers and sound, bring back the window. The message is "The sound didn’t start. Start again, or reload the page if that doesn’t help."
- **Mute.** Above Start, the window says "A track you mute during a run still counts towards the score."

### Two-bar count-in

- **One plan.** `planCountIn` in `src/plugins/countIn.ts` (new) returns the counts, their times and accents. `startCountIn` schedules the clicks from it and `useCount` (new) draws from it.
- **Clock.** The number follows the audio clock minus the output delay that's used for scoring, so it changes when the click is heard. The rhythm starts exactly two bars after the first click.
- **Picture.** `CountInNumber.tsx` (new) is a popover, so it also lies over the full view. It takes no taps and has no place in the layout.
- **Bar.** The small number is gone. The bar has the mode, the time left and Stop.

Pictures of "2" in its pause and of the last "4", at 390 and 1280 in both themes, are in `~/.local/state/drumlet-0037-preview/shots/count-*.png`.

### Decisions

- **The microphone and the sounds come before the count-in.** They used to come after it, which would have put a gap or a permission prompt between "4" and the first step. The bar shows no count while they load. This settles round 1's follow-up about the microphone prompt.
- **A tap on the first beat counts even if the screen lags.** Taps were ignored until React had drawn the run. Under load the first tap was sometimes lost, here and on 9d97684. How early a tap may be is under round 4.
- **5/4 and 7/8** say 1 for the whole first bar, then count every beat, as you described.

### Files beyond the brief

`src/plugins/audioFollowCore.ts`, `modePlugins.ts` and `runtime.ts` (one line, the unused `countInBars`), and the new `countIn.ts`, `CountInNumber.tsx` and `src/state/useCount.ts`. None of the count-in is in the player. Its static entry is 30,706 of 30,716 gzip bytes.

### Evidence

- **Tests that fail on 9d97684.** Dropped during a run, decoded during a run, track moved, track gone, sound that doesn't start (in the app, and in the hook at once and later), session that can't be made, mute line, rhythm two bars after the first click in 4/4, 3/4, 6/8 and 12/8, numbers with their clicks, Stop in a pause, and a tap on the first beat while the screen lags.
- **Counts.** `countIn.test.ts` checks numbers, times, accents and length for all eight entries of `TIME_SIGNATURES` at two tempos.
- **Browser, production build, headless Chromium 1248.**
  - Count-in to score in 4/4, 3/4 and 12/8: every number is drawn within two frames of its click being heard. That took 3 to 65 ms in the last 4/4 run and up to 200 ms in earlier runs, with a load of about 55 on 12 cores.
  - Stop and Escape in the pause after "2": silent (peak 0.0000), number gone, groove unlocked. After Stop, a new run and a Retry reached the score.
  - Announcements: the start, "Last beat." and the score, once each.
  - Nothing on the page moves between the settings, the count-in, the run and the score, at 390 and 1280.
  - Pads sound under the number: 8 of 8 in the count-in and the run, all scored, in all 12 cases of mode, size and Play mode.
  - It shows over a full view opened in the count-in. It pops, and doesn't under reduced motion.
  - The drop cases, an error thrown by the first click, and the fake microphone pass.
- **Checks that failed under load.** The scoring checks, which press a key as each note sounds, missed notes in some runs of both this branch and 9d97684. After the first-beat fix, 11 of 12 passed; the other missed the last note.
- **Which build.** The mode, layout and full view checks ran on builds from just before the last edits (first-beat taps, or how the dropped file's page is looked up). On the tested commit I reran 4/4, Stop in a pause, the drops and the error, and all unit tests.
- **Verify.** Typecheck and build pass. Lint has 0 errors and the same 2 warnings. 554 tests pass in 36 files. `build:lib`, `verify:lib` and `app-full-view.check.mjs --behaviour` pass.
- **Not tested:** `check:embed` (its timing part can't pass at this load, so CI has to), a real phone, Bluetooth, a real microphone, a screen reader, WebKit and Firefox.

## Fix round 2 (review of 2b06dbd)

- **Outcome:** all three items are fixed.
- **Code tested:** `08ed4803da803181fdc9d1d6b94b055087a654fd`. Later commits touch only docs. GitHub reported no conflict, so `main` isn't merged again.

### The groove is locked during a session (P2, both findings)

**Cause.** A run plays and scores a copy of the groove made at the start, while the app went on editing the live one. The run also remembered which page it had last shown, so it didn't notice when a change of view or a page key moved it.

**Fix.**

- **One guard.** `SequencerContext.tsx` holds the lock. While it's on, the reducer ignores every action except mute, volume and the run's own page changes. That covers edits, undo, redo, loading, Chain and pages, whichever button, key or dialog they come from.
- **The run sets it.** `useRunTransport` turns it on when a session takes the transport and off when it gives it back, so the score, Stop, Escape, Space and errors all unlock it.
- **Controls.** `GrooveLock.tsx` (new) wraps the controls that change the groove. It makes them `inert` and half strength, and it has no box, so nothing moves. Cells, step numbers and track names are inert at full strength.
- **Pages.** The run compares the page with the live one on every frame. When it ends it shows the page it started from, whatever the view is.
- **Dialogs.** The library, sound picker and delete dialog are hidden during a session.

**Decisions.**

- **Tempo is locked.** A run keeps the tempo it started with, so a change would only show a wrong number. The same goes for swing, humanize, meter, step value, solo and velocity levels.
- **Save, New, Import, Share, the theme button and the Pads/Edit button are locked too.** Most are in the header, which the bar mostly covers. Pads/Edit would take the pads away.
- **Mute** now silences a track during a run. Before, it did nothing until the next run. A muted track is still scored. A track that was muted at the start stays silent and unscored if it's unmuted.
- **Mute and volume work in Pads mode during a session only.** Outside one they still do nothing there, as on `main`.
- **Play is disabled in the count-in**, where it was already ignored.

**Two more gaps I found and closed.**

- The closed library waits below the screen, and Tab could reach it during a run. Loading from it would have stopped the run and replaced the groove.
- Closing a full view that was opened during a run put back the page that had been playing, so Retry could have used another page.

### The other two items

- **Tap guard.** The 0.7 s guard now starts only when a score appears.
- **Close button.** The X is centred. It was 11 px off.

Pictures at 1280: [light, microphone](2026-12-28-0037-challenge-bar--1280-light-locked.png), [dark, pads](2026-12-28-0037-challenge-bar--1280-dark-locked.png).

### Files outside my list

- App controls that needed the wrapper: `Grid`, `TrackRow`, `TrackControls`, `PageTabs`, `Transport`, `AppFullView` and `SequencerContext`.
- Shared with the player: `FullView.tsx` (wraps tempo and Loop), `EndlessGrid.tsx` (an optional `inert` prop) and one `@source` line in `src/player/styles/tailwind.css`. The player never sets the lock. Its static entry is 30,683 of 30,716 gzip bytes.

### Evidence

- **Tests that fail on 2b06dbd.** `appChallengeLock.test.tsx` (new) renders the whole app. All 9 of its tests fail there and pass now, and so does the new tap guard test.
- **Browser, production build, headless Chromium 1248.**
  - With the edit grid showing, clicks on every locked control in reach (59 at 390, 70 at 1280) and six shortcuts left the saved groove unchanged.
  - Paged to Endless and back, then key 2: page 1 throughout, and on Retry. On 2b06dbd it's page 2.
  - A Telephone run with the full view open across the end returns to page 1. On 2b06dbd it stays on page 2.
  - The position and size of about 300 to 390 elements are the same before the session, in the count-in, in the run and at the score, at 390 and 1280, with pads and with the microphone. The page doesn't scroll. Focus goes from the bar or Stop to the result.
  - Tab reaches only the controls that work. Endless still scrolls by hand.
  - A muted groove is silent (peak under 0.01).
  - A click on Pads / Keyboard about 0.45 s after a refused microphone works.
  - Pads 12 of 12. Stop, Escape, Retry, full view, late taps, scoring, page plans and microphone cases pass. The bar has no axe violations.
- **Verify.** Typecheck and build pass. Lint has 0 errors and the same 2 warnings. 524 tests pass in 35 files. `build:lib` and `verify:lib` pass, as do `app-full-view.check.mjs --behaviour` and `check:embed-route`.
- **`check:embed` doesn't pass here.** Its note-timing part reported notes submitted late, by up to 119 ms. The machine's load was 14 to 25 on 12 cores, and 2b06dbd fails the same part at that load (up to 105 ms), so this machine can't settle it. CI runs the check. With only the note-timing parts left out, the rest of it passes.
- **Not tested:** a real phone or microphone, a screen reader, WebKit and Firefox in this round.

### Follow-ups

- The closed library can be reached with Tab outside a session too, as on `main`.
- Mute, solo and volume look live in Pads mode but do nothing there, as on `main`.

## Fix round 1 (review of 20d215e)

- **Outcome:** items 1 to 5 are fixed. Finding 4 is recorded as accepted.
- **Code tested:** `5b7263cbdb91b5ea8344497d31af3934c7ea2405`, with `origin/main` merged at 3a844c8. The only later code change is the card colour below.
- **Merge:** only CHANGELOG.md conflicted. I kept both sides.
- **Shared files:** `playPosition.ts`, `useTransport.ts` and everything else the player and the editor use are untouched, so I didn't run `verify:lib`.

### What was wrong, and the fix

A run borrowed the groove's transport, guessed its start time, and used timers to stop it before the next loop. It now has its own small player, `src/state/useRunTransport.ts` (new), which wraps the transport in `App.tsx`. It plays the same list of notes that's scored, so it has nothing to play after the last one.

1. **Transport (P1).** From the count-in until the score shows, the run holds the transport. Play, Space and seeking don't reach the groove. While the rhythm plays, Space and the transport's Stop end the run, like Stop on the bar. In the count-in, and between the last step and the score, they do nothing.
2. **Swung note after Stop (P1).** smplr queues notes more than 0.2 s ahead, and its `stop` doesn't clear that queue. A run now submits each note 0.1 s before it sounds, swing included. Notes of the ordinary groove wait in `useRunTransport` until 0.15 s before, so starting a challenge can drop those too. Pressing the app's own Stop on an ordinary groove still leaves such a note, as on `main`.
3. **Scoring clock (P2).** The run sets its own start time, so there's nothing to guess. The first step counts from that time plus `AudioContext.outputLatency`. Missing, zero, negative, not a number or over 1 s counts as no delay. Pads, keys and the microphone share this. The run ends when the last step has been heard, or 150 ms after the last note if that's later, so a late last hit still counts. The player has no alignment of display and sound to reuse: nothing in `src` or `packages` read the output delay. The playhead of a run now allows for it too.
4. **Microphone (P2).** A refused, missing or busy microphone returns to the settings, with a message under Input that's also announced. A sound that fails to load does the same.
5. **Pages (P2).** `planPages` in `timeline.ts` makes the one list of pages. Paged is the selected page, looped. Chain goes through every page from the selected one. Endless and Telephone play every page from the first.

**Shared challenges.** The result is stored in the link and shown as stored. Nothing recomputes expected hits from it, and I found no other saved scores. A link opens on page 1, with Chain on if it has several pages, so Retry on an old link covers the same pages as before.

### Evidence

- **Failing on 20d215e, passing now.** I ran the new session tests against 20d215e's code, with the test setup adapted to its hook. 19 of the 38 failed there. They cover all five items, among them an extra loop when timers are late, 80 ms of delay, the 30 bpm swung note, each microphone error and each page plan. All 39 session tests pass now (one was added after).
- **Browser, production build, headless Chromium.**
  - Space and Play between the last step and the score: 4 notes played for a 4-note groove, and the transport stays idle behind the results.
  - Stop with a swung note a second away: no note started, peak 0.0000.
  - Pads pressed exactly as each note is heard: 100% with 80 ms, 0 and 30 s reported.
  - All four page plans: 100%, no misses or extras, with a different track id on each page.
  - Microphone: refusal, and an unsupported microphone, return to the settings. A fake microphone that hears each note 80 ms late scored 15 to 55 ms after the notes, as with no delay.
  - Stop and Escape in the count-in and the run, Retry, full view and late taps pass. Each next session played exactly 16 notes; one played 20 before.
  - Pads: 12 of 12 cases, 8 of 8 pads in the count-in and the run, all scored.
- **Two checks failed under load, and I traced it.** Keys pressed right after the page opened sometimes made no sound (2 of 4, twice, and 7 of 8 pads once). In a rerun with logging, the only silent keys were in the runs where the sounds were still loading. `previewSound` skips a track that's still loading. That is in `useAudioEngine.ts` and unchanged from `main`.
- **Verify.** Typecheck and build pass. Lint has 0 errors and the same 2 warnings in `AuthModal.tsx`. 514 tests pass in 34 files.
- **Not tested:** real Bluetooth or other delayed output, a real microphone, and WebKit in this round.

### Decisions made

- **Finding 4.** The bar may cover grid cells when the page is scrolled. Following playback must never put the row being played under it. Nothing scrolls the page by itself in a run today: Paged doesn't follow, Endless follows sideways, and notation follows line by line only in the full view, which covers the bar. Recorded in DESIGN.md.
- **A run keeps the tempo and notes it started with.** Changing them during a run used to change the sound but not the score.
- **Humanize.** Notes are scored at the moved times they play at.
- **Solo.** Tracks that a solo silences are no longer expected.
- **Track ids.** Added pages give each track a new id, and hits on them were never expected. Rows now match across pages, as pads do.
- **After a run in Paged, the page it started from is shown again**, so Retry plays the same thing.

### Follow-ups

- A challenge done on one page of several, without Chain, shares its result, but the link opens with Chain on, so the other person's Retry covers every page. Fixing it means adding the page plan to the link format.
- A run that starts while sounds are still loading plays without those tracks, because `loadTrackInstrument` returns early for them.

### Addition: mode cards in the dark theme

Tested at `88de6f309523353a1c2b52b2cef0693681261cab`.

- **Fix.** The mode cards in `PluginModal.tsx` use `bg-card` in place of `bg-white`. The card names had a contrast of 1.24:1 in the dark theme, and axe no longer reports them. Pictures at 390: [before](2026-12-28-0037-challenge-bar--390-dark-window-before.png), [after](2026-12-28-0037-challenge-bar--390-dark-window-after.png).
- **The other fixed colours.** `bg-white` was the only one that ignored the theme. `gray-50`, `gray-100` and `gray-200`, which includes the cards' hover, already come from the theme's surface colours, so I kept them. White text on `sky` is the same in both built-in themes.
- **Light theme.** Pictures of the window before and after are identical, pixel for pixel: settings, Telephone with Audio and results at 390 and 1280, and hover at 1280.
- **Still low in the dark theme.** Grey text on grey buttons is 3.93:1 and white on `sky` is 2.23:1. Both come from the palette, which is the owner's to change.
- **Verify.** Typecheck and build pass, lint has 0 errors and the same 2 warnings, and 514 tests pass. I didn't rerun the session browser checks, because only a colour class changed.

## Return (round 1, at da77a77)

Parts of this are out of date. Where it differs from the section above, that section is right.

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

`~/.local/state/drumlet-0037-preview/build/` holds a production build of `268ebac85f7034daa17765589ad48dbc7dd57b6a`: this branch with `main` at f7cb692. I made no merge worktree.

### Not tested

- A real phone, a notch, a real microphone, or a screen reader.
- Clicks by ear. The unit tests check that nothing is cut off before it has faded.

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

- The first beat sounds about 0.1 s after the count-in leads you to expect it, because the transport starts that much after Play.
- The app header is wider than an 812 px screen, by 369 px on `main`, so the page scrolls sideways.
- A result that arrives while the full view is open waits behind it until the view is closed.

### For GBrain (lead to promote)

- smplr 0.20: `Sampler` without `decayTime` has no release time, so `stop()` on a sounding note throws, and `stop({ time: 0 })` clicks. Fade `instrument.output.input.gain` first.
- smplr 0.20 queues notes more than 0.2 s ahead, and `instrument.stop()` leaves that queue alone. Hold notes back and submit them later if they may need cancelling.
- Under load, headless Chromium's audio clock and `setTimeout` drift apart by up to 0.5 s. End anything musical by `AudioContext.currentTime`.

GBrain pages read: projects/drumlet.
