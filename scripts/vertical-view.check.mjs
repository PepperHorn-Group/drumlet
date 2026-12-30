import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';

/*
 * The app's Vertical view in the built app, in Chromium and WebKit.
 *   --browser=webkit    just one engine
 *   --only=tabs         just the checks with this in their name
 *   --dist=<folder>     an app that's already built
 *   --table             prints bars per row and pad sizes
 * PLAYWRIGHT_CORE_PATH and CHROMIUM_PATH as in app-full-view.check.mjs. WebKit can need another copy of Playwright:
 * WEBKIT_PLAYWRIGHT_CORE_PATH.
 */
const flags = new Set(process.argv.slice(2));
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
const require = createRequire(import.meta.url);

function launch(engine) {
  const core = (engine === 'webkit' && process.env.WEBKIT_PLAYWRIGHT_CORE_PATH) || process.env.PLAYWRIGHT_CORE_PATH;
  const executablePath = process.env[`${engine.toUpperCase()}_PATH`] ?? (engine !== 'chromium' ? undefined : join(
    homedir(), '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell',
  ));
  return require(core ? resolve(core) : 'playwright-core')[engine].launch({ executablePath });
}

const DESK = [1280, 800];
const PHONE = [390, 844];
const list = (length, item) => Array.from({ length }, (_, index) => item(index));

function makeGroove(trackCount, pageCount, { steps = 16, ...changes } = {}) {
  const names = ['Hi-hat', 'Snare', 'Kick', 'Crash', 'Ride', 'High Tom', 'Floor Tom', 'Open Hat'];
  const samples = ['hh-closed1', 'snare-on1', 'kick', 'crash', 'ride', 'hi-tom', 'floor-tom', 'hh-open'];
  const colors = ['#FF6B6B', '#FFB347', '#A8E06C', '#5BC0EB', '#B39DDB', '#FFAB91', '#66D9A0', '#F48FB1'];
  return {
    pages: list(pageCount, page => ({
      id: `page-${page}`, name: page === 1 ? 'Middle' : `Page ${page + 1}`, sectionHeadings: page === 1 ? [{ id: 'chorus', step: 0, label: 'Chorus' }] : [],
      tracks: list(trackCount, track => ({
        // The app gives each added page its own track ids.
        id: `track-${page}-${track}`, name: names[track % 8], color: colors[track % 8], sourceType: 'kit', kitId: 'acoustic1',
        kitSample: samples[track % 8], instrument: 'TR-808', group: 'kick', velMode: 3, volume: 80, reverb: 0,
        mute: false, solo: false, _stashedSteps: {},
        steps: list(steps, step => (step + track) % 4 ? 0 : 1 + (step + track + page) % 3),
      })),
    })),
    currentPageIndex: 0, stepsPerPage: steps, bpm: 240, noteValue: '1/4', beatsPerBar: 4, stepValue: '1/16',
    swing: 0, swingTarget: '8th', humanize: 0, chainMode: false, loopGroove: true, activeCell: null, pendingSplit: null,
    ...changes,
  };
}

/** Only the app's own files load, so nothing reaches Directus. */
async function withApp({ browser, origin }, { groove, view = 'paged', viewport = DESK, touch = false }, check) {
  const context = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, hasTouch: touch, reducedMotion: 'reduce' });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addInitScript(({ groove, view }) => {
      if (localStorage.getItem('drumlet-view-mode')) return;
      localStorage.setItem('drumlet-state-v2', JSON.stringify(groove));
      localStorage.setItem('drumlet-view-mode', view);
    }, { groove, view });
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.getByRole('button', { name: /Tap to Start/ }).click();
    await drawn(page);
    await check(page);
    assert.deepEqual(errors, [], 'uncaught browser errors');
  } finally {
    await context.close();
  }
}

