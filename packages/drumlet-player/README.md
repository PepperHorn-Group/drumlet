# @pepperhorn/drumlet-player

A React drum groove player and optional editor with a pad grid, playback and notation. It
uses the same grid, audio engine and notation renderer as the Drumlet app.

## Install and use

```sh
npm install @pepperhorn/drumlet-player
```

React and React DOM 19 or later are peer dependencies.

```tsx
import { DrumletPlayer } from '@pepperhorn/drumlet-player'
import '@pepperhorn/drumlet-player/style.css'

export function Lesson() {
  return <DrumletPlayer groove="rock-basic-8ths" />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `groove` | `GrooveInput` | Required | Stock rhythm ID, share string, parsed `.dottl` project, v4 payload, `{ stock: string }` or `{ share: string }`. A share string is a bare code or a URL with a `#s=…` fragment. |
| `chrome` | `'full' \| 'minimal' \| 'none'` (`PlayerChrome`) | `'full'` | Selects the controls and whether playback is enabled. |
| `view` | `'endless' \| 'paged'` | `'endless'` | Endless shows all pages in one horizontal strip. Paged shows one page at a time. Full chrome can switch views. |
| `display` | `'grid' \| 'notation'` | `'grid'` | Initial display with full or minimal chrome. With no chrome, the prop controls the display. |
| `theme` | `'light' \| 'dark'` | `'light'` | Sets `data-theme` on the player root only. |
| `bpm` | `number` | Groove tempo | A finite override is clamped to 20–300 BPM. Full chrome can adjust the tempo locally. |
| `fullView` | `boolean` | `true` | Shows a Full view button in full and minimal chrome. Pass `false` to leave it out. |
| `audioHost` | `AudioHost` | Unset | Supplies the host's audio context and playback coordination. |
| `assetBaseUrl` | `string` | Versioned jsDelivr asset base | Base URL for kit assets. The player appends `/kits/`. |
| `className` | `string` | Unset | Extra class on the player root. |
| `onReady` | `() => void` | Unset | The groove has resolved and the player is mounted. Audio is still loaded on demand. |
| `onPlay` | `() => void` | Unset | Playback has started. |
| `onStop` | `() => void` | Unset | Reports an explicit stop, the groove ending, or another player taking over. |
| `onError` | `(error: GrooveError \| Error) => void` | Unset | Groove resolution or playback startup failed. |
| `onStep` | `(globalStep: number) => void` | Unset | Reports the current zero-based step across all pages during playback. |

Pass a React ref typed as `DrumletPlayerHandle` to call `play(): Promise<void>`,
`stop(): void` or `seek(globalStep: number): void`. Call `play()` from a user
gesture so the browser can resume audio. `play()` rejects if startup fails. The
methods do nothing before the groove is ready or with `chrome="none"`.

## Chrome presets

- `full` shows play/stop, tempo, loop, grid/notation and endless/paged controls.
- `minimal` shows a single play/stop keycap. Set `view` and `display` in props.
- `none` shows the groove without transport controls and does not load audio.
  Set `display="notation"` to show notation without playback.

## Full view

The button at the top right opens the groove over the whole page, in rows from
top to bottom. Each row holds as many whole bars as fit, and nothing scrolls
sideways. The rows follow the playhead, and tapping a pad moves playback there.

Opening, closing and changing to Notation don't interrupt playback. On a slow
phone, a very long groove can still be late once. Tempo, Loop and Grid or
Notation carry over to the player in the page.

If you switch from Grid to Notation while playing, the player in the page
shows the current line from Full view. This avoids drawing the score twice.
If you close before the score loads, the grid keeps playing instead. Stop
playback to see the usual score, toolbar and chosen Paged or Endless layout.

Above the score is the groove's name, if it's a stock rhythm or a named project.

The view is a modal `<dialog>` inside the player, so it shows above sticky
headers and the page behind it can't be used. Close it with its button, Escape
or Back on Android. It adds nothing to the browser history. The browser's own
Back button leaves the page as usual.

The view loads in its own chunk after the player mounts. A tap before it's ready
shows a spinner on the button. If it can't load, a short message says so, the
player keeps working and another tap tries again. Changing the groove, passing
`fullView={false}` or removing the player closes the view.

