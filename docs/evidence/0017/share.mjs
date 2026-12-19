import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
const { chromium } = (await import('/home/shaun/piano-invaders/node_modules/playwright/index.mjs'));
const tag = process.argv[2], sec = JSON.parse(readFileSync('secrets.json')), playable = tag === 'share-app';
const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] }); let bad = 0;
const check = async (n, f) => { try { await f(); console.log('ok   -', n); } catch (e) { bad++; console.log('FAIL -', n, '::', String(e.message).split('\n').slice(0, 3).join(' ').replace(/share\/[\w-]+/g, 'share/<x>')); } };
async function open(s) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage(), seen = { kit: [], errs: [] }; p.setDefaultTimeout(10000);
  await p.addInitScript(() => { window.n = 0; const N = window.AudioContext; window.AudioContext = class extends N { constructor(...a) { super(...a); window.n++; } }; window.csp = []; document.addEventListener('securitypolicyviolation', e => window.csp.push(`${e.disposition} ${e.violatedDirective} ${e.blockedURI}`)); });
  p.on('response', r => { if (r.url().includes('/drumlet-player@')) seen.kit.push([r.status(), r.url()]); }); p.on('pageerror', e => seen.errs.push(e.message));
  const r = await p.goto('http://127.0.0.1:6790/message/share/' + s); return { p, seen, status: r.status(), landed: new URL(p.url()).pathname.startsWith('/message/share/') };
}
const G = (p, t) => p.getByRole('group', { name: `Groove: ${t}`, exact: true }), B = (s, n) => s.getByRole('button', { name: n, exact: true });
const playing = s => B(s, 'Stop').waitFor(), stopped = s => B(s, 'Play').waitFor();
const state = p => p.locator('.block-drumlet').evaluateAll(x => x.map(e => [e.querySelector('h4')?.textContent, e.classList.contains('block-drumlet-unavailable') ? 'UNAVAILABLE' : 'player', !!e.querySelector('.drumlet-sticking-line')]));
for (const k of ['non', 'broad']) {
  const { p, seen, status, landed } = await open(sec[k]);
  console.log(k, status, landed, JSON.stringify(await state(p)), 'score', await p.locator('.score-embed').count(), 'h4', JSON.stringify(await p.locator('h4').allTextContents()));
  if (playable && k === 'non') {
    const [one, two, three] = ['R0 groove one (sticking)', 'R0 groove two (block BPM 90)', 'R0 groove three'].map(t => G(p, t));
    await check('three playable grooves', async () => { for (const s of [one, two, three]) { await s.scrollIntoViewIfNeeded(); await stopped(s); } });
    await check('sticking line only on the pattern that has it', async () => assert.deepEqual((await state(p)).map(x => x[2]), [true, false, false]));
    await check('block BPM 90 in the transport', async () => assert.match(await two.getByText(/\d+ BPM/).first().textContent(), /^90 BPM/));
    await check('no AudioContext before Play', async () => assert.equal(await p.evaluate(() => window.n), 0));
    const sc = p.locator('.score-embed').first(), sp = sc.getByRole('button', { name: /^play/i }).first(), ss = sc.getByRole('button', { name: /^(pause|stop)/i }).first();
    await check('AC6 preemption groove->groove->score->groove', async () => { await B(one, 'Play').click(); await playing(one); await p.waitForTimeout(1200); await B(two, 'Play').click(); await playing(two); await stopped(one); await sc.scrollIntoViewIfNeeded(); await sp.click(); await ss.waitFor(); await stopped(two); await B(three, 'Play').click(); await playing(three); await sp.waitFor(); await p.waitForTimeout(1000); await B(three, 'Stop').click(); await stopped(three); });
    await check('AC6 one AudioContext', async () => assert.equal(await p.evaluate(() => window.n), 1));
    await check('kit from jsDelivr, all 200', async () => { assert.ok(seen.kit.length); assert.ok(seen.kit.every(([s, u]) => s === 200 && u.startsWith('https://cdn.jsdelivr.net/npm/@pepperhorn/drumlet-player@0.2.0/'))); });
    console.log('csp', JSON.stringify(await p.evaluate(() => [...new Set(window.csp)])));
  }
  if (playable && k === 'broad') await check('broadcast groove plays on its share page', async () => { const g = G(p, 'R0 broadcast groove (sticking)'); await B(g, 'Play').click(); await playing(g); await p.waitForTimeout(800); await B(g, 'Stop').click(); await stopped(g); });
  await check(`${k}: no page errors`, async () => assert.deepEqual(seen.errs, []));
  await p.screenshot({ path: `${tag}-${k}.png`, fullPage: true });
}
const ev = (await (await fetch('http://127.0.0.1:6792/sent')).json()).map(x => x.payload).filter(x => x?.name?.startsWith('groove_'));
if (playable) await check('groove events carry only pattern_id and block_id', async () => { assert.ok(ev.length); for (const e of ev) { assert.ok(!('id' in e)); assert.deepEqual(Object.keys(e.data).sort(), ['block_id', 'pattern_id']); } });
console.log('groove events', ev.length, 'failures', bad); await b.close(); process.exit(bad ? 1 : 0);