/** Every row on screen has all its bars. */
const drawn = page => page.waitForFunction(() => {
  const rows = [...document.querySelectorAll('.grid-system')].filter(row => {
    const { top, bottom } = row.getBoundingClientRect();
    return bottom > 0 && top < innerHeight;
  });
  return rows.every(row => row.querySelector('.track-row')
    && [...row.querySelectorAll('.bar-label')].every((_, index) => row.querySelectorAll('.track-row')[0].querySelectorAll('.track-steps')[index]));
});
const pad = (page, bar, track, step) => page.locator(`.step-cell[aria-label^="${track}, bar ${bar} beat"][aria-label*=", step ${step},"]`);
const nameOf = locator => locator.getAttribute('aria-label').then(name => name.split(', ').slice(3).join(', '));
const selected = page => page.locator('.page-tab[aria-pressed=true]').innerText().then(text => text.toUpperCase());
/** Every pad and heading, as people hear and see them. */
const look = page => page.evaluate(() => ({
  pads: Object.fromEntries([...document.querySelectorAll('.track-row .step-cell')].map(cell => {
    const [track, bar, step, ...state] = cell.getAttribute('aria-label').split(', ');
    return [`${track}, ${bar}, ${step}`, state.join(', ')];
  })),
  headings: [...document.querySelectorAll('.section-heading-label')].map(label => label.textContent),
}));
const changes = (before, after) => Object.fromEntries(Object.keys({ ...before.pads, ...after.pads })
  .filter(key => before.pads[key] !== after.pads[key]).map(key => [key, after.pads[key]]));
const press = (page, name) => page.getByRole('button', { name, exact: true }).locator('visible=true').first().click();
const until = (page, check, arg) => page.waitForFunction(check, arg);
/** Waits for the playhead to be in one of these bars, with all of its row in sight. Slow frames can skip a bar. */
const playsIn = (page, ...bars) => page.waitForFunction(bars => {
  const cell = document.querySelector('.step-cell.playhead-active');
  if (!cell || !bars.some(bar => cell.getAttribute('aria-label').includes(`bar ${bar} `))) return false;
  const { top, bottom } = cell.closest('.grid-system').getBoundingClientRect();
  return top >= 0 && bottom <= innerHeight;
}, bars).catch(async cause => {
  const seen = await page.evaluate(() => [document.querySelector('.step-cell.playhead-active')?.getAttribute('aria-label'), scrollY]);
  throw new Error(`the playhead never showed in bar ${bars.join(' or ')}, but ${seen}`, { cause });
});

