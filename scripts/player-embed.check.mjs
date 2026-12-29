import { checkEditor } from './editor-embed.check.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { availableParallelism, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer, preview } from 'vite';
import { assetBase, checkWorkerScore, hostStyles, withPackedHost } from './pack-smoke.mjs';

const executablePath = process.env.CHROMIUM_PATH || join(homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell');
const playwrightPath = process.env.PLAYWRIGHT_CORE_PATH && resolve(process.env.PLAYWRIGHT_CORE_PATH);
const player = (page, index) => page.locator(`[data-player-index="${index}"] .drumlet-player`);
const playButton = root => root.getByRole('button', { name: 'Play', exact: true });
const stopButton = root => root.getByRole('button', { name: 'Stop', exact: true });
const kitRequest = url => new URL(url).pathname.includes('/kits/');
const [timingOnly, stress] = ['--timing', '--stress'].map(flag => process.argv.includes(flag));
const label = (message, operation) => operation.catch(cause => { throw new Error(message, { cause }); });
const snapshot = page => page.locator('[data-probe]').evaluateAll(nodes => nodes.map(node => {
  const css = getComputedStyle(node);
  // Private Tailwind @property initial values are registered document-wide.
  const names = Array.from(css).filter(name => !name.startsWith('--dp-tw-'));
  return [node.classList[0], Object.fromEntries(names.map(name => [name, css.getPropertyValue(name)]))];
}));

async function withPage(browser, origin, params, check) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  try {
    await context.addInitScript(() => {
      window.audioContexts = [];
      window.contextLifecycleCalls = [];
      window.scheduledSamples = 0;
      const start = window.AudioBufferSourceNode.prototype.start;
      window.AudioBufferSourceNode.prototype.start = function (...args) {
        window.scheduledSamples++;
        return start.apply(this, args);
      };
      window.AudioContext = class extends window.AudioContext {
        constructor(...args) {
          super(...args);
          window.audioContexts.push(this);
        }
        suspend() {
          window.contextLifecycleCalls.push('suspend');
          return super.suspend();
        }
        close() {
          window.contextLifecycleCalls.push('close');
          return super.close();
        }
      };
    });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const requests = [];
    const errors = [];
    page.on('request', request => requests.push(request.url()));
    page.on('pageerror', error => errors.push(error.message));
    const path = params.host === 'tailwind' ? '/tailwind.html' : '/';
    const scenario = params.host ? `${params.host} / ${params.theme}` : params.mode ?? 'two-player playback';
    await label(`${scenario}: packed host did not load`, page.goto(`${origin}${path}?${new URLSearchParams(params)}`));
    await label(`${scenario}: player did not render its grid`, player(page, 0).locator('.step-cell').first().waitFor({ state: 'attached' }));
    const output = await check(page, requests);
    assert.deepEqual(errors, [], 'uncaught browser errors');
    const playbackErrors = await page.evaluate(() => window.playbackEvents.filter(([, event]) => event === 'error'));
    assert.deepEqual(playbackErrors, [], 'player callback errors');
    return output;
  } finally {
    await context.close();
  }
}

async function dimensions(root) {
  return root.evaluate(node => {
    const size = selector => {
      const { width, height } = node.querySelector(selector).getBoundingClientRect();
      return [width, height];
    };
    return {
      theme: node.dataset.theme,
      pad: size('.step-cell'),
      play: size('.drumlet-player-play-btn'),
    };
  });
}

async function checkStyles(browser, origin, report) {
  const measurements = new Map();
  for (const theme of ['light', 'dark']) {
    let clean;
    for (const host of Object.keys(hostStyles)) {
      const params = { theme, host };
      const baseline = await withPage(browser, origin, { ...params, 'no-player-css': '1' }, snapshot);
      const actual = await withPage(browser, origin, params, async page => {
        assert.ok(baseline.length >= 10, 'host needs at least 10 style probes');
        const styled = await snapshot(page);
        for (const [index, [probe, before]] of baseline.entries()) {
          const [, after] = styled[index];
          const names = new Set([...Object.keys(before), ...Object.keys(after)]);
          const changes = Object.fromEntries([...names].filter(name => before[name] !== after[name])
            .map(name => [name, [before[name], after[name]]]));
          assert.deepEqual(changes, {}, `${host} / ${theme}: leaked CSS on .${probe}`);
        }
        assert.deepEqual(await player(page, 0).evaluate(node => {
          const css = getComputedStyle(node);
          return [css.width, css.marginTop, css.marginRight, css.outlineWidth, css.outlineStyle, css.outlineColor];
        }), ['520px', '11px', '11px', '3px', 'solid', 'rgb(12, 34, 56)'], `${host} / ${theme}: className on player root`);
        if (host === 'tailwind') {
          // Also verify a compiled host utility, not just the presence of a stylesheet.
          assert.deepEqual(await page.locator('.fixture-heading').evaluate(node => {
            const css = getComputedStyle(node);
            const owners = Array.from(document.styleSheets, sheet => sheet.ownerNode);
            const hostIndex = owners.findIndex(owner => /\/assets\/tailwind-[\w-]+\.css$/.test(owner.href));
            const playerIndex = owners.indexOf(document.querySelector('.fixture-player-css'));
            return [css.fontWeight, css.paddingLeft, hostIndex >= 0 && playerIndex > hostIndex];
          }), ['700', '16px', true], 'compiled Tailwind host stylesheet precedes the player stylesheet');
        }
        return Promise.all([0, 1].map(index => label(
          `${host} / ${theme}: could not measure player ${index + 1} pad and Play control`,
          dimensions(player(page, index)),
        )));
      });
      if (host === 'clean') {
        const otherTheme = theme === 'dark' ? 'light' : 'dark';
        assert.deepEqual(actual, [theme, otherTheme].map(theme => ({ theme, pad: [36, 36], play: [44, 44] })),
          `clean / ${theme}: expected pad and Play sizes at 520px player width`);
        clean = actual;
      }
      assert.deepEqual(actual, clean, `${host} / ${theme}: pad/Play dimensions differ from clean host`);
      measurements.set(host, `pad ${actual[0].pad.join('x')}, Play ${actual[0].play.join('x')}`);
    }
  }
  for (const [host, sizes] of measurements) report.push({ check: `${host} (light + dark)`, result: sizes });
  report.push({ check: 'CSS isolation', result: '12 host probes unchanged, host className applied' });
}

async function waitForPlayback(page, index, event) {
  const who = `player ${index + 1}`;
  const signal = await label(`${who} never emitted ${event}`, page.waitForFunction(([index, event]) =>
    window.playbackEvents.find(([id, type]) => id === index && (type === event || type === 'error')), [index, event]));
  const [, type, message] = await signal.jsonValue();
  await signal.dispose();
  if (type === 'error') throw new Error(`${who} emitted error while waiting for ${event}: ${message}`);
}

async function clickPlay(page, index) {
  const who = `player ${index + 1}`;
  await label(`${who}: Play control could not be clicked`, playButton(player(page, index)).click());
  await waitForPlayback(page, index, 'play');
  await waitForPlayback(page, index, 'step');
  await label(`${who}: Stop control did not appear after playback started`, stopButton(player(page, index)).waitFor());
}

async function checkRequestsAndPlayback(browser, origin, notationFiles, report) {
  const notationRequest = url => {
    const path = new URL(url).pathname;
    return notationFiles.has(path) || /verovio|petaluma/i.test(path);
  };

  await withPage(browser, origin, { mode: 'none' }, async (page, requests) => {
    await label('chrome="none": requests did not settle', page.waitForLoadState('networkidle'));
    assert.equal(await player(page, 0).locator('.drumlet-player-play-btn').count(), 0, 'chrome="none" has no Play control');
    assert.equal(await page.evaluate(() => window.audioContexts.length), 0, 'chrome="none" creates no AudioContext');
    assert.deepEqual(requests.filter(url => kitRequest(url) || notationRequest(url)), [], 'chrome="none" requests');
  });
  report.push({ check: 'chrome="none"', result: '0 kit/notation-engine requests, 0 AudioContexts' });

  await withPage(browser, origin, { mode: 'grid' }, async (page, requests) => {
    await label('grid: requests did not settle before notation switch', page.waitForLoadState('networkidle'));
    assert.deepEqual(requests.filter(notationRequest), [], 'grid requests before notation switch');
    assert.equal(page.workers().length, 0, 'no worker before notation switch');
    await label('grid: Notation control could not be clicked', player(page, 0).getByRole('button', { name: 'Notation', exact: true }).click());
    await label('notation: Verovio did not render a score SVG', player(page, 0).locator('.verovio-container svg').first().waitFor());
    assert.ok(requests.some(url => notationFiles.has(new URL(url).pathname)), 'switching to notation requests its JS chunk');
    assert.ok(requests.some(url => /petaluma[^/]*\.zip$/i.test(new URL(url).pathname)), 'notation loads the packed Petaluma font');
    const workers = requests.filter(url => /notationWorker/.test(url));
    assert.equal(workers.length, 1, 'notation loads one worker file');
    // Not a blob: or data: URL, so a host can allow workers with worker-src 'self'.
    assert.ok(workers[0].startsWith(`${origin}/`), 'the worker comes from the same origin');
    assert.deepEqual(page.workers().map(worker => worker.url()), workers);
    assert.deepEqual(requests.filter(url => ENGINE_CHUNK.test(url)), [], 'the fallback engine stays unloaded');
  });
  report.push({ check: 'Grid / notation', result: '0 engine requests in grid, switch fetches chunk and renders SVG' });

  await withPage(browser, origin, {}, async (page, requests) => {
    const base = `${origin}${assetBase}/kits/acoustic1/`;
    const kitResponses = [];
    page.on('response', response => {
      if (kitRequest(response.url())) kitResponses.push([response.url(), response.ok()]);
    });
    try {
      await clickPlay(page, 0);
      await clickPlay(page, 1);
    } catch (cause) {
      const wrongKit = requests.find(url => kitRequest(url) && !url.startsWith(base));
      if (wrongKit) throw new Error(`assetBaseUrl: requested ${wrongKit} outside ${base}`, { cause });
      throw cause;
    }
    await waitForPlayback(page, 0, 'stop');
    await label('player 1: Play control did not return when player 2 started', playButton(player(page, 0)).waitFor());
    const transitions = await page.evaluate(() => window.playbackEvents.filter(([, event]) => event !== 'step'));
    assert.deepEqual(transitions, [[0, 'play'], [0, 'stop'], [1, 'play']], 'B claims playback from A');
    const kits = requests.filter(kitRequest);
    assert.ok(kits.length > 1 && kits.every(url => url.startsWith(base)), 'kit requests use assetBaseUrl');
    assert.ok(kitResponses.some(([url, ok]) => ok && url === base + 'kit.json'), 'packed kit manifest returns OK');
    assert.ok(kitResponses.some(([url, ok]) => ok && /\.(ogg|m4a)$/.test(url)), 'packed audio sample returns OK');
    assert.deepEqual(requests.filter(notationRequest), [], 'grid requests during playback');
  });
  report.push({ check: 'Playback handoff', result: 'B plays and A stops' });
  report.push({ check: 'assetBaseUrl', result: `manifest and samples use ${assetBase}/kits/` });

  await withPage(browser, origin, { mode: 'shared' }, async page => {
    assert.equal(await page.locator('.drumlet-player').count(), 8, 'shared audio fixture mounts 8 players');
    for (let index = 0; index < 8; index++) {
      await clickPlay(page, index);
      if (index > 0) await waitForPlayback(page, index - 1, 'stop');
      assert.deepEqual(await page.evaluate(() => window.audioContexts.map(ctx => ctx.state)), ['running'],
        `8 players share one AudioContext (running after player ${index + 1} starts)`);
    }
    await label('player 8: Stop control could not be clicked', stopButton(player(page, 7)).click());
    await waitForPlayback(page, 7, 'stop');
    await label('shared AudioContext did not suspend when idle', page.waitForFunction(() => window.audioContexts[0]?.state === 'suspended'));
    assert.deepEqual(await page.evaluate(() => window.audioContexts.map(ctx => ctx.state)), ['suspended'],
      'one AudioContext remains suspended after all 8 players stop');
  });
  report.push({ check: 'Shared audio', result: '8 players, 1 AudioContext, suspended at idle' });
}

