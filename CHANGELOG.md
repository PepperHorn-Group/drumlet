# Changelog

All notable changes to Drumlet are documented here.

## [Unreleased]

### Changed

- The app's Paged view is now Vertical. It shows every bar down the page, up to four
  to a row where they fit, and you can edit any of them. Tabs scroll to their bar,
  and the page follows the music until you scroll away or edit another bar. Undo
  leaves the bar you're on selected. The full view and notation show the whole
  groove from Vertical, starting at the selected bar. Embeds and the player still
  show one bar at a time.
- The app, the player and the editor say "Bar 3" where they said "Page 3", or
  "Bars 5–6" when a tab holds two bars. The numbers follow on after a bar is added
  or removed. Names of your own, such as "Verse", stay. Saved grooves and share
  links don't change.
- The full view and the player's Paged view count bars from the start of the groove
  when they show only part of it, in the grid and in notation. Notation shows no bar
  numbers when a tab holds part of a bar, because its bars run on across tabs.
- The light theme is white with a hint of light blue instead of cream, in the app,
  the player and the editor. Unlit pads are cool too. Dark is unchanged.
- Names, icons and key hints on the challenge tap pads can be read in dark themes.
  They are black or white to suit the pad, as in light themes.
- A muted track is dimmed the same way in Paged, Endless, the player's grid and the
  full view. Its letters stay readable and its mute button keeps its full strength.
  Endless tells screen readers that a track is muted.
- Endless draws a line at every bar, in the app, the player and the editor. A row
  of dots under the grid replaces its scroll bar, one for each bar or group of bars.
  The ones in view light up. Tap or drag along them, or use the arrow keys, to move.
  They hide while the groove plays, until you touch, point at or scroll the grid.
- The music stays in its bar when you remove another bar, undo or redo while the
  groove plays. In Endless it used to jump to a different bar.
- Playback follows the groove again when you scroll the strip and then press Play.
  Three or more scroll movements used to stop it.
- Mute, solo and velocity on each track are rubber buttons like the pads. They push
  in under your finger, stay in while they're on, and light up all over. Velocity
  is up and unlit at 1 level, softly lit at 3 and fully lit at 7, and screen
  readers hear its level.

### Added

- `@pepperhorn/drumlet-player` 0.4.0 has a Full view button. It opens the groove
  over the whole page in rows that follow the playhead, in Grid or Notation, and
  playback carries on. Pass `fullView={false}` to leave the button out.
- `@pepperhorn/drumlet-player` 0.4.0 keeps Verovio below 6.5.0, which drops the
  option that loads the Petaluma score font.
- `@pepperhorn/drumlet-player` 0.4.0 puts the Play button's light back in its
  top right corner.
- `@pepperhorn/drumlet-player` 0.4.0 waits at most 2 s for slow drawing when
  the full view closes. Pressing Close again closes it at once.
- `@pepperhorn/drumlet-player` 0.4.0 keeps the full view for about 0.35 s after
  Close is pressed, so a double tap doesn't press what's behind it.

- `@pepperhorn/drumlet-player` 0.3.0 exports `DrumletEditor` and
  `createBlankGroove` from `./editor`. Edit v4 grooves by touch or keyboard,
  hear changes during playback and undo up to 50 edits. The host saves the result.

- `@pepperhorn/drumlet-player` 0.2.0 accepts stored v4 payloads and can share a
  host's audio context and playback controls. Its Node-safe `./codec` export
  validates patterns, converts share links and exports all 98 stock rhythms.

- `@pepperhorn/drumlet-player` 0.1.0 packages the read-only React player under
  MIT with acoustic1 samples, three chrome presets and optional notation.
- Endless grid and notation views show the whole groove in one horizontal
  strip. The app can switch between Paged and Endless.
- CI checks the packed package and iframe embed. Matching `player-vX.Y.Z` tags
  run the same checks before publishing to npm with provenance.

### Changed