/** AC2: each edit lands in a bar that wasn't selected, and changes nothing else. Undo puts back only that. */
async function checkEdits(app, viewport) {
  await withApp(app, { groove: makeGroove(3, 4), viewport: [viewport[0], viewport[0] < 768 ? 4400 : 1800] }, async page => {
    await until(page, () => !document.querySelector('.grid-system-empty'));
    await drawn(page);
    const phone = viewport[0] < 768;
    const away = () => page.locator('.page-tab').first().click();
    const undo = page.locator('.undo-btn');
    let before;
    /** Does an edit from bar 1, and checks what it changed. */
    const edit = async (what, bar, act, expected) => {
      await away();
      assert.equal(await selected(page), 'BAR 1');
      before = await look(page);
      await act();
      const after = await look(page);
      assert.deepEqual(changes(before, after), expected, what);
      assert.equal(await selected(page), bar === 2 ? 'MIDDLE' : `BAR ${bar}`, `${what} selects its bar`);
      return after;
    };
    const undone = async (what, times = 1) => {
      const tab = await selected(page);
      for (let time = 0; time < times; time++) await undo.click();
      assert.deepEqual(await look(page), before, `undo after ${what}`);
      assert.equal(await selected(page), tab, `undo after ${what} leaves the selection`);
    };
    const kick = 'Kick, bar 3 beat 1, step 2';

    // Selecting a bar isn't an undo step.
    await page.locator('.bar-label').nth(2).click();
    assert.equal(await selected(page), 'BAR 3');
    assert.equal(await undo.isDisabled(), true, 'selecting a bar is not an undo step');

    // Hits, and their strength.
    const target = pad(page, 3, 'Kick', 2);
    await edit('a hit', 3, () => target.click(), { [kick]: 'soft' });
    await target.click();
    assert.equal(await nameOf(target), 'medium');
    await undone('a hit', 2);
    await edit('clearing a pad', 4, () => pad(page, 4, 'Hi-hat', 1).click({ button: 'right' }), { 'Hi-hat, bar 4 beat 1, step 1': 'empty' });
    await undone('clearing a pad');

    // Split: chosen first, and for the pad in use. Then its parts.
    const split = async count => phone
      ? page.locator('.split-select-mobile-input').selectOption(count)
      : page.locator('.split-option', { hasText: count === 'null' ? '—' : count }).click();
    await away();
    await split('3');
    await edit('a split', 3, () => target.click(), { [kick]: 'split into 3, empty' });
    const part = page.locator('.step-subcell');
    if (!await part.count()) await target.click();
    assert.equal(await part.count(), 3, 'the parts open');
    await part.nth(1).click();
    assert.equal(await nameOf(target), 'split into 3, 1 active');
    await part.nth(1).click({ button: 'right' });
    assert.equal(await nameOf(target), 'split into 3, empty');
    // Closing them from another bar selects their bar, and changes nothing.
    await away();
    const open = await look(page);
    await target.click();
    assert.equal(await part.count(), 0, 'the parts close');
    assert.equal(await selected(page), 'BAR 3', 'closing a split selects its bar');
    assert.deepEqual(await look(page), open, 'closing a split changes nothing');
    await undone('a split', 3);
    await split('null');
    await edit('a split of the pad in use', 4, async () => {
      await pad(page, 4, 'Kick', 2).click();
      await split('2');
    }, { 'Kick, bar 4 beat 1, step 2': 'split into 2, empty' }).catch(async error => {
      // The hit that chose the pad stays in the split.
      assert.equal(await nameOf(pad(page, 4, 'Kick', 2)), 'split into 2, 1 active', error.message);
    });
    await undone('a split of the pad in use', 2);
    await split('null');

    // Hands, from the keyboard.
    await edit('a hand', 4, async () => {
      await pad(page, 4, 'Snare', 4).focus();
      await page.keyboard.press('r');
    }, { 'Snare, bar 4 beat 1, step 4': (await nameOf(pad(page, 4, 'Snare', 4))) + ', right hand' });
    await undone('a hand');

    // Copy in one bar and paste in another. Cut and clear.
    await pad(page, 1, 'Hi-hat', 2).click();
    await pad(page, 1, 'Hi-hat', 2).click();
    await press(page, 'Copy active cell (⌘C)').catch(() => page.locator('.cell-copy-btn').locator('visible=true').click());
    await edit('paste', 3, async () => {
      await target.click();
      await page.locator('.cell-paste-btn').locator('visible=true').click();
    }, { [kick]: 'medium' });
    await page.locator('.cell-cut-btn').locator('visible=true').click();
    assert.equal(await nameOf(target), 'empty');
    await page.keyboard.press('Control+v');
    assert.equal(await nameOf(target), 'medium');
    await undone('cut and paste', 4);
    const inBar = Object.entries((await look(page)).pads).filter(([key, state]) => key.includes('bar 3 ') && state !== 'empty');
    await edit('clear', 3, async () => {
      await page.locator('.bar-label').nth(2).click();
      await press(page, 'Clear');
    }, Object.fromEntries(inBar.map(([key]) => [key, 'empty'])));
    await undone('clear');

    // Section headings: on a slot, from a step number, renamed, moved and removed.
    const slot = (bar, step) => page.locator('.section-headings-cells').nth(phone ? (bar - 1) * 4 : bar - 1).locator('.section-heading-slot').nth(step - 1);
    const headings = async () => (await look(page)).headings;
    if (!phone) {
      await edit('a heading', 4, async () => {
        await slot(4, 5).click();
        await page.locator('.section-heading-input').fill('Outro');
        await page.keyboard.press('Enter');
      }, {});
      assert.deepEqual(await headings(), ['Chorus', 'Outro']);
      await away();
      await page.locator('.section-heading-label', { hasText: 'Outro' }).dragTo(slot(4, 1));
      assert.equal(await selected(page), 'BAR 4', 'moving a heading selects its bar');
      assert.equal(await slot(4, 1).innerText(), 'Outro');
      await slot(4, 1).click();
      await press(page, 'Remove heading');
      assert.deepEqual(await headings(), ['Chorus']);
      await undone('three heading edits', 3);
    }
    await edit('a heading from a step number', 3, async () => {
      await page.locator('.step-numbers-cells').nth(phone ? 8 : 2).locator('.step-number').nth(2).click();
      await page.locator('.section-btn').click();
      await page.locator('.section-preset-btn', { hasText: 'Verse' }).click();
    }, {});
    assert.deepEqual(await headings(), ['Chorus', 'Verse']);
    await undone('a heading from a step number');
  });
}

