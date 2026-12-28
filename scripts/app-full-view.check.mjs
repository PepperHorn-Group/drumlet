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
 *   --only=closing      just the behaviour checks with this in their name
 *   --browser=webkit    another engine. Leaves out the note timing, which is judged in Chromium.
 *   --no-pad-shadows    hides the pads' shadows, which headless WebKit draws very slowly. Report both results.
 */
const flags = new Set(process.argv.slice(2));
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
const engine = option('browser') ?? 'chromium';
const require = createRequire(import.meta.url);
const playwright = require(process.env.PLAYWRIGHT_CORE_PATH ? resolve(process.env.PLAYWRIGHT_CORE_PATH) : 'playwright-core');
// CHROMIUM_PATH, WEBKIT_PATH or FIREFOX_PATH. Without the last two, Playwright picks its own copy.
const executablePath = process.env[`${engine.toUpperCase()}_PATH`] ?? (engine !== 'chromium' ? undefined : join(
  homedir(), '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell',
));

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
async function withApp(browser, origin, { mode = 'Endless', groove, viewport = PHONE, theme = 'light', init, abort, query = '', start = true }, check) {
  const { view, chainMode } = MODES[mode];
  const context = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, hasTouch: true });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    if (abort) await context.route(abort, route => route.abort());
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
    if (flags.has('--no-pad-shadows')) await page.addStyleTag({ content: '.pad{box-shadow:none!important;animation:none!important}' });
    if (start) {
      await page.getByRole('button', { name: /Tap to Start/ }).click();
      await page.locator('.loading-indicator').waitFor({ state: 'detached' });
    }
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
/** Share of the CPU, in %. Below about this, notes are late here with no view at all. */
const MIN_IDLE = 40;
/** Longest wait for a calm moment, in ms. Raise it with IDLE_WAIT on a shared machine. */
const IDLE_WAIT = Number(process.env.IDLE_WAIT ?? 60_000);
const range = values => {
  const [low, high] = [Math.min(...values), Math.max(...values)].map(Math.round);
  return low === high ? `${low}` : `${low} to ${high}`;
};

/**
 * The app submits notes 100 ms early. Each trial holds how late the notes were just before an action (`control`) and
 * after it (`notes`), and how much of the machine's CPU was `idle` meanwhile. It counts if the control had 40 ms to
 * spare and enough CPU was idle, so other work can't fail the check. Too few that count proves nothing, so that fails
 * as well.
 */
