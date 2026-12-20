// SPDX-License-Identifier: MIT
import { canonicalV4 } from '../codec/share.js';
import { validateV4 } from '../codec/validateV4.js';
import { GrooveError } from '../player/resolveGroove.js';
import {
  createNewPatternState, getDefaultStepConfig, getStepConfigs, NOTE_VALUES, sequencerReducer, TIME_SIGNATURES,
  type SequencerAction, type SequencerState, type TimeSigLabel,
} from '../state/sequencerReducer.js';
import { encodeStatePayload, hydratePayload, type V4Payload } from '../state/shareCodec.js';

export interface Snapshot {
  state: SequencerState;
  payload: V4Payload;
  bytes: string;
}

export type Edit =
  | Extract<SequencerAction, { type: 'SET_STICKING' | 'SET_TRACK_SOURCE' | 'ADD_TRACK' | 'REMOVE_TRACK' |
      'REORDER_TRACK' | 'ADD_PAGE' | 'REMOVE_PAGE' | 'SET_BPM' | 'SET_SWING' }>
  | { type: 'TOGGLE_CELL'; pageIndex: number; trackIndex: number; stepIndex: number }
  | { type: 'VOLUME'; trackIndex: number; value: number }
  | { type: 'SIGNATURE'; label: TimeSigLabel }
  | { type: 'RESET'; original: V4Payload };

export function createBlankGroove() {
  return canonicalV4(encodeStatePayload(createNewPatternState())!);
}

function check(payload: V4Payload) {
  const result = validateV4(payload);
  if (!result.ok) {
    const first = result.errors[0]!;
    throw new GrooveError('invalid', first.path.endsWith('.voice')
      ? 'Choose a sound for this track first.'
      : `Invalid v4 groove at ${first.path}. ${first.message}`);
  }
  // Every comma adds one part to a split. Count before expanding rows into arrays.
  const tooBig = 'This groove is too big to edit here';
  let notes = payload.sp * payload.t.length * payload.pg.length;
  if (notes > 4096) throw new GrooveError('invalid', tooBig);
  for (const page of payload.pg) {
    for (const row of page.s) {
      if (!row) continue;
      for (const char of row) {
        if (char === ',' && ++notes > 16384) throw new GrooveError('invalid', tooBig);
      }
    }
  }
}

function snapshot(state: SequencerState, value: V4Payload): Snapshot {
  const payload = canonicalV4(value);
  return { state, payload, bytes: JSON.stringify(payload) };
}

export function openGroove(value: V4Payload): Snapshot {
  check(value);
  const payload = structuredClone(value);
  return snapshot(hydratePayload(payload)!.state, payload);
}

function bars(sp: number, bb: number, nv: string, sv: string) {
  const duration = (key: string) => NOTE_VALUES.find(note => note.key === key)!.beatsPerStep;
  return sp * duration(sv) / (bb * duration(nv));
}

export function pageLength({ sp, bb, nv, sv }: V4Payload) {
  const count = bars(sp, bb, nv, sv);
  return count === 1 ? 'bar' : Number.isInteger(count) ? `${count} bars` : 'page';
}

function resize({ state, payload }: Snapshot, label: TimeSigLabel): SequencerState {
  const { num, noteValue } = TIME_SIGNATURES.find(sig => sig.label === label)!;
  const count = bars(payload.sp, payload.bb, payload.nv, payload.sv);
  const configs = getStepConfigs(label).filter(config => config.stepValue === payload.sv);
  const config = configs.find(c => bars(c.steps, num, noteValue, c.stepValue) === count)
    ?? configs.sort((a, b) => a.steps - b.steps)[0] ?? getDefaultStepConfig(label);
  for (const page of state.pages) {
    const lost = page.sectionHeadings.find(h => h.step >= config.steps && h.step < payload.sp);
    if (lost) throw new Error(`This would remove the heading “${lost.label}”.`);
  }
  const next = sequencerReducer({ ...state, beatsPerBar: num, noteValue }, {
    type: 'SET_STEPS_PER_PAGE', stepsPerPage: config.steps,
  });
  // The app stashes hidden hits. In the editor, only Undo can recover them.
  for (const page of next.pages) for (const track of page.tracks) track.steps.length = config.steps;
  return { ...next, stepValue: config.stepValue };
}