/** AC3 while stopped: tabs, and bars that come and go. */
async function checkTabs(app, viewport) {
  await withApp(app, { groove: makeGroove(4, 12, { currentPageIndex: 1 }), viewport }, async page => {
    const inSight = bar => page.evaluate(name => {
      const label = [...document.querySelectorAll('.bar-label')].find(({ textContent }) => textContent === name);
      const row = label.closest('.grid-system').getBoundingClientRect();
      return row.top >= 0 && row.top < innerHeight / 2 && !!label.closest('.grid-system').querySelector('.bar-backdrop-selected');
    }, bar);
    assert.deepEqual((await page.locator('.bar-label').allInnerTexts()).slice(0, 3), ['Bar 1', 'Middle', 'Bar 3'], 'a name that someone chose shows');
    const heights = await page.evaluate(() => [...document.querySelectorAll('.grid-system')].map(row => [!row.querySelector('.track-row'), row.offsetHeight]));
    assert.ok(heights.at(-1)[0], 'a row far below is empty');

    await page.locator('.page-jump-input').fill('9');
    await page.keyboard.press('Enter');
    await drawn(page);
    assert.equal(await inSight('Bar 9'), true, 'a tab scrolls to its bar');
    // The score opens at that bar, and so does the grid after it.
    await page.locator('.notation-toggle-btn').click();
    await until(page, () => {
      const bar = document.querySelector('.notation-view .notation-count-label') && document.querySelector('.notation-view #bar-9')?.getBoundingClientRect();
      return bar && bar.top >= 0 && bar.bottom <= innerHeight;
    });
    await page.locator('.notation-toggle-btn').click();
    await drawn(page);
    assert.equal(await inSight('Bar 9'), true, 'the grid opens at the selected bar');
    await page.locator('.page-jump-input').blur();
    await page.keyboard.press('2');
    await drawn(page);
    assert.equal(await page.locator('.bar-label-selected').innerText(), 'Middle');

    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await drawn(page);
    const { full, rows } = await page.evaluate(() => ({
      full: [...document.querySelectorAll('.grid-system')].at(-1).offsetHeight, rows: document.querySelectorAll('.grid-system').length,
    }));
    assert.equal(full, heights.at(-1)[1], 'an empty row holds its place exactly');

    // A new bar, then an earlier one goes. The same bar stays selected.
    await press(page, 'Add bar');
    assert.equal(await page.locator('.bar-label').count(), 13);
    assert.ok(await page.locator('.grid-system').count() >= rows);
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator('.page-tab').first().click({ button: 'right' });
    assert.deepEqual((await page.locator('.bar-label').allInnerTexts()).slice(0, 2), ['Middle', 'Bar 2']);
    assert.equal(await page.locator('.bar-label-selected').innerText(), 'Middle');
    await page.locator('.undo-btn').click();
    assert.equal(await page.locator('.bar-label-selected').innerText(), 'Middle', 'undo leaves the selection');
    assert.equal(await page.locator('.bar-label').count(), 13);
    assert.equal(await page.evaluate(() => document.querySelector('.sequencer-grid').scrollWidth > document.querySelector('.sequencer-grid').clientWidth), false, 'no sideways scroll');
  });
}