function judgeTiming(name, trials) {
  const results = [];
  const missing = [];
  for (const action of Object.keys(trials[0])) {
    const samples = trials.map(trial => trial[action]);
    for (const { problem } of samples) assert.ok(!problem, `${name}, ${action}: ${problem}`);
    const counted = samples.filter(({ control, idle }) => idle >= MIN_IDLE && control.length > 0 && Math.max(...control) < -40);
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
  const good = { control: [-80, -70], notes: [-60, -5], problem: '', idle: 70 };
  const trials = (...samples) => samples.map(sample => ({ open: { ...good, ...sample } }));
  assert.equal(judgeTiming('good', trials({}, {}, {})), 'open 5');
  for (const [samples, message] of [
    [trials({}, {}, { notes: [-60, 1] }), /1 notes submitted late, by up to 1 ms/],
    [trials({ notes: [] }, {}, {}), /no notes submitted/],
    [trials({}, {}), /inconclusive.*2 of 2/],
    [trials({}, {}, {}, { control: [-10], notes: [90] }).slice(1), /inconclusive.*2 of 3/],
    [trials({}, {}, {}, { idle: 10, notes: [90] }).slice(1), /inconclusive.*2 of 3/],
    [trials({}, {}, { problem: 'pads missing' }), /pads missing/],
  ]) assert.throws(() => judgeTiming('synthetic', samples), message);
}

const ACTIONS = ['open', 'close', 'open again', 'change to Notation', 'close on Notation', 'open on Notation', 'change to Grid', 'close on Grid'];

/** Does one action while the groove plays. Runs in the page. */
async function timeAction(action) {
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
    return rows.length > 0 && rows.every(row => row.querySelector('.full-view-row-drawing'));
  };
  const clean = () => !find('dialog') && document.querySelectorAll('.groove-drawing').length === 1
    && [...document.querySelectorAll('.endless-track-page, .track-row')].every(({ style }) => !style.contentVisibility);
  const gridBack = () => clean() && [...document.querySelectorAll('.step-cell.playhead-active')].some(visible);
  const scoreBack = () => clean() && !find('.step-cell') && visible(find('.groove-surface .verovio-container svg'));
  const drawn = 'the grid was not drawn';
  const inDialog = () => visible(find('dialog .verovio-container svg'));
  const [target, check, problem] = {
    open: ['.full-view-open-btn', rowsDrawn, drawn],
    close: ['.full-view-close-btn', gridBack, 'the pads were not restored'],
    'open again': ['.full-view-open-btn', rowsDrawn, drawn],
    'change to Notation': ['.full-view-notation-btn', () => inDialog() && find('.groove-surface .verovio-container svg'), 'the scores were not drawn'],
    'close on Notation': ['.full-view-close-btn', scoreBack, 'the score is not in the page'],
    'open on Notation': ['.full-view-open-btn', inDialog, 'the score was not drawn'],
    'change to Grid': ['.full-view-grid-btn', rowsDrawn, drawn],
    'close on Grid': ['.full-view-close-btn', gridBack, 'the pads were not restored'],
  }[action];
  await wait(100);
  const before = window.notes.length;
  await wait(400);
  const from = window.notes.length;
  const control = window.notes.slice(before);
  find(target).click();
  await wait(500);
  const done = await until(check, 8000);
  // A slow finish can hold up the notes after it, so wait for the next ones too.
  const finished = window.notes.length;
  const more = await until(() => window.notes.length > finished + 1, 1500);
  return { control, notes: window.notes.slice(from), problem: !done ? problem : more ? '' : 'no notes after it finished' };
}

function cpuTimes() {
  return cpus().reduce(([idle, all], { times }) => [idle + times.idle, all + Object.values(times).reduce((sum, ms) => sum + ms)], [0, 0]);
}

function idleSince([idle, all]) {
  const [idleNow, allNow] = cpuTimes();
  return Math.round((idleNow - idle) / (allNow - all) * 100);
}

/** Runs trials in one page until enough of them count. */
async function timeCase(browser, origin, name, options, actions = ACTIONS) {
  await waitForIdleCpu();
  return withApp(browser, origin, options, async page => {
    await press(page, 'Play');
    await playing(page);
    await page.waitForTimeout(600);
    const trials = [];
    for (;;) {
      const trial = {};
      for (const action of actions) {
        const start = cpuTimes();
        trial[action] = await page.evaluate(timeAction, action);
        trial[action].idle = idleSince(start);
      }
      trials.push(trial);
      try {
        return judgeTiming(name, trials);
      } catch (error) {
        if (trials.length === 8 || !error.message.includes('inconclusive')) throw error;
        await waitForIdleCpu();
      }
    }
  });
}

/** Other work on the machine makes notes late with no view at all. Give it a while to calm down. */
async function waitForIdleCpu() {
  for (const end = Date.now() + IDLE_WAIT; Date.now() < end;) {
    const start = cpuTimes();
    await new Promise(done => setTimeout(done, 1000));
    if (idleSince(start) >= MIN_IDLE + 10) return;
  }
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
      return error.message.includes('notes submitted late');
    },
  );
  for (const mode of Object.keys(MODES)) {
    for (const [tracks, pages] of [[8, 8], [4, 1]]) {
      const name = `${mode}, ${tracks * pages * 16} pads`;
      try {
        console.log(`PASS ${name}, ms to spare: ${await timeCase(browser, origin, name, { mode, groove: makeGroove(tracks, pages) })}`);
      } catch (error) {
        console.log(`FAIL ${error.message}`);
        failures.push(error.message);
      }
    }
  }
  assert.deepEqual(failures, []);
}

