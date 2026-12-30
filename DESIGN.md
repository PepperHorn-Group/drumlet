# Design System — Drumlet

## Product Context
- **What this is:** Browser-based rhythm education game / step sequencer
- **Who it's for:** Everyone — musicians, non-musicians, kids, anyone with a browser
- **Space/industry:** Music education, rhythm games (closest peers: Groove Pizza, Drumhaus, Rhythm Cat)
- **Project type:** Web app (interactive instrument + game)

## Aesthetic Direction
- **Direction:** Playful/Toy-like — bright, rounded, approachable. Not a studio tool. An instrument that feels like a game.
- **Decoration level:** Intentional — subtle shadows, card depth, glow effects on active elements. Not minimal (too cold), not expressive (fights grid density).
- **Mood:** Opening Drumlet should feel like picking up a colorful toy instrument. Friendly, inviting, zero intimidation. The bright light theme, white with a hint of light blue, is a deliberate departure from the dark aesthetic that dominates music tools.
- **Reference sites:** Drumhaus (drumha.us) for light-themed drum machine, Groove Pizza (musedlab.org/groovepizza) for educational approach

## Typography
Three-tier type stack. Each font has a clear job.

- **Display/Headings:** Fredoka 600/700 — personality tier. Track names, logo wordmark, control labels, section titles, modal headers. Rounded and bouncy, says "this is fun" without saying "childish."
- **Body/UI:** Inter 400/500 — utility tier. Body text, button labels, descriptions, tooltips, help text. Clean and readable, disappears into the content.
- **Data/Precision:** JetBrains Mono 400/500/600/700 — precision tier. BPM display, accuracy percentages, timing data, count-in numbers, key badges, score breakdowns. Monospace = precision = timing.
- **Loading:** Google Fonts CDN
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
  ```
- **Scale (desktop):**
  - 3xl: 48px Fredoka 700 (hero/logo)
  - 2xl: 32px Fredoka 700 (section titles)
  - xl: 24px Fredoka 700 (page titles)
  - lg: 20px Fredoka 600 (track names, control labels)
  - md: 16px Inter 500 (body, buttons)
  - sm: 14px Inter 400 (descriptions, secondary text)
  - xs: 13px Inter 500 / JetBrains Mono 600 (labels, badges)
  - 2xs: 12px JetBrains Mono 500 (micro labels, keyboard hints)
  - data-lg: 48px JetBrains Mono 700 (BPM display, score percentage)
  - data-md: 28px JetBrains Mono 700 (live accuracy)
  - data-sm: 13px JetBrains Mono 600 (timing badges, key badges)
- **Minimum readable size:** 12px on desktop, 14px on mobile. Nothing smaller.

## Color
- **Approach:** Balanced — 8 track accents for instrument identity, 2 semantic, cool white neutrals
- **Track accents** (one per instrument row — color IS the track identity):
  - Coral: `#FF6B6B` — typically Kick
  - Amber: `#FFB347` — typically Snare
  - Lime: `#A8E06C` — typically HiHat
  - Sky: `#5BC0EB` — typically Clap, also primary action color
  - Lavender: `#B39DDB` — additional track
  - Peach: `#FFAB91` — additional track
  - Mint: `#66D9A0` — additional track
  - Rose: `#F48FB1` — additional track
- **Semantic:**
  - Play: `#22C55E` — play button, hit feedback, positive states, perfect score
  - Stop: `#EF4444` — stop button, miss feedback, error states
- **Neutrals:**
  - Background: `#F9FCFE` (white with a hint of light blue)
  - Card/Surface: `#FFFFFF`
  - Border: `#E2E8F0` (soft edge)
  - Muted: `#94A3B8` (secondary text, labels)
  - Text: `#1A1A2E` (navy, NOT pure black)
  - Panels (faceplate): `#F5FAFD` to `#EAF3F9`, border `#D0DEE8`
  - Wells: `#E0ECF4` to `#E8F2F8`
  - Buttons: `#FFFFFF` to `#EDF5FA`, border `#C6D5E0`, lip `#CFDDE7`
  - Unlit step pads: `#DCE7EF` over a `#8AA2B3` wall
  - Every light neutral has at least as much blue as red. It should read as white first, not grey, lavender or baby blue.