/** AC3 while playing. A bar takes a second. */
async function checkPlaying(app, viewport) {
  const scroll = page => page.evaluate(() => scrollY);
  const tab = (page, bar) => page.locator('.page-tab', { hasText: new RegExp(`^Bar ${bar}$`, 'i') }).click();
  await withApp(app, { groove: makeGroove(6, 10), viewport }, async page => {
    // Loop repeats the selected bar, wherever that is.
    await press(page, 'Play');
    await playsIn(page, 1);
    await tab(page, 3);
    await playsIn(page, 3);
    await page.waitForTimeout(1300);
    await playsIn(page, 3);
    assert.equal(await selected(page), 'BAR 3');
    // So does a touch in another bar, and the music goes there.
    const other = await touch(page);
    await playsIn(page, other);
    await press(page, 'Stop');
  });
  const chain = makeGroove(6, 10, { chainMode: true });
  chain.pages[0].tracks[0].steps[1] = { v: 1, active: 2, s: { 2: [1, 0] } };
  await withApp(app, { groove: chain, viewport }, async page => {
    await pad(page, 1, 'Hi-hat', 2).click();
    // Chain goes down the page and the page follows. The selection stays.
    await press(page, 'Play');
    if (viewport === DESK) {
      // Closing a split holds the page, as an edit does. A tab lets it go.
      await playsIn(page, 2);
      const row = await scroll(page);
      await page.evaluate(() => document.querySelector('.step-cell-split-master').click());
      await until(page, () => /bar [34] /.test(document.querySelector('.step-cell.playhead-active')?.getAttribute('aria-label')));
      await page.waitForTimeout(300);
      assert.equal(await scroll(page), row, 'the page stays when a split closes');
      await page.locator('.page-tab').first().click();
    }
    for (const bar of [2, 4, 6]) await playsIn(page, bar, bar + 1);
    assert.ok(await scroll(page) > 0, 'the page scrolled');
    assert.equal(await selected(page), 'BAR 1', 'the music leaves the selection');

    // Scrolling away stops it.
    await page.mouse.move(viewport[0] / 2, 400);
    await page.mouse.wheel(0, -30000);
    await until(page, () => scrollY === 0);
    await page.waitForTimeout(2000);
    assert.equal(await scroll(page), 0, 'the page stays where it was scrolled to');

    // A tab moves the music to its bar, and the page follows again.
    await tab(page, 3);
    await playsIn(page, 3, 4);
    await playsIn(page, 5, 6);

    // Editing a bar holds the page there, and the music goes on.
    const bar = await touch(page);
    const held = await scroll(page);
    await page.waitForTimeout(2000);
    assert.equal(await scroll(page), held, 'the page stays with the person who edits');
    assert.equal(await selected(page), bar === 2 ? 'MIDDLE' : `BAR ${bar}`);
    await press(page, 'Stop');
  });
}

const NAMES = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay'];

/** Keeps the names of the bars that the playhead has been in, in `heard`. */
const watchBars = page => page.evaluate(() => {
  window.heard = [];
  const look = () => {
    const bar = /bar (\d+)/.exec(document.querySelector('.step-cell.playhead-active')?.getAttribute('aria-label'))?.[1];
    const name = bar && document.querySelectorAll('.page-tab')[bar - 1]?.textContent;
    if (name && name !== window.heard.at(-1)) window.heard.push(name);
    requestAnimationFrame(look);
  };
  look();
});

/** The bar that plays goes on when bars before it come and go, whichever bar is selected. */
async function checkBarsWhilePlaying(app) {
  const groove = makeGroove(2, 6, { chainMode: true, bpm: 120 });
  groove.pages.forEach((page, index) => { page.name = NAMES[index]; });
  await withApp(app, { groove, viewport: [1280, 1400] }, async page => {
    const tab = name => page.locator('.page-tab', { hasText: new RegExp(`^${name}$`, 'i') });
    const undo = () => page.keyboard.press('Control+z');
    const redo = () => page.keyboard.press('Control+Shift+z');
    await watchBars(page);
    /** Starts a bar, selects another one, and waits for `next` to play after `act`. */
    const run = async (from, select, act, next) => {
      await tab(from).click();
      await until(page, name => window.heard.at(-1) === name, from);
      await page.locator('.bar-label', { hasText: select }).click();
      await page.evaluate(() => { window.heard = window.heard.slice(-1); });
      await act();
      await until(page, name => window.heard.at(-1) === name, next);
      assert.equal((await selected(page)), select.toUpperCase(), 'the selection stays');
      return page.evaluate(() => window.heard);
    };
    const bars = () => page.locator('.bar-label').allInnerTexts();
    await press(page, 'Play');
    assert.deepEqual(await run('Cat', 'Eve', () => tab('Ann').click({ button: 'right' }), 'Dan'), ['Cat', 'Dan'], 'removing an earlier bar');
    assert.deepEqual(await run('Cat', 'Eve', undo, 'Dan'), ['Cat', 'Dan'], 'undo brings an earlier bar back');
    assert.deepEqual(await bars(), NAMES);
    assert.deepEqual(await run('Cat', 'Eve', redo, 'Dan'), ['Cat', 'Dan'], 'redo removes it again');
    await undo();

    // The bar that plays goes. The one after it takes over, however it went.
    assert.deepEqual(await run('Cat', 'Fay', () => tab('Cat').click({ button: 'right' }), 'Eve'), ['Cat', 'Dan', 'Eve'], 'removing the bar that plays');
    await undo();
    assert.deepEqual(await run('Cat', 'Fay', redo, 'Eve'), ['Cat', 'Dan', 'Eve'], 'redo removes the bar that plays');
    await undo();
    assert.deepEqual(await bars(), NAMES);
    await press(page, 'Stop');
  });
}