/* ---- behaviour ---- */

const view = page => page.locator('dialog');
const rowsDrawn = page => page.waitForFunction(() => {
  const rows = [...document.querySelectorAll('.full-view-row')].filter(row => {
    const { top, bottom } = row.getBoundingClientRect();
    return top < innerHeight && bottom > 0;
  });
  return rows.length > 0 && rows.every(row => row.querySelector('.full-view-row-drawing'));
});
/** Waits for the page underneath as well, which comes back a piece at a time. */
const closed = page => page.waitForFunction(() => !document.querySelector('dialog')
  && document.querySelectorAll('.groove-drawing').length === 1
  && [...document.querySelectorAll('.endless-track-page, .track-row')].every(({ style }) => !style.contentVisibility && !style.width));
const scoreIn = (page, scope) => page.locator(`${scope} .verovio-container > svg`).waitFor();

async function openView(page) {
  // Playwright would scroll the page to reach the button.
  await page.locator('.full-view-open-btn').evaluate(button => button.click());
  await view(page).locator('.full-view-pad, .verovio-container > svg').first().waitFor();
}

async function closeView(page) {
  await press(view(page), 'Close full view');
  await closed(page);
}

/** What the app has saved. It saves a second after the last change. */
async function saved(page) {
  // The app saves 1 s after it has drawn a change. Wait on the page's clock, which runs late when the machine is busy.
  return page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    await new Promise(done => setTimeout(done, 1300));
    return JSON.parse(localStorage.getItem('drumlet-state-v2'));
  });
}

const tempo = page => page.evaluate(() => Number([...document.querySelectorAll('.bpm-input')].find(input => input.offsetWidth).value));
const isPlaying = page => page.locator('.mobile-play-btn').getAttribute('aria-label').then(label => label === 'Stop');
const notesFlow = async page => {
  const from = await page.evaluate(() => window.notes.length);
  await page.waitForFunction(count => window.notes.length > count + 2, from);
};

/** AC1 and AC6: in reach on a phone, and the view fits the screen either way up. */
async function checkButton(browser, origin) {
  for (const viewport of [[320, 640], [360, 740], PHONE, [768, 1024], [812, 375], [1280, 800]]) {
    await withApp(browser, origin, { mode: viewport[0] < 768 ? 'Paged' : 'Endless', groove: makeGroove(4, 4), viewport }, async page => {
      const box = await page.locator('.full-view-open-btn').evaluate(button => {
        const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
        const tabs = button.closest('.page-tabs');
        const others = [...tabs.querySelectorAll('button, select, input')].filter(other => other !== button && other.offsetWidth);
        return {
          inSight: left >= 0 && right <= innerWidth && tabs.scrollLeft === 0,
          target: Math.min(width, height),
          covers: others.some(other => {
            const next = other.getBoundingClientRect();
            return next.left < right && next.right > left && next.top < bottom && next.bottom > top;
          }),
        };
      });
      assert.deepEqual({ ...box, target: box.target >= (viewport[0] < 768 ? 40 : 32) }, { inSight: true, target: true, covers: false });
      for (const playFirst of [false, true]) {
        if (playFirst) {
          await page.locator('.mobile-play-btn, .transport-play-btn, [title="Play"]').locator('visible=true').first().click();
          await playing(page);
        }
        await page.locator('.full-view-open-btn').tap();
        await rowsDrawn(page);
        const look = await view(page).evaluate(dialog => {
          const { width, height } = dialog.getBoundingClientRect();
          return {
            covers: width === innerWidth && height === innerHeight && dialog.contains(document.elementFromPoint(5, 5)),
            sideways: dialog.scrollWidth > dialog.clientWidth,
            bar: dialog.querySelector('.full-view-bar').offsetHeight <= 56,
            pads: dialog.querySelector('.full-view-row-drawing .full-view-track').children.length,
          };
        });
        assert.deepEqual(look, { covers: true, sideways: false, bar: true, pads: viewport[0] < 768 ? 16 : 32 });
        await closeView(page);
      }
    });
  }
}