- **Challenge feedback colors:**
  - Perfect hit: Play green `#22C55E` + glow shadow
  - Great hit: Amber `#FFB347`
  - OK hit: Muted `#94A3B8`
  - Miss: Stop red `#EF4444` + glow shadow
  - Weak timing: Amber `#FFB347`
- **Dark mode:** Available as **Dark Studio** (toggle in app header). Indigo-black canvas (`#0E1220`), dark-blue cards (`#1E2A47`), ivory text (`#EDE6D3`). Track colours keep their hue but are softer (`TRACK_PALETTE_DARK` in `src/themes/builtin.ts`), so instrument identity does not flip with theme. The light theme remains the default and the brand differentiator.

## Theming System

Themes are defined as `DrumletTheme` objects (see `src/themes/types.ts`) and applied at runtime by writing CSS custom properties on `<html>`. Built-ins: `light`, `dark`. Plugins can register their own with `registerTheme()` from `src/themes/applyTheme.ts`.

Token groups:
- **Surfaces** — `bg`, `card`, `cardElevated`, `inset` (DESIGN L0–L3 tiers).
- **Tailwind grays** — `surface1/2/3` map to `--color-gray-50/100/200` so existing utility classes stay legible in dark themes.
- **Text** — `text`, `textInverse`, `muted`.
- **Lines** — `border`.
- **Accent** — `accent`, `accentText` (primary action; default = sky).
- **Semantic** — `play`, `stop`.
- **Track palette** — eight named instrument colors: `coral, amber, lime, sky, lavender, peach, mint, rose`.

Persistence: user choice stored in `localStorage` under `drumlet-theme`. Special value `"system"` follows OS `prefers-color-scheme`.

No-flash: `index.html` runs an inline bootstrap that sets `data-theme` + `color-scheme` before first paint. `index.css` provides CSS-variable fallbacks for `[data-theme="dark"]` so initial render is correct even before `applyTheme.ts` loads. JS later writes the same vars as inline styles on `<html>` (higher specificity), so plugin/custom themes can override.

JSON Schema for theme files: exported as `THEME_JSON_SCHEMA` from `src/themes/types.ts`.

## Depth & Elevation
Three-layer depth system creates physical presence. Each layer sits on top of the previous one.

- **L0 — Background:** `#F9FCFE` — the canvas everything sits on. No shadow.
- **L1 — Card Surface:** `#FFFFFF` + `border: 1px solid #E2E8F0` + `shadow-sm` — transport bar, grid container, page tabs. Floats above the background.
- **L2 — Inset Element:** `#F9FCFE` + `inset shadow` — grid cells, inputs, sliders. Sits INSIDE cards, recessed to create depth.
- **L3 — Overlay/Modal:** `#FFFFFF` + `shadow-2xl` — results screen, share modal, library sidebar, challenge overlays. Floats above everything.

**Shadow scale:**
- `shadow-sm`: `0 1px 3px rgba(26,26,46,0.06), 0 4px 12px rgba(26,26,46,0.03)` — cards, containers
- `shadow-md`: `0 4px 12px rgba(26,26,46,0.08), 0 1px 3px rgba(26,26,46,0.06)` — dropdowns, popovers
- `shadow-lg`: `0 8px 24px rgba(26,26,46,0.08), 0 2px 6px rgba(26,26,46,0.04)` — modals, overlays
- `shadow-xl`: `0 12px 32px rgba(26,26,46,0.12), 0 4px 8px rgba(26,26,46,0.06)` — library sidebar
- `shadow-inset`: `inset 0 1px 2px rgba(26,26,46,0.04)` — cells, inputs (recessed feel)
- `shadow-glow`: `0 2px 8px rgba(accent,0.3)` — colored buttons, active states (uses track accent color)

