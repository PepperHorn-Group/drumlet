/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useReducer, useEffect, useMemo, type Dispatch, type ReactNode } from 'react';
import { historyReducer, type HistoryAction, type HistoryState } from './history.js';
import { createInitialState } from './sequencerReducer.js';
import type { SequencerState, SequencerAction } from './sequencerReducer.js';
import { normalizeSequencerState } from './normalizeSequencerState.js';

export type { HistoryAction } from './history.js';

interface SequencerContextValue {
  state: SequencerState;
  dispatch: Dispatch<SequencerAction | HistoryAction>;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}

const SequencerContext = createContext<SequencerContextValue | null>(null);

const STORAGE_KEY = 'drumlet-state-v2';

function loadSavedState(): SequencerState | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    return normalizeSequencerState(JSON.parse(saved));
  } catch { /* ignore */ }
  return null;
}

export function SequencerProvider({ children }: { children: ReactNode }) {
  const [hist, dispatch] = useReducer(
    historyReducer,
    null,
    (): HistoryState => ({
      past: [],
      present: loadSavedState() ?? createInitialState(),
      future: [],
    }),
  );

  const state = hist.present;

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch { /* quota exceeded, ignore */ }
    }, 1000);
    return () => clearTimeout(timer);
  }, [state]);

  const value = useMemo<SequencerContextValue>(() => ({
    state,
    dispatch,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
    undo: () => dispatch({ type: 'UNDO' }),
    redo: () => dispatch({ type: 'REDO' }),
  }), [state, hist.past.length, hist.future.length]);

  return (
    <SequencerContext.Provider value={value}>
      {children}
    </SequencerContext.Provider>
  );
}

export function useSequencer(): SequencerContextValue {
  const ctx = useContext(SequencerContext);
  if (!ctx) throw new Error('useSequencer must be within SequencerProvider');
  return ctx;
}
