import assert from 'node:assert/strict';
const { chromium } = (await import('/home/shaun/piano-invaders/node_modules/playwright/index.mjs'));
const tag = process.argv[2], mode = tag.split('-')[1]; // app | fa | fb | off
const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] }); let bad = 0, receipts = 0; const errs = [];
const check = async (n, f) => { try { await f(); console.log('ok   -', n); } catch (e) { bad++; console.log('FAIL -', n, '::', String(e.message).split('\n').slice(0, 4).join(' ').replace(/share\/[\w-]+/g, 'share/<x>')); } };
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); p.setDefaultTimeout(10000);
await p.addInitScript(() => { window.n = 0; const N = window.AudioContext; window.AudioContext = class extends N { constructor(...a) { super(...a); window.n++; } }; });
await p.route('**/api/family/message-views', r => { receipts++; return r.abort(); }); p.on('pageerror', e => errs.push(e.message));
await p.goto('http://127.0.0.1:6791/signed-in');
const card = p.locator('a.message-card[href^="/message/share/"]'), cast = p.locator('.broadcast-message');
const state = async () => p.locator('.block-drumlet').evaluateAll(x => x.map(e => [e.querySelector('h4')?.textContent, e.classList.contains('block-drumlet-unavailable') ? 'UNAVAILABLE' : 'player', !!e.querySelector('.drumlet-sticking-line')]));
console.log('cards', await card.count(), 'broadcasts', await cast.count(), 'broadcast h4', JSON.stringify(await cast.locator('h4').allTextContents()), JSON.stringify(await state()), 'badge', await card.locator('.block-type-drumlet').count());
const play = async t => { const g = p.getByRole('group', { name: `Groove: ${t}`, exact: true }); await g.scrollIntoViewIfNeeded(); await g.getByRole('button', { name: 'Play', exact: true }).click(); await g.getByRole('button', { name: 'Stop', exact: true }).waitFor(); await p.waitForTimeout(1200); await g.getByRole('button', { name: 'Stop', exact: true }).click(); await g.getByRole('button', { name: 'Play', exact: true }).waitFor(); };
await check('one card and one inline broadcast', async () => { assert.equal(await card.count(), 1); assert.equal(await cast.count(), 1); });
await check('the card has no player', async () => assert.equal(await card.locator('.block-drumlet,.drumlet-embed').count(), 0));
await check(`Groove badge on the card: ${mode === 'app'}`, async () => assert.equal(await card.locator('.block-type-drumlet').count(), mode === 'app' ? 1 : 0));
if (mode === 'app') {
  await check('badge text', async () => assert.match(await card.locator('.block-type-drumlet').textContent(), /🥁\s*Groove/));
  await check('AC5/AC9: broadcast groove plays inline, sticking shown', async () => { assert.deepEqual(await state(), [['R0 broadcast groove (sticking)', 'player', true]]); await play('R0 broadcast groove (sticking)'); assert.equal(await p.evaluate(() => window.n), 1); });
} else if (mode === 'off') await check('no Groove block, Recap kept', async () => { assert.deepEqual(await state(), []); assert.deepEqual(await cast.locator('h4').allTextContents(), ['Lesson Recap']); });
else await check('Groove unavailable inline, Recap kept', async () => { assert.deepEqual(await state(), [['Groove unavailable', 'UNAVAILABLE', false]]); assert.ok((await cast.locator('h4').allTextContents()).includes('Lesson Recap')); });
await p.locator('.messages-section').screenshot({ path: `${tag}.png` });
if (mode === 'app') {
  await check('the card opens the shared message; show_sticking off hides the line', async () => { await card.click(); await p.waitForURL('**/message/share/**'); const s = await state(); console.log(JSON.stringify(s)); assert.deepEqual(s.map(x => x[2]), [true, false, false, false]); await play('R0 groove one (sticking)'); });
  const ev = (await (await fetch('http://127.0.0.1:6792/sent')).json()).map(x => x.payload).filter(x => x?.name?.startsWith('groove_'));
  await check(`groove events (${ev.length}) carry only the two ids`, async () => { assert.ok(ev.length); for (const e of ev) { assert.ok(!('id' in e)); assert.deepEqual(Object.keys(e.data).sort(), ['block_id', 'pattern_id']); assert.doesNotMatch(JSON.stringify(e), /f_[\w-]{16}/); } });
}
await check('no page errors', async () => assert.deepEqual(errs, []));
console.log('receipt posts blocked', receipts, 'failures', bad); await b.close(); process.exit(bad ? 1 : 0);
