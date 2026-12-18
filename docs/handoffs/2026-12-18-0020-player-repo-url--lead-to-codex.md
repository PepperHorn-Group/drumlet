# Handoff: 0020 [quick] — drumlet-player repository URL + lockfile version (lead → codex)

- **Ledger:** 0020 · Kind: impl · Risk: low
- **Branch:** `orch/0020-player-repo-url` · draft PR against `main` · port 5200 (not needed)

## Goal
The `player-v0.2.0` release run (Actions run 50235491592) failed at `npm publish` with E404. The repo moved from `pepperhorn/drumlet` to `PepperHorn-Group/drumlet`, but the package still names the old repo. npm checks the provenance source against `repository.url`. Point the package at the new repo, and sync the lockfile to 0.2.0 (PR #61 review r1 finding 3).

## Scope
In:
- `packages/drumlet-player/package.json`: `repository.url` → `git+https://github.com/PepperHorn-Group/drumlet.git` (keep `directory`). Update `homepage`/`bugs` too, if present and stale.
- `package-lock.json`: the `packages/drumlet-player` entry version `0.1.0` → `0.2.0`, using `npm install --package-lock-only` (no dependency changes; the diff must be only that version line and any matching metadata).

Out: the version number (stays 0.2.0), the workflow, any other file. Old URLs in `docs/**` stay as they are.

## Files owned
`packages/drumlet-player/package.json`, `package-lock.json`, and your handoff files for key 0020.

## Acceptance criteria
- [ ] `node -p "require('./packages/drumlet-player/package.json').repository.url"` prints the PepperHorn-Group URL.
- [ ] `git diff main -- package-lock.json` changes only the drumlet-player version (record the diff in the return handoff).
- [ ] `npm ci` is clean, and `npm run build:lib && npm run verify:lib && npm run smoke:pack` pass.

## Verify with
```bash
npm ci && npm run typecheck && npm run lint && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack
```

## Open questions
None.

---
## Receiver ack

I’ll update the published player metadata to point to `PepperHorn-Group/drumlet`, keep the package at 0.2.0, and regenerate the lockfile so its workspace entry matches. I’ll check the lockfile diff, run the repository and packed-package checks, and open a draft PR for review. I have no open questions.

---
## Return