/**
 * The same when an earlier bar goes or comes back after the last step of a bar is queued, and before the next bar's
 * first is.
 */
async function checkBarsAtTheEnd(app) {
  const groove = makeGroove(1, 6, { chainMode: true });
  groove.pages.forEach((page, index) => {
    page.name = NAMES[index];
    // The only hit is on the last step, so a sound means that it's queued.
    page.tracks[0].steps = list(16, step => step === 15 ? 3 : 0);
  });
  await Promise.all(['paged', 'endless'].map(view => withApp(app, { groove, view, viewport: [1280, 1400] }, async page => {
    await watchBars(page);
    await page.evaluate(() => {
      let queued = false;
      const { start } = AudioBufferSourceNode.prototype;
      AudioBufferSourceNode.prototype.start = function (...args) {
        queued = true;
        return start.apply(this, args);
      };
      // The scheduler runs on an interval. This acts straight after the pass that queues the hit.
      const { setInterval } = window;
      window.setInterval = (pass, ...rest) => setInterval(() => {
        queued = false;
        pass();
        if (!queued || !window.act || window.heard.at(-1) !== 'Cat') return;
        if (window.act === 'remove') document.querySelector('.page-tab').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        else document.querySelector(`.${window.act}-btn`).click();
        window.act = null;
      }, ...rest);
    });
    await press(page, 'Play');
    for (const act of ['remove', 'undo', 'redo']) {
      if (view === 'paged') await page.locator('.page-tab', { hasText: /^Cat$/i }).click();
      await page.evaluate(act => { window.act = act; }, act);
      await until(page, () => window.act === null && window.heard.at(-1) === 'Eve');
      const heard = await page.evaluate(() => window.heard);
      assert.deepEqual(heard.slice(heard.lastIndexOf('Cat')), ['Cat', 'Dan', 'Eve'], `${view === 'paged' ? 'Vertical' : 'Endless'}: ${act} at the end of a bar`);
    }
    await press(page, 'Stop');
  })));
}

/** Clicks a pad in a bar that isn't playing, on screen if there is one, and returns the bar. */
async function touch(page) {
  const name = await page.evaluate(() => {
    const barOf = cell => /bar \d+/.exec(cell.getAttribute('aria-label'))[0];
    const playing = document.querySelector('.step-cell.playhead-active');
    const others = [...document.querySelectorAll('.track-row .step-cell')].filter(cell => !playing || barOf(cell) !== barOf(playing));
    const cell = others.find(cell => {
      const { top, bottom } = cell.getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    }) ?? others[0];
    // One bar can fill a phone.
    cell.scrollIntoView({ block: 'nearest' });
    cell.click();
    return cell.getAttribute('aria-label');
  });
  return Number(/bar (\d+)/.exec(name)[1]);
}