/** AC2: turning the phone keeps the music going and the playing row in sight. */
async function checkTurning(browser, origin, mode) {
  await withApp(browser, origin, { mode, groove: makeGroove(4, 8) }, async page => {
    await press(page, 'Play');
    await playing(page);
    await openView(page);
    for (const [width, height] of [[812, 375], PHONE]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const row = document.querySelector('.full-view-row[data-current]')?.getBoundingClientRect();
        return row && row.top >= 40 && row.bottom <= innerHeight + 1 && document.querySelector('[data-current] .full-view-pad');
      });
      await notesFlow(page);
    }
    await closeView(page);
    await notesFlow(page);
  });
}

/** AC3: the view shows the app's groove, edits included, and its tempo and loop are the app's. */
async function checkMatches(browser, origin, mode) {
  const whole = mode !== 'Paged';
  await withApp(browser, origin, { mode, groove: makeGroove(4, 3, { currentPageIndex: 1, bpm: 100 }) }, async page => {
    // An edit that isn't saved to the library yet.
    await page.locator('.step-cell').first().click();
    const before = await saved(page);
    await openView(page);
    // Grid draws the rows near the screen, which is all of them here.
    await page.waitForFunction(count => document.querySelectorAll('.full-view-row .full-view-row-drawing').length === count, whole ? 3 : 1);
    const shown = await page.evaluate(() => [...document.querySelectorAll('.full-view-row')].map(row =>
      [...row.querySelectorAll('.full-view-row-track')].map(track => [...track.querySelectorAll('.full-view-pad')].map(pad => {
        const split = [...pad.querySelectorAll('.full-view-split')];
        return split.length ? split.map(part => part.classList.contains('split-segment-on')) : [pad.classList.contains('pad-on')];
      }))));
    const pages = whole ? before.pages : [before.pages[before.currentPageIndex]];
    const parts = step => typeof step === 'number' ? [step] : step.active ? step.s[step.active] : [step.v];
    assert.deepEqual(shown, pages.map(({ tracks }) => tracks.map(({ steps }) => steps.map(step => parts(step).map(level => level > 0)))));
    const headings = await page.locator('.full-view-row-headings').allTextContents();
    assert.deepEqual(headings, whole ? ['Bar 1 · Page 1', 'Bar 2 · Chorus', 'Bar 3 · Page 3'] : ['Bar 1 · Chorus']);
    const hands = pages.flatMap(({ tracks }) => [...(tracks[1].sticking ?? '')].filter(hand => 'RLB'.includes(hand)));
    const letters = await page.locator('.full-view-row-track:nth-child(3) .full-view-pad-letter').allTextContents();
    assert.deepEqual(letters, hands, 'sticking');

    await view(page).getByRole('slider', { name: 'Tempo (BPM)' }).press('ArrowUp');
    const loop = view(page).getByRole('button', { name: 'Loop', exact: true });
    assert.equal(await loop.count(), mode === 'Endless' ? 1 : 0, 'Loop shows where the app has it');
    if (mode === 'Endless') await loop.click();
    await closeView(page);
    assert.equal(await tempo(page), 101);
    const after = await saved(page);
    assert.deepEqual({ ...after, bpm: 100, loopGroove: true }, { ...before, loopGroove: true });
    assert.equal(after.loopGroove, mode !== 'Endless');
  });

  // A muted track is dim, as in the other grids, and says so.
  const oneMuted = makeGroove(4, 3);
  for (const { tracks } of oneMuted.pages) tracks[1].mute = true;
  await withApp(browser, origin, { mode, groove: oneMuted }, async page => {
    await openView(page);
    await press(view(page), 'Play');
    await page.locator('.full-view-playhead').first().waitFor();
    const { rows, playhead, hits } = await view(page).evaluate(dialog => {
      const muted = selector => [...dialog.querySelectorAll(selector)]
        .map(track => [...track.querySelectorAll('.full-view-pad')].every(pad => pad.classList.contains('track-muted')));
      return {
        rows: muted('.full-view-row:first-child .full-view-row-track'), playhead: muted('.full-view-playhead > *').slice(0, 4),
        hits: [...dialog.querySelectorAll('.full-view-row:first-child .full-view-track-hits')].map(track => track.textContent.split(':')[0].trim()),
      };
    });
    assert.deepEqual({ rows, playhead }, { rows: [false, true, false, false], playhead: [false, true, false, false] }, 'only the muted track is dim');
    assert.deepEqual(hits, ['Hi-hat', 'Snare (muted)', 'Kick', 'Crash']);
  });

  // Mutes hold when playback starts in the view.
  const quiet = makeGroove(4, 2);
  for (const { tracks } of quiet.pages) for (const track of tracks) track.mute = true;
  await withApp(browser, origin, { mode, groove: quiet }, async page => {
    await openView(page);
    await press(view(page), 'Play');
    await page.waitForFunction(() => document.querySelector('.full-view-playhead')?.dataset.step > 3);
    assert.equal(await page.evaluate(() => window.notes.length), 0, 'muted tracks stay quiet');
  });
}