**Colored glow shadows** (for buttons and active elements):
- Play: `0 2px 6px rgba(34,197,94,0.25)`
- Stop: `0 2px 6px rgba(239,68,68,0.25)`
- Sky: `0 2px 6px rgba(91,192,235,0.25)`
- Playhead: `0 0 8px 2px rgba(91,192,235,0.35)`

## Spacing
- **Base unit:** 4px
- **Density:** Comfortable — not cramped, not airy
- **Scale:** 2xs(2px) xs(4px) sm(8px) md(12px) lg(16px) xl(24px) 2xl(32px) 3xl(48px)
- **Grid cell size:** 44px wide × 36px tall (touch-friendly, fits 16 steps on desktop)

## Layout
- **Approach:** Grid-disciplined — the 16-step sequencer grid IS the layout anchor
- **Max content width:** 1280px
- **Structure:** Vertical stack — header → transport → page tabs → grid → challenge bar → footer
- **Card containers:** `bg-card rounded-2xl shadow-sm border border-border` (16px radius)
- **Border radius scale:**
  - sm: 4px (key badges, small buttons)
  - md: 8px (cells, step grid, inputs)
  - lg: 12px (buttons, controls)
  - xl: 16px (cards, containers)
  - 2xl: 24px (overlays, results card)
  - full: 9999px (version badge, circular elements)
- **Breakpoints:**
  - Desktop: ≥1024px — full grid, keyboard input, side-by-side controls
  - Tablet: 768-1023px — full grid, touch input
  - Mobile: <768px — scrollable grid, MPC tap pads for challenge mode

## Motion
- **Approach:** Intentional — motion serves the game feel, not decoration
- **Easing:** enter(ease-out) exit(ease-in) move(ease-in-out)
- **Duration:** micro(50-100ms) short(150-250ms) medium(250-400ms) long(400-700ms)
- **Specific animations:**
  - Step pads: colour, press and playhead change at once, like LEDs and rubber. Only the velocity letter rolls, 200ms, and not under `prefers-reduced-motion`
  - Hit feedback: flash green + glow, 200ms
  - Miss feedback: flash red + glow, 200ms
  - Count-in number: scale entrance from 0.8→1, 200ms ease-out
  - Mode transition: 500ms fade for hiding/showing UI sections
  - Results card: slide up from bottom, 300ms ease-out
  - Confetti (perfect score): canvas-based particle burst, 2s
  - Loading shimmer: gradient sweep, 1.5s infinite

