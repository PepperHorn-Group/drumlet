import { editorHtml, editorEntry } from './editor-embed.check.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';

const repo = resolve(import.meta.dirname, '..');
const packageDir = join(repo, 'packages/drumlet-player');
const playerPackage = '@pepperhorn/drumlet-player';

export const assetBase = '/custom-player-assets';
export const hostStyles = {
  clean: '',
  'button reset': 'button{all:unset}',
  'large fonts': '*{font-size:30px}',
  'button layout': 'button{padding:12px 20px;display:inline-block;font-size:18px}',
  'div padding': 'div{padding:20px}',
  'dialog styles': 'dialog,dialog[open]{position:relative;display:flex;width:300px;height:200px;margin:40px auto;padding:30px;border:9px solid red;border-radius:20px;background:red;color:red;opacity:.5;transform:scale(.8);animation:none}dialog::backdrop,dialog[open]::backdrop{background:red;backdrop-filter:blur(8px)}',
  tailwind: '',
};

function hostHtml(tailwind) {
  return `<!doctype html>
<html lang="en" class="fixture-document">
  <head class="fixture-head">
    <meta class="fixture-charset" charset="utf-8">
    <meta class="fixture-viewport" name="viewport" content="width=device-width, initial-scale=1">
    <title class="fixture-title">Packed Drumlet Player</title>
    ${tailwind ? '<link class="fixture-tailwind" rel="stylesheet" href="/host-tailwind.css">' : ''}
    <style class="fixture-layout">
      .fixture-page { width: 640px; margin: 24px auto; }
      .fixture-player { margin-block: 16px; }
      .fixture-embed { width: 520px; margin: 11px; outline: 3px solid rgb(12, 34, 56); }
      .fixture-content-box { box-sizing: content-box; width: 84px; padding: 7px; }
    </style>
  </head>
  <body class="fixture-body">
    <main class="fixture-page">
      <h1 class="fixture-heading font-bold px-4" data-probe>Packed Drumlet Player</h1>
      <h2 class="fixture-subheading text-text" data-probe>Outside the player</h2>
      <p class="fixture-paragraph" data-probe>Host copy</p>
      <button class="fixture-button hw-btn size-11" type="button" data-probe>Host button</button>
      <button class="fixture-pad step-cell pad" type="button" data-probe>Host pad</button>
      <a class="fixture-link text-text" href="#players" data-probe>Players</a>
      <a class="fixture-secondary-link" href="#players" data-probe>Another link</a>
      <input class="fixture-input" aria-label="Host text" value="Host text" data-probe>
      <input class="fixture-checkbox" aria-label="Host checkbox" type="checkbox" data-probe>
      <div class="fixture-content-box grid bg-card" data-probe>Content box</div>
      <span class="fixture-span step-cell-label" data-probe>Host label</span>
      <select class="fixture-select" aria-label="Host select" data-probe>
        <option class="fixture-option">Host option</option>
      </select>
      <section id="players" class="fixture-players" aria-label="Drumlet players"></section>
    </main>
    <script class="fixture-entry" type="module" src="/main.jsx"></script>
  </body>
</html>`;
}

const hostEntry = `
import { createRoot } from 'react-dom/client';
import { DrumletPlayer } from '${playerPackage}';
import playerCss from '${playerPackage}/style.css?url&no-inline';
import stickingFixture from './sticking-v4.json';

const params = new URLSearchParams(location.search);
const mode = params.get('mode');
const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
const variant = document.createElement('style');
variant.className = 'fixture-host-variant';
variant.textContent = ${JSON.stringify(hostStyles)}[params.get('host')] ?? '';
document.head.append(variant);

if (!params.has('no-player-css')) {
  const sheet = document.createElement('link');
  sheet.className = 'fixture-player-css';
  sheet.rel = 'stylesheet';
  sheet.href = playerCss;
  await new Promise((resolve, reject) => {
    sheet.onload = resolve;
    sheet.onerror = reject;
    document.head.append(sheet);
  });
}

window.playbackEvents = [];
const hosted = mode === 'audio-host';
const presets = mode === 'shared' ? Array(8).fill('minimal')
  : hosted ? Array(3).fill('minimal')
    : mode === 'none' ? ['none'] : mode === 'grid' ? ['full'] : ['full', 'minimal'];
const acousticKeys = ['kick', 'snare-on1', 'hh-closed1'];
const payload = {
  ...stickingFixture.payload,
  t: stickingFixture.payload.t.map(({ n }, index) => ({
    n, st: 'k', ki: 'acoustic1', ks: acousticKeys[index],
  })),
};
let audio;
let owner;
window.hostResumeCalls = 0;
const audioHost = {
  getAudio() {
    if (!audio) {
      const context = new AudioContext();
      const master = context.createGain();
      master.connect(context.destination);
      audio = { context, master };
    }
    return audio;
  },
  async resume(context) {
    window.hostResumeCalls++;
    if (context.state !== 'running') await context.resume();
    return context.state === 'running';
  },
  claim(next) {
    const previous = owner;
    owner = next;
    if (previous !== next) previous?.stop();
  },
  release(released) { if (released === owner) owner = undefined; },
};
window.stopFromAudioHost = () => owner?.stop();

createRoot(document.getElementById('players')).render(presets.map((chrome, index) => (
  <div className="fixture-player" data-player-index={index} key={index}>
    <DrumletPlayer
      className="fixture-embed" groove={hosted ? payload : 'rock-basic-8ths'} display="grid" chrome={chrome}
      audioHost={hosted ? audioHost : undefined}
      theme={index % 2 === 0 ? theme : theme === 'dark' ? 'light' : 'dark'}
      assetBaseUrl="${assetBase}"
      onPlay={() => window.playbackEvents.push([index, 'play'])}
      onStop={() => window.playbackEvents.push([index, 'stop'])}
      onStep={() => window.playbackEvents.push([index, 'step'])}
      onError={error => window.playbackEvents.push([index, 'error', error.message])}
    />
  </div>
)));
`;

const messageHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>Drumlet full view</title>
    <style>
      body { margin: 0; font: 16px/1.5 sans-serif; }
      .message-banner { position: sticky; top: 0; z-index: 2147483647; padding: 8px; background: gold; }
      .message { padding: 0 8px; }
      .message-text { margin: 16px 0; }
    </style>
  </head>
  <body><div id="message"></div><script type="module" src="/message.jsx"></script></body>
</html>`;

// Every query parameter is optional: groove, w, chrome, view, display, theme, bpm, n, lead, tail,
// host (a key of hostStyles), strict, hosted, no-full-view.
const messageEntry = `
import { createRef, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DrumletPlayer } from '${playerPackage}';
import '${playerPackage}/style.css';

const params = new URLSearchParams(location.search);
const style = document.createElement('style');
style.textContent = ${JSON.stringify(hostStyles)}[params.get('host')] ?? '';
document.head.append(style);

// made-<tracks>x<pages>x<steps per page>, in 4/4 sixteenths
function makeGroove(tracks, pages, steps = 16) {
  const names = ['Hi-hat', 'Snare', 'Kick', 'Crash', 'Ride', 'High Tom', 'Floor Tom', 'Open Hat', 'Hat Foot',
    'Cross-stick', 'Cowbell', 'Shaker', 'Clap', 'Conga Hi', 'Conga Mid', 'Conga Low'];
  const list = (length, item) => Array.from({ length }, (_, index) => item(index));
  return {
    v: 4, b: 200, sw: 0, st: '8th', hu: 0, sp: steps, nv: '1/4', bb: 4, sv: '1/16', pm: null,
    t: list(tracks, i => ({ n: names[i % 16], st: 'k', ki: 'acoustic1', ks: ['hh-closed1', 'snare-on1', 'kick'][i % 3] })),
    pg: list(pages, page => ({
      n: 'Bar ' + (page + 1),
      s: list(tracks, track => list(steps, step => (step * (track + 1) + page) % 3 ? 0 : 1 + (step + track) % 3).join('')),
      k: list(tracks, track => track === 1 ? list(steps, step => 'RL'[step % 2]).join('') : 0),
    })),
  };
}

const made = /^made-(\\d+)x(\\d+)(?:x(\\d+))?$/.exec(params.get('groove'));
const first = made ? makeGroove(...made.slice(1).filter(Boolean).map(Number)) : params.get('groove') ?? 'cuban-salsa-cascara';
let audio, owner;
const audioHost = {
  getAudio() {
    if (!audio) {
      const context = new AudioContext();
      const master = context.createGain();
      master.connect(context.destination);
      audio = { context, master };
    }
    return audio;
  },
  async resume(context) { await context.resume(); return context.state === 'running'; },
  claim(next) { const previous = owner; owner = next; if (previous !== next) previous?.stop(); },
  release(released) { if (released === owner) owner = undefined; },
};
const number = (name, fallback) => params.has(name) ? Number(params.get(name)) : fallback;
window.playbackEvents = [];
window.players = Array.from({ length: number('n', 1) }, () => createRef());