/** AC4: pads mode, deleting and dragging tracks, dropping a sound, and a challenge. */
async function checkTools(app) {
  await withApp(app, { groove: makeGroove(6, 4, { chainMode: true }) }, async page => {
    const names = () => page.locator('.grid-system').nth(1).locator('.track-slim-name').allInnerTexts();
    // Dragging a track in the first row moves it in every row.
    const handle = page.locator('.track-drag-handle');
    const from = await handle.nth(0).boundingBox();
    const to = await handle.nth(2).boundingBox();
    await page.mouse.move(from.x + 5, from.y + 5);
    await page.mouse.down();
    await page.mouse.move(from.x + 5, from.y + 20, { steps: 4 });
    await page.mouse.move(to.x + 5, to.y + 12, { steps: 8 });
    await page.mouse.up();
    await until(page, () => document.querySelectorAll('.grid-system')[1].querySelector('.track-slim-name').textContent === 'Snare');
    assert.deepEqual((await names()).slice(0, 3), ['Snare', 'Kick', 'Hi-hat']);

    // A sound dropped on a track while bar 3 is selected plays in every bar.
    await page.locator('.bar-label').nth(2).click();
    await page.locator('.track-controls').nth(1).evaluate(async controls => {
      const samples = 800;
      const bytes = new DataView(new ArrayBuffer(44 + samples * 2));
      const text = (at, value) => [...value].forEach((letter, index) => bytes.setUint8(at + index, letter.charCodeAt(0)));
      text(0, 'RIFF'); bytes.setUint32(4, 36 + samples * 2, true); text(8, 'WAVEfmt '); bytes.setUint32(16, 16, true);
      bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true); bytes.setUint32(24, 8000, true); bytes.setUint32(28, 16000, true);
      bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); text(36, 'data'); bytes.setUint32(40, samples * 2, true);
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([bytes.buffer], 'Clap.wav', { type: 'audio/wav' }));
      controls.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
    });
    await until(page, () => document.querySelectorAll('.grid-system')[1].querySelectorAll('.track-slim-name')[1].textContent === 'Clap');

    // Delete mode.
    await page.locator('.track-delete-toggle-btn').locator('visible=true').click();
    assert.equal(await page.locator('.track-row-delete-overlay').count(), 6, 'one button for each track');
    await page.locator('.track-row-delete-overlay').first().click();
    await page.locator('.track-delete-modal button', { hasText: /delete/i }).last().click();
    await until(page, () => document.querySelectorAll('.track-controls').length === 5);
    assert.equal((await names()).length, 5);

    // With Pads on, a touch selects a bar and edits nothing.
    await press(page, 'Pads');
    const before = await look(page);
    await pad(page, 4, 'Ride', 3).click();
    assert.deepEqual(await look(page), before);
    assert.equal(await selected(page), 'BAR 4');
    assert.equal(await page.locator('.mpc-pad').count(), 5);
    await press(page, 'Edit');
  });

  // During a challenge nothing can be pressed. The page follows, clear of the bar at its top.
  await withApp(app, { groove: makeGroove(6, 6), viewport: [1280, 700] }, async page => {
    await press(page, 'Plugins');
    await page.locator('.plugin-mode-card', { hasText: 'Telephone' }).click();
    await page.locator('.plugin-start-btn').click();
    await page.locator('.challenge-bar').waitFor();
    assert.equal(await page.locator('.track-row .step-cell').first().evaluate(cell => !!cell.closest('[inert]')), true, 'the pads are locked');
    await playsIn(page, 3, 4);
    const { top, bar } = await page.evaluate(() => ({
      top: document.querySelector('.step-cell.playhead-active').closest('.grid-system').getBoundingClientRect().top,
      bar: document.querySelector('.challenge-bar').getBoundingClientRect().bottom,
    }));
    assert.ok(top >= bar, `the playing row starts at ${top}, under a bar that ends at ${bar}`);
    await page.locator('.challenge-bar-stop-btn').click();
  });
}

const METERS = [
  ['4/4, 8 steps', { steps: 8, stepValue: '1/8' }],
  ['4/4, 16 steps', {}],
  ['4/4, 32 steps', { steps: 32 }],
  ['3/4, 12 steps', { steps: 12, beatsPerBar: 3 }],
  ['12/8, 12 steps', { steps: 12, beatsPerBar: 12, noteValue: '1/8', stepValue: '1/8' }],
  ['12/8, 24 steps', { steps: 24, beatsPerBar: 12, noteValue: '1/8', stepValue: '1/16' }],
];
const WIDTHS = [390, 768, 1280, 1920, 2560];

