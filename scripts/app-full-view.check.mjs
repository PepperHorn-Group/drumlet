import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { cpus, homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';

/*
 * The full view in the built app.
 *   --timing            only the note timing
 *   --behaviour         everything except the note timing
 *   --browser=webkit    another engine. Leaves out the note timing, which is judged in Chromium.
 */
const flags = new Set(process.argv.slice(2));
const engine = process.argv.find(arg => arg.startsWith('--browser='))?.split('=')[1] ?? 'chromium';
const require = createRequire(import.meta.url);
const playwright = require(process.env.PLAYWRIGHT_CORE_PATH ? resolve(process.env.PLAYWRIGHT_CORE_PATH) : 'playwright-core');
const executablePath = engine !== 'chromium' ? undefined : process.env.CHROMIUM_PATH ?? join(
  homedir(), '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell',
);

const MODES = {
  Endless: { view: 'endless', chainMode: false },
  Paged: { view: 'paged', chainMode: false },
  'Paged with chaining': { view: 'paged', chainMode: true },
};
const PHONE = [375, 812];

/** A groove in 4/4 sixteenths, as the app saves it. */
function makeGroove(trackCount, pageCount, changes = {}) {
  const names = ['Hi-hat', 'Snare', 'Kick', 'Crash', 'Ride', 'High Tom', 'Floor Tom', 'Open Hat'];
  const samples = ['hh-closed1', 'snare-on1', 'kick', 'crash', 'ride', 'hi-tom', 'floor-tom', 'hh-open'];
  const colors = ['#FF6B6B', '#FFB347', '#A8E06C', '#5BC0EB', '#B39DDB', '#FFAB91', '#66D9A0', '#F48FB1'];
  const list = (length, item) => Array.from({ length }, (_, index) => item(index));
  return {
    pages: list(pageCount, page => ({
      id: `page-${page}`, name: `Page ${page + 1}`, sectionHeadings: page === 1 ? [{ id: 'chorus', step: 0, label: 'Chorus' }] : [],
      tracks: list(trackCount, track => ({
        id: `track-${track}`, name: names[track % 8], color: colors[track % 8], sourceType: 'kit', kitId: 'acoustic1',
        kitSample: samples[track % 8], instrument: 'TR-808', group: 'kick', velMode: 3, volume: 80, reverb: 0,
        mute: false, solo: false, _stashedSteps: {},
        ...(track === 1 && { sticking: 'RL'.repeat(8) }),
        steps: list(16, step => track === 2 && step === 4 ? { v: 3, active: 3, s: { 3: [3, 0, 2] } }
          : (step * (track + 1) + page) % 3 ? 0 : 1 + (step + track) % 3),
      })),
    })),
    currentPageIndex: 0, stepsPerPage: 16, bpm: 200, noteValue: '1/4', beatsPerBar: 4, stepValue: '1/16',
    swing: 0, swingTarget: '8th', humanize: 0, chainMode: false, loopGroove: true, activeCell: null, pendingSplit: null,
    ...changes,
  };
}

/** Opens the app with a groove and sound on. Only the app's own files load, so nothing reaches Directus. */
async function withApp(browser, origin, { mode = 'Endless', groove, viewport = PHONE, theme = 'light', cpu = 1, init, query = '' }, check) {
  const { view, chainMode } = MODES[mode];
  const context = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, hasTouch: true });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addInitScript(({ groove, view, theme }) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('drumlet-state-v2', JSON.stringify(groove));
        localStorage.setItem('drumlet-view-mode', view);
        localStorage.setItem('drumlet-theme', theme);
      }
      window.notes = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when = 0, ...args) {
        if (when > 0) window.notes.push((this.context.currentTime - when) * 1000);
        return start.call(this, when, ...args);
      };
    }, { groove: { ...groove, chainMode }, view, theme });
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/${query}`);
    await page.getByRole('button', { name: /Tap to Start/ }).click();
    await page.locator('.loading-indicator').waitFor({ state: 'detached' });
    if (cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const result = await check(page);
    assert.deepEqual(errors, [], 'uncaught browser errors');
    return result;
  } catch (cause) {
    throw new Error(`${mode} at ${viewport.join('x')}: ${cause.message}`, { cause });
  } finally {
    await context.close();
  }
}

const press = (scope, name) => scope.getByRole('button', { name, exact: true }).locator('visible=true').first().click();
const playing = page => page.waitForFunction(() => document.querySelector('.playhead-active, .notation-playhead'));

/* ---- note timing ---- */

const USABLE_TRIALS = 3;
const range = values => {
  const [low, high] = [Math.min(...values), Math.max(...values)].map(Math.round);
  return low === high ? `${low}` : `${low} to ${high}`;
};

/**
 * The app submits notes 100 ms early. Each trial holds how late the notes were just before an action (`control`) and
 * after it (`notes`). It counts if the control had 40 ms to spare, so a busy machine can't fail the check. Too few
 * that count proves nothing, so that fails as well.
 */
function judgeTiming(name, trials) {
  const results = [];
  const missing = [];
  for (const action of Object.keys(trials[0])) {
    const samples = trials.map(trial => trial[action]);
    for (const { problem } of samples) assert.ok(!problem, `${name}, ${action}: ${problem}`);
    const counted = samples.filter(({ control }) => control.length > 0 && Math.max(...control) < -40);
    for (const { notes } of counted) {
      assert.ok(notes.length > 0, `${name}, ${action}: no notes submitted`);
      const late = notes.filter(ms => ms > 0);
      assert.equal(late.length, 0, `${name}, ${action}: ${late.length} notes submitted late, by up to ${Math.ceil(Math.max(...late))} ms`);
    }
    if (counted.length < USABLE_TRIALS) missing.push(`${action} (${counted.length} of ${samples.length})`);
    else results.push(`${action} ${range(counted.map(({ notes }) => -Math.max(...notes)))}`);
  }
  assert.equal(missing.length, 0, `${name}: inconclusive, the machine is too busy to time ${missing.join(', ')}`);
  return results.join(', ');
}

function checkJudge() {
  const good = { control: [-80, -70], notes: [-60, -5], problem: '' };
  const trials = (...samples) => samples.map(sample => ({ open: { ...good, ...sample } }));
  assert.equal(judgeTiming('good', trials({}, {}, {})), 'open 5');
  for (const [samples, message] of [
    [trials({}, {}, { notes: [-60, 1] }), /1 notes submitted late, by up to 1 ms/],
    [trials({ notes: [] }, {}, {}), /no notes submitted/],
    [trials({}, {}), /inconclusive.*2 of 2/],
    [trials({}, {}, {}, { control: [-10], notes: [90] }).slice(1), /inconclusive.*2 of 3/],
    [trials({}, {}, { problem: 'pads missing' }), /pads missing/],
  ]) assert.throws(() => judgeTiming('synthetic', samples), message);
}

/** Opens, changes and closes the view once each way while the groove plays. Runs in the page. */
async function timeActions(actions) {
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const find = selector => document.querySelector(selector);
  const visible = element => {
    const box = element?.getBoundingClientRect();
    return !!box?.width && !!box.height && element.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true });
  };
  const until = async (check, limit) => {
    for (const end = performance.now() + limit; !check() && performance.now() < end;) await wait(40);
    return !!check();
  };
  const rowsDrawn = () => {
    const rows = [...document.querySelectorAll('.full-view-row')].filter(row => {
      const { top, bottom } = row.getBoundingClientRect();
      return top < innerHeight && bottom > 0;
    });
    return rows.length > 0 && rows.every(row => row.querySelector('.full-view-pad'));
  };
  const clean = () => !find('dialog') && document.querySelectorAll('.groove-drawing').length === 1
    && [...document.querySelectorAll('.endless-track-page, .track-row')].every(({ style }) => !style.contentVisibility);
  const gridBack = () => clean() && [...document.querySelectorAll('.step-cell.playhead-active')].some(visible);
  const scoreBack = () => clean() && !find('.step-cell') && visible(find('.groove-surface .verovio-container svg'));
  const all = {
    open: ['.full-view-open-btn', rowsDrawn, 'the grid was not drawn'],
    close: ['.full-view-close-btn', gridBack, 'the pads were not restored'],
    'open again': ['.full-view-open-btn', rowsDrawn, 'the grid was not drawn'],
    'change to Notation': ['.full-view-notation-btn', () => visible(find('dialog .verovio-container svg')) && find('.groove-surface .verovio-container svg'), 'the scores were not drawn'],
    'close on Notation': ['.full-view-close-btn', scoreBack, 'the score is not in the page'],
    'open on Notation': ['.full-view-open-btn', () => visible(find('dialog .verovio-container svg')), 'the score was not drawn'],
    'change to Grid': ['.full-view-grid-btn', rowsDrawn, 'the grid was not drawn'],
    'close on Grid': ['.full-view-close-btn', gridBack, 'the pads were not restored'],
  };
  const trial = {};
  for (const action of actions ?? Object.keys(all)) {
    const [target, check, problem] = all[action];
    await wait(100);
    const before = window.notes.length;
    await wait(400);
    const control = window.notes.slice(before);
    const from = window.notes.length;
    find(target).click();
    await wait(500);
    const done = await until(check, 8000);
    // A slow finish can hold up the notes after it, so wait for the next ones too.
    const finished = window.notes.length;
    const more = await until(() => window.notes.length > finished + 1, 1500);
    trial[action] = { control, notes: window.notes.slice(from), problem: !done ? problem : more ? '' : 'no notes after it finished' };
  }
  return trial;
}

/** Runs trials in one page until enough of them count. */
async function timeCase(browser, origin, name, options, actions) {
  return withApp(browser, origin, options, async page => {
    await press(page, 'Play');
    await playing(page);
    await page.waitForTimeout(600);
    const trials = [];
    for (;;) {
      trials.push(await page.evaluate(timeActions, actions));
      try {
        return judgeTiming(name, trials);
      } catch (error) {
        if (trials.length === 8 || !error.message.includes('inconclusive')) throw error;
      }
    }
  });
}

function idleCpu() {
  const total = () => cpus().reduce(([idle, all], { times }) => [idle + times.idle, all + Object.values(times).reduce((sum, ms) => sum + ms)], [0, 0]);
  const [idle, all] = total();
  return new Promise(done => setTimeout(() => {
    const [idleAfter, allAfter] = total();
    done(Math.round((idleAfter - idle) / (allAfter - all) * 100));
  }, 1000));
}

async function checkTiming(browser, origin) {
  checkJudge();
  const failures = [];
  // A page that stops for 200 ms as the view opens must fail.
  const stall = () => {
    const { showModal } = HTMLDialogElement.prototype;
    HTMLDialogElement.prototype.showModal = function () {
      showModal.call(this);
      for (const end = performance.now() + 200; performance.now() < end;);
    };
  };
  await assert.rejects(
    timeCase(browser, origin, 'stalled', { groove: makeGroove(4, 1), init: stall }, ['open', 'close']),
    error => {
      console.log(`PASS a 200 ms stall is caught: ${error.message}`);
      return /open: \d+ notes submitted late/.test(error.message);
    },
  );
  for (const mode of Object.keys(MODES)) {
    for (const [tracks, pages] of [[8, 8], [4, 1]]) {
      const name = `${mode}, ${tracks * pages * 16} pads`;
      const idle = await idleCpu();
      try {
        console.log(`PASS ${name}, ms to spare (${idle}% CPU idle): ${await timeCase(browser, origin, name, { mode, groove: makeGroove(tracks, pages) })}`);
      } catch (error) {
        console.log(`FAIL (${idle}% CPU idle) ${error.message}`);
        failures.push(error.message);
      }
    }
  }
  assert.deepEqual(failures, []);
}

const outDir = await mkdtemp(join(tmpdir(), 'drumlet-app-full-view-'));
let server;
let browser;
try {
  const buildOptions = { outDir, emptyOutDir: true };
  await build({ logLevel: 'warn', build: buildOptions });
  server = await preview({ logLevel: 'warn', build: buildOptions, preview: { host: '127.0.0.1', port: 0 } });
  browser = await playwright[engine].launch({ executablePath });
  const { origin } = new URL(server.resolvedUrls.local[0]);
  if (engine === 'chromium' && !flags.has('--behaviour')) await checkTiming(browser, origin);
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