/** AC4: the page is as it was, and the display is the one chosen in the view. */
async function checkReturn(browser, origin, mode) {
  const place = page => page.evaluate(() => ({
    scroll: scrollY, history: history.length, url: location.href,
    strip: document.querySelector('.endless-grid')?.scrollLeft,
    tab: document.querySelector('.page-tab[aria-pressed=true]')?.textContent,
    undo: document.querySelector('.undo-btn').disabled,
    grid: !!document.querySelector('.groove-surface .step-cell'),
  }));
  /** Plays in the app, and returns the first pad to light up. */
  const firstPad = async page => {
    const pad = await page.evaluate(() => new Promise(done => {
      // The playhead is painted from the audio clock, so a late frame can miss the first step. Hold the clock
      // until Play has set the first step's time, then just past that time and before the second step's.
      const clock = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
      let time;
      let started = false;
      Object.defineProperty(BaseAudioContext.prototype, 'currentTime', {
        configurable: true,
        get() { return time ??= clock.get.call(this); },
      });
      const button = document.querySelector('.mobile-play-btn');
      button.click();
      const look = () => {
        // The first step is due 0.1 s after Play.
        if (!started && button.getAttribute('aria-label') === 'Stop') {
          started = true;
          time += 0.11;
        }
        const name = document.querySelector('.step-cell.playhead-active')?.getAttribute('aria-label');
        if (!name) return requestAnimationFrame(look);
        Object.defineProperty(BaseAudioContext.prototype, 'currentTime', clock);
        button.click();
        done(name);
      };
      look();
    }));
    await page.waitForFunction(() => !document.querySelector('.step-cell.playhead-active'));
    return pad;
  };
  const close = async (page, way) => {
    if (way === 'Close') await press(view(page), 'Close full view');
    else {
      await page.keyboard.press('Escape');
      if (way === 'Escape twice') await page.keyboard.press('Escape');
    }
    await closed(page);
    await page.waitForFunction(() => document.activeElement?.classList.contains('full-view-open-btn'));
  };
  const WAYS = ['Close', 'Escape', 'Escape twice'];
  await withApp(browser, origin, { mode, groove: makeGroove(8, 6, { currentPageIndex: 2, bpm: 40 }), viewport: [375, 500] }, async page => {
    const setPlace = async () => {
      await page.evaluate(() => {
        scrollTo(0, 150);
        const strip = document.querySelector('.endless-grid');
        if (strip) strip.scrollLeft = 700;
      });
      await page.waitForTimeout(100);
      const before = await place(page);
      assert.equal(before.scroll, 150);
      return before;
    };
    const tapLastBeat = () => view(page).locator('.full-view-beat').last().click();
    const before = await setPlace();
    for (const way of WAYS) {
      await openView(page);
      await close(page, way);
      assert.deepEqual(await place(page), before, way);

      // A beat tapped while stopped plays from there in the view. It's forgotten on closing.
      await openView(page);
      await tapLastBeat();
      await close(page, way);
      assert.deepEqual(await place(page), before, `${way}, after tapping a beat`);
    }
    const start = new RegExp(`bar ${mode === 'Endless' ? 1 : 3} beat 1, step 1\\b`);
    const assertStart = async message => {
      const pad = await firstPad(page);
      assert.match(pad, start, `${message}, got ${pad}`);
    };
    await assertStart('Play starts where it did before');
    await setPlace();

    // The same after playing in the view for a while, which can move the page.
    await openView(page);
    await tapLastBeat();
    await press(view(page), 'Play');
    await view(page).locator('.full-view-playhead').waitFor();
    await press(view(page), 'Stop');
    await close(page, 'Close');
    assert.deepEqual(await place(page), before, 'after playing and stopping in the view');
    await assertStart('after playing and stopping in the view');

    if (mode === 'Endless') {
      // With Pads on, a tap picks where Play starts.
      const pads = page.locator('.mobile-mode-btn');
      await pads.click();
      const pick = () => page.locator('.endless-track-row').first().locator('[data-global-step="40"] .step-cell').evaluate(pad => {
        pad.click();
        return pad.getAttribute('aria-label');
      });
      for (const [way, tap] of WAYS.flatMap(way => [[way, false], [way, true]])) {
        const picked = await pick();
        await openView(page);
        if (tap) await tapLastBeat();
        await close(page, way);
        const pad = await firstPad(page);
        assert.equal(pad, picked, `${way}: Play starts on the pad picked before${tap ? ', not the beat tapped in the view' : ''}, got ${pad}`);
      }
      await pads.click();
    }

    // Changing the display in the view changes it in the app. The page stays put, as far as it's still tall enough.
    await setPlace();
    for (const display of ['Notation', 'Grid']) {
      await openView(page);
      await press(view(page), display);
      await view(page).locator(display === 'Grid' ? '.full-view-pad' : '.verovio-container > svg').first().waitFor();
      await closeView(page);
      if (display === 'Notation') {
        await scoreIn(page, '.groove-surface');
        await page.locator('.notation-toolbar').waitFor();
      }
      const { scroll, grid, tab } = await place(page);
      assert.deepEqual({ scroll, grid, tab }, { scroll: before.scroll, grid: display === 'Grid', tab: before.tab }, `after changing to ${display}`);
    }
  });
}