async function checkHostAudio(browser, origin, report) {
  await withPage(browser, origin, { mode: 'audio-host' }, async (page, requests) => {
    assert.equal(await page.locator('.drumlet-player').count(), 3, 'host fixture mounts 3 players');
    assert.equal(await page.evaluate(() => window.audioContexts.length), 0, 'host context is acquired on play');
    for (let index = 0; index < 3; index++) {
      await clickPlay(page, index);
      if (index > 0) {
        await waitForPlayback(page, index - 1, 'stop');
        await playButton(player(page, index - 1)).waitFor();
      }
    }
    await page.evaluate(() => window.stopFromAudioHost());
    await waitForPlayback(page, 2, 'stop');
    await playButton(player(page, 2)).waitFor();

    const result = await page.evaluate(() => ({
      transitions: window.playbackEvents.filter(([, event]) => event !== 'step'),
      contexts: window.audioContexts.map(ctx => ctx.state),
      lifecycle: window.contextLifecycleCalls,
      samples: window.scheduledSamples,
      resumes: window.hostResumeCalls,
    }));
    assert.deepEqual(result.transitions, [[0, 'play'], [0, 'stop'], [1, 'play'], [1, 'stop'], [2, 'play'], [2, 'stop']]);
    assert.deepEqual(result.contexts, ['running'], 'the three players share the host context after stop');
    assert.deepEqual(result.lifecycle, [], 'the player did not suspend or close the host context');
    assert.equal(result.resumes, 3, 'each Play gesture resumes through the host once');
    assert.ok(requests.some(url => kitRequest(url) && /\.(ogg|m4a)$/.test(url)), 'the payload requests local kit samples');
    assert.ok(result.samples >= 3, 'the payload schedules drum samples in the host context');
  });
  report.push({ check: 'Host audio + v4 object', result: '3 players, 1 lazy context, samples scheduled, preemption and host stop' });
}

const expand = root => root.getByRole('button', { name: 'Full view', exact: true });
const FULL_VIEW_CHUNK = /FullView-/;
const FULL_VIEW_LAYOUTS = [[375, 812], [812, 375], [1180, 820]];

// Each page starts its own score engine. With more pages than cores, they all wait for it at once and time out.
let freePages = availableParallelism();
const waitingPages = [];

