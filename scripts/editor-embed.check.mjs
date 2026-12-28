import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const editorHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Drumlet editor demo</title>
  <style>body { margin: 0 } main { width: 375px; margin: auto } section { margin-block: 16px }</style>
</head>
<body><main id="demo"></main><script type="module" src="/editor.jsx"></script></body>
</html>`;

export const editorEntry = `
import { createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { DrumletPlayer } from '@pepperhorn/drumlet-player';
import { DrumletEditor } from '@pepperhorn/drumlet-player/editor';
import { stockRhythmsAsV4, validateV4 } from '@pepperhorn/drumlet-player/codec';
import '@pepperhorn/drumlet-player/style.css';

const { payload, name } = stockRhythmsAsV4().find(stock => stock.id === 'rock-basic-8ths');
const hosted = location.search.includes('hosted');
let audioHost, score;
window.events = [];
window.changes = [];
window.initial = payload;
window.editor = createRef();
const callbacks = id => ({
  onPlay: () => window.events.push([id, 'play']),
  onStop: () => window.events.push([id, 'stop']),
  onError: error => window.events.push([id, 'error', String(error)]),
});
if (hosted) {
  const { PepperScore } = await import('pepperscore');
  const { getSharedAudio, resumeAudio, claimPlayback, releasePlayback } = await import('pepperscore/audio');
  await import('pepperscore/style.css');
  audioHost = { getAudio: getSharedAudio, resume: resumeAudio, claim: claimPlayback, release: releasePlayback };
  score = <PepperScore chrome="minimal" abc={'X:1\\nL:1/4\\nQ:1/4=60\\nK:C\\nCCCC|CCCC|CCCC|CCCC|'}
    assetBaseUrl="/score/" soundSources={[{ id: 'piano', kind: 'note-files', programs: [1], manifest: '/score/notes.json' }]}
    {...callbacks('score')} />;
}
const props = { groove: payload, audioHost, assetBaseUrl: '/custom-player-assets' };
createRoot(document.querySelector('#demo')).render(
  <>
    <h1 className="demo-title">{name}</h1>
    <DrumletEditor {...props} theme={location.search.includes('dark') ? 'dark' : 'light'} {...callbacks('editor')} ref={window.editor}
      onChange={(value, { dirty }) => {
        if (!validateV4(value).ok) throw Error('Invalid edit');
        window.changes.push({ value, dirty });
      }} />
    <section className="demo-player" aria-label="Original groove">
      <DrumletPlayer {...props} {...callbacks('player')} chrome="minimal" />
    </section>
    {score}
  </>
);
`;

async function instruments(context, dir, origin) {
  const sample = await readFile(join(dir, 'dist/score/c.ogg'));
  await context.route('**/*', route => {
    const { hostname, pathname, origin: host } = new URL(route.request().url());
    if (host === origin) return route.continue();
    if (hostname === 'smpldsnds.github.io') {
      if (pathname.endsWith('dm.json')) return route.fulfill({ json: { name: 'TR-808', samples: ['kick', 'snare'] } });
      if (pathname.endsWith('.ogg')) return route.fulfill({ contentType: 'audio/ogg', body: sample });
    }
    if (hostname === 'gleitz.github.io') {
      const body = `MIDI.Soundfont.accordion = {"C4":"data:audio/ogg;base64,${sample.toString('base64')}",}`;
      return route.fulfill({ contentType: 'text/javascript', body });
    }
    if (hostname === 'goldst.dev') return route.fulfill({ json: {} });
    return route.abort();
  });
}

async function exerciseAudio(page, hosted) {
  const controls = {
    editor: page.locator('.drumlet-editor-play'),
    player: page.locator('.demo-player .drumlet-player-play-btn'),
    score: page.getByRole('button', { name: 'Play score' }),
  };
  const order = hosted ? ['editor', 'player', 'score', 'editor', 'score', 'player', 'editor'] : ['editor', 'player', 'editor'];
  const samples = new Set();
  page.on('response', response => { if (response.ok()) samples.add(new URL(response.url()).pathname); });
  const expected = [];
  let previous;
  for (const id of order) {
    const before = await page.evaluate(() => window.samples);
    await controls[id].click();
    if (previous) expected.push([previous, 'stop']);
    expected.push([id, 'play']);
    await page.waitForFunction(({ count, before }) => window.events.length >= count && window.samples > before,
      { count: expected.length, before });
    assert.deepEqual(await page.evaluate(() => window.events), expected);
    previous = id;
  }
  await controls.editor.click();
  expected.push(['editor', 'stop']);
  assert.deepEqual(await page.evaluate(() => window.events), expected);
  if (hosted) assert(samples.has('/score/c.ogg'), 'PepperScore loaded the local note file');
  assert.equal(await page.evaluate(() => window.contexts), 1);
}

/** The pad's letter is drawn, and has at least 4.5:1 contrast with the pixels behind it. */
async function checkLetter(page, root, letter) {
  const label = root.locator('.step-cell-label:not(.step-cell-spin *), .step-cell-sticking').getByText(letter, { exact: true }).first();
  const pad = label.locator('xpath=ancestor::button[1]');
  await pad.scrollIntoViewIfNeeded();
  const shot = async () => 'data:image/png;base64,' + (await pad.screenshot({ animations: 'disabled' })).toString('base64');
  const drawn = await shot();
  await label.evaluate(el => { el.style.visibility = 'hidden'; });
  const blank = await shot();
  await label.evaluate(el => { el.style.visibility = ''; });
  const contrast = await page.evaluate(async images => {
    const [ink, behind] = await Promise.all(images.map(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');
      canvas.drawImage(image, 0, 0);
      return canvas.getImageData(0, 0, image.width, image.height).data;
    }));
    const luminance = (data, i) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, channel) => {
      const value = data[i + channel] / 255;
      return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    }, 0.05);
    // The strongest pixel is inside a stroke. The others are its soft edges.
    let best = 1;
    for (let i = 0; i < ink.length; i += 4) {
      const [a, b] = [luminance(ink, i), luminance(behind, i)];
      best = Math.max(best, a / b, b / a);
    }
    return best;
  }, [drawn, blank]);
  assert(contrast >= 4.5, `${letter} has ${contrast.toFixed(2)}:1 contrast with its pad`);
}

async function exerciseEdits(page, touch, dir) {
  const root = page.locator('.drumlet-editor');
  const session = await page.context().newCDPSession(page);
  const button = name => root.getByRole('button', { name, exact: true });
  const get = () => page.evaluate(() => window.editor.current.getPayload());
  const initial = await get();
  const pad = root.locator('[data-global-step="1"] button').first();
  const first = root.locator('.step-cell').first();
  const width = () => root.evaluate(el => [el.offsetWidth, el.scrollWidth, document.documentElement.scrollWidth]);
  assert.deepEqual(await width(), [375, 375, 375]);

  assert.equal(await root.getAttribute('data-theme'), touch ? 'dark' : 'light');
  assert.deepEqual(await root.locator('select').evaluateAll(fields => fields.map(el => getComputedStyle(el).alignItems)),
    Array(4).fill('center'));

  async function focus(target) {
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate(el => document.activeElement === el)) return;
      await page.keyboard.press('Tab');
    }
    assert.fail('Unreachable with Tab: ' + target);
  }
  async function press(target) {
    if (touch) {
      const [count, mode] = await target.evaluate(el => [window.changes.length, !!el.closest('.drumlet-editor-modes')]);
      // Finish scrolling before Chromium hit-tests the next touch.
      await target.scrollIntoViewIfNeeded();
      await target.tap();
      if (mode) await root.locator('.drumlet-editor-modes [aria-pressed="true"]').filter({ hasText: await target.innerText() }).waitFor();
      else await page.waitForFunction(n => window.changes.length > n, count);
      return;
    }
    await focus(target);
    await page.keyboard.press('Enter');
  }
  async function choose(label, name, sample) {
    const select = root.getByRole('combobox', { name: label, exact: true });
    if (touch) {
      await select.tap();
    } else {
      await focus(select);
      await page.keyboard.press('Space');
      await page.keyboard.press('Home');
      const index = await select.evaluate((el, text) => Array.from(el.options).findIndex(o => o.text === text), name);
      assert(index >= 0);
      for (let i = 0; i < index; i++) await page.keyboard.press('ArrowDown');
    }
    const [response] = await Promise.all([
      sample && page.waitForResponse(res => res.url().includes(sample)),
      touch ? select.getByRole('option', { name, exact: true }).tap() : page.keyboard.press('Enter'),
    ]);
    if (sample) assert(response.ok());
    assert.equal(await select.evaluate(el => el.selectedOptions[0].text), name);
  }
  async function turn(label, distance = 24) {
    const dial = root.getByRole('slider', { name: label });
    if (!touch) {
      await focus(dial);
      return page.keyboard.press('ArrowUp');
    }
    await dial.evaluate(el => el.scrollIntoView({ block: 'nearest' }));
    const box = await dial.boundingBox();
    for (const [i, dy] of [0, 8, 16, distance].entries()) {
      const touchPoints = [{ x: box.x + 24, y: box.y + 24 - dy }];
      await session.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => !document.querySelector('.knob-body:active'));
    // Chromium can swallow a tap just after a drag, especially one that returns to its start.
    await page.waitForTimeout(700);
  }
  if (touch) await press(pad);
  else {
    await focus(first);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
  }
  assert.equal((await get()).pg[0].s[0][1], '1');
  await press(pad);
  assert.equal((await get()).pg[0].s[0][1], '2');
  await press(button('Sticking'));
  for (const symbol of ['R', 'L', 'B', '-', 'R']) {
    await press(pad);
    assert.equal(((await get()).pg[0].k[0] || '--')[1], symbol);
    if (symbol === 'L') {
      for (const letter of ['L', 'M', 'H']) await checkLetter(page, root, letter);
    }
  }
  await press(button('Hits'));
  if (!touch) {
    await focus(pad);
    for (const key of ['l', 'b', 'Backspace', 'r', '-', 'r']) {
      await page.keyboard.press(key);
      assert.equal(((await get()).pg[0].k[0] || '--')[1], key === 'Backspace' ? '-' : key.toUpperCase());
    }
  }
  const play = root.locator('.drumlet-editor-play');
  async function transport() {
    if (touch) await play.tap();
    else {
      await focus(play);
      await page.keyboard.press('Enter');
    }
  }
  await transport();
  await page.waitForFunction(() => window.samples > 0);
  await choose('Kit', 'TR-808', 'drum-machines/TR-808/snare.ogg');
  await choose('Sound', 'Snare');
  assert.equal((await get()).t[0].g, 'snare');
  await choose('Kit', 'General MIDI', 'accordion-');
  assert.equal((await get()).t[0].sf, 'accordion');
  await choose('Kit', 'Acoustic Kit 1');
  await choose('Sound', 'Snare On 1');
  assert.equal((await get()).t[0].n, 'Snare On 1');
  await transport();
  assert.deepEqual(await page.evaluate(() => window.events), [['editor', 'play'], ['editor', 'stop']]);
  for (const name of ['Volume', 'Tempo', 'Swing']) {
    const before = await get();
    await turn(name);
    const after = await get();
    if (name === 'Volume') assert(after.t[0].vo > 80);
    if (name === 'Tempo') assert(after.b > before.b);
    if (name === 'Swing') assert(after.sw > 0);
    await turn(name);
    const second = await get();
    await press(button('Undo'));
    if (touch) {
      const count = await page.evaluate(() => window.changes.length);
      await turn(name, 0);
      assert(await page.evaluate(() => window.changes.length) >= count + 2);
      assert.deepEqual(await get(), after);
      await press(button('Redo'));
      assert.deepEqual(await get(), second);
      await press(button('Undo'));
    }
    assert.deepEqual(await get(), after, name + ' gestures must undo separately');
  }
  await choose('Time signature', '3/4');
  assert.equal((await get()).sp, 12);
  await press(button('Move down'));
  assert.equal((await get()).t[1].n, 'Snare On 1');
  await press(button('Move up'));
  assert.equal((await get()).t[0].n, 'Snare On 1');
  await press(button('Add track'));
  assert.equal((await get()).t.length, 5);
  await press(button('Remove track'));
  assert.equal((await get()).t.length, 4);
  await press(button('Add bar'));
  assert.equal((await get()).pg.length, 5);
  await press(button('Remove bar · 2'));
  assert.equal((await get()).pg.length, 4);
  assert.deepEqual(await width(), [375, 375, 375]);
  await page.addScriptTag({ path: join(dir, 'node_modules/axe-core/axe.min.js') });
  const violations = await page.evaluate(async () => (await window.axe.run(document.querySelector('.drumlet-editor'))).violations
    .filter(v => ['critical', 'serious'].includes(v.impact)).map(v => [v.id, v.nodes[0].html, v.nodes[0].failureSummary]));
  assert.deepEqual(violations, []);
  const changed = await get();
  for (let i = 0; i < 50 && await button('Undo').isEnabled(); i++) await press(button('Undo'));
  assert.deepEqual(await get(), initial);
  assert.equal(await page.evaluate(() => window.editor.current.isDirty()), false);
  for (let i = 0; i < 50 && await button('Redo').isEnabled(); i++) await press(button('Redo'));
  assert.deepEqual(await get(), changed);
  await press(button('Back to the original'));
  assert.deepEqual(await get(), initial);
}

export async function checkEditor(browser, origin, dir, report) {
  await Promise.all([true, false].map(async hosted => {
    const context = await browser.newContext({ hasTouch: hosted, viewport: { width: 375, height: 850 } });
    try {
      await instruments(context, dir, origin);
      await context.addInitScript(() => {
        window.contexts = window.samples = 0;
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.samples++;
          return start.apply(this, args);
        };
        window.AudioContext = class extends AudioContext {
          constructor(...args) { super(...args); window.contexts++; }
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin + '/editor.html' + (hosted ? '?hosted&dark' : ''));
      await page.locator('.drumlet-editor-play').waitFor();
      await exerciseAudio(page, hosted);
      await page.reload();
      await page.locator('.drumlet-editor-play').waitFor();
      await exerciseEdits(page, hosted, dir);
      assert.deepEqual(errors, []);
      report.push({ check: hosted ? 'Touch + PepperScore host' : 'Keyboard + standalone',
        result: '375px, all edits, axe clean of serious/critical issues, 1 context and mutual stops' });
    } finally {
      await context.close();
    }
  }));
}
