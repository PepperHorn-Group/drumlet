# Handoff: 0027 — Play light in the corner of the player's Play button (claude → lead)

- **Date:** 2026-12-24
- **Type:** return
- **Ledger:** 0027 · **Spec and plan:** none (quick lane)
- **Branch:** orch/0027-play-light
- **PR:** draft, against main
- **Dispatch:** [lead-to-claude](2026-12-24-0027-play-light--lead-to-claude.md)

## Return
- **Outcome:** done
- **Commits:** 6eadb14..head; code is fb2fe02
- **What changed:** `DrumletPlayer.tsx:252` has a space before `${`. `verify-dist.mjs` (run by `verify:lib`) reads each `@source` file and fails when a class with `${` straight after it is missing from `style.css`. One CHANGELOG line under 0.4.0.

### Proof of done

- Light in the top right corner, in the message and the full view, playing and stopped — **pass** on fb2fe02. Packed player (`withPackedHost`, `message.html`), headless Chromium 1248, 375×667. Play, stop, open Full view and play again, measuring the light against the 44 px button:

  | State (message and full view) | From top, before | From top, after | From right, before and after |
  |---|---|---|---|
  | stopped, unlit | 19 px | 7 px | 7 px |
  | playing, lit | 19 px | 7 px | 7 px |

  No page errors in the after run. [Before](2026-12-24-0027-play-light--claude-to-lead--before-375.png), [after](2026-12-24-0027-play-light--claude-to-lead--after-375.png) and [button close-ups](2026-12-24-0027-play-light--claude-to-lead--buttons.png) (top row before, bottom row after; message stopped, message playing, full stopped, full playing). In each 375 px image the order is the same, left to right.
- Check fails on main and passes on the branch — **pass**. With the new check and the unfixed `DrumletPlayer.tsx` of 6eadb14, `npm run verify:lib` failed with `../DrumletPlayer.tsx: "top-1.5" is missing from style.css; put a space before ${`. On fb2fe02 it exits 0.
- Static entry under 30,716 gzip bytes — **pass**: 30,579 on fb2fe02.
- `npm ci`, `typecheck`, `lint`, `build`, `build:lib`, `verify:lib`, `test` (424 passed, 30 files), `smoke:pack` — **pass** on the tree committed as fb2fe02.
- Full `check:embed` — **not run**, left to CI as the dispatch asked.

- **Decisions made:**
  - The check went in `verify-dist.mjs`: it needs no browser and CI runs `verify:lib`.
  - It accepts a class that reaches `style.css` some other way. `text-text${…}` at `DrumletPlayer.tsx:103` passes because other elements use `text-text`, so I left it.
  - It would also fail on a non-Tailwind name written as `name${…}` in an `@source` file. A space before `${` fixes that. None exists today.
  - The screenshots are committed beside this handoff, as 0023 did.
- **Out-of-scope issues found:** none. The scan of every `@source` file, the editor included, found no other missing class.
- **Follow-ups:** none.
- **For GBrain (lead to promote):** Tailwind 4 drops a class with `${` straight after it, and nothing warns. GBrain was not consulted.