/** AC1: bars per row and pad size, in a groove of eight pages. */
async function checkRows(app) {
  const lines = await Promise.all(METERS.map(async ([name, changes]) => {
    const cells = [];
    await withApp(app, { groove: makeGroove(2, 8, changes) }, async page => {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        // The names change width slowly.
        await page.waitForTimeout(100);
        await page.evaluate(() => Promise.allSettled(document.querySelector('.sequencer-grid').getAnimations({ subtree: true }).map(({ finished }) => finished)));
        await drawn(page);
        const { bars, lines, pad, spill } = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('.grid-system')];
          const labelled = rows.filter(row => row.querySelector('.bar-label'));
          const grid = document.querySelector('.sequencer-grid').getBoundingClientRect();
          const cells = [...rows[0].querySelectorAll('.step-cell')].map(cell => cell.getBoundingClientRect());
          return {
            bars: labelled[0].querySelectorAll('.bar-label').length, lines: rows.length / labelled.length,
            pad: cells[0].width, spill: Math.max(...cells.map(({ right }) => right)) > grid.right - 8,
          };
        });
        assert.equal(spill, false, `${name} at ${width} px: the pads stay in the grid`);
        assert.ok(pad >= (width < 768 ? 30 : 28), `${name} at ${width} px: ${pad} px pads`);
        cells.push(`${bars > 1 || lines === 1 ? `${bars}` : `1 on ${lines} lines`} × ${pad} px`);
      }
    });
    return `| ${name} | ${cells.join(' | ')} |`;
  }));
  if (flags.has('--table')) console.log([`| | ${WIDTHS.join(' | ')} |`, '|---'.repeat(WIDTHS.length + 1) + '|', ...lines].join('\n'));
}

const CHECKS = [
  ['rows', checkRows, ['chromium']],
  ['edits on a desk', app => checkEdits(app, DESK)],
  ['edits on a phone', app => checkEdits(app, PHONE), ['chromium']],
  ['tabs on a desk', app => checkTabs(app, DESK)],
  ['tabs on a phone', app => checkTabs(app, PHONE), ['chromium']],
  ['playing on a desk', app => checkPlaying(app, DESK)],
  ['playing on a phone', app => checkPlaying(app, PHONE), ['chromium']],
  ['bars while playing', checkBarsWhilePlaying, ['chromium']],
  ['bars at the end of a bar', checkBarsAtTheEnd, ['chromium']],
  ['tools', checkTools, ['chromium']],
];

const outDir = option('dist') ? resolve(option('dist')) : await mkdtemp(join(tmpdir(), 'drumlet-vertical-view-'));
let server;
const failures = [];
try {
  const buildOptions = { outDir, emptyOutDir: true };
  if (!option('dist')) await build({ logLevel: 'warn', build: buildOptions });
  server = await preview({ logLevel: 'warn', build: buildOptions, preview: { host: '127.0.0.1', port: 0 } });
  const { origin } = new URL(server.resolvedUrls.local[0]);
  // Headless WebKit draws slowly, so it takes one check at a time.
  await Promise.all([['chromium', 3], ['webkit', 1]].filter(([engine]) => (option('browser') ?? engine) === engine).map(async ([engine, workers]) => {
    const browser = await launch(engine);
    const queue = CHECKS.filter(([name, , engines = [engine]]) => engines.includes(engine) && name.includes(option('only') ?? '')).values();
    try {
      await Promise.all(list(workers, async () => {
        for (const [name, check] of queue) {
          const start = performance.now();
          try {
            await check({ browser, origin });
            console.log(`PASS ${engine}: ${name} (${Math.round((performance.now() - start) / 1000)} s)`);
          } catch (error) {
            console.log(`FAIL ${engine}: ${name}: ${error.message}\n${error.stack.split('\n').filter(line => line.includes('vertical-view.check')).map(line => line.trim()).join('\n')}`);
            failures.push(`${engine}: ${name}`);
          }
        }
      }));
    } finally {
      await browser.close();
    }
  }));
} finally {
  await server?.close();
  if (!option('dist')) await rm(outDir, { recursive: true, force: true });
}
assert.deepEqual(failures, []);