## Host audio

Drumlet players share one context and stop the previous player when playback
starts. Pass `audioHost` to share those duties with another player on the page.

```tsx
import type { PlaybackOwner, AudioHost } from '@pepperhorn/drumlet-player'

let audio: ReturnType<AudioHost['getAudio']> = null
let owner: PlaybackOwner | undefined

export const audioHost: AudioHost = {
  getAudio() {
    if (!audio) {
      const context = new AudioContext()
      const master = context.createGain()
      master.connect(context.destination)
      audio = { context, master }
    }
    return audio
  },
  async resume(context) {
    if (context.state !== 'running') await context.resume()
    return context.state === 'running'
  },
  claim(next) {
    const previous = owner
    owner = next
    if (previous !== next) previous?.stop()
  },
  release(released) {
    if (owner === released) owner = undefined
  },
}
```

Pass the same adapter to each player as `audioHost={audioHost}`. Drumlet
claims playback before loading samples, gets the context on first play and
connects its own gain to the host's master output. It calls `resume(context)`
in each Play gesture. A null graph, unsuccessful resume or rejected resume
stops the request, releases the claim and calls `onError`.

The host can call the current owner's `stop()` during loading or playback.
`release(owner)` clears the claim only when that owner still holds it. Drumlet
releases on stop, end, error and unmount. The host manages when to suspend or
close the context. Keep the adapter stable while its context is in use.

In a PepperScore host, use `getSharedAudio`, `resumeAudio`, `claimPlayback`
and `releasePlayback` from `pepperscore/audio` as the four adapter methods.

## v4 payloads and the codec

Use `<DrumletPlayer groove={payload} />` when you already have a v4 payload.
The `@pepperhorn/drumlet-player/codec` ESM entry runs on Node 20+ and in the
browser. It exports the `V4Payload` type and these functions.

| Function | Result |
| --- | --- |
| `validateV4(value)` | `{ ok: true, payload }` or `{ ok: false, errors }` with a `path` and `message` for each error. |
| `decodeShare(codeOrUrl)` | A validated v4 payload or `null`. Accepts a bare code, `#s=…` or a share URL. Upgrades v1–v3 and validates raw v4 data before canonicalizing it. |
| `encodeV4(payload)` | A canonical base64url code. Validate untrusted JSON with `validateV4` first. |
| `stickingLine(payload)` | The first track with sticking, joined across pages with spaces and dash placeholders for pages without that track's sticking, or `null`. |
| `stockRhythmsAsV4()` | 98 entries with `id`, `name`, `genre`, `level`, `timeSignature`, `bpm`, `description`, `tip` and `payload`. |

The canonical payload keys are `v`, `b`, `sw`, `st`, `hu`, `sp`, `nv`,
`bb`, `sv`, `pm`, `t` and `pg`. The version is `4`. Tempo is 20–300 BPM.
Swing and humanize are numbers, and swing target is `8th` or `16th`. The step
count and beats per bar are positive integers. The two note values are
`1/32`, `1/16`, `1/8`, `1/4`, `d1/4` or `1/2`. Plugin metadata
(`pm`) is an object or `null`.

- Each track in `t` has a name (`n`) and optional velocity mode, volume and
  reverb (`vm`, `vo`, `rv`). Voice fields are `st: "dm"` with machine
  and group (`i`, `g`), `st: "sf"` with a General MIDI name (`sf`), or
  `st: "k"` with the kit ID and sample key (`ki`, `ks`). Omit `st` to
  use the default TR-808 kick. Tracks with hits need a playable voice.
- Each page in `pg` has a step array (`s`) and can include a name (`n`),
  `[step, label]` headings (`h`) and a sticking array (`k`). The arrays
  `s` and `k` follow the track order in `t`. Each step row is numeric
  `0` for a silent track or exactly `sp` tokens. A velocity digit and a
  split group such as `(3,0,3)` each count as one token. Each sticking row
  is numeric `0` or exactly `sp` symbols from `RLB-`. Sticking can mark
  rests.
- The grid can contain up to 1,000,000 cells across all tracks and pages.

## Editing a groove

Import the editor separately. It uses the same stylesheet and audio host as the
player. The host app decides when to save.