function Message() {
  const [groove, setGroove] = useState(first);
  const [fullView, setFullView] = useState(params.has('no-full-view') ? false : undefined);
  Object.assign(window, { setGroove, setFullView });
  return (
    <>
      <div className="message-banner">Sticky banner</div>
      <main className="message" style={{ width: number('w') }}>
        <h1 className="message-title">This week's groove</h1>
        <div className="message-text" style={{ height: number('lead', 60) }}>Try this one slowly first.</div>
        {groove && window.players.map((ref, index) => (
          <div className="message-player" key={index}>
            <DrumletPlayer ref={ref} groove={groove} assetBaseUrl="${assetBase}"
              fullView={fullView}
              audioHost={params.has('hosted') ? audioHost : undefined}
              bpm={number('bpm')}
              {...Object.fromEntries(['chrome', 'view', 'display', 'theme'].filter(name => params.has(name)).map(name => [name, params.get(name)]))}
              onPlay={() => window.playbackEvents.push([index, 'play'])}
              onStop={() => window.playbackEvents.push([index, 'stop'])}
              onStep={step => window.playbackEvents.push([index, 'step', step])}
              onError={error => window.playbackEvents.push([index, 'error', error.message])}
            />
          </div>
        ))}
        <div className="message-text" style={{ height: number('tail', 900) }}>Send us a video when you're ready.</div>
      </main>
    </>
  );
}
const app = <Message />;
createRoot(document.getElementById('message')).render(params.has('strict') ? <StrictMode>{app}</StrictMode> : app);
`;

async function assertFreshLibrary() {
  const entry = join(packageDir, 'dist/index.js');
  const built = await stat(entry).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    throw new Error('Missing packages/drumlet-player/dist/index.js. Run npm run build:lib first.');
  });
  const source = join(repo, 'src');
  const appEntries = new Set(['App.tsx', 'main.tsx', join('player', 'demo.tsx')]);
  const files = await readdir(source, { withFileTypes: true, recursive: true });
  for (const file of files) {
    if (!file.isFile() || /\.(test|spec)\./.test(file.name)) continue;
    if (relative(source, file.parentPath).split(sep).some(dir => /^(tests?|__tests__)$/.test(dir))) continue;
    const path = join(file.parentPath, file.name);
    if (appEntries.has(relative(source, path))) continue;
    if ((await stat(path)).mtimeMs > built.mtimeMs) {
      throw new Error(`Packed library is stale: ${relative(repo, path)} is newer than dist/index.js. Run npm run build:lib first.`);
    }
  }
}

export function npm(args, cwd, { capture = false, timeout } = {}) {
  try {
    return execFileSync('npm', args, { cwd, timeout, encoding: 'utf8', stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'] });
  } catch (error) {
    if (error.code !== 'ETIMEDOUT') throw error;
    throw new Error(`Temporary host npm ${args[0]} timed out after ${timeout / 1000}s`, { cause: error });
  }
}

/** Packs the built library into `dir` and returns the tarball's name. */
export async function packLibrary(dir) {
  await assertFreshLibrary();
  const [pack] = JSON.parse(npm(['pack', packageDir, '--json', '--ignore-scripts'], dir, { capture: true }));
  if (pack.files.some(file => file.path === 'dist/modules.json')) throw new Error('Packed the build module list');
  return pack.filename;
}

const lock = JSON.parse(await readFile(join(repo, 'package-lock.json'), 'utf8'));
export const lockedVersion = name => lock.packages[`node_modules/${name}`].version;

/** The host's bundler must put Verovio in a worker file of its own, and in the fallback that a page rarely needs. */
export async function checkHostWorker(assets) {
  const scripts = (await readdir(assets)).filter(name => name.endsWith('.js'));
  const holding = async text => {
    const found = await Promise.all(scripts.map(async name => (await readFile(join(assets, name), 'utf8')).includes(text) && name));
    return found.filter(Boolean);
  };
  const engines = await holding('vrvToolkit_renderToSVG');
  const file = engines.find(name => name.startsWith('notationWorker'));
  if (!file || engines.length !== 2) throw new Error(`Expected Verovio in a worker and a fallback, not in ${engines.join(', ')}`);
  if (!(await holding(file)).length) throw new Error(`Nothing starts ${file}`);
  return file;
}

/** The start of the percussion clef in Petaluma. Verovio falls back to another font without an error. */
const PETALUMA_CLEF = 'M334 -250c-35 0 -85 21 -96 46';

/**
 * Shows the player's score and checks that it came from the worker, in the right font, with nothing loaded early.
 * A dev server doesn't bundle the worker, and Chromium lists what the worker imports as if the page had loaded it.
 */
export async function checkWorkerScore(browser, url, { dev = false } = {}) {
  const page = await browser.newPage();
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.workerScores = 0;
      window.Worker = class extends window.Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', ({ data }) => { if (data.scores) window.workerScores++; });
        }
      };
    });
    const engineFiles = () => page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name)
      .filter(name => /notationWorker|toolkit|verovio|petaluma/i.test(name)));
    await page.goto(url);
    await page.locator('.step-cell').first().waitFor({ timeout: 60_000 });
    await page.waitForLoadState('networkidle');
    assert.deepEqual(await engineFiles(), [], 'nothing for notation loads with the grid');
    await page.locator('.drumlet-player-notation-btn').first().click();
    await page.locator('.verovio-container > svg').first().waitFor({ timeout: 60_000 });
    const files = await engineFiles();
    const [worker, ...others] = files.filter(name => !/petaluma/i.test(name));
    assert.match(worker, /\/notationWorker[^/]*$/, 'the worker loads');
    if (!dev) assert.deepEqual(others, [], 'the fallback engine never loads');
    assert.equal(await page.evaluate(() => window.workerScores), 1, 'the worker draws the score');
    assert.deepEqual(page.workers().map(running => running.url()), [worker], 'one worker runs');
    assert.equal(new URL(worker).origin, new URL(url).origin, 'the worker comes from the same origin');
    const score = page.locator('.verovio-container').first();
    assert.ok((await score.innerHTML()).includes(PETALUMA_CLEF), 'the score uses Petaluma');
    assert.deepEqual(errors, []);
    return { worker: new URL(worker).pathname, bars: await score.locator('g.measure').count() };
  } finally {
    await page.close();
  }
}

export async function withPackedHost(check, { installPlaywright = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'drumlet-pack-'));
  try {
    const tarball = await packLibrary(dir);
    const version = lockedVersion;
    const host = {
      private: true,
      type: 'module',
      scripts: { build: 'vite build' },
      dependencies: { [playerPackage]: `file:./${tarball}`, react: version('react'), 'react-dom': version('react-dom') },
      devDependencies: {
        pepperscore: '0.4.1',
        'axe-core': '4.10.3',
        vite: version('vite'),
        '@vitejs/plugin-react': version('@vitejs/plugin-react'),
        tailwindcss: version('tailwindcss'),
        '@tailwindcss/vite': version('@tailwindcss/vite'),
        ...(installPlaywright && { 'playwright-core': '1.64.1' }),
      },
      // Verovio 6.5.0 drops the option that loads Petaluma, so test the version this repo tests with.
      overrides: { verovio: version('verovio') },
    };
    await Promise.all([
      writeFile(join(dir, 'package.json'), JSON.stringify(host)),
      cp(join(packageDir, 'scripts/verify-codec.mjs'), join(dir, 'verify-codec.mjs')),
      cp(join(repo, 'src/state/__fixtures__/sticking-v4.json'), join(dir, 'sticking-v4.json')),
      writeFile(join(dir, 'index.html'), hostHtml(false)),
      writeFile(join(dir, 'tailwind.html'), hostHtml(true)),
      writeFile(join(dir, 'host-tailwind.css'), '@import "tailwindcss" source(none);\n@source "./tailwind.html";\n'),
      writeFile(join(dir, 'main.jsx'), hostEntry),
      writeFile(join(dir, 'message.html'), messageHtml),
      writeFile(join(dir, 'message.jsx'), messageEntry),
      writeFile(join(dir, 'editor.html'), editorHtml),
      writeFile(join(dir, 'editor.jsx'), editorEntry),
      writeFile(join(dir, 'vite.config.js'), `
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default {
  plugins: [react(), tailwind()],
  build: { manifest: true, rolldownOptions: { input: ['index', 'tailwind', 'message', 'editor'].map(name => import.meta.dirname + '/' + name + '.html') } },
};
`),
    ]);
    npm(['install', '--no-audit', '--no-fund', '--ignore-scripts', '--prefer-offline'], dir, { timeout: 120_000 });
    const codecNode = execFileSync(process.env.DRUMLET_CODEC_NODE || process.execPath, ['verify-codec.mjs'], {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
    }).trim();
    await cp(join(dir, 'node_modules', playerPackage, 'dist', 'kits'), join(dir, 'public', assetBase, 'kits'), { recursive: true });
    await cp(join(repo, 'public/samples/acoustic1/acoustic-Kick.ogg'), join(dir, 'public/score/c.ogg'));
    await writeFile(join(dir, 'public/score/notes.json'), JSON.stringify({ name: 'Piano', notes: { 60: 'c.ogg' } }));
    npm(['run', 'build'], dir);
    const worker = await checkHostWorker(join(dir, 'dist/assets'));
    await check(dir, [
      { check: 'npm pack', result: tarball },
      { check: 'fresh host install', result: 'tarball + React peers' },
      { check: 'Packed codec', result: `Node ${codecNode}, no browser globals` },
      { check: 'Vite production build', result: 'standard and Tailwind hosts' },
      { check: 'Score engine in the build', result: `${worker} and a fallback` },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  await withPackedHost((_dir, results) => console.table(results));
}
