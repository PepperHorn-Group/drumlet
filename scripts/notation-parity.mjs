/**
 * Compares the score of every stock groove, wrapped and endless, between an earlier commit and this checkout.
 * It draws in Chromium, because jsdom can't measure positions. Not part of CI.
 *
 *   node scripts/notation-parity.mjs <commit>
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { build, preview } from 'vite';

const repo = resolve(import.meta.dirname, '..');
const commit = process.argv[2];
assert(commit, 'Usage: node scripts/notation-parity.mjs <commit>');
const executablePath = process.env.CHROMIUM_PATH || join(homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');

const entry = tree => `
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import NotationView from '${tree}/src/components/NotationView.tsx';
import { STOCK_RHYTHMS, findStockRhythm, stockRhythmToState } from '${tree}/src/state/stockRhythms.ts';

window.grooves = STOCK_RHYTHMS.rhythms.map(({ id }) => id);
window.draw = (id, layout) => new Promise((resolve, reject) => {
  const { pages, stepsPerPage, beatsPerBar, noteValue, stepValue } = stockRhythmToState(findStockRhythm(id));
  const host = document.createElement('div');
  host.style.width = '900px';
  document.body.replaceChildren(host);
  const root = createRoot(host);
  const timer = setTimeout(() => reject(new Error('No score for ' + id)), 30000);
  root.render(createElement(NotationView, {
    pages, stepsPerPage, beatsPerBar, noteValue, stepValue, layout, currentStep: -1, currentPageIndex: 0,
    onDrawn({ svg, layout }) {
      clearTimeout(timer);
      resolve({ svg: svg.outerHTML, layout });
      setTimeout(() => root.unmount());
    },
  }));
});
`;

/** Verovio gives most elements a random id, so number them instead. The order of attributes and
 * the space between two parts of an endless score mean nothing. */
function normalise({ svg, layout }) {
  const ids = new Map();
  for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) {
    if (!/^(step|bar)-/.test(id)) ids.set(id, `id-${ids.size}`);
  }
  return {
    svg: svg.replace(/[\w-]+/g, word => ids.get(word) ?? word)
      .replace(/<\/svg>\s+<svg/g, '</svg><svg')
      .replace(/(?: [\w:-]+="[^"]*"){2,}/g, attributes => attributes.match(/ [\w:-]+="[^"]*"/g).sort().join('')),
    layout: JSON.stringify(layout),
  };
}

function difference(before, after) {
  for (const part of ['svg', 'layout']) {
    const [a, b] = [before[part], after[part]];
    if (a === b) continue;
    let at = 0;
    while (a[at] === b[at]) at++;
    return `${part} differs at ${at}: ${a.slice(Math.max(0, at - 60), at + 60)} | ${b.slice(Math.max(0, at - 60), at + 60)}`;
  }
}

const dir = await mkdtemp(join(tmpdir(), 'drumlet-parity-'));
const servers = [];
let browser;
try {
  await symlink(join(repo, 'node_modules'), join(dir, 'node_modules'));
  const old = join(dir, 'old');
  await mkdir(old);
  execFileSync('tar', ['x', '-C', old], { input: execFileSync('git', ['archive', commit], { cwd: repo, maxBuffer: 2 ** 30 }) });

  browser = await chromium.launch({ executablePath });
  const pages = await Promise.all([old, repo].map(async (tree, index) => {
    const root = join(dir, `page-${index}`);
    await mkdir(root);
    await writeFile(join(root, 'index.html'), '<!doctype html><script type="module" src="/main.js"></script>');
    await writeFile(join(root, 'main.js'), entry(tree));
    await build({ configFile: false, root, publicDir: join(tree, 'public'), plugins: [react()], logLevel: 'error' });
    const server = await preview({ configFile: false, root, preview: { host: '127.0.0.1', port: 0 } });
    servers.push(server);
    const page = await browser.newPage();
    page.on('pageerror', error => { throw error; });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => window.draw);
    return page;
  }));

  const grooves = await pages[1].evaluate(() => window.grooves);
  assert.equal(grooves.length, 98);
  const problems = [];
  let colours = 0;
  for (const layout of ['wrapped', 'endless']) {
    for (const id of grooves) {
      const [before, after] = (await Promise.all(pages.map(page => page.evaluate(([id, layout]) => window.draw(id, layout), [id, layout])))).map(normalise);
      const problem = difference(before, after);
      if (problem) problems.push(`${id}, ${layout}: ${problem}`);
      // The comparison must see one note in another colour.
      const recoloured = after.svg.replace(/fill="rgba\([^"]+"/, 'fill="rgba(1,2,3,1.00)"');
      if (difference(after, { ...after, svg: recoloured })) colours++;
    }
  }
  assert.equal(colours, 196, 'A changed note colour went unnoticed');
  console.log(problems.join('\n') || `${grooves.length} grooves match ${commit}, wrapped and endless. One recoloured note was noticed in each score.`);
  process.exitCode = problems.length ? 1 : 0;
} finally {
  await browser?.close();
  await Promise.all(servers.map(server => server.close()));
  await rm(dir, { recursive: true, force: true });
}