- While Practice Follow, Rhythm Challenge or Telephone counts in and runs, the
  plugin window shrinks to a slim bar at the top, so you can tap the pads. The
  bar shows the time left and Stop. Escape stops too.
- A challenge counts in for two bars, with a large number over the grid that
  changes with each click. In 4/4 it goes 1, 2, then 1 2 3 4.
- The full view draws square pads, the same size in every row, and centres them
  with the track names on wide screens. A bar too long for one row splits evenly.
- Step pads look like thick rubber drum-machine pads in the app, the player and
  the editor. Unlit pads are warm rubber, and hits glow in the track colour.
  Letters turn black or white to suit the pad.
- Notation is engraved in a web worker, so notes keep going while a score is
  drawn. If the worker can't run, the score is engraved in the page as before.
- Standard iframe embeds use the React player. Plugin and challenge embeds
  still open the app.

### Fixed

- A challenge always plays its rhythm, once through its loops and from the first
  step: on Retry, when the groove was already playing, and when Play is pressed
  during the count-in. Play and Space can't restart it before the score shows.
- Challenge scores are timed from the notes you hear, and allow for the delay your
  browser reports, such as on Bluetooth headphones. They were timed from about
  0.1 s before the first note, so playing with the rhythm scored as late.
- A challenge scores the pages it plays: the selected page in Paged, every page
  from the selected one with Chain, and every page in Endless and Telephone.
- In the dark theme, the plugin window's mode cards are dark, so their names can be
  read.
- If the microphone or the sound doesn't start, a challenge returns to its
  settings and says what to do. The microphone starts before the count-in.
- A challenge waits for its sounds before it counts in, and says "Getting ready…".
  If one doesn't load within 20 s, the settings come back with a message.
- Stop in a challenge also drops a swung note that hasn't sounded yet.
- The groove can't be changed while a challenge plays it, so what you see, hear and
  are scored on stay the same. Mute, volume, the view buttons and the full view
  still work, and the grid shows the page that's playing.
- A sample file dropped on a track around a challenge can't change the track
  afterwards or vanish. A message says it wasn't loaded.
- A challenge's settings say that a track you mute during a run still counts.
- The plugin window takes taps straight away after Stop or a microphone problem.
- A long share link no longer pushes a challenge's score and buttons off the
  screen.
- In the full view, a row that holds two pages dims a track only on the page where it
  is muted. The dot on a hit without dynamics sits in the middle of its pad.
- Letters on pads stay solid when a registered theme's pad colours are see-through.
  Its hover colour also works in browsers without relative colours.
- Changing the player's `groove` prop loads the new pattern, stops the previous
  groove if it was playing, and closes its full view.
- Package smoke tests reject builds older than shared source and data files.

## [0.1.4.0] - 2026-10-22

### Added
- **Must Have Grooves** — 98 stock rhythms (4–8 bars each) across 17 styles, from rock, funk and jazz to rumba, ballroom rhumba, bossa nova, samba and Afro-Cuban 6/8, at beginner and intermediate levels. Each loads as chained bars with a description and practice tip. Filter by level and style, or search. Acoustic grooves use the acoustic sample kit; electronic styles (house, techno, trap, synth-pop, reggaeton…) load on the TR-808 or LM-2.
- **Tabbed Library** — Must Have Grooves, Classic Grooves (the hit library and lessons), Kits and Your Library. The last tab you used is remembered.
- **Kits tab** — every sound patch in one place, with one-tap "Apply to all tracks" that re-voices the whole pattern and matches each part to the kit's nearest sound.
- **Save prompt** — after you change a pattern, a bar offers "Save to My Bank" (keeps a copy in your local library) or a `.drumlet` download.
- **Embeddable manifest** — `src/data/stockRhythms.json` plus a framework-free `stockRhythmToState()` loader so other sites can embed the grooves. Rebuild from source with `npm run build:rhythms`.

### Changed
- **Mobile portrait layout** — tighter spacing, a large tempo control with hold-to-repeat −/+, a bigger Play/Stop, 40px+ buttons, and a grid that fits a whole 16-step bar (two rows of 8) with full, readable track names.

