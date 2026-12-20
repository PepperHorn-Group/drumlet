// Production I1 page check. Usage: node i1-prod.mjs <on|off> <private fixture json> <label> [expected text]
// Never prints the share secret.
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
const { chromium } = await import('/home/shaun/piano-invaders/node_modules/playwright/index.mjs');
const [gate, file, label, expected] = process.argv.slice(2), secret = JSON.parse(readFileSync(file, 'utf8')).share_secret;
assert.ok(secret, 'no share_secret in the private file'); assert.ok(['on', 'off'].includes(gate));
const hide = s => String(s).replaceAll(secret, '<secret>').split('\n').slice(0, 3).join(' '); let bad = 0;
const check = async (n, f) => { try { await f(); console.log('ok   -', n); } catch (e) { bad++; console.log('FAIL -', n, '::', hide(e.message)); } };
const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
const c = await b.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage(), errs = [], kit = []; p.setDefaultTimeout(15000);
await p.addInitScript(() => { window.n = 0; const N = window.AudioContext; window.AudioContext = class extends N { constructor(...a) { super(...a); window.n++; } }; });
p.on('pageerror', e => errs.push(hide(e.message))); p.on('response', r => { if (r.url().includes('/drumlet-player@')) kit.push(r.status()); });
const r = await p.goto('http://127.0.0.1:6794/message/share/' + secret);
const B = (s, n) => s.getByRole('button', { name: n, exact: true }), playing = s => B(s, 'Stop').waitFor(), stopped = s => B(s, 'Play').waitFor();
const grooves = p.locator('.block-drumlet'), score = p.locator('.score-embed').first();
await check('share page opened, no redirect', () => { assert.equal(r.status(), 200); assert.ok(new URL(p.url()).pathname.startsWith('/message/share/')); });
await check('score block present', () => score.waitFor());
if (expected) await check('fixture text present', () => p.getByText(expected).first().waitFor());
if (gate === 'off') await check('no Groove blocks', async () => assert.equal(await grooves.count(), 0));
else {
  await check('three Groove players, none unavailable', async () => { await grooves.first().waitFor(); assert.equal(await grooves.count(), 3); assert.equal(await p.locator('.block-drumlet-unavailable').count(), 0); for (let i = 0; i < 3; i++) { await grooves.nth(i).scrollIntoViewIfNeeded(); await stopped(grooves.nth(i)); } });
  await check('no AudioContext before Play', async () => assert.equal(await p.evaluate(() => window.n), 0));
  const [one, two, three] = [0, 1, 2].map(i => grooves.nth(i)), sp = score.getByRole('button', { name: /^play/i }).first(), ss = score.getByRole('button', { name: /^(pause|stop)/i }).first();
  await check('AC6 groove, groove, score, groove: each start stops the last', async () => { await B(one, 'Play').click(); await playing(one); await p.waitForTimeout(1200); await B(two, 'Play').click(); await playing(two); await stopped(one); await score.scrollIntoViewIfNeeded(); await sp.click(); await ss.waitFor(); await stopped(two); await B(three, 'Play').click(); await playing(three); await sp.waitFor(); await p.waitForTimeout(1000); await B(three, 'Stop').click(); await stopped(three); });
  await check('AC6 one AudioContext', async () => assert.equal(await p.evaluate(() => window.n), 1));
  await check('kit files all 200', () => { assert.ok(kit.length); assert.ok(kit.every(s => s === 200)); });
}
await check('no page errors', () => assert.deepEqual(errs, []));
await p.screenshot({ path: `i1-prod-${label}.png`, fullPage: true });
console.log('failures', bad); await b.close(); process.exit(bad ? 1 : 0);