/** Closing on a shorter drawing keeps the page still, and leaves no blank space once the page can shrink. */
async function checkHeight(browser, origin, mode) {
  const look = page => page.evaluate(() => {
    const surface = document.querySelector('.groove-surface');
    return { scroll: scrollY, gap: Math.round(surface.offsetHeight - surface.firstElementChild.offsetHeight) };
  });
  const settle = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  // Paged stacks a bar in four rows on a phone, so fewer tracks are tall enough.
  await withApp(browser, origin, { mode, groove: makeGroove(mode === 'Endless' ? 16 : 8, 3), viewport: PHONE }, async page => {
    const closeOnNotation = async (way = 'Close') => {
      if (await page.locator('.groove-surface .verovio-container').count()) {
        await openView(page);
        await press(view(page), 'Grid');
        await rowsDrawn(page);
        await closeView(page);
      }
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await settle(page);
      const { scroll } = await look(page);
      await openView(page);
      await press(view(page), 'Notation');
      await scoreIn(page, 'dialog');
      if (way === 'Close') await closeView(page);
      else {
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await closed(page);
      }
      await scoreIn(page, '.groove-surface');
      await settle(page);
      const after = await look(page);
      assert.ok(scroll > 200 && after.gap > 0, `the score must be too short for this place: ${JSON.stringify({ scroll, ...after })}`);
      assert.ok(Math.abs(after.scroll - scroll) <= 1, `${way}: the page moved from ${scroll} to ${after.scroll}`);
      return after;
    };
    for (const way of ['Close', 'Escape twice']) {
      const { scroll } = await closeOnNotation(way);
      // The page follows each scroll exactly, and the blank space goes with it.
      for (const target of [scroll - 1, scroll - 90, Math.round(scroll / 2), 0]) {
        await page.evaluate(top => scrollTo(0, top), target);
        await settle(page);
        const now = await look(page);
        assert.equal(now.scroll, target, `${way}: scrolling moves the page as asked`);
        const below = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY);
        assert.ok(now.gap === 0 || below <= 1, `${way}: ${now.gap} px of blank space, ${below} px of it below the screen`);
      }
      assert.equal((await look(page)).gap, 0, `${way}: blank space at the top of the page`);
    }
    await closeOnNotation();
    await page.locator('.page-tab').first().evaluate(tab => tab.click());
    await settle(page);
    assert.equal((await look(page)).gap, 0, 'blank space after changing page');
    await closeOnNotation();
    await page.locator('.action-library-btn-mobile').evaluate(button => button.click());
    await page.locator('.library-section-search').first().fill('Basic 8th-Note Rock');
    await page.locator('.library-panel').getByText('Basic 8th-Note Rock').first().click();
    await page.waitForFunction(() => document.querySelectorAll('.page-tab').length === 4);
    await settle(page);
    assert.equal((await look(page)).gap, 0, 'blank space after loading another groove');
  });
}