## CSS Custom Properties
```css
@theme {
  --font-display: "Fredoka", sans-serif;
  --font-body: "Inter", sans-serif;
  --font-mono: "JetBrains Mono", monospace;

  --color-bg: #F9FCFE;
  --color-card: #FFFFFF;
  --color-text: #1A1A2E;
  --color-muted: #94A3B8;
  --color-border: #E2E8F0;

  --color-coral: #FF6B6B;
  --color-amber: #FFB347;
  --color-lime: #A8E06C;
  --color-sky: #5BC0EB;
  --color-lavender: #B39DDB;
  --color-peach: #FFAB91;
  --color-mint: #66D9A0;
  --color-rose: #F48FB1;

  --color-play: #22C55E;
  --color-stop: #EF4444;
}
```

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-04-02 | Initial design system created | Formalized from existing codebase by /design-consultation. Warm light theme is a deliberate differentiator from dark music tools. |
| 2026-04-02 | 3-tier typography (Fredoka + Inter + JetBrains Mono) | Fredoka for personality, Inter for readability, JetBrains Mono for precision. Each font has one job. |
| 2026-04-02 | Keep all 8 accent colors | Each track accent IS the track identity. Color is information, not decoration. |
| 2026-04-02 | No dark mode planned | Warm light theme is brand identity. Dark mode would dilute the "approachable, not a studio tool" positioning. (Reversed 2026-04-28 — Dark Studio added behind a toggle; light remains default.) |
| 2026-04-28 | Add Dark Studio theme + theming schema | User testing of long ripped patterns showed real demand for a dimmer canvas. Built-in **Dark Studio** ships alongside Light. Theming is now extensible via `DrumletTheme` schema — plugins can register custom themes without forking. Track palette is intentionally kept across themes so instrument identity stays consistent. |
| 2026-11-27 | Hardware materials from Module | Owner asked to bring the Module synth's look into Drumlet: brushed faceplate texture, recessed wells, moulded keycap buttons with LEDs, domed arc knobs (`src/styles/hardware.css`, `src/components/Knob.tsx`). Step cells become Launchpad/MPK-style silicone pads: frosted rubber when unlit, LED glow through the silicone when lit (velocity drives colour mix + bloom), spring press. Small silkscreen legends use Chakra Petch (`--font-legend`). Track palette unchanged. |
| 2026-11-27 | Hardware materials follow theme mode and tokens | Materials key on `data-theme-mode` (set by `applyTheme.ts`), not the literal `dark` id. Built-in Light/Dark keep their fixed gradients. Registered themes (`data-theme-custom`) derive faceplate, wells, keycaps, knobs and pads from their `bg`/`card`/`cardElevated`/`cell`/`cellHover` colours. Focus is an outline; selection is an outline, so neither fights the pad/well box-shadows. |
| 2026-11-27 | Endless is a view | Keep pages in the groove model. Endless puts them on one horizontal strip and follows the playhead. The app keeps its Paged option and the player starts in Endless. |
| 2026-11-27 | Read-only hardware player | Share the app’s silicone pads, keycaps and tempo knob. The three chrome presets let the host choose full controls, one transport button or no transport. |
| 2026-11-28 | Unlayered, scoped package CSS | Keep selectors inside `.drumlet-player` so embeds do not restyle the host. Unlayered rules protect the controls from common host resets, and a low-specificity root reset leaves room for host layout via `className`. |
| 2026-12-21 | Full view stacks the groove in rows | A phone shows about 14 steps of the sideways grid. The full view breaks the groove into whole bars, top to bottom, so the current and next rows stay in sight. Pads keep the silicone look but are drawings: each beat is one tap target across all tracks. Under 600 px, tracks use short labels and controls use icons. |
| 2026-12-24 | Full view in the app is for playing and reading | The app opens the player's full view from a button beside Notation, Paged and Endless. It shows what will play, so Paged without chaining shows one page. Pads can't be edited there, because a tap while scrolling would change the groove by accident. |
| 2026-12-28 | Akai-style rubber step pads | Owner chose thick rubber pads from a design round and asked for warmer unlit pads than its grey. Unlit light pads are `#E3D9C5` over a `#AD9F84` wall. A registered theme's `cell` and `cellHover` set the rubber and its hover. Without them they are mixed from `card` and `text`, and either way the letters turn black or white to suit the rubber. An older browser without `color-mix()` gets flat pads, with the letters still readable. A lit pad glows hottest round its rim, and velocity sets how much colour it holds. Letters are black or white, whichever reads better on the pad, and sit in the middle of the top face. A bar start is a short printed line in the letter's ink. **Drawing rule:** a pad at rest has no `box-shadow`, `filter`, blurred `text-shadow` or border, because WebKit draws those slowly and a full view has a thousand pads. The edge is an `outline` and the depth is background gradients. Only a lit pad under the playhead blooms. MPC tap pads keep the 2026-11-27 silicone look. |
| 2026-12-28 | Square pads in the full view | Owner asked for the full view's grid to be 1:1 like the app's. One pad size serves the whole groove: the largest that fits the width of its widest row, up to 44 px. On a short screen pads shrink to keep the next row in sight, but not below 16 px unless the width forces it. Track names and pads sit in the middle as one block, and every row starts at the same edge. A bar too long for one row splits into rows as even as its beats allow. Letters shrink with pads under about 19 px. On a split pad under 28 px the hand letter sits low, so every part of the split shows above it. |
| 2026-12-28 | A slim bar while a challenge runs | The plugin window covered the pads it asked people to play. From the count-in to the end, a 52 px faceplate bar at the top replaces the window and its backdrop. It has the mode's name, the time left and a Stop keycap. A green line along its bottom edge fills as the run goes on, and is left out under `prefers-reduced-motion`. Text uses the main text colour, because `muted` is too weak on the faceplate. For 0.7 s after the score appears the window ignores taps, so a last tap meant for a pad can't close it. |
| 2026-12-29 | A challenge counts in with a large number over the grid | The owner asked for a two-bar visual count-in, "1 (pause) 2 (pause) 1 2 3 4". The number is JetBrains Mono in the main text colour with a halo in the card colour, as tall as 60% of the width or 45% of the height allows, so it can be read from a drum kit in both themes. It sits in the middle of the visible grid, or of the screen in the full view, takes no taps and moves nothing. In a pause the last number stays at 35%. Each number pops in from 80% over 0.2 s, and just appears under `prefers-reduced-motion`. It follows the audio clock and the reported output delay, so it changes with the click. The slim bar no longer shows the count. If the microphone or the sounds take longer than 0.3 s, the bar says "Getting ready…" before the count-in. |
| 2026-12-29 | The groove is locked while a challenge runs | A challenge plays and scores the groove as it was when it started, so an edit or another page would make the screen, the sound and the score disagree. From the count-in until the score, Stop, Escape or an error, everything that changes the groove or its pages is ignored, tempo, solo and Save included. Those controls can't be pressed or focused and are drawn at half strength. The cells, the step numbers and the track names keep their full strength, because people read them during a run. Pads, Stop, mute, volume, Paged, Endless, Notation and the full view stay live. Nothing changes size or place. |
| 2026-12-28 | The challenge bar may cover the grid when you scroll | The bar stays at the top while the page scrolls under it, like any sticky bar, and a covered pad can be scrolled clear. Following playback must never put the row being played under it. Today nothing scrolls the page by itself during a run: Paged shows one page, Endless follows sideways, and notation follows line by line only in the full view, which covers the bar. |
| 2026-12-28 | Light theme goes from cream to cool white | Owner: "Can you take the golden ish tint off the light theme? Should be white with a hint of light blue." Replaces the warm neutrals of 2026-04-02 and 2026-11-27, and the `#E3D9C5` unlit pads of the rubber step pads row, which suited cream panels. Panels, wells, buttons, knobs, borders, pads and shadows keep their order of lightness. Panels are a little bluer than the pale chips on them, so the chips still show. Dark Studio and the track colours are unchanged. A registered light theme keeps its own colours. The shadows and pad edges it takes from the light theme turn cool, and the lip under its buttons is a shade of its card colour. In light themes the names and icons on the challenge tap pads are black or white, whichever reads better on the pad, because white was about 1.4:1 on most track colours. A pad dark enough for white loses its bright middle. The key hint is black on a half-white badge. |
| 2026-12-28 | Tap pad names read in the dark theme too | Owner agreed to the light theme's fix for dark. White was as low as 1.2:1 on the track colours. Every theme now has the same rule: names and icons are black or white, whichever reads better on the pad, and the key hint is black on a half-white badge. A pad dark enough for white loses its bright middle, and one only just light enough for black has less shade at its ends. In Dark Studio's track colours, that is every muted pad for the first and coral and lavender at rest for the second. A registered dark theme with pale cells keeps the bright middle on muted pads. |
| 2026-12-29 | Muted tracks look the same in every grid | Owner: "dim everywhere". A veil in the colour of the panel, 60% strong, covers a muted track's pads, and its name fades to 55%. It replaces 40% opacity on the whole row, which took letters down to 1.9:1. Letters sit above the veil at 85% of the text colour, at least 3.2:1. In a registered theme, the hand letter on a split pad keeps a chip in the card's colour, because its lit and unlit parts can be too far apart for one ink. The track's buttons and volume keep their full strength, because a faded control looks locked. Under the playhead a muted pad keeps its edge at full strength, and a hit has a softer glow in the track colour. A name fades only when every page it stands for is muted. |
| 2026-12-29 | Bar lines and bar marks in Endless | Owner asked for the missing bar lines, and for slashes or dots that light up as you scroll in place of the scroll bar. A 1 px line, 35% of the text colour over the card, runs through every track at each bar. Page joins are 2 px at 50%, and run up through the page name. In Dark Studio that makes the joins lighter than before, because the old ones were fainter than the new bar lines. The line replaces the tick on the pad, which Paged keeps. Under the strip, each dot is a bar, with a wider gap before each page. The owner chose dots over slashes after seeing both. Marks closer than 12 px turn into groups of 2, 4, 8 or more bars, and no mark holds parts of two pages. A mark lights in the accent, deepened with the text colour so it reads on white, by how much of its bar is in view. Against the page, an unlit dot is about 3:1 in light and 5:1 in dark, and a lit one 5.4:1 and 11.5:1. A dot is 8 px. The playing bar's dot is 12 px and green, so its size shows it too. The marks are the scroll bar: tap, drag, use the arrow keys or turn the wheel sideways over them. They fade while playing, keep their space, and come back for 2.5 s when someone touches, points at, scrolls or tabs into the grid. The player's Paged view keeps its scroll bar and the tick on the pad. |
| 2026-12-29 | Track buttons latch and light up | Owner: the mute, solo and velocity buttons should work like the pads, and "the whole thing lights up but make the action like pushing down a button that holds". Each is a rubber cap on a side wall in a dark slot, with no LED. It is smaller, paler and rounder than a step pad and always has a letter, so nobody takes it for a step. A press pushes it all the way in. On, it stays in, 1 px short of the bottom, and glows in its colour: mute `stop`, solo `amber`, velocity `lavender`. The dark gap above the cap shows on from off without colour. Velocity is up and unlit at 1 level, in and 60% lit at 3, in and fully lit at 7. Nothing fades, as on the pads. Under `prefers-reduced-motion` the cap keeps its place and only its wall sinks. Letters are black or white on a lit cap, whichever reads better, and a registered theme's see-through colour is painted solid so that they do. The transport, page and header buttons stay keycaps with LEDs. |
| 2026-12-29 | Say "bar", not "page" | Owner: "Change page to bar". People see and hear "Bar 3", or "Bars 5–6" when a page holds more, with the numbers the grids and the Endless dots use. Part of a bar counts as one. The label replaces a stored default name (none, `Page`, `Page N`, `Bar N`) only when it is drawn, so numbers never skip or repeat, and links and saved grooves keep their bytes. A name that someone chose shows as it is. Nothing says a bar twice: the full view adds only chosen names, and a tab's hint only what the tab leaves out. Where a page holds two bars the words still have to be true, so it says "Add 2 bars" and "Steps", not "Steps per bar". A score of one page numbers its bars from that page's first bar, as the grid does. Where pages hold part of a bar, a score's bars run on across pages and the grids' don't, so the score shows only chosen names and no bar numbers. "Paged" stays as the name of the view for now. The code still says page. |
| 2026-12-30 | Paged is now Vertical | Owner: "Paged should be vertical", and "If you can put 2-4 bars on one row do it." The app's view shows every bar in reading order and you can edit any of them. The width decides between 1 and 4 bars per row. Pads are at least 28 px with a mouse and 30 px by touch, and grow to the old size when there's room. Three bars give way to two when three would leave one bar alone, or when a tab holds two bars. Several bars leave the gaps at beats and 12 px between bars. The first row has the full track controls. The rows under it have the track's colour and name. The selected bar has a 9% `sky` tint, a lit LED and its label in full text colour, and touching a bar selects it. The playhead stays the brightest thing on the page. With Chain on, the music doesn't move the selection. The page follows the playing row until you scroll or edit another bar. A tab, Play or a pad under the playhead starts it again. On a phone a bar wraps by beats as before, and a groove of one bar looks as it did. The full view opens the whole groove from Vertical, at the selected bar. The embed and the player's own Paged view keep one bar. |