## [0.1.3.0] - 2026-05-26

### Added
- **Pattern name + credit survive export/import** — `.drumlet` files now embed the song title and "by …" credit, so re-importing a file restores the header inputs instead of dropping them.

### Changed
- **Default track order is now Hihat → Snare → Kick** (top to bottom on the grid and stave) for both fresh patterns and the New pattern button. Hihat keeps its green, snare its orange, kick its red regardless of position.

### Fixed
- **Notation stave cutoff** — the clef and time signature on the first line were eating space inside the stave, so the last beat of a bar was rendered past the final barline. The VexFlow formatter now sizes against the stave's actual note area, keeping every note inside the bar.

## [0.1.2.0] - 2026-05-20

### Added
- **Add to Drumlet** button (signed-in users only) — saves the current pattern into your shared Drumlet library via the ph-apps Directus flows, scoped to your account server-side.
- **+ New pattern** button (desktop + mobile header) — clears the workspace and gives you a fresh 3-track kit (kick, snare, hihat, all TR-808) so you can start a beat without first deleting the default tracks.
- **Song "by" line in the header** — when a preset is loaded or you save to the library, the song name and credit ("by …" or "in the style of …") show inline next to the drumlet logo, with the credit link clickable.
- **Delete-track flow** — a trash icon next to the notation toggle arms delete mode. Pick any track to open a confirmation modal with a "Save first" shortcut (saves to your library if signed in, exports otherwise), a destructive "Delete track" confirm, and Cancel. Removes the track from all pages of the pattern.

### Changed
- **Notation toggle icon** — replaced the busy custom glyph with a simple note icon, swapping to a grid icon while notation view is active so the button always shows what you'll switch *to*.

## [0.1.1.0] - 2026-05-19

### Fixed
- Sign-in no longer surfaces the raw backend "An unexpected error occurred." message. Auth errors now show actionable text by failure type: a 500 reads "Something went wrong on our end. Please try again in a moment.", a rate-limited request reads "Too many attempts. Wait a minute and try again.", and an offline/unreachable server reads "Can't reach the server. Check your connection and try again."
- A transient server error or network blip while restoring a session no longer logs you out — the saved session is kept and re-checked on the next request instead of being discarded on the first hiccup.

## [0.1.0.0] - 2026-04-02

### Added
- **VexFlow notation view** — toggle between step grid and standard music notation for any pattern. Uses VexFlow 5 to render note values from the current page's tracks.
- **MPC pad mode** — full-screen touch pads for playing tracks live in challenge/performance mode. Accessible via a dedicated toggle in the header.
- **Mobile transport** — compact inline transport bar on small screens (play, BPM, mode toggle, overflow menu) so the sequencer is fully usable on phones without scrolling.
- **Full-width library slideout** — library now opens as a full-screen overlay sliding up from the bottom, with a responsive multi-column card layout (1→2→3 columns).
- **"In the style of" preset labeling** — drummer-category presets (Clyde Stubblefield, Bernard Purdie, Zigaboo Modeliste, James Gadson, Tony Allen, Stevie Wonder) now show each song as *"In the style of (Song Name)"* to make the educational intent explicit.
- **Note value control** — transport now exposes a note value selector (8th, 16th, triplet, etc.) for groove variation.

### Changed
- Play button now routes through `handlePlay` which ensures the AudioContext is running and all instruments are loaded before the sequencer starts — eliminates silent-on-first-play bugs.
- Cell preview sounds now schedule 10ms ahead (`currentTime + 0.01`) to avoid audio glitches on rapid tap.
- Instrument loading guard on cell toggle — preview sound only fires if the instrument is already cached, preventing errors on unloaded tracks.
- Source changes while playing no longer stop playback — instruments load in the background and come in silently once ready.

### Fixed
- AudioContext suspended state on iOS/mobile — `ensureRunning()` now correctly resumes the context after a user gesture.
- NaN audio scheduling errors eliminated by the instrument-ready guard before playback starts.
