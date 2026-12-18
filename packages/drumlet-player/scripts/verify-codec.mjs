import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

for (const name of ['window', 'document', 'AudioContext', 'webkitAudioContext']) {
  Object.defineProperty(globalThis, name, {
    get() { throw new Error(`Codec accessed ${name}`); },
  });
}

const { decodeShare, encodeV4, validateV4, stockRhythmsAsV4, stickingLine } = await import('@pepperhorn/drumlet-player/codec');
const { payload, share } = JSON.parse(await readFile(new URL('./sticking-v4.json', import.meta.url), 'utf8'));

assert.deepEqual(validateV4(payload), { ok: true, payload });
assert.deepEqual(decodeShare(`https://drumlet.app/#s=${share}`), payload);
assert.equal(encodeV4(payload), share);
assert.equal(stickingLine(payload), '- - - - R - - - - - - - L - - - - - - - B - - - - - - - R - - -');
assert.equal(decodeShare(Buffer.from(JSON.stringify({ ...payload, b: 0 })).toString('base64url')), null);

const stocks = stockRhythmsAsV4();
assert.equal(stocks.length, 98);
const codes = stocks.map(({ id, payload }) => {
  assert.ok(validateV4(payload).ok, id);
  return [id, encodeV4(payload)];
});
assert.equal(createHash('sha256').update(JSON.stringify(codes)).digest('hex'),
  '113e9c5f31e15421189fd96d4f42838b7f312d5c822ddb8d0d4a8bf482430ec9');
console.log(process.version);
