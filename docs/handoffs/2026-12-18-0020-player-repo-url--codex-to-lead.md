# 0020 — Drumlet Player repository metadata

- **Date and implementer** 2026-12-18 · Codex gpt-6.2-sol, high
- **Outcome** Done
- **Task** [Dispatch and acknowledgement](2026-12-18-0020-player-repo-url--lead-to-codex.md)
- **Branch** `orch/0020-player-repo-url`
- **Worktree** `/home/shaun/.t3/worktrees/drumlet/t3-3060d00b-3a2be893335f1c1d`
- **PR** [Draft PR #62](https://github.com/PepperHorn-Group/drumlet/pull/62)
- **Base** `31c4eaf3eb748b0d59e26c9f345cb39401b8a602`
- **Candidate metadata** `69afc80aca8779206430a0f091d469fdbe57c780`

## Goal and scope

The `@pepperhorn/drumlet-player` 0.2.0 tarball identifies `PepperHorn-Group/drumlet` as its source repository and `packages/drumlet-player` as its repository directory. The lockfile now records version 0.2.0 for the workspace.

## Proof of done

- **Repository URL and version.** On the base, assertions read the old `pepperhorn/drumlet` URL and a workspace lockfile version of 0.1.0. On the candidate, `node -p "require('./packages/drumlet-player/package.json').repository.url"` printed `git+https://github.com/PepperHorn-Group/drumlet.git`. I extracted `package/package.json` from the tarball and confirmed the same URL, the repository directory and version 0.2.0.
- **Lockfile.** `npm install --package-lock-only` produced the following complete changed entry in `git diff main -- package-lock.json`.

  ```diff
     "packages/drumlet-player": {
       "name": "@pepperhorn/drumlet-player",
  -    "version": "0.1.0",
  +    "version": "0.2.0",
       "license": "MIT",
  ```

- **Install, build and package.** On Linux with Node 26.12.0 and npm 11.20.0, `npm ci` exited successfully and all 319 tests passed. Typecheck, lint, app build, library build, distribution and SSR checks, and packed-host smoke passed. The smoke test installed `pepperhorn-drumlet-player-0.2.0.tgz` in a fresh host, imported its codec with browser globals unavailable, and built standard and Tailwind hosts. All checks passed again after `orch-deslop` review. That run imported the packed codec with Node 20.20.1.
- **Warnings.** npm reported 21 audit findings and two install-script advisories. ESLint reported two warnings in `src/components/AuthModal.tsx`. The app and smoke builds reported bundle-size warnings.
- **Ownership.** `git diff --check main...HEAD` passed. `git diff --stat main...HEAD` lists only the two owned metadata files and the two task handoffs.

## Verify with

```bash
npm ci && npm run typecheck && npm run lint && npx eslint src && npm run build && npm test
npm run build:lib && npm run verify:lib && npm run smoke:pack
```

## Decisions and follow-up

- The tarball manifest check exercises the artifact that npm receives.
- GBrain `projects/drumlet` records the tag-triggered trusted publishing setup. The live provenance check remains pending the release rerun and npm trusted-publisher setup tracked by the lead.

## Open questions

None.