/** Everything that edits the groove from the keyboard, and gestures over the pads, change nothing in the view. */
async function checkEditing(browser, origin, mode) {
  await withApp(browser, origin, { mode, groove: makeGroove(4, 3, { bpm: 60 }) }, async page => {
    const pad = index => page.locator('.step-cell').nth(index);
    const tryKeys = async (keys, before) => {
      for (const key of keys) {
        await page.keyboard.press(key);
        await view(page).locator('.full-view-beat').first().press(key);
        // One at a time: undo and redo, or cut and paste, would cancel each other out.
        assert.deepEqual((await saved(page)).pages, before.pages, `${key} leaves the groove alone`);
      }
    };

    // Undo and redo both have something to do.
    await pad(1).click();
    await page.keyboard.press('Control+c');
    await pad(2).click();
    await pad(5).click();
    await page.keyboard.press('Control+z');
    assert.equal(await page.locator('.undo-btn').isEnabled() && await page.locator('.redo-btn').isEnabled(), true);
    const undone = await saved(page);
    await openView(page);
    await tryKeys(['Control+z', 'Control+Shift+z', 'Control+y', 'Meta+z'], undone);
    await press(view(page), 'Close full view');
    await closed(page);

    // So do cut and paste: the pad in use differs from the one copied. Choosing it clears redo.
    await pad(5).click();
    await pad(5).click();
    const before = await saved(page);
    const step = index => before.pages[0].tracks[0].steps[index];
    assert.notDeepEqual(step(5), step(1));
    await openView(page);
    await press(view(page), 'Play');
    await page.locator('.full-view-playhead').first().waitFor();
    await tryKeys(['Control+c', 'Control+x', 'Control+v', 'Meta+x', 'Meta+v', '2', '3', 'r', 'l', 'b', 'Delete', 'Backspace'], before);
    const pads = await page.locator('.full-view-row').first().locator('.full-view-pad').evaluateAll(nodes => nodes.slice(0, 40).map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    }));
    for (const [x, y] of pads.filter((_, index) => index % 5 === 0)) {
      await page.touchscreen.tap(x, y);
      await page.mouse.click(x, y, { button: 'right' });
    }
    const [[x, y]] = pads;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 200, y + 40, { steps: 8 });
    await page.mouse.up();
    // A tap does move playback.
    await view(page).getByRole('button', { name: 'Bar 1, beat 3', exact: true }).press('Enter');
    await page.waitForFunction(() => Number(document.querySelector('.full-view-playhead')?.dataset.step) >= 8);

    // Playback shortcuts.
    await page.keyboard.press('Space');
    await page.locator('.full-view-playhead').waitFor({ state: 'detached' });
    assert.equal(await view(page).count(), 1, 'Space plays and stops. It never presses the button in focus');
    await page.keyboard.press('Space');
    await page.locator('.full-view-playhead').first().waitFor();
    await page.keyboard.press('Space');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowLeft');
    await press(view(page), 'Close full view');
    await closed(page);
    assert.equal(await isPlaying(page), false);

    const after = await saved(page);
    assert.deepEqual(after.pages, before.pages, 'the groove is unchanged');
    assert.equal(after.bpm, 61);
    // The tempo is the one new step in the history. The same shortcut edits again now.
    await page.keyboard.press('Control+z');
    assert.equal(await tempo(page), 60);
    await page.keyboard.press('Control+z');
    assert.notDeepEqual((await saved(page)).pages, before.pages, 'undo works again after closing');
  });
}

