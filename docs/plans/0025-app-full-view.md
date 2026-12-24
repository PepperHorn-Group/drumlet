# Plan 0025: Full view in the Drumlet app

- **Spec:** ../specs/0025-app-full-view.md
- **Base:** `main`, after #65 merges. Fill in the commit at dispatch.
- **Verification (whole item):** `npm ci && npm run typecheck && npm run lint && npm run build && npm test && npm run build:lib && npm run verify:lib && npm run smoke:pack && npm run check:embed && npm run check:embed-route`

## Approach

Reuse `src/player/FullView.tsx` and `src/player/useFullView.ts` as they are where possible. The app already has everything the view needs: `state`, `useTransport` and `seek`. A small app component, `src/components/AppFullView.tsx`, connects them, so `App.tsx` only gains the button and that component.

- **What the view shows is what will play.** In Endless, or Paged with chaining on, that's the whole groove. In Paged with chaining off, it's the current page, because only that page plays. Opening the view never changes the mode.
- **Loop** appears in Endless only, where the app has that switch. In Paged the view leaves it out. `FullView` needs `setLoop` to become optional for this.
- **Grid or Notation** starts from what the app shows. On closing, the app shows what was chosen in the view.
- **Keyboard:** while the view is open, the app's `handleKey` keeps Space and Shift with the left and right arrows. It ignores undo, redo, cut, copy, paste and page numbers. Pads played by key keep working only if they do in the app's current mode.
- **The page behind the view** is heavier than a message: an editable grid of up to 1,024 pads. `parkPads` finds pads by the player's class names, so check that it works on the app's grid or give it the app's selectors.
- **The button** goes in `PageTabs` beside the Endless, Paged and Notation switches, with the player's icon. The toolbar scrolls sideways on a phone, so the button must stay in sight (AC1).

## Verification risks

1. **Notes late on opening.** `App.tsx` renders the whole app on each step. Before building the rest, prove that opening and closing over a playing 1,024-pad groove submits no late notes at normal speed. If it can't, stop and report the numbers.
2. **Styles.** The view's classes were written for the package's stylesheet, where width variants turn into container queries. The app uses the normal Tailwind build. Compare the view in the app with the one in the packed player at 375 px.

## Tasks

### T1: Full view in the app
- **Depends on:** #65 merged
- **Kind:** ui · **Risk:** low
- **Owns:** `src/App.tsx`, `src/components/PageTabs.tsx`, new `src/components/AppFullView.tsx`, `src/player/FullView.tsx`, `src/player/useFullView.ts`, `src/player/parkPads.ts` (small, compatible changes only), their tests, a new `scripts/app-full-view.check.mjs`, `DESIGN.md`
- **Do not touch:** `src/audio/**`, `src/editor/**`, `src/notation/**`, `packages/**`, `CHANGELOG.md`, `.github/**`
- **Acceptance:** AC1 to AC8, plus:
  - A1. The check script covers AC2 to AC5 in Chromium on the built app, for Endless, Paged and Paged with chaining. Run it once in WebKit as well.
  - A2. The package's static entry stays under 30,716 bytes, and its checks pass unchanged.
- **Verify:** the whole-item commands and the new script

## Risks

`src/player/**` ships in the package. A change there after 0.4.0 is released goes out in the next version, so keep the two in step.
