/**
 * Shows that the packed player draws notation in an Astro 7 host with no setup, built and in dev mode.
 * It installs Astro in a temporary folder. Not part of CI.
 *
 *   node scripts/astro-host.mjs
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';
import { checkHostWorker, checkWorkerScore, lockedVersion, npm, packLibrary } from './pack-smoke.mjs';

const executablePath = process.env.CHROMIUM_PATH || join(homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');

const dir = await mkdtemp(join(tmpdir(), 'drumlet-astro-'));
process.env.ASTRO_TELEMETRY_DISABLED = '1';
let browser, server, dev;
try {
  const tarball = await packLibrary(dir);
  await mkdir(join(dir, 'src/pages'), { recursive: true });
  await writeFile(join(dir, 'package.json'), JSON.stringify({
    private: true, type: 'module', scripts: { build: 'astro build' },
    dependencies: {
      '@pepperhorn/drumlet-player': `file:./${tarball}`, react: lockedVersion('react'), 'react-dom': lockedVersion('react-dom'),
      astro: '^7.0.0', '@astrojs/react': 'latest',
    },
    overrides: { verovio: lockedVersion('verovio') },
  }));
  await writeFile(join(dir, 'astro.config.mjs'), `
import react from '@astrojs/react';
export default { integrations: [react()] };
`);
  await writeFile(join(dir, 'src/pages/index.astro'), `---
import { DrumletPlayer } from '@pepperhorn/drumlet-player';
import '@pepperhorn/drumlet-player/style.css';
---
<html lang="en"><body><DrumletPlayer client:only="react" groove="rock-basic-8ths" /></body></html>
`);
  npm(['install', '--no-audit', '--no-fund', '--prefer-offline'], dir, { timeout: 180_000 });
  const { version } = createRequire(join(dir, 'package.json'))('astro/package.json');
  npm(['run', 'build'], dir);
  await checkHostWorker(join(dir, 'dist/_astro'));

  browser = await chromium.launch({ executablePath });
  server = await preview({ configFile: false, root: dir, preview: { host: '127.0.0.1', port: 0 } });
  const built = await checkWorkerScore(browser, server.resolvedUrls.local[0]);

  dev = spawn(join(dir, 'node_modules/.bin/astro'), ['dev', '--host', '127.0.0.1', '--port', '5449'], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  const url = await new Promise((resolve, reject) => {
    let output = '';
    dev.on('exit', code => reject(new Error(`astro dev stopped with ${code}: ${output}`)));
    dev.stdout.on('data', data => {
      output += data;
      const found = /http:\/\/127\.0\.0\.1:\d+\//.exec(output);
      if (found) resolve(found[0]);
    });
  });
  const inDev = await checkWorkerScore(browser, url);
  assert.equal(built.bars, inDev.bars);
  console.table([
    { check: `Astro ${version} production build`, result: `${built.bars} bars in Petaluma from ${built.worker}` },
    { check: `Astro ${version} dev server`, result: `${inDev.bars} bars in Petaluma from ${inDev.worker}` },
  ]);
} finally {
  if (dev?.exitCode === null) process.kill(-dev.pid);
  await browser?.close();
  await server?.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 5 });
}
