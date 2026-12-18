import { createHash } from 'node:crypto';
import * as smplr from 'smplr';
import { describe, expect, it } from 'vitest';
import stickingFixture from '../state/__fixtures__/sticking-v4.json';
import { createNewPatternState } from '../state/sequencerReducer.js';
import { decodePayload, encodeState, encodeStatePayload } from '../state/shareCodec.js';
import { STOCK_RHYTHMS, stockRhythmToState } from '../state/stockRhythms.js';
import { decodeShare, encodeV4, stickingLine, stockRhythmsAsV4, validateV4 } from './index.js';
import { SOUNDFONT_NAMES } from './soundfontNames.js';

const rawCode = (payload: unknown) => btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function teacherPayload() {
  const state = decodePayload(stickingFixture.share)!.state;
  state.bpm = 24;
  state.pages[0]!.name = 'Verse';
  state.pages[0]!.sectionHeadings = [{ id: 'intro', step: 0, label: 'Intro' }];
  for (const page of state.pages) {
    page.tracks[0]!.sourceType = 'soundfont';
    page.tracks[0]!.soundfontName = 'taiko_drum';
  }
  state.pages[0]!.tracks[0]!.steps[0] = [3, 0, 3];
  state.pages[0]!.tracks[2]!.steps.fill(0);
  return encodeStatePayload(state)!;
}

