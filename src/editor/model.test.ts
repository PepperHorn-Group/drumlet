// SPDX-License-Identifier: MIT
import { expect, it } from 'vitest';
import { stockRhythmsAsV4, validateV4, type V4Payload } from '../codec/index.js';
import { canonicalV4 } from '../codec/share.js';
import { record, travel } from '../state/history.js';
import { resolveGroove } from '../player/resolveGroove.js';
import { encodeStatePayload } from '../state/shareCodec.js';
import { createBlankGroove, edit, openGroove, pageLength, type Edit, type Snapshot } from './model.js';

const full: V4Payload = {
  ...createBlankGroove(), pm: { z: 1, plugin: { flags: [true, null] } }, hu: 3, st: '16th',
  t: [{ n: 'Kick', st: 'dm', i: null, g: null, vm: 3, vo: 80, rv: 20 },
    { n: 'Snare', st: 'k', ki: 'acoustic1', ks: 'snare-on1', vm: 7 }],
  pg: [
    { n: 'Page 1', h: [], s: ['(1,3,0)000000000000002', '0'.repeat(16)], k: ['R--------------B', '-'.repeat(16)] },
    { n: 'Outro', h: [[0, 'Repeat']], s: [0, '2000000000000000'], k: [0, 'L---------------'] },
  ],
};

const hit: Edit = { type: 'TOGGLE_CELL', pageIndex: 0, trackIndex: 0, stepIndex: 0 };
const changes: Edit[] = [
  hit, { type: 'SET_STICKING', pageIndex: 0, trackIndex: 0, stepIndex: 0, sticking: 'B' },
  { type: 'SET_TRACK_SOURCE', trackIndex: 0, name: 'Flute', sourceType: 'soundfont', soundfontName: 'flute' },
  { type: 'VOLUME', trackIndex: 0, value: 32 }, { type: 'ADD_TRACK' }, { type: 'REMOVE_TRACK', trackIndex: 1 },
  { type: 'REORDER_TRACK', fromIndex: 0, toIndex: 1 }, { type: 'ADD_PAGE' }, { type: 'REMOVE_PAGE', pageIndex: 0 },
  { type: 'SET_BPM', bpm: 95.6 }, { type: 'SET_SWING', swing: 50 }, { type: 'SIGNATURE', label: '2/2' },
  { type: 'SIGNATURE', label: '3/4' }, { type: 'SIGNATURE', label: '5/4' },
];

function playable({ state, payload }: Snapshot) {
  expect(validateV4(payload)).toMatchObject({ ok: true });
  const player = resolveGroove(payload);
  // Ignore random ids, display colours and selection, but include every audible step.
  expect(encodeStatePayload(state)).toEqual(encodeStatePayload(player));
  expect(state.pages.map(p => p.tracks.map(t => t.steps))).toEqual(player.pages.map(p => p.tracks.map(t => t.steps)));
}

it('keeps the original bytes and plays each kind of edit like the player across the catalog', () => {
  const catalog = stockRhythmsAsV4();
  expect(catalog).toHaveLength(98);
  for (const { payload } of catalog) {
    const initial = openGroove(payload);
    expect(initial.bytes).toBe(JSON.stringify(canonicalV4(payload)));
    for (const action of changes) playable(edit(initial, action));
  }
});

it.each(changes)('preserves explicit defaults and untouched rows on $type', action => {
  const original = openGroove(full);
  const after = edit(original, action);
  playable(after);
  const history = record({ past: [], present: original, future: [] }, after);
  const undone = travel(history, { type: 'UNDO' });
  expect(undone.present.bytes).toBe(original.bytes);
  expect(travel(undone, { type: 'REDO' }).present.bytes).toBe(after.bytes);
  const expected = structuredClone(full);
  const first = expected.pg[0]!;
  switch (action.type) {
    case 'TOGGLE_CELL': first.s[0] = '(2,3,0)000000000000002'; break;
    case 'SET_STICKING': first.k![0] = 'B--------------B'; break;
    case 'SET_TRACK_SOURCE': expected.t[0] = { n: 'Flute', st: 'sf', sf: 'flute', vm: 3, vo: 80, rv: 20 }; break;
    case 'VOLUME': expected.t[0]!.vo = 32; break;
    case 'ADD_TRACK':
      expected.t.push({ n: 'Kick', st: 'dm', i: 'TR-808', g: 'kick' });
      expected.pg.forEach(page => { page.s.push(0); page.k!.push(0); });
      break;
    case 'REMOVE_TRACK':
      expected.t.pop();
      expected.pg.forEach(page => { page.s.pop(); page.k!.pop(); });
      break;
    case 'REORDER_TRACK':
      expected.t.reverse();
      expected.pg.forEach(page => { page.s.reverse(); page.k!.reverse(); });
      break;
    case 'ADD_PAGE':
      expected.pg.push({ s: [0, 0] });
      expect(after.state.pages.at(-1)!.tracks.map(t => t.id)).toEqual(original.state.pages[0]!.tracks.map(t => t.id));
      break;
    case 'REMOVE_PAGE': expected.pg.shift(); break;
    case 'SET_BPM': expected.b = 96; break;
    case 'SET_SWING': expected.sw = 50; break;
    case 'SIGNATURE':
      expected.bb = Number(action.label[0]);
      if (action.label === '2/2') expected.nv = '1/2';
      else {
        expected.sp = expected.bb * 4;
        expected.pg.forEach(page => {
          page.s = page.s.map(row => {
            if (!row) return 0;
            const length = expected.sp + (row.startsWith('(') ? 6 : 0);
            return row.slice(0, length).padEnd(length, '0');
          });
          page.k = page.k!.map(row => row && row.slice(0, expected.sp).padEnd(expected.sp, '-'));
        });
      }
  }
  expect(after.bytes).toBe(JSON.stringify(canonicalV4(expected)));
  expect(original.bytes).toBe(JSON.stringify(canonicalV4(full)));
});