async function withMessage(browser, origin, dir, params, check, { viewport = [375, 812], cpu = 1, route } = {}) {
  while (!freePages) await new Promise(resolve => waitingPages.push(resolve));
  freePages--;
  const context = await browser.newContext({
    viewport: { width: viewport[0], height: viewport[1] }, hasTouch: true,
    ...(params.reduced && { reducedMotion: 'reduce' }),
  });
  try {
    await context.addInitScript(timingTools);
    await context.addInitScript(() => {
      window.notes = [];
      window.contexts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when = 0, ...args) {
        if (when > 0) window.notes.push((this.context.currentTime - when) * 1000);
        return start.call(this, when, ...args);
      };
      window.AudioContext = class extends window.AudioContext {
        constructor(...args) { super(...args); window.contexts++; }
      };
    });
    const sample = await readFile(join(dir, 'dist/score/c.ogg'));
    await context.route('**/*', route => {
      const { hostname, pathname, origin: host } = new URL(route.request().url());
      if (host === origin) return route.continue();
      // An offline stand-in for the TR-808, which some stock grooves use.
      if (hostname === 'smpldsnds.github.io') {
        return pathname.endsWith('dm.json')
          ? route.fulfill({ json: { name: 'TR-808', samples: ['rimshot/a', 'clave/a', 'conga-hi/a', 'conga-mid/a', 'conga-low/a', 'cowbell/a', 'maraca/a', 'clap/a', 'kick/a', 'snare/a'] } })
          : route.fulfill({ contentType: 'audio/ogg', body: sample });
      }
      return route.abort();
    });
    if (route) await context.route(FULL_VIEW_CHUNK, route);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/message.html?${new URLSearchParams(params)}`);
    await page.locator('.endless-grid, .notation-view').first().waitFor();
    if (cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const result = await check(page, page.locator('.drumlet-player'));
    assert.deepEqual(errors, [], 'uncaught browser errors');
    assert.deepEqual(await page.evaluate(() => window.playbackEvents.filter(([, event]) => event === 'error')), []);
    return result;
  } catch (cause) {
    throw new Error(`Full view ${JSON.stringify(params)} at ${viewport.join('x')} failed`, { cause });
  } finally {
    await context.close();
    freePages++;
    waitingPages.shift()?.();
  }
}

async function playMessage(page, root) {
  await playButton(root).first().click();
  await page.waitForFunction(() => window.playbackEvents.some(([, event]) => event === 'step'));
}

const closeView = async page => {
  await page.locator('dialog').getByRole('button', { name: 'Close full view' }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
};
const rowsDrawn = page => page.waitForFunction(() => {
  const rows = [...document.querySelectorAll('.full-view-row')];
  return rows.length && rows.every(row => {
    const { top, bottom } = row.getBoundingClientRect();
    return bottom <= 0 || top >= innerHeight || row.querySelector('.full-view-pad');
  });
});
const pageState = page => page.evaluate(() => [scrollY, document.documentElement.scrollHeight, history.length, location.href]);

/** The view opens, covers everything, closes three ways, and leaves the message and its page alone. */
async function checkFullViewPage(browser, origin, dir) {
  for (const params of [{ 'no-full-view': 1 }, { chrome: 'none' }]) {
    await withMessage(browser, origin, dir, params, async (page, root) => {
      assert.equal(await page.locator('dialog').count() + await expand(root).count(), 0, 'no button and no dialog');
    });
  }
  for (const chrome of ['full', 'minimal']) {
    for (const w of [264, 320, 375, 500, 520, 768]) {
      const [plain, shown] = await Promise.all([{ 'no-full-view': 1 }, {}].map(extra => withMessage(browser, origin, dir,
        { chrome, w, ...extra }, (_page, root) => root.evaluate(node => {
          const button = node.querySelector('.drumlet-player-full-view-btn')?.getBoundingClientRect();
          const covered = button && [...node.querySelectorAll('button:not(.drumlet-player-full-view-btn), [role=slider]')].some(other => {
            const box = other.getBoundingClientRect();
            return box.left < button.right && box.right > button.left && box.top < button.bottom && box.bottom > button.top;
          });
          return { height: node.getBoundingClientRect().height, covered: !!covered };
        }), { viewport: [800, 600] })));
      assert.deepEqual(shown, { height: plain.height, covered: false }, `${chrome} at ${w}px: same height, no control covered`);
    }
  }

  for (const chrome of ['full', 'minimal']) {
    await withMessage(browser, origin, dir, { chrome, lead: 900, host: 'dialog styles' }, async (page, root) => {
      await page.evaluate(() => scrollTo(0, 500));
      const before = await pageState(page);
      for (const close of [() => page.keyboard.press('Escape'), () => closeView(page)]) {
        await expand(root).evaluate(node => node.click());
        await rowsDrawn(page);
        assert.deepEqual(await page.locator('dialog').evaluate(node => {
          const { x, y, width, height } = node.getBoundingClientRect();
          const css = getComputedStyle(node);
          return {
            covers: x === 0 && y === 0 && width === innerWidth && height === innerHeight,
            top: node.contains(document.elementFromPoint(5, 5)),
            sideways: node.scrollWidth > node.clientWidth,
            opacity: css.opacity,
            focus: document.activeElement.getAttribute('aria-label'),
            backdrop: getComputedStyle(node, '::backdrop').display,
          };
        }), { covers: true, top: true, sideways: false, opacity: '1', focus: 'Close full view', backdrop: 'none' });
        for (const keys of [['Home', 'PageUp', 'ArrowUp', 'Shift+Space'], ['End', 'PageDown', 'ArrowDown', 'Space']]) {
          // A beat uses some of these keys itself, so test from plain content too.
          for (const key of keys) {
            await page.locator('dialog').evaluate((node, top) => {
              document.activeElement.blur();
              node.scrollTo(0, top ? 0 : node.scrollHeight);
            }, keys[0] === 'Home');
            await page.keyboard.press(key);
            await page.keyboard.press(key);
          }
        }
        await page.waitForTimeout(300);
        await close();
        await page.locator('dialog').waitFor({ state: 'detached' });
        assert.deepEqual(await pageState(page), before, `${chrome}: page unchanged`);
        assert.equal(await expand(root).evaluate(node => document.activeElement === node), true, 'focus returns to the button');
      }
    });
    await withMessage(browser, origin, dir, { chrome, lead: 1200, tail: 20, groove: 'rock-basic-8ths' }, async (page, root) => {
      for (const display of ['Notation', 'Grid']) {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        const before = await page.evaluate(() => scrollY);
        await expand(root).evaluate(node => node.click());
        await page.locator('dialog').getByRole('button', { name: display, exact: true }).click();
        await page.locator(display === 'Grid' ? 'dialog .full-view-pad' : 'dialog .verovio-container svg').first().waitFor();
        await closeView(page);
        await root.locator(display === 'Grid' ? '.endless-grid' : '.verovio-container svg').first().waitFor();
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => scrollY), before, `${chrome}: page stays put after changing to ${display}`);
      }
    });
  }
}

/** Rows fit each screen, follow the playhead, and can be read and used without seeing the pads. */
async function checkFullViewRows(browser, origin, dir) {
  await Promise.all(FULL_VIEW_LAYOUTS.map(async viewport => {
    for (const groove of ['made-4x8', 'made-8x8', 'made-16x4', 'made-4x6x10', 'cuban-salsa-cascara']) {
      await withMessage(browser, origin, dir, { groove, bpm: 200, reduced: 1 }, async (page, root) => {
        await playMessage(page, root);
        await expand(root).click();
        await rowsDrawn(page);
        const steps = await page.evaluate(() => [...document.querySelectorAll('.full-view-row')]
          .map(row => row.querySelector('.full-view-track')?.children.length).filter(Boolean));
        if (viewport[0] === 375 && groove === 'made-4x8') assert.deepEqual(new Set(steps), new Set([16]), 'one whole bar per row');
        const bad = await page.evaluate(() => new Promise(resolve => {
          const dialog = document.querySelector('dialog');
          const bar = document.querySelector('.full-view-bar');
          const problems = new Set();
          if (bar.offsetHeight > 56) problems.add('control bar over 56px');
          const end = performance.now() + 2500;
          const eight = document.querySelector('.full-view-row .full-view-row-hits').children.length <= 8;
          const look = () => {
            if (dialog.scrollWidth > dialog.clientWidth) problems.add('scrolls sideways');
            const current = document.querySelector('.full-view-row[data-current]');
            if (current) {
              const row = current.getBoundingClientRect();
              const next = current.nextElementSibling?.querySelector('.full-view-beat').getBoundingClientRect();
              if (row.top < bar.getBoundingClientRect().bottom - 1) problems.add('current row under the bar');
              if (eight && row.bottom > innerHeight + 1) problems.add('current row cut off');
              if (eight && next && next.bottom > innerHeight + 1) problems.add(`next row cut off at ${next.bottom}`);
            }
            if (performance.now() < end) requestAnimationFrame(() => setTimeout(look, 30));
            else resolve([...problems]);
          };
          setTimeout(look, 100);
        }));
        assert.deepEqual(bad, [], `${groove}: rows while playing`);
      }, { viewport });
    }
  }));

  await withMessage(browser, origin, dir, { groove: 'made-8x8', bpm: 200 }, async (page, root) => {
    await playMessage(page, root);
    await expand(root).click();
    await rowsDrawn(page);
    const beats = page.locator('.full-view-beat');
    assert.equal(await beats.count(), 32);
    const { width } = await beats.first().boundingBox();
    assert.ok(width >= 24, `beat target is ${width}px wide`);

    // Focus stays on a beat that playback leaves far behind, and every row keeps its hits.
    await page.getByRole('button', { name: 'Bar 1, beat 1', exact: true }).evaluate(node => node.focus({ preventScroll: true }));
    // The far row loses its pads once the scroll to the playhead lands, which takes a slow browser a while.
    const focused = await page.waitForFunction(() => document.querySelector('[data-current]')?.dataset.row === '6'
      && !document.querySelector('[data-row="0"] .full-view-pad')
      && document.activeElement.getAttribute('aria-label'));
    assert.equal(await focused.jsonValue(), 'Bar 1, beat 1');
    assert.equal(await page.locator('.full-view-row-hits > li').count(), 64);
    if (browser.browserType().name() === 'chromium') {
      const client = await page.context().newCDPSession(page);
      const { nodes } = await client.send('Accessibility.getFullAXTree');
      const text = nodes.filter(node => node.role?.value === 'StaticText').map(node => node.name?.value ?? '').join(' ');
      assert.equal(text.match(/Floor Tom/g)?.length, 8, 'the accessibility tree lists every row');
      assert.match(text, /Snare:? .*beat 1 rest right hand/);
    }
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Bar 1, beat 2');
    await page.keyboard.press('End');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Bar 1, beat 4');
  }, { viewport: [375, 500] });

  // Turning the phone upright shows more than the sideways rows fill, so the browser scrolls to the top.
  await withMessage(browser, origin, dir, { groove: 'made-4x8', bpm: 200, reduced: 1 }, async (page, root) => {
    await playMessage(page, root);
    await expand(root).click();
    await rowsDrawn(page);
    await page.waitForFunction(() => document.querySelector('[data-current]')?.dataset.row === '1');
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForFunction(() => {
      const current = document.querySelector('.full-view-row:nth-child(n+6)[data-current]');
      return current && current.getBoundingClientRect().bottom <= innerHeight + 1;
    });
  }, { viewport: [812, 375] });

  // Tap the ninth pad of bar 2, then press Enter on beat 4.
  await withMessage(browser, origin, dir, { groove: 'made-8x8', bpm: 20 }, async (page, root) => {
    await playMessage(page, root);
    await expand(root).click();
    await rowsDrawn(page);
    const pad = await page.locator('.full-view-row').nth(1).locator('.full-view-track').first().locator('.full-view-pad').nth(9).boundingBox();
    await page.touchscreen.tap(pad.x + pad.width / 2, pad.y + 5);
    await page.waitForFunction(() => window.playbackEvents.at(-1)[2] === 25);
    await page.getByRole('button', { name: 'Bar 2, beat 4', exact: true }).press('Enter');
    await page.waitForFunction(() => window.playbackEvents.at(-1)[2] === 28);
    // Back to beat 1, so that playback stays in this row for the rest of the check.
    await page.getByRole('button', { name: 'Bar 2, beat 1', exact: true }).press('Enter');
    await page.waitForFunction(() => window.playbackEvents.at(-1)[2] === 16);

    // Scrolling by hand stops following. Tapping the current row starts it again.
    const top = () => page.locator('dialog').evaluate(node => Math.round(node.scrollTop));
    await page.waitForTimeout(600);
    const before = await top();
    await page.mouse.move(200, 500);
    await page.mouse.wheel(0, 120);
    await page.waitForFunction(from => document.querySelector('dialog').scrollTop > from + 50, before);
    await page.waitForTimeout(700);
    assert.notEqual(await top(), before, 'a manual scroll is kept');
    await page.locator('.full-view-row[data-current] .full-view-beat').last().click();
    await page.waitForFunction(() => Math.abs(document.querySelector('[data-current]').getBoundingClientRect().top
      - document.querySelector('.full-view-bar').getBoundingClientRect().bottom) < 1);
  });
}

async function checkFullViewPlayback(browser, origin, dir) {
  for (const params of [{ n: 2 }, { strict: 1 }, { hosted: 1, chrome: 'minimal' }, { view: 'paged' }]) {
    await withMessage(browser, origin, dir, { groove: 'made-4x2', tail: 20, ...params }, async (page, root) => {
      const index = params.n ? 1 : 0;
      const target = root.nth(index);
      await playMessage(page, target);
      for (let round = 0; round < 2; round++) {
        await expand(target).click();
        await rowsDrawn(page);
        assert.equal(await page.locator('dialog').count(), 1, 'one view opens');
        assert.equal(await target.locator('dialog').count(), 1, 'in its own player');
        await page.waitForTimeout(200);
        await closeView(page);
      }
      const events = await page.evaluate(() => window.playbackEvents);
      assert.deepEqual(events.filter(([, event]) => event !== 'step'), [[index, 'play']], 'opening and closing call neither play nor stop');
      assert.equal(await page.evaluate(() => window.contexts), 1);

      // The tempo, Loop and display carry over.
      await expand(target).click();
      await page.locator('dialog').getByRole('slider', { name: 'Tempo (BPM)' }).press('ArrowUp');
      await page.locator('dialog').getByRole('button', { name: 'Loop', exact: true }).click();
      await closeView(page);
      if (params.chrome !== 'minimal') {
        assert.equal(await target.getByRole('slider', { name: 'Tempo (BPM)' }).getAttribute('aria-valuenow'), '201');
        assert.equal(await target.getByRole('button', { name: 'Loop', exact: true }).getAttribute('aria-pressed'), 'false');
      }
    });
  }
  for (const [change, next] of [['another groove', 'rock-basic-8ths'], ['no player', null]]) {
    await withMessage(browser, origin, dir, { groove: 'made-4x2' }, async (page, root) => {
      await playMessage(page, root);
      await expand(root).click();
      await rowsDrawn(page);
      await page.evaluate(groove => window.setGroove(groove), next);
      await page.locator('dialog').waitFor({ state: 'detached' });
      if (next) await playButton(root).waitFor();
      assert.equal(await page.evaluate(() => document.elementFromPoint(20, 10).className), 'message-banner', `${change}: the page works again`);
      await page.mouse.move(200, 400);
      await page.mouse.wheel(0, 100);
      await page.waitForFunction(() => scrollY > 0);
    });
  }
}

/** Using the controls never counts as scrolling by hand, so the view keeps following. */
async function checkFullViewFollow(browser, origin, dir) {
  const drag = async (page, control) => {
    const { x, y, width, height } = await page.locator('dialog').locator(control).boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    // End outside the button, so this isn't also a click.
    await page.mouse.move(x + width / 2 + 4, y + height / 2 + 30, { steps: 4 });
    await page.mouse.up();
  };
  const gestures = {
    'a wheel over Tempo': async page => {
      await page.locator('dialog .knob-body').hover();
      await page.mouse.wheel(0, 100);
    },
    'a drag on Tempo': page => drag(page, '.knob-body'),
    'a drag on Loop': page => drag(page, '.full-view-loop-btn'),
  };
  for (const display of ['grid', 'notation']) {
    await Promise.all(Object.entries(gestures).map(([name, gesture]) => withMessage(browser, origin, dir,
      { groove: display === 'grid' ? 'made-8x8' : 'made-8x16', display, bpm: 200, reduced: 1 }, async (page, root) => {
        await playMessage(page, root);
        await expand(root).click();
        await page.locator(display === 'grid' ? 'dialog .full-view-pad' : 'dialog .verovio-container svg').first().waitFor();
        await gesture(page);
        const from = await page.locator('dialog').evaluate(node => node.scrollTop);
        await label(`${display} stops following after ${name}`,
          page.waitForFunction(top => Math.abs(document.querySelector('dialog').scrollTop - top) > 50, from));
      }, { viewport: [375, display === 'grid' ? 812 : 420] })));
  }
}

/** Grid scrolls the view as well, and coming back to Notation still follows the playing line. */
async function checkFullViewReturnToNotation(browser, origin, dir) {
  const atStep = (page, step) => page.waitForFunction(at => window.playbackEvents.at(-1)[2] >= at, step);
  for (const viewport of [[375, 812], [812, 375]]) {
    await withMessage(browser, origin, dir, { groove: 'made-8x16', display: 'notation', bpm: 200, reduced: 1 }, async (page, root) => {
      await root.locator('.verovio-container > svg').waitFor();
      await expand(root).click();
      const view = page.locator('dialog');
      await view.locator('.verovio-container > svg').waitFor();
      await playMessage(page, view);
      await atStep(page, 8);
      await view.getByRole('button', { name: 'Grid', exact: true }).click();
      await atStep(page, 40);
      await page.waitForFunction(() => document.querySelector('dialog').scrollTop > 0
        && document.querySelector('.full-view-row[data-current] .full-view-pad'));
      await view.getByRole('button', { name: 'Notation', exact: true }).click();
      const { frames, lost, lines } = await page.evaluate(() => new Promise(resolve => {
        const bar = document.querySelector('.full-view-bar');
        const result = { frames: 0, lost: 0, lines: new Set() };
        const end = performance.now() + 5000;
        const look = () => {
          const playhead = document.querySelector('dialog .notation-playhead');
          if (playhead) {
            const { top, bottom } = playhead.getBoundingClientRect();
            result.frames++;
            result.lines.add(Math.round(top + document.querySelector('dialog').scrollTop));
            if (top < bar.getBoundingClientRect().bottom - 1 || bottom > innerHeight + 1) result.lost++;
          }
          if (performance.now() < end) requestAnimationFrame(look);
          else resolve({ ...result, lines: result.lines.size });
        };
        requestAnimationFrame(look);
      }));
      assert.ok(lines >= 3, `only ${lines} lines played`);
      assert.ok(lost <= 3, `${viewport.join('x')}: the playing line was out of sight in ${lost} of ${frames} frames`);
    }, { viewport });
  }
}

/** The pads at the playhead show from the first frame after the view closes. */
async function checkFullViewReturn(browser, origin, dir) {
  const closes = {
    Close: page => page.locator('.full-view-close-btn').click(),
    Escape: page => page.keyboard.press('Escape'),
    // The second one can't be cancelled, so the browser closes the dialog at once.
    'Escape twice': async page => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
      await page.keyboard.press('Escape');
    },
    'turning it off': page => page.evaluate(() => window.setFullView(false)),
  };
  const problems = [];
  for (const [display, how, to, jump] of [
    ['grid', 'Close', 'Grid'], ['grid', 'Escape', 'Grid'], ['notation', 'Close', 'Grid'],
    ['notation', 'Close', 'Grid', true],
    ['notation', 'Escape twice', 'Grid'], ['notation', 'turning it off', 'Grid'],
    ['grid', 'Escape twice', 'Notation'], ['grid', 'turning it off', 'Notation'],
  ]) {
    // The view must close before the last page ends. At this tempo the page lasts 6 s, enough for a busy machine.
    const bpm = jump ? 40 : 200;
    await withMessage(browser, origin, dir, { groove: 'made-12x4', bpm, display, lead: 1400, tail: 10 }, async (page, root) => {
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await playMessage(page, root);
      const before = await page.evaluate(() => scrollY);
      await expand(root).evaluate(node => node.click());
      await page.locator('dialog').getByRole('button', { name: to, exact: true }).click();
      if (to === 'Grid') await rowsDrawn(page);
      else await page.locator('.drumlet-player-surface .verovio-container > svg').waitFor({ state: 'attached' });
      await page.waitForTimeout(300);
      // Start on the last page, then return to the first during restoration, as at a loop boundary.
      if (jump) {
        await page.waitForFunction(() => document.querySelectorAll('.drumlet-player-surface .endless-track-row').length === 12);
        await page.evaluate(() => window.players[0].current.seek(48));
      }
      const result = page.evaluate(({ grid, jump }) => new Promise(resolve => {
        let firstStep;
        let crossed = false;
        let frames = 0;
        let hidden = 0;
        let end;
        const look = () => {
          if (!document.querySelector('dialog[open]')) {
            end ??= performance.now() + 2000;
            frames++;
            if (grid) {
              const pads = [...document.querySelectorAll('.drumlet-player-surface .step-cell.playhead-active')];
              if (pads.length !== 12 || pads.some(pad => !pad.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }))) hidden++;
              if (jump && pads.length) {
                const step = Number(pads[0].closest('[data-global-step]').dataset.globalStep);
                if (frames === 1) {
                  firstStep = step;
                  window.players[0].current.seek(0);
                } else if (firstStep >= 48 && step < 16) crossed = true;
              }
            } else {
              const score = document.querySelector('.drumlet-player-surface .verovio-container > svg');
              const pads = [...document.querySelectorAll('.drumlet-player-surface .step-cell')];
              if (!score?.checkVisibility({ visibilityProperty: true }) || pads.some(pad => pad.checkVisibility({ visibilityProperty: true }))) hidden++;
            }
          }
          if (end && performance.now() > end) resolve({ frames, hidden, crossed, scroll: scrollY });
          else requestAnimationFrame(() => setTimeout(look));
        };
        // Look once each frame is drawn: the browser decides then which pads to draw.
        look();
      }), { grid: to === 'Grid', jump });
      await closes[how](page);
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
      const { frames, hidden, crossed, scroll } = await result;
      if (jump && !crossed) problems.push('did not reach the first page after closing on the last');
      const action = jump ? 'Close and seek' : how;
      const shown = to === 'Grid' ? 'the playing pads are' : 'the score is';
      if (!frames || hidden) problems.push(`${action} from ${display} after ${to}: ${shown} missing in ${hidden} of ${frames} frames`);
      if (scroll !== before) problems.push(`${action} from ${display} after ${to}: the page moved from ${before} to ${scroll}`);
    });
  }
  assert.deepEqual(problems, []);
}

/** `CLOSE_LIMIT` in src/player/useFullView.ts. */
const CLOSE_LIMIT = 2000;
const SLOW_FRAME = 1000;
/** Longer than `DOUBLE_TAP` there. */
const SECOND_PRESS = 350;

/** Holds the page's frames back to one a second, until `drawNormally()`. */
const slowFrames = page => page.evaluate(delay => {
  const frames = [window.requestAnimationFrame, window.cancelAnimationFrame];
  window.requestAnimationFrame = task => setTimeout(() => task(performance.now()), delay);
  window.cancelAnimationFrame = clearTimeout;
  window.drawNormally = () => { [window.requestAnimationFrame, window.cancelAnimationFrame] = frames; };
}, SLOW_FRAME);

/** The message has a height left from the last view. However the next one closes, the page stays where it was. */
async function checkFullViewHeight(browser, origin, dir) {
  const press = page => page.evaluate(() => document.querySelector('.full-view-close-btn').click());
  const ways = {
    'Close twice': async page => {
      await press(page);
      await page.waitForTimeout(SECOND_PRESS);
      await press(page);
    },
    'the limit': press,
    'Escape twice': async page => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
      await page.keyboard.press('Escape');
    },
    'turning it off': page => page.evaluate(() => window.setFullView(false)),
  };
  const problems = [];
  const change = async (page, root, to) => {
    await expand(root).evaluate(node => node.click());
    await page.locator('dialog').getByRole('button', { name: to, exact: true }).click();
    if (to === 'Grid') await rowsDrawn(page);
    else await page.locator('.drumlet-player-surface .verovio-container > svg').waitFor({ state: 'attached' });
    await page.waitForTimeout(500);
  };
  const run = ([groove, display, way, start = 375, width = start]) => withMessage(browser, origin, dir, { groove, display, lead: 1400, tail: 10 }, async (page, root) => {
    const [first, second] = display === 'grid' ? ['Notation', 'Grid'] : ['Grid', 'Notation'];
    await change(page, root, first);
    await closeView(page);
    // At another width, the drawing is taller or shorter than the height that was left.
    await page.setViewportSize({ width, height: 812 });
    await page.waitForTimeout(500);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const before = await page.evaluate(() => scrollY);
    await change(page, root, second);
    await slowFrames(page);
    await ways[way](page);
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
    const closed = await page.evaluate(() => scrollY);
    await page.evaluate(() => window.drawNormally());
    await page.waitForTimeout(SLOW_FRAME + 500);
    const settled = await page.evaluate(() => scrollY);
    if (closed !== before || settled !== before) problems.push(`${way}, ${groove} from ${display}, ${start} to ${width} px wide: the page moved from ${before} to ${closed}, then ${settled}`);
  }, { viewport: [start, 812] });
  const cases = [
    ...Object.keys(ways).flatMap(way => [['made-4x4', 'grid', way], ['made-12x4', 'notation', way]]),
    ['made-4x4', 'grid', 'Close twice', 375, 812],
    ['made-4x4', 'grid', 'Close twice', 812, 375],
  ];
  for (let from = 0; from < cases.length; from += 3) await Promise.all(cases.slice(from, from + 3).map(run));
  assert.deepEqual(problems, []);
}

/** With a frame a second, the view closes at the limit or on a second press, but not on a double tap, and leaves the message ready. */
async function checkFullViewSlowClose(browser, origin, dir) {
  const ways = {
    Close: page => page.evaluate(() => document.querySelector('.full-view-close-btn').click()),
    Escape: page => page.keyboard.press('Escape'),
  };
  const cases = [
    ['grid', 'Grid'], ['notation', 'Grid'], ['grid', 'Notation'],
  ].flatMap(([display, to]) => Object.keys(ways).flatMap(way => [{ display, to, way }, { display, to, way, twice: true }]));
  const took = { once: [], twice: [] };
  const problems = [];
  const run = ({ display, to, way, twice }) => withMessage(browser, origin, dir, { groove: 'made-12x4', bpm: 200, display, lead: 1400, tail: 10 }, async (page, root) => {
    const name = `${way}${twice ? ' twice' : ''} from ${display} to ${to}`;
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await playMessage(page, root);
    const scroll = await page.evaluate(() => scrollY);
    await expand(root).evaluate(node => node.click());
    if (to.toLowerCase() !== display) await page.locator('dialog').getByRole('button', { name: to, exact: true }).click();
    if (to === 'Grid') await rowsDrawn(page);
    else await page.waitForFunction(() => window.timing().visible(document.querySelector('dialog .verovio-container > svg'))
      && document.querySelector('.notation-preview .verovio-container > svg')?.style.opacity === '');
    await slowFrames(page);
    await page.evaluate(grid => {
      window.closes = [];
      let start;
      const pressed = event => {
        if (event.type === 'keydown' ? event.key === 'Escape' : event.target.closest('.full-view-close-btn')) start = performance.now();
      };
      document.addEventListener('keydown', pressed, true);
      document.addEventListener('click', pressed, true);
      // The view may be out of the page by now, so listen on the dialog itself.
      document.querySelector('dialog').addEventListener('close', () => {
        const took = performance.now() - start;
        const seen = node => node?.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true });
        const inMessage = selector => [...document.querySelectorAll(`.drumlet-player-surface ${selector}`)];
        window.closes.push({
          took,
          rows: grid ? inMessage('.endless-track-row').length : 0,
          parked: inMessage('.endless-track-page').filter(({ style }) => style.contentVisibility === 'hidden').length,
          score: inMessage('.verovio-container > svg').some(seen),
          right: grid ? inMessage('.step-cell.playhead-active').filter(seen).length === 12 : !inMessage('.step-cell').some(seen),
          focus: document.activeElement.getAttribute('aria-label'),
          scroll: scrollY,
        });
      });
    }, to === 'Grid');
    if (twice && way === 'Close') assert.ok(await page.evaluate(async () => {
      const button = document.querySelector('.full-view-close-btn');
      button.click();
      // React handles the first press once this task ends. Until then the second would count as a first one.
      await new Promise(done => setTimeout(done));
      button.click();
      return document.querySelector('dialog').open;
    }), `${name}: a double tap closed the view at once`);
    else await ways[way](page);
    if (twice) {
      await page.waitForTimeout(SECOND_PRESS);
      await ways[way](page);
    }
    await label(`${name}: the view is still open`, page.waitForFunction(() => window.closes.length));
    const [{ took: time, ...message }] = await page.evaluate(() => window.closes);
    took[twice ? 'twice' : 'once'].push(time);
    // A second press waits for no frame. The limit allows for one.
    assert.ok(time < (twice ? SLOW_FRAME : CLOSE_LIMIT + SLOW_FRAME), `${name}: closed after ${Math.round(time)} ms`);
    const grid = to === 'Grid';
    assert.deepEqual(message, { rows: grid ? 12 : 0, parked: 0, score: !grid, right: true, focus: 'Full view', scroll }, name);

    // The next view opens while the last one's limit would still be running.
    await page.evaluate(() => window.drawNormally());
    await page.locator('dialog').waitFor({ state: 'detached' });
    const steps = () => page.evaluate(() => window.playbackEvents.filter(([, event]) => event === 'step').length);
    const before = await steps();
    await expand(root).evaluate(node => node.click());
    if (grid) await rowsDrawn(page);
    else await page.locator('dialog .verovio-container > svg').waitFor();
    await page.waitForTimeout(CLOSE_LIMIT + 200);
    assert.equal(await page.locator('dialog[open]').count(), 1, `${name}: the next view stays open`);
    assert.equal(await page.evaluate(() => window.closes.length), 1, `${name}: one close event`);
    await closeView(page);
    await page.waitForFunction(grid => { const { gridBack, scoreBack } = window.timing(); return grid ? gridBack() : scoreBack(); }, grid);
    assert.ok(await steps() > before, `${name}: playback stopped`);
    assert.deepEqual(await page.evaluate(() => window.playbackEvents.filter(([, event]) => event !== 'step')), [[0, 'play']], name);
  }).catch(({ cause }) => problems.push(cause.message));
  // A few pages at a time, so that the page's work doesn't count towards the limit.
  for (let from = 0; from < cases.length; from += 3) await Promise.all(cases.slice(from, from + 3).map(run));
  assert.deepEqual(problems, []);
  return `closed in ${range(took.once)} ms, or ${range(took.twice)} ms after a second press`;
}

/**
 * A second tap on Close that begins within `DOUBLE_TAP`, or a second Enter or Space, does nothing, though the message is ready by then.
 * A button covers the page behind the view, so it takes any press that gets through.
 */
async function checkFullViewDoubleTap(browser, origin, dir) {
  const held = 300;
  /** The view can't wait longer than this, in ms, for a press to reach the page. A busy machine can take more. */
  const arrival = 40;
  let late = 0;
  const took = [];
  const problems = [];
  const run = playing => withMessage(browser, origin, dir, { groove: 'made-4x4', bpm: 200 }, async (page, root) => {
    const input = await page.context().newCDPSession(page);
    if (playing) await playMessage(page, root);
    await page.evaluate(() => {
      const behind = document.createElement('button');
      behind.className = 'behind-view-btn';
      behind.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:none';
      document.body.append(behind);
      const { close } = HTMLDialogElement.prototype;
      HTMLDialogElement.prototype.close = function () {
        if (this.open) window.closedAt = performance.now();
        close.call(this);
      };
      window.presses = [];
      for (const type of ['pointerdown', 'keydown']) {
        document.addEventListener(type, ({ timeStamp }) => {
          Object.assign(window, { began: timeStamp, arrived: performance.now() });
        }, true);
      }
      document.addEventListener('click', ({ target, timeStamp }) => {
        window.presses.push({ on: target.closest('button')?.className.split(' ')[0], timeStamp });
      }, true);
    });
    const press = {
      tap: async (point, hold) => {
        const down = input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        if (hold) await new Promise(resolve => setTimeout(resolve, hold));
        await Promise.all([down, input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]);
      },
      Enter: () => page.keyboard.press('Enter'),
      Space: () => page.keyboard.press('Space'),
    };
    const cases = [
      ...[60, 150, 250, 290].flatMap(gap => ['none', 'Notation', 'Grid'].map(to => ({ to, gap, how: 'tap' }))),
      { to: 'none', gap: 250, how: 'tap', hold: 90 },
      ...['Enter', 'Space'].map(how => ({ to: 'none', gap: 200, how })),
    ];
    let display = 'Grid';
    const change = async to => {
      if (to === display) return;
      await page.locator('dialog').getByRole('button', { name: to, exact: true }).click();
      if (to === 'Grid') await rowsDrawn(page);
      else await page.waitForFunction(() => window.timing().visible(document.querySelector('dialog .verovio-container > svg')));
      display = to;
    };
    for (const { to, gap, how, hold } of cases) {
      const name = `${how} twice, ${gap} ms apart${hold ? ` and held for ${hold}` : ''}, ${playing ? 'playing' : 'stopped'}, ${to === 'none' ? 'no change' : `to ${to}`}`;
      // A busy machine can make or deliver the second press too late. Then it proves nothing, so try again.
      for (let attempt = 1; ; attempt++) {
        if (to !== 'none' && display === to) {
          await expand(root).evaluate(node => node.click());
          await change(to === 'Grid' ? 'Notation' : 'Grid');
          await page.waitForTimeout(200);
          await closeView(page);
        }
        await expand(root).evaluate(node => node.click());
        await page.locator(display === 'Grid' ? 'dialog .full-view-pad' : 'dialog .verovio-container > svg').first().waitFor();
        if (to !== 'none') await change(to);
        await page.waitForTimeout(400);
        const { x, y, width, height } = await page.locator('.full-view-close-btn').boundingBox();
        const middle = { x: x + width / 2, y: y + height / 2 };
        await page.evaluate(() => {
          window.presses = [];
          window.closedAt = 0;
          document.querySelector('.behind-view-btn').style.display = '';
          document.querySelector('.full-view-close-btn').focus();
        });
        const first = press[how](middle);
        await new Promise(resolve => setTimeout(resolve, gap));
        await Promise.all([first, press[how](middle, hold)]);
        // Late enough for focus to move, and for a press that got through to open another view.
        await page.waitForFunction(() => window.closedAt && window.presses.length > 1 && performance.now() - window.closedAt > 250
          && !document.querySelector('dialog:not([open])'));
        const { presses, began, arrived, closedAt, views, focus } = await page.evaluate(() => {
          document.querySelector('.behind-view-btn').style.display = 'none';
          return {
            presses: window.presses, began: window.began, arrived: window.arrived, closedAt: window.closedAt, views: document.querySelectorAll('dialog[open]').length,
            focus: document.activeElement.getAttribute('aria-label') ?? document.activeElement.className,
          };
        });
        const apart = began - presses[0].timeStamp;
        const open = closedAt - presses[0].timeStamp;
        const through = presses[1].on !== 'full-view-close-btn';
        if (apart >= held || (through && open >= held && arrived - began > arrival)) {
          if (views) await closeView(page);
          if (attempt === 6) assert.fail(`${name}: inconclusive, the last two presses were ${Math.round(apart)} ms apart, and the second took ${Math.round(arrived - began)} ms to arrive`);
          late++;
          continue;
        }
        const result = { on: presses.map(({ on }) => on), views, focus };
        const right = { on: ['full-view-close-btn', 'full-view-close-btn'], views: 0, focus: 'Full view' };
        if (JSON.stringify(result) !== JSON.stringify(right) || open < held) {
          problems.push(`${name}: closed after ${Math.round(open)} ms, second press ${Math.round(apart)} ms after the first and ${Math.round(arrived - began)} ms on its way, ${JSON.stringify(result)}`);
        }
        took.push(open);
        if (views) await closeView(page);
        break;
      }
    }
    if (playing) assert.deepEqual(await page.evaluate(() => window.playbackEvents.filter(([, event]) => event !== 'step')), [[0, 'play']]);
  });
  await Promise.all([false, true].map(run));
  assert.deepEqual(problems, []);
  return `${took.length} double presses, closed in ${range(took)} ms, ${late} tried again`;
}

/** A slow, stale or failed download shows on the button, opens at most one view, and can be tried again. */
async function checkFullViewLoading(browser, origin, dir) {
  const slow = () => {
    let release;
    const released = new Promise(resolve => { release = resolve; });
    return { release, route: async route => { await released; await route.continue(); } };
  };
  const look = page => page.evaluate(() => ({
    height: document.querySelector('.drumlet-player').getBoundingClientRect().height,
    busy: [...document.querySelectorAll('.drumlet-player-full-view-btn')].map(node => node.getAttribute('aria-busy')).join(),
    status: document.querySelector('.drumlet-player-full-view-status')?.textContent ?? '',
    modals: document.querySelectorAll('dialog[open]').length,
  }));

  const waiting = slow();
  await withMessage(browser, origin, dir, { groove: 'made-8x8' }, async (page, root) => {
    const { height } = await look(page);
    await expand(root).click();
    await root.locator('[aria-busy=true]').waitFor();
    assert.deepEqual(await look(page), { height, busy: 'true', status: 'Loading full view', modals: 0 });
    waiting.release();
    await rowsDrawn(page);
    assert.deepEqual(await look(page), { height, busy: 'false', status: '', modals: 1 });

    // Turning the prop off closes the view and brings the message back.
    await page.evaluate(() => window.setFullView(false));
    await page.locator('dialog').waitFor({ state: 'detached' });
    assert.equal(await expand(root).count(), 0);
    await page.waitForFunction(() => [...document.querySelectorAll('.endless-track-page')].every(node => !node.style.contentVisibility));
    await playMessage(page, root);
  }, { route: waiting.route });

  const stale = slow();
  await withMessage(browser, origin, dir, { groove: 'made-4x2' }, async (page, root) => {
    await expand(root).click();
    await root.locator('[aria-busy=true]').waitFor();
    await page.evaluate(() => window.setFullView(false));
    stale.release();
    await page.waitForTimeout(1000);
    assert.equal((await look(page)).modals, 0, 'a view that was turned off stays closed');
  }, { route: stale.route });

  const both = slow();
  await withMessage(browser, origin, dir, { groove: 'made-4x2', n: 2, tail: 20 }, async (page, root) => {
    await expand(root.nth(0)).click();
    await expand(root.nth(1)).click();
    assert.equal((await look(page)).busy, 'false,true', 'only the latest request waits');
    both.release();
    await rowsDrawn(page);
    await page.waitForTimeout(500);
    assert.equal((await look(page)).modals, 1, 'only the latest request opens');
    assert.equal(await root.nth(1).locator('dialog').count(), 1);
    await closeView(page);
  }, { route: both.route });

  let failures = Infinity;
  const broken = route => (failures-- > 0 ? route.abort() : route.continue());
  await withMessage(browser, origin, dir, { groove: 'made-4x2' }, async (page, root) => {
    const { height } = await look(page);
    await expand(root).click();
    await page.waitForFunction(() => document.querySelector('.drumlet-player-full-view-status').textContent);
    assert.deepEqual(await look(page), {
      height, busy: 'false', status: "Full view didn't load. Tap again, or reload the page.", modals: 0,
    });
    await playMessage(page, root);
    // WebKit never asks again for a file that failed, and by now both addresses have.
    if (browser.browserType().name() === 'webkit') return;
    failures = 0;
    await expand(root).click();
    await rowsDrawn(page);
  }, { route: broken });

  // The first failure, while the page loads, goes unnoticed: a tap fetches the file again.
  failures = 1;
  await withMessage(browser, origin, dir, { groove: 'made-4x2' }, async (page, root) => {
    while (failures > 0) await page.waitForTimeout(50);
    await page.waitForTimeout(300);
    await expand(root).click();
    await rowsDrawn(page);
  }, { route: broken });
}

/** Notation carries the groove's name or no heading at all, and makes way for the grid. */
async function checkFullViewHeading(browser, origin, dir) {
  for (const [groove, name] of [['rock-basic-8ths', 'Basic 8th-Note Rock'], ['made-4x2', null]]) {
    await withMessage(browser, origin, dir, { groove, display: 'notation', view: 'paged' }, async (page, root) => {
      await expand(root).click();
      const score = page.locator('dialog .verovio-container > svg');
      await score.waitFor();
      assert.deepEqual(await page.locator('dialog h2').allTextContents(), name ? [name] : []);
      assert.doesNotMatch(await score.textContent(), /Drumlet/);
      assert.match(await root.locator('.drumlet-player-surface .verovio-container > svg').textContent(), /Drumlet notation/, 'the message is unchanged');
      const gap = await page.evaluate(() => document.querySelector('dialog .system').getBoundingClientRect().top
        - (document.querySelector('dialog h2') ?? document.querySelector('.full-view-bar')).getBoundingClientRect().bottom);
      assert.ok(gap >= 0 && gap < 60, `the score starts ${gap}px below`);
      await page.locator('dialog').getByRole('button', { name: 'Grid', exact: true }).click();
      await rowsDrawn(page);
      assert.equal(await score.isVisible(), false, 'the score leaves when the grid shows');
    });
  }
}

async function checkFullViewAccess(browser, origin, dir) {
  const axe = await readFile(join(dir, 'node_modules/axe-core/axe.min.js'), 'utf8');
  for (const theme of ['light', 'dark']) {
    for (const groove of ['made-8x8', 'blues-slow-12-8', 'cuban-salsa-cascara']) {
      for (const viewport of groove === 'made-8x8' ? FULL_VIEW_LAYOUTS : [[320, 700]]) {
        await withMessage(browser, origin, dir, { theme, groove, bpm: 20 }, async (page, root) => {
          await playMessage(page, root);
          await expand(root).click();
          await rowsDrawn(page);
          await page.evaluate(axe);
          for (const display of ['Grid', 'Notation']) {
            await page.locator('dialog').getByRole('button', { name: display, exact: true }).click();
            await page.locator(display === 'Grid' ? 'dialog .full-view-pad' : 'dialog .verovio-container svg').first().waitFor();
            const serious = await page.evaluate(async () => {
              // Axe places SVG text behind the dialog that holds it, so it can't judge the score's contrast.
              const context = { include: ['dialog'], exclude: ['dialog .verovio-container svg'] };
              const { violations } = await window.axe.run(context, { rules: { 'target-size': { enabled: true } } });
              return violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
                .map(({ id, nodes }) => [id, nodes.length, nodes[0].html.slice(0, 200), nodes[0].failureSummary]);
            });
            assert.deepEqual(serious, [], `axe in ${display}, ${theme}`);
          }
        }, { viewport });
      }
    }
  }
}

/** A missing score must never hold the modal open, or block notation in another player. */
async function checkScoreRecovery(browser, origin, dir) {
  for (const fail of [false, true]) {
    await withMessage(browser, origin, dir, { groove: 'made-4x2', n: 2, bpm: 200 }, async (page, roots) => {
      const first = roots.first();
      const second = roots.last();
      let release;
      let released = false;
      const waiting = new Promise(resolve => { release = resolve; });
      await page.route(/\/Petaluma[^/]*\.zip$/i, async route => {
        if (released) return route.continue();
        if (fail) return route.abort();
        await waiting;
        await route.continue();
      });
      await playMessage(page, first);
      await expand(first).click();
      const request = page.waitForRequest(/\/Petaluma[^/]*\.zip$/i);
      await page.locator('.full-view-notation-btn').click();
      await request;
      if (fail) await page.locator('dialog [role=alert]').waitFor();
      await closeView(page);
      await first.locator('.step-cell.playhead-active').first().waitFor();
      assert.equal(await first.locator('.drumlet-player-notation-btn').getAttribute('aria-pressed'), 'true');
      released = true;
      release();
      await second.locator('.drumlet-player-notation-btn').click();
      await second.locator('.verovio-container > svg').waitFor();
      assert.equal(await first.locator('.verovio-container').count(), 0);
      await stopButton(first).click();
      await first.locator('.drumlet-notation-strip').waitFor();
    });
  }

  for (const view of ['endless', 'paged']) {
    await withMessage(browser, origin, dir, { groove: 'made-8x8', chrome: 'minimal', view, bpm: 200 }, async (page, root) => {
      await playMessage(page, root);
      await expand(root).click();
      await page.locator('.full-view-notation-btn').click();
      await root.locator('.notation-preview .verovio-container > svg').waitFor({ state: 'attached' });
      await closeView(page);
      for (const step of [0, 48, 96]) {
        await page.evaluate(step => window.players[0].current.seek(step), step);
        await page.waitForFunction(start => {
          const step = window.playbackEvents.at(-1)[2];
          const box = document.querySelector('.notation-endless-scroll').getBoundingClientRect();
          const head = document.querySelector('.notation-preview .notation-playhead')?.getBoundingClientRect();
          return step >= start && step < start + 16 && head && head.top >= box.top && head.bottom <= box.bottom
            && head.left >= box.left && head.right <= box.right;
        }, step);
      }
      await stopButton(root).click();
      await root.locator('.notation-toolbar').waitFor();
      await root.locator('.verovio-container > svg').waitFor();
      assert.equal(await root.locator('.notation-preview').count(), 0);
      assert.equal(await root.locator('.drumlet-notation-strip').count(), view === 'endless' ? 1 : 0);
    });
  }
}

const ENGINE_CHUNK = /\/toolkit-/;
const WORKER_FILE = /\/notationWorker-/;

/** Notation still works in both players, and playback carries on, however the worker fails. */
async function checkWorkerFailures(browser, origin, dir, report) {
  // Stands in for the worker file. A real failure inside Verovio can't be produced on demand.
  const script = body => route => route.fulfill({ contentType: 'text/javascript', body: `postMessage('loaded');${body}` });
  const failures = {
    'refused by the browser': { init: () => { window.Worker = class { constructor() { throw new Error('refused'); } }; } },
    'file blocked': { route: route => route.abort() },
    'crash during a job': { route: script("addEventListener('message', ({ data }) => { if (data.id) throw new Error('crash'); });") },
    'no answer': { route: script('') },
  };
  await Promise.all(Object.entries(failures).map(([name, { init, route }]) =>
    withMessage(browser, origin, dir, { groove: 'made-4x2', n: 2, tail: 20 }, async (page, roots) => {
      if (init) await page.evaluate(init);
      if (route) await page.route(WORKER_FILE, route);
      const fallback = page.waitForRequest(ENGINE_CHUNK, { timeout: 30_000 });
      await playMessage(page, roots.first());
      for (const root of await roots.all()) await root.locator('.drumlet-player-notation-btn').click();
      await label(`${name}: the page never loaded the fallback`, fallback);
      for (const root of await roots.all()) {
        await label(`${name}: no score`, root.locator('.verovio-container > svg').waitFor({ timeout: 30_000 }));
        assert.equal(await root.locator('.verovio-container g.measure').count(), 2);
      }
      const steps = () => page.evaluate(() => window.playbackEvents.filter(([index, event]) => index === 0 && event === 'step').length);
      const before = await steps();
      await page.waitForTimeout(500);
      assert.ok(await steps() > before, `${name}: playback stopped`);
      assert.deepEqual(await page.evaluate(() => window.playbackEvents.filter(([, event]) => event === 'stop')), []);
    })));
  report.push({ check: 'Score worker failures', result: `${Object.keys(failures).join(', ')}: two scores each, playback carries on` });
}

/** Removing the player while its score is engraved or drawn leaves nothing behind, and the next player still gets a score. */
async function checkRemovedDuringScore(browser, origin, dir, report) {
  for (const moment of ['engraved', 'drawn']) {
    await withMessage(browser, origin, dir, { groove: 'made-8x8' }, async (page, root) => {
      const answered = page.evaluate(() => new Promise(resolve => {
        const post = window.Worker.prototype.postMessage;
        window.Worker.prototype.postMessage = function (message) {
          if (message.id) {
            this.addEventListener('message', ({ data }) => { if (data.id === message.id) resolve(); });
            window.asked = true;
          }
          return post.call(this, message);
        };
      }));
      await page.evaluate(moment => {
        window.removed = new Promise(resolve => {
          const look = () => {
            const drawing = document.querySelector('.verovio-container > svg')?.style.visibility === 'hidden';
            if (moment === 'drawn' ? !drawing : !window.asked) return setTimeout(look);
            window.setGroove(null);
            resolve();
          };
          look();
        });
      }, moment);
      await root.locator('.drumlet-player-notation-btn').click();
      await page.evaluate(() => window.removed);
      await answered;
      await page.waitForTimeout(500);
      assert.equal(await page.locator('.drumlet-player, .verovio-container, .drumlet-notation-strip').count(), 0, `${moment}: nothing is left`);
      await page.evaluate(() => window.setGroove('rock-basic-8ths'));
      await root.locator('.drumlet-player-notation-btn').click();
      await root.locator('.verovio-container > svg').waitFor();
    });
  }
  report.push({ check: 'Player removed during its score', result: 'nothing left, no errors, the next score is drawn' });
}

/** Vite prepares dependencies in dev mode, which could lose the worker's file. */
async function checkDevServer(browser, dir, report) {
  const server = await createServer({ root: dir, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  try {
    await server.listen();
    const { bars } = await checkWorkerScore(browser, server.resolvedUrls.local[0], { dev: true });
    report.push({ check: 'Vite dev server', result: `${bars} bars in Petaluma from the worker` });
  } finally {
    await server.close();
  }
}

const USABLE_TRIALS = 3;

/** A timely submission separates two bursts of late notes. */
const skips = notes => notes.filter((ms, index) => ms > 0 && !(notes[index - 1] > 0)).length;

const range = values => {
  const [low, high] = [Math.min(...values), Math.max(...values)].map(Math.round);
  return low === high ? `${low}` : `${low} to ${high}`;
};

/**
 * Notes are submitted 100 ms early. Each trial times some actions in one page, as
 * `{ [action]: { control, notes, problem, skip, closing } }`: how late each note was just before the action and after it,
 * what is wrong with the result, how late one burst of notes may be, if at all, and how long the view took to close.
 * Closing must finish before its limit, except in the slowest case, which allows a burst. An action counts when every
 * control note had 40 ms to spare, so a busy machine can't fail it. Too few that count proves nothing, so that fails too.
 */
function judgeTiming(name, trials) {
  const usable = ({ control }) => control.length > 0 && Math.max(...control) < -40;
  const results = [];
  const missing = [];
  for (const action of Object.keys(trials[0])) {
    const samples = trials.map(trial => trial[action]);
    for (const { problem } of samples) assert.ok(!problem, `${name}, ${action}: ${problem}`);
    const counted = samples.filter(usable);
    for (const { notes, skip, closing } of counted) {
      assert.ok(notes.length > 0, `${name}, ${action}: no notes submitted`);
      const late = notes.filter(ms => ms > 0);
      if (skip) {
        assert.ok(skips(notes) <= 1, `${name}, ${action}: ${skips(notes)} bursts of late notes`);
        assert.ok(Math.max(...notes) <= skip, `${name}, ${action}: notes ${Math.ceil(Math.max(...notes))} ms late`);
      }
      else {
        assert.equal(late.length, 0, `${name}, ${action}: ${late.length} notes submitted late, by up to ${Math.ceil(Math.max(...late))} ms`);
        assert.ok(!(closing >= CLOSE_LIMIT), `${name}, ${action}: closing took ${Math.round(closing)} ms and reached its limit`);
      }
    }
    if (counted.length < USABLE_TRIALS) missing.push(`${action} (${counted.length} of ${samples.length} trials usable)`);
    else if (counted[0].skip) results.push(`${action} at most one burst, ${range(counted.map(({ notes }) => Math.max(0, ...notes)))} ms late`);
    else {
      const closing = counted.map(sample => sample.closing).filter(Boolean);
      results.push(`${action} ${range(counted.map(({ notes }) => -Math.max(...notes)))} ms to spare${closing.length ? `, closed in ${range(closing)} ms` : ''}`);
    }
  }
  assert.equal(missing.length, 0, `${name}: inconclusive, the machine is too busy to time ${missing.join(', ')}`);
  return results.join(', ');
}

/** The timing check must reject results that prove nothing as well as late notes. */
function checkJudgeTiming() {
  const good = { control: [-80, -70], notes: [-60, -5], problem: '' };
  const trials = (...samples) => samples.map(sample => ({ close: { ...good, ...sample } }));
  assert.equal(judgeTiming('good', trials({}, {}, {})), 'close 5 ms to spare');
  assert.equal(judgeTiming('busy once', trials({ control: [-10], notes: [300] }, {}, {}, { notes: [-30] })), 'close 5 to 30 ms to spare');
  assert.equal(judgeTiming('closing', trials({ closing: 90 }, { closing: 1999 }, {})), 'close 5 ms to spare, closed in 90 to 1999 ms');
  const skip = { skip: 150, closing: 4000, notes: [-60, 150, 75, 2, -70] };
  assert.equal(judgeTiming('one skip', trials(skip, skip, { ...skip, notes: [-60] })), 'close at most one burst, 0 to 150 ms late');
  for (const [result, message] of [
    [trials({ notes: [480] }), /1 notes submitted late, by up to 480 ms/],
    [trials({}, {}, {}, { notes: [-60, 2] }), /1 notes submitted late, by up to 2 ms/],
    [trials({}, {}, { closing: 2000 }), /closing took 2000 ms and reached its limit/],
    [trials({ notes: [] }, {}, {}), /no notes submitted/],
    [trials({}, {}), /inconclusive.*2 of 2/],
    [trials(...Array(6).fill({ control: [-10] })), /inconclusive.*0 of 6/],
    [trials(...Array(6).fill({ control: [], notes: [] })), /inconclusive.*0 of 6/],
    [trials({}, {}, { problem: 'pads missing' }), /pads missing/],
    [trials(skip, { ...skip, notes: [150, 75, -10, 100] }, skip), /2 bursts of late notes/],
    [trials(skip, { ...skip, notes: [-60, 151] }, skip), /notes 151 ms late/],
  ]) assert.throws(() => judgeTiming('synthetic', result), message);
}

/** What the timing checks use inside the page. Playwright adds it to every page. */
function timingTools() {
  window.timing = () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const find = selector => document.querySelector(selector);
    const until = async (check, limit) => {
      for (const end = performance.now() + limit; !check() && performance.now() < end;) await wait(50);
      return !!check();
    };
    const visible = element => {
      const box = element?.getBoundingClientRect();
      return !!box?.width && !!box.height && element.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true });
    };
    const notesIn = async ms => {
      const from = window.notes.length;
      await wait(ms);
      return window.notes.slice(from);
    };
    const trial = {};
    let closeStart;
    let closing;
    document.addEventListener('click', ({ target }) => { if (target.closest('.full-view-close-btn')) closeStart = performance.now(); }, true);
    document.addEventListener('close', () => { closing = performance.now() - closeStart; }, true);
    // A delayed close can stall after the initial 900 ms. Include the next submission after restoration.
    const act = async (action, target, check, problem, { skip, limit = 5000 } = {}) => {
      const control = await notesIn(800);
      const from = window.notes.length;
      closing = undefined;
      if (typeof target === 'function') target();
      else find(target).click();
      await wait(900);
      const done = await until(check, limit);
      const finished = window.notes.length;
      const more = await until(() => window.notes.length > finished, 1000);
      const notes = window.notes.slice(from);
      trial[action] = { control, notes, skip, closing, problem: !done ? problem : more ? '' : 'no notes after it finished' };
    };
    const rowsDrawn = () => {
      const rows = [...document.querySelectorAll('.full-view-row')].filter(row => row.getBoundingClientRect().top < innerHeight);
      return rows.length > 0 && rows.every(row => row.querySelector('.full-view-pad'));
    };
    const pads = document.querySelectorAll('.step-cell').length;
    const gridBack = () => !find('dialog') && !find('.drumlet-player-surface .verovio-container')
      && document.querySelectorAll('.step-cell').length === pads
      && [...document.querySelectorAll('.endless-track-page')].every(node => !node.style.contentVisibility)
      && visible(find('.step-cell.playhead-active'));
    const scoreBack = () => !find('dialog') && !find('.step-cell') && visible(find('.drumlet-player-surface .verovio-container svg'));
    return { trial, act, find, until, visible, wait, rowsDrawn, gridBack, scoreBack, pads };
  };
}

/** Opens, changes and closes the view in both displays. `timeNotation` times the first change, which starts the engine. */
function timeFullView(page, closeOnly = false) {
  return page.evaluate(async stopAfterClose => {
    const { trial, act, find, until, visible, wait, rowsDrawn, gridBack, scoreBack, pads } = window.timing();
    let longest = 0;
    const observer = new PerformanceObserver(list => {
      longest = Math.max(longest, ...list.getEntries().map(entry => entry.duration));
    });
    let partial = false;
    const changes = new MutationObserver(() => {
      const count = document.querySelectorAll('.full-view-pad').length;
      if (count > 0 && count < pads) partial = true;
    });
    changes.observe(document.body, { childList: true, subtree: true });
    observer.observe({ type: 'longtask' });
    await act('open', '.drumlet-player-full-view-btn', rowsDrawn, 'the grid was not drawn');
    observer.disconnect();
    changes.disconnect();
    if (pads === 1024 && !partial) trial.open.problem = 'all pads drawn at once';
    await act('close', '.full-view-close-btn', gridBack, 'the pads were not restored');
    if (stopAfterClose) return { trial, longest };

    find('.drumlet-player-full-view-btn').click();
    await until(rowsDrawn, 5000);
    find('.full-view-notation-btn').click();
    if (!await until(() => visible(find('dialog .verovio-container svg')), 15000)) throw new Error('No score');
    if (!await until(() => find('.notation-preview .verovio-container svg'), 3000)) throw new Error('No prepared score');
    await wait(500);
    await act('close after changing to Notation', '.full-view-close-btn', scoreBack, 'the score is not in the message');

    find('.drumlet-player-full-view-btn').click();
    if (!await until(() => visible(find('dialog .verovio-container svg')), 15000)) throw new Error('No score');
    await wait(500);
    await act('change to Grid', '.full-view-grid-btn', rowsDrawn, 'the grid was not drawn');
    await act('close after changing to Grid', '.full-view-close-btn', gridBack, 'the pads were not restored');

    const scores = () => visible(find('dialog .verovio-container svg')) && find('.drumlet-player-surface .verovio-container svg');
    find('.drumlet-player-full-view-btn').click();
    await until(rowsDrawn, 5000);
    await act('change to Notation', '.full-view-notation-btn', scores, 'the scores were not drawn');
    return { trial, longest };
  }, closeOnly);
}

/**
 * Changes to Notation twice, on a page whose score engine hasn't started. `message` stays in the message, `full` changes
 * in the full view, and `opened` opens the view while the message is still waiting for its score.
 */
function timeNotation(page, kind, skip) {
  return page.evaluate(async ({ kind, skip }) => {
    const { trial, act, find, until, visible, wait, rowsDrawn, gridBack, scoreBack } = window.timing();
    const limits = { skip, limit: 20_000 };
    const missing = 'the score was not drawn';
    const click = selector => find(selector).click();
    const inView = () => visible(find('dialog .verovio-container > svg'));
    const inBoth = () => inView() && find('.notation-preview .verovio-container > svg')?.style.opacity === '';
    const openGrid = async () => {
      click('.drumlet-player-full-view-btn');
      await until(rowsDrawn, 5000);
      await wait(500);
    };
    for (const pass of ['first', 'later']) {
      if (kind === 'message') await act(`${pass} change`, '.drumlet-player-notation-btn', scoreBack, missing, limits);
      if (kind === 'full') {
        await openGrid();
        await act(`${pass} change`, '.full-view-notation-btn', inBoth, missing, limits);
      }
      if (kind === 'opened') {
        await act(`${pass} change`, () => {
          click('.drumlet-player-notation-btn');
          setTimeout(click, 200, '.drumlet-player-full-view-btn');
        }, inView, missing, limits);
      }
      if (kind !== 'message') await act(`close after ${pass} change`, '.full-view-close-btn', scoreBack, missing, limits);
      click('.drumlet-player-grid-btn');
      if (!await until(gridBack, 5000)) throw new Error('No grid');
      await wait(500);
    }
    // The slowest case is left out: there, closing makes notes late from Grid too.
    if (kind === 'full' && !skip) {
      await openGrid();
      let closed = false;
      await act('close while the score is drawn', () => {
        new MutationObserver((_records, observer) => {
          if (find('dialog .verovio-container > svg')?.style.visibility !== 'hidden') return;
          observer.disconnect();
          closed = true;
          click('.full-view-close-btn');
        }).observe(document.body, { childList: true, subtree: true });
        click('.full-view-notation-btn');
      }, () => closed && gridBack(), 'the grid did not come back', limits);
    }
    return trial;
  }, { kind, skip });
}

/** A trial in which closing finishes a second late and then stops the page. The check must see the late notes. */
async function checkLateClose(browser, origin, dir) {
  for (let attempt = 1; ; attempt++) {
    const trial = await withMessage(browser, origin, dir, { groove: 'made-4x1', bpm: 200 }, async (page, root) => {
      await page.evaluate(() => {
        const close = HTMLDialogElement.prototype.close;
        HTMLDialogElement.prototype.close = function () {
          HTMLDialogElement.prototype.close = close;
          setTimeout(() => {
            for (const end = performance.now() + 260; performance.now() < end;);
            close.call(this);
          }, 1000);
        };
      });
      await playMessage(page, root);
      await page.waitForTimeout(800);
      return (await timeFullView(page, true)).trial;
    });
    const { close } = trial;
    if (close.control.length && Math.max(...close.control) < -40) {
      assert.throws(() => judgeTiming('late close', [{ close }]), /notes submitted late/);
      return Math.round(Math.max(...close.notes));
    }
    if (attempt === 6) assert.fail('inconclusive control for delayed close');
  }
}

/** Repeats a trial until enough of them count. */
async function timeTrials(name, run) {
  const trials = [];
  for (;;) {
    trials.push(await run());
    try {
      return judgeTiming(name, trials);
    } catch (error) {
      if (trials.length === 6 || !error.message.includes('inconclusive')) throw error;
    }
  }
}

/** Notes keep going while notation is drawn, first time or later. `--stress` adds the slowest cases. */
async function checkNotationTiming(browser, origin, dir, report) {
  const kinds = ['message', 'full', 'opened'];
  const cases = [
    ...kinds.map(kind => ({ kind, groove: 'made-8x8', cpu: 1 })),
    ...kinds.map(kind => ({ kind, groove: 'made-4x1', cpu: 4 })),
    { kind: 'full', groove: 'made-4x4', cpu: 4, view: 'paged' },
    ...stress ? [
      ...kinds.map(kind => ({ kind, groove: 'made-4x1', cpu: 1 })),
      ...kinds.map(kind => ({ kind, groove: 'made-8x8', cpu: 4, skip: 100 })),
      { kind: 'full', groove: 'made-8x8', cpu: 1, view: 'paged' },
    ] : [],
  ];
  const failures = [];
  for (const { kind, groove, cpu, view = 'endless', skip } of cases) {
    const name = `${kind}, ${groove} ${view} at ${cpu}x`;
    try {
      const result = await timeTrials(name, () => withMessage(browser, origin, dir, { groove, view, bpm: 200 }, async (page, root) => {
        await playMessage(page, root);
        await page.waitForTimeout(800);
        return timeNotation(page, kind, skip);
      }, { cpu }));
      report.push({ check: `Notation timing: ${name}`, result });
    } catch (error) {
      failures.push(error.message);
    }
  }
  assert.deepEqual(failures, []);
}

async function checkFullViewTiming(browser, origin, dir) {
  checkJudgeTiming();
  const delay = await checkLateClose(browser, origin, dir);
  const results = [`rejected delayed close (${delay} ms late)`];
  for (const [groove, cpu] of [['made-8x8', 1], ['made-4x1', 4]]) {
    const name = `${groove} at ${cpu}x`;
    const longest = [];
    const spare = await timeTrials(name, async () => {
      const result = await withMessage(browser, origin, dir, { groove, bpm: 200 }, async (page, root) => {
        await playMessage(page, root);
        await page.waitForTimeout(800);
        return timeFullView(page);
      }, { cpu });
      if (result.trial.open.control.length && Math.max(...result.trial.open.control) < -40) longest.push(result.longest);
      return result.trial;
    });
    // Keep the long-task limit even when all notes happened to arrive on time.
    if (cpu === 1) assert.ok(Math.max(...longest) < 130, `${groove}: opening blocks the page for ${range(longest)} ms`);
    results.push(`${name}: ${spare}; longest task while opening ${range(longest)} ms`);
  }
  return results.join('; ');
}

async function checkFullView(browser, origin, dir, report) {
  if (browser.browserType().name() === 'chromium') {
    report.push({ check: 'Full view: note timing', result: await checkFullViewTiming(browser, origin, dir) });
    report.push({ check: 'Full view: closing with a frame a second', result: await checkFullViewSlowClose(browser, origin, dir) });
    report.push({ check: 'Full view: a double tap on Close', result: await checkFullViewDoubleTap(browser, origin, dir) });
  }
  await Promise.all([
    checkFullViewPage, checkFullViewRows, checkFullViewPlayback, checkFullViewAccess,
    checkFullViewFollow, checkFullViewReturn, checkFullViewHeight, checkFullViewLoading, checkFullViewHeading,
  ].map(check => check(browser, origin, dir)));
  await checkFullViewReturnToNotation(browser, origin, dir);
  await checkScoreRecovery(browser, origin, dir);
  report.push({ check: `Full view in ${browser.browserType().name()}`, result: 'page unchanged, rows, seeking, following, playback, closing, loading, heading, focus and axe' });
}

await withPackedHost(async (dir, report) => {
  const require = createRequire(join(dir, 'package.json'));
  const { chromium } = require(playwrightPath || 'playwright-core');
  const manifest = JSON.parse(await readFile(join(dir, 'dist/.vite/manifest.json'), 'utf8'));
  const notationFiles = new Set(Object.entries(manifest)
    .filter(([id, entry]) => /notationview|verovio|toolkit/i.test(id + entry.file) && entry.file.endsWith('.js'))
    .map(([, entry]) => '/' + entry.file));
  assert.ok(notationFiles.size > 0, 'Vite manifest identifies at least one notation JS chunk');

  const server = await preview({ configFile: false, root: dir, preview: { host: '127.0.0.1', port: 0 } });
  try {
    const browser = await chromium.launch({ executablePath });
    try {
      const origin = new URL(server.resolvedUrls.local[0]).origin;
      if (timingOnly) {
        checkJudgeTiming();
        await checkNotationTiming(browser, origin, dir, report);
        console.table(report);
        return;
      }
      await checkStyles(browser, origin, report);
      await checkRequestsAndPlayback(browser, origin, notationFiles, report);
      await checkHostAudio(browser, origin, report);
      await checkEditor(browser, origin, dir, report);
      await checkFullView(browser, origin, dir, report);
      await checkNotationTiming(browser, origin, dir, report);
      await checkWorkerFailures(browser, origin, dir, report);
      await checkRemovedDuringScore(browser, origin, dir, report);
      await checkDevServer(browser, dir, report);
      console.table(report);
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}, { installPlaywright: !playwrightPath });