describe('strict v4 codec', () => {
  it('accepts app output for the teacher and playable 0154 fixtures', () => {
    const payload = teacherPayload();
    expect(payload).toMatchObject({
      b: 24,
      t: [{ st: 'sf', sf: 'taiko_drum' }, { st: 'dm', g: 'snare' }, { st: 'dm', g: 'hihat-close' }],
      pg: [
        { n: 'Verse', h: [[0, 'Intro']], s: ['(3,0,3)000000030000000', '0000300000003000', 0], k: [0, '----R-------L---', 0] },
        { k: [0, '----B-------R---', 0] },
      ],
    });
    expect(validateV4(payload)).toEqual({ ok: true, payload });
    expect(validateV4(stickingFixture.payload).ok).toBe(true);
    const getSoundfontNames = Reflect.get(smplr, 'getSoundfontNames') as () => string[];
    expect([...SOUNDFONT_NAMES]).toEqual(getSoundfontNames());
  });

  it('exports all 98 stock rhythms with canonical bytes matching the app', () => {
    const rows = stockRhythmsAsV4();
    expect(rows).toHaveLength(98);
    const codes = rows.map(({ id, payload }, index) => {
      const rhythm = STOCK_RHYTHMS.rhythms[index]!;
      expect(id).toBe(rhythm.id);
      expect(validateV4(payload), id).toEqual({ ok: true, payload });
      const code = encodeV4(payload);
      expect(code, id).toBe(encodeState({ ...createNewPatternState(), ...stockRhythmToState(rhythm) }));
      expect(decodeShare(code)).toStrictEqual(payload);
      return [id, code];
    });
    expect(createHash('sha256').update(JSON.stringify(codes)).digest('hex'))
      .toBe('113e9c5f31e15421189fd96d4f42838b7f312d5c822ddb8d0d4a8bf482430ec9');
  });

  it('uses canonical key order including nested plugin metadata and preserves Unicode', () => {
    const payload = teacherPayload();
    payload.pm = { z: '🥁', a: [{ second: 2, first: 1 }] };
    const reverseKeys = (_key: string, value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
      return Object.fromEntries(Object.entries(value).reverse());
    };
    const reordered = JSON.parse(JSON.stringify(payload, reverseKeys));
    expect(encodeV4(reordered)).toBe(encodeV4(payload));
    expect(decodeShare(encodeV4(payload))).toEqual(payload);
    expect(encodeV4(decodeShare(stickingFixture.share)!)).toBe(stickingFixture.share);
  });

  it.each<[string, (payload: ReturnType<typeof teacherPayload>) => unknown]>([
    ['nv', payload => ({ ...payload, nv: '1/64' })],
    ['sv', payload => ({ ...payload, sv: 'triplet' })],
    ['b', payload => ({ ...payload, b: 0 })],
    ['b', payload => ({ ...payload, b: 301 })],
    ['t', payload => ({ ...payload, t: [] })],
    ['pg', payload => ({ ...payload, pg: [] })],
    ['t[0].voice', payload => { payload.t[0]!.sf = 'unknown'; return payload; }],
    ['t[1].voice', payload => { payload.t[1]!.g = 'unknown'; return payload; }],
    ['pg[0].s[0]', payload => { payload.pg[0]!.s[0] = 'x' + '0'.repeat(15); return payload; }],
    ['pg[0].s[0]', payload => { payload.pg[0]!.s[0] = '(3,0,)000000000000000'; return payload; }],
    ['pg[0].s[0]', payload => { payload.pg[0]!.s[0] = '3' + '0'.repeat(14); return payload; }],
    ['pg[0].s[0]', payload => { payload.pg[0]!.s[0] = '3' + '0'.repeat(14) + '\n'; return payload; }],
    ['pg[0].k[1]', payload => { payload.pg[0]!.k![1] = 'RX' + '-'.repeat(14); return payload; }],
    ['pg[0].k[1]', payload => { payload.pg[0]!.k![1] = 'R---'; return payload; }],
  ])('reports an error at %s', (path, change) => {
    expect(validateV4(change(teacherPayload()))).toMatchObject({ ok: false, errors: [{ path, message: expect.any(String) }] });
  });

  it('checks active voices across pages and permits sticking on rests', () => {
    const payload = teacherPayload();
    payload.t[2]!.g = 'unavailable';
    expect(validateV4(payload)).toMatchObject({ ok: false, errors: [{ path: 't[2].voice' }] });
    payload.pg[1]!.s[2] = 0;
    payload.pg[0]!.k![2] = 'R' + '-'.repeat(15);
    expect(validateV4(payload).ok).toBe(true);
    payload.t[1] = { n: 'Snare', st: 'k', ki: 'acoustic1', ks: 'unavailable' };
    expect(validateV4(payload)).toMatchObject({ ok: false, errors: [{ path: 't[1].voice' }] });
  });

  it('enforces the grid bound on raw v4 objects and share codes', () => {
    const payload = { ...teacherPayload(), sp: 500_001, t: [{ n: 'Rest' }, { n: 'Rest' }], pg: [{ s: [0, 0] }] };
    expect(validateV4(payload)).toMatchObject({ ok: false, errors: [{ path: 'sp' }] });
    expect(decodeShare(rawCode(payload))).toBeNull();
    expect(validateV4({ ...payload, sp: 500_000 }).ok).toBe(true);
  });

  it.each([
    { b: 0, s: '3000', k: 'R---' },
    { b: 120, s: '3000', k: 'RX--' },
    { b: 120, s: '3x000', k: 'R---' },
  ])('rejects raw invalid v4 before decoding (%j)', ({ b, s, k }) => {
    const raw = {
      ...teacherPayload(), b, sp: 4, t: [{ n: 'Kick' }], pg: [{ s: [s], k: [k] }],
    };
    const code = rawCode(raw);
    expect(decodePayload(code)).not.toBeNull();
    expect(decodeShare(code)).toBeNull();
  });

  it('accepts a bare code, a fragment and a share URL and returns null for garbage', () => {
    const { payload, share } = stickingFixture;
    for (const input of [share, `#s=${share}`, `https://drumlet.app/?embed=1#s=${share}`]) {
      expect(decodeShare(input)).toEqual(payload);
    }
    expect(decodeShare('  garbage  ')).toBeNull();
    expect(decodeShare(`https://drumlet.app/#s=${share}!`)).toBeNull();
  });

  it.each([
    { v: 1, s: '3000' },
    { v: 2, s: '3000', nv: '1/8', sv: '1/16', bb: 6 },
    { v: 3, s: '(3,1)000', st: '16th', pm: { id: 'teacher' } },
  ])('upgrades v$v and fills the default voice', ({ s, ...fields }) => {
    const code = rawCode({ ...fields, sp: 4, t: [{ n: 'Kick', s }] });
    const payload = decodeShare(code);
    expect(payload).toMatchObject({
      ...fields, v: 4, b: 120, sp: 4, t: [{ n: 'Kick', st: 'dm', i: 'TR-808', g: 'kick' }], pg: [{ s: [s] }],
    });
    expect(validateV4(payload).ok).toBe(true);
  });

  it('formats the earliest track with sticking in page order and keeps page gaps', () => {
    const payload = decodeShare(stickingFixture.share)!;
    expect(stickingLine(payload)).toBe('- - - - R - - - - - - - L - - - - - - - B - - - - - - - R - - -');
    payload.pg.splice(1, 0, { s: [0, 0, 0] });
    expect(stickingLine(payload)?.split(' ').slice(16, 32)).toEqual(Array(16).fill('-'));
    expect(stickingLine({ ...payload, pg: [{ s: [0, 0, 0] }] })).toBeNull();
  });
});