it('refuses unavailable voices and stranded headings, and never brings truncated hits back on expansion', () => {
  const silent = createBlankGroove();
  silent.t[0] = { n: 'Unknown', st: 'sf', sf: null };
  expect(() => edit(openGroove(silent), hit)).toThrow(/Choose a sound/);
  const headed = structuredClone(full);
  headed.pg[1]!.h!.push([15, 'Coda']);
  const shorten = { type: 'SIGNATURE', label: '3/4' } as const;
  expect(() => edit(openGroove(headed), shorten)).toThrow(/Coda/);
  const longer = edit(edit(openGroove(full), shorten), { type: 'SIGNATURE', label: '4/4' });
  expect(longer.state.pages[0]!.tracks[0]!.steps[15]).toBe(0);
  expect(longer.payload.pg[0]!.k![0]).toBe('R---------------');
});

it('counts bars, chooses matching lengths, then the shortest or default', () => {
  expect(pageLength(full)).toBe('bar');
  expect(pageLength({ ...full, sp: 64 })).toBe('4 bars');
  expect(pageLength({ ...full, sp: 17 })).toBe('page');
  const signature = (sp: number, sv: V4Payload['sv']) => edit(openGroove({
    ...createBlankGroove(), sp, sv,
  }), { type: 'SIGNATURE', label: '3/4' }).payload;
  expect(signature(32, '1/16').sp).toBe(24);
  expect(signature(48, '1/16').sp).toBe(12);
  expect(signature(32, '1/32').sv).toBe('1/16');
});

it('guards both drawing limits and permits existing extra tracks and pages', () => {
  const blank = createBlankGroove();
  const max = openGroove({ ...blank, sp: 16, t: Array(8).fill(blank.t[0]), pg: Array(32).fill({ s: Array(8).fill(0) }) });
  expect(() => edit(max, { type: 'ADD_TRACK' })).toThrow(/too big/);
  expect(() => edit(max, { type: 'SIGNATURE', label: '5/4' })).toThrow(/too big/);
  const wide = openGroove({ ...blank, sp: 1365 });
  expect(() => edit(wide, { type: 'ADD_PAGE' })).toThrow(/too big/);
  const dense = openGroove({ ...blank, sp: 1, pg: [{ s: ['(' + Array(16382).fill(1).join(',') + ')', 0, 0] }] });
  expect(() => edit(dense, { type: 'ADD_TRACK' })).toThrow(/too big/);
  const extra = openGroove({ ...blank, sp: 1, t: Array(17).fill(blank.t[0]), pg: Array(33).fill({ s: Array(17).fill(0) }) });
  expect(extra.payload.t).toHaveLength(17);
  expect(extra.payload.pg).toHaveLength(33);
  expect(() => edit(extra, { type: 'ADD_PAGE' })).toThrow(/32/);
  expect(() => edit(extra, { type: 'ADD_TRACK' })).toThrow(/16/);
});

it('restores explicit defaults and metadata across reset, undo and redo', () => {
  const initial = openGroove(full);
  const original = { ...createBlankGroove(), pm: { version: 5 } };
  const reset = edit(initial, { type: 'RESET', original });
  expect(reset.bytes).toBe(JSON.stringify(canonicalV4(original)));
  const history = record({ past: [], present: initial, future: [] }, reset);
  const undone = travel(history, { type: 'UNDO' });
  expect(undone.present.bytes).toBe(JSON.stringify(canonicalV4(full)));
  expect(travel(undone, { type: 'REDO' }).present.bytes).toBe(reset.bytes);
});