/** A failed download says so and leaves the app working. The scoring page has no button. */
async function checkLoading(browser, origin) {
  await withApp(browser, origin, { groove: makeGroove(4, 2), abort: /\/FullView-/ }, async page => {
    await page.locator('.full-view-open-btn').click();
    await page.getByText("Full view didn't load").waitFor();
    await press(page, 'Play');
    await notesFlow(page);
  });
  const payload = { v: 3, b: 120, sp: 16, t: [{ n: 'Kick', st: 'k', ki: 'acoustic1', ks: 'kick', s: '3000300030003000' }], pm: { modeId: 'rhythm-challenge', loops: 2 } };
  const code = Buffer.from(JSON.stringify(payload)).toString('base64url');
  await withApp(browser, origin, { groove: makeGroove(4, 2), query: `?embed=1#s=${code}`, start: false }, async page => {
    await page.locator('.plugin-start-btn').waitFor();
    assert.equal(await page.locator('.full-view-open-btn').count(), 0);
  });
}

async function checkBehaviour(browser, origin) {
  const checks = [
    ['the button and the screen', checkButton],
    ['loading, and the scoring page', checkLoading],
    ...Object.keys(MODES).flatMap(mode => [
      ['the groove, tempo and loop', checkMatches], ['closing', checkReturn], ['height after closing', checkHeight], ['editing and shortcuts', checkEditing], ['turning the phone', checkTurning],
    ].map(([name, check]) => [`${mode}: ${name}`, () => check(browser, origin, mode)])),
  ];
  const failures = [];
  const queue = checks.filter(([name]) => name.includes(option('only') ?? '')).values();
  // A few at a time. More would starve each other's score engines. Headless WebKit draws too slowly to share.
  await Promise.all(Array.from({ length: engine === 'webkit' ? 1 : 4 }, async () => {
    for (const [name, check] of queue) {
      try {
        await check(browser, origin);
        console.log(`PASS ${name}`);
      } catch (error) {
        console.log(`FAIL ${name}: ${error.message}`);
        failures.push(name);
      }
    }
  }));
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
  if (!flags.has('--timing')) await checkBehaviour(browser, origin);
  if (engine === 'chromium' && !flags.has('--behaviour')) await checkTiming(browser, origin);
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
