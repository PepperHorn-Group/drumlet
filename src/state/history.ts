// SPDX-License-Identifier: MIT
import { sequencerReducer, type SequencerState, type SequencerAction } from './sequencerReducer.js';

const HISTORY_LIMIT = 50;

// Actions that should not push onto undo history (transient UI / cursor state)
const NON_HISTORY_ACTIONS = new Set<string>([
  'SET_ACTIVE_CELL',
  'SET_PENDING_SPLIT',
  'SET_CURRENT_PAGE',
]);

// Continuous controls (hold-to-repeat tempo, swing/humanize dials) fire many
// actions per gesture; consecutive ones collapse into a single undo step.
const COALESCED_ACTIONS = new Set<string>(['SET_BPM', 'SET_SWING', 'SET_HUMANIZE']);

export type HistoryAction = { type: 'UNDO' } | { type: 'REDO' };

export interface HistoryState<T = SequencerState> {
  past: T[];
  present: T;
  future: T[];
  group?: string | symbol;
}

export function travel<T>(hist: HistoryState<T>, action: HistoryAction): HistoryState<T> {
  if (action.type === 'UNDO') {
    if (hist.past.length === 0) return hist;
    const previous = hist.past[hist.past.length - 1]!;
    return {
      past: hist.past.slice(0, -1),
      present: previous,
      future: [hist.present, ...hist.future],
    };
  } else {
    if (hist.future.length === 0) return hist;
    const next = hist.future[0]!;
    return {
      past: [...hist.past, hist.present],
      present: next,
      future: hist.future.slice(1),
    };
  }
}

export function record<T>(hist: HistoryState<T>, next: T, group?: string | symbol): HistoryState<T> {
  if (group !== undefined && hist.group === group) return { ...hist, present: next, future: [] };
  const past = [...hist.past, hist.present];
  if (past.length > HISTORY_LIMIT) past.shift();
  return { past, present: next, future: [], group };
}

export function historyReducer(hist: HistoryState, action: SequencerAction | HistoryAction): HistoryState {
  if (action.type === 'UNDO' || action.type === 'REDO') return travel(hist, action);
  const next = sequencerReducer(hist.present, action);
  if (next === hist.present) return hist;
  if (NON_HISTORY_ACTIONS.has(action.type) || action.type === 'LOAD_STATE') {
    return { ...hist, present: next };
  }
  return record(hist, next, COALESCED_ACTIONS.has(action.type) ? action.type : undefined);
}