// The codec elides defaults. Start with the stored representation and copy only
// the edited fields from the reducer's encoding, including rows on other pages.
export function edit(before: Snapshot, action: Edit): Snapshot {
  if (action.type === 'RESET') return openGroove(action.original);
  const { state, payload } = before;
  if (action.type === 'ADD_TRACK' && payload.t.length >= 16) throw new Error('You can add up to 16 tracks.');
  if (action.type === 'ADD_PAGE' && payload.pg.length >= 32) throw new Error('You can add up to 32 pages.');
  if (action.type === 'REMOVE_TRACK' && payload.t.length === 1) throw new Error('Keep at least one track.');
  if (action.type === 'REMOVE_PAGE' && payload.pg.length === 1) throw new Error('Keep at least one page.');

  let next: SequencerState;
  switch (action.type) {
    case 'SIGNATURE': next = resize(before, action.label); break;
    case 'VOLUME':
      if (state.pages[0]!.tracks[action.trackIndex]!.volume === action.value) return before;
      next = sequencerReducer(state, { ...action, type: 'SET_TRACK_PROP', prop: 'volume' });
      break;
    case 'SET_BPM': next = sequencerReducer(state, { ...action, bpm: Math.round(action.bpm) }); break;
    case 'TOGGLE_CELL':
      next = sequencerReducer({ ...state, currentPageIndex: action.pageIndex }, action);
      break;
    default: next = sequencerReducer(state, action);
  }
  if (next === state) return before;
  if (action.type === 'ADD_PAGE') {
    const added = next.pages.at(-1)!;
    added.tracks.forEach((track, i) => { track.id = next.pages[0]!.tracks[i]!.id; });
  }
  const encoded = encodeStatePayload(next, payload.pm)!;
  const value: V4Payload = JSON.parse(before.bytes);
  switch (action.type) {
    case 'SET_BPM': value.b = next.bpm; break;
    case 'SET_SWING': value.sw = next.swing; break;
    case 'VOLUME': value.t[action.trackIndex]!.vo = action.value; break;
    case 'SET_TRACK_SOURCE': {
      const i = action.trackIndex;
      const { vm, vo, rv } = value.t[i]!;
      value.t[i] = { ...encoded.t[i]!, vm, vo, rv };
      break;
    }
    case 'TOGGLE_CELL':
      value.pg[action.pageIndex]!.s[action.trackIndex] = encoded.pg[action.pageIndex]!.s[action.trackIndex]!;
      break;
    case 'SET_STICKING': {
      const page = value.pg[action.pageIndex]!;
      page.k ??= value.t.map(() => 0);
      page.k[action.trackIndex] = encoded.pg[action.pageIndex]!.k?.[action.trackIndex] ?? 0;
      break;
    }
    case 'ADD_PAGE': value.pg.push(encoded.pg.at(-1)!); break;
    case 'REMOVE_PAGE': value.pg.splice(action.pageIndex, 1); break;
    case 'ADD_TRACK':
      value.t.push(encoded.t.at(-1)!);
      for (const page of value.pg) {
        page.s.push(0);
        page.k?.push(0);
      }
      break;
    case 'REMOVE_TRACK':
    case 'REORDER_TRACK': {
      const move = <T>(rows: T[]) => {
        if (action.type === 'REMOVE_TRACK') rows.splice(action.trackIndex, 1);
        else rows.splice(action.toIndex, 0, rows.splice(action.fromIndex, 1)[0]!);
      };
      move(value.t);
      for (const page of value.pg) {
        move(page.s);
        if (page.k) move(page.k);
      }
      break;
    }
    case 'SIGNATURE':
      value.bb = encoded.bb;
      value.nv = encoded.nv;
      value.sv = encoded.sv;
      value.sp = encoded.sp;
      value.pg.forEach((page, i) => {
        page.s = page.s.map((row, j) => row && (encoded.pg[i]!.s[j] || '0'.repeat(value.sp)));
        page.k = page.k?.map(row => row && row.slice(0, value.sp).padEnd(value.sp, '-'));
      });
      break;
  }
  check(value);
  return snapshot({ ...next, chainMode: next.pages.length > 1 }, value);
}