```tsx
import { useRef, useState } from 'react'
import { DrumletEditor, createBlankGroove, type DrumletEditorHandle } from '@pepperhorn/drumlet-player/editor'
import '@pepperhorn/drumlet-player/style.css'

export function NewGroove() {
  const [groove] = useState(createBlankGroove)
  const editor = useRef<DrumletEditorHandle>(null)
  return <DrumletEditor ref={editor} groove={groove} />
}
```

Set a new React `key` to load a different `groove`. The editor reads that prop
once and compares edits with its canonical v4 bytes. `onChange(payload, { dirty })`
reports each accepted change, including undo and redo. The ref exposes
`getPayload()`, `isDirty()` and `stop()`. Pass `original` to make **Back to the
original** restore a different v4 groove. You can undo a reset.

Use Tab to reach each row, then Left, Right, Home or End to move between pads.
Enter or Space cycles the accent in Hits mode or the hand in Sticking mode.
R, L and B set the hand in either mode. Backspace or minus clears it. Drag each
knob vertically or use arrow keys. Edits take effect at the next unscheduled
step. Already scheduled notes, including split hits, may still sound.

Each page holds one or more bars or a partial bar. The editor accepts up to
4,096 pads and 16,384 notes including split parts. It keeps existing larger
track and page counts, but stops adding at 16 tracks or 32 pages. Invalid and
oversized inputs show an error and call `onError`. An unavailable silent track
needs a valid sound before its first hit.

## Themes and host styles

Load `style.css` after the host stylesheet. The unlayered CSS is scoped to
`.drumlet-player`. The reset and controls take precedence over host-wide
element rules like `button { all: unset }` without changing elements outside
the player. Use `className` with unlayered host CSS to set outer layout such as
width, margin or outline. The added class does not replace the internal
palette or control styles. Use `theme` to switch the built-in palette.

Pads size from the player width. The player uses Fredoka, Inter, JetBrains Mono
and Chakra Petch if the host provides them, and system fallbacks otherwise.

## Kits and notation

The package ships the acoustic1 kit in Ogg and AAC. The player loads a
supported format from the matching package version on jsDelivr at
`https://cdn.jsdelivr.net/npm/@pepperhorn/drumlet-player@<version>/dist/kits/`.
To self-host, copy the package's `dist/kits/` directory into your public
asset base. For example, `assetBaseUrl="/drumlet"` looks for the manifest at
`/drumlet/kits/acoustic1/kit.json`. Grooves that use smplr drum machines may
still fetch sounds from smplr's CDN.

The grid does not load Verovio or Petaluma. Notation loads Verovio on demand in
a web worker, so notes keep going while a score is drawn. All players on a page
share the worker. Vite and Astro bundle it with no setup, in builds and in dev
mode. Other bundlers need to support `new Worker(new URL(file, import.meta.url))`
and rewrite the module-relative URL of the packaged Petaluma archive.
`assetBaseUrl` does not change where notation assets load from.

The worker comes from the same origin as your scripts. If you set a content
security policy, allow it with `worker-src 'self'`. If the worker can't start,
fails or doesn't answer in time, the player loads Verovio in the page instead.
The score is the same, but notes can be late while it is drawn. Your build holds
Verovio twice for this, and a page downloads the second copy only if it needs it.

## SSR and Astro

The ESM entry is safe to import in Node. The server renders a loading state.
Groove resolution and playback run on the client. The player loads smplr
when it prepares instruments and Verovio when it renders notation.

With Astro's React integration, use `client:only="react"` to skip server
rendering, or `client:visible` to hydrate the loading state when the player
enters the viewport.

```astro
---
import { DrumletPlayer } from '@pepperhorn/drumlet-player'
import '@pepperhorn/drumlet-player/style.css'
---

<DrumletPlayer client:only="react" groove="rock-basic-8ths" />
```

To use callbacks or a ref in Astro, put the player and its handlers in a React
component and hydrate that component.

## License

Drumlet Player and the shared modules marked MIT use the [MIT license](LICENSE).
The standalone Drumlet app remains AGPL-3.0. Verovio is a separate dependency
under LGPL-3.0-or-later. Petaluma is distributed under the SIL Open Font License
in `dist/licenses/Petaluma-OFL.txt`.
