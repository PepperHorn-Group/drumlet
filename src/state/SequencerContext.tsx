/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useReducer, useEffect, useMemo, type Dispatch, type ReactNode } from 'react';
import { historyReducer, type HistoryAction, type HistoryState } from './history.js';
import { createInitialState } from './sequencerReducer.js';
import type { SequencerState, SequencerAction } from './sequencerReducer.js';
import { normalizeSequencerState } from './normalizeSequencerState.js';
import { GrooveLockContext } from '../components/GrooveLock.js';

export type { HistoryAction } from './history.js';

type GrooveAction = SequencerAction | HistoryAction;
type ProviderAction = GrooveAction
  | { type: 'SET_LOCKED'; locked: boolean }
  /** What plays moves the page, which it can do while the groove is locked. */
  | { type: 'FOLLOW_PAGE'; pageIndex: number };

interface ProviderState {
  hist: HistoryState;
  /** A challenge plays the groove as it was when it started, so until it ends nothing may change it. */
  locked: boolean;
}

/** Mute and volume only change what's heard. */
function isAllowedWhileLocked(action: GrooveAction) {
  return action.type === 'SET_TRACK_PROP' && (action.prop === 'mute' || action.prop === 'volume');
}

function providerReducer(current: ProviderState, action: ProviderAction): ProviderState {
  if (action.type === 'SET_LOCKED') {
    return action.locked === current.locked ? current : { ...current, locked: action.locked };
  }
  let change: GrooveAction;
  if (action.type === 'FOLLOW_PAGE') {
    if (action.pageIndex === current.hist.present.currentPageIndex) return current;
    change = { type: 'SET_CURRENT_PAGE', pageIndex: action.pageIndex };
  } else {
    if (current.locked && !isAllowedWhileLocked(action)) return current;
    change = action;
  }
  const hist = historyReducer(current.hist, change);
  return hist === current.hist ? current : { ...current, hist };
}

interface SequencerContextValue {
  state: SequencerState;
  /** While the groove is locked, anything that would change it is ignored. */
  locked: boolean;
  dispatch: Dispatch<ProviderAction>;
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
  const [{ hist, locked }, dispatch] = useReducer(
    providerReducer,
    null,
    (): ProviderState => ({
      hist: {
        past: [],
        present: loadSavedState() ?? createInitialState(),
        future: [],
      },
      locked: false,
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
    locked,
    dispatch,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
    undo: () => dispatch({ type: 'UNDO' }),
    redo: () => dispatch({ type: 'REDO' }),
  }), [state, locked, hist.past.length, hist.future.length]);

  return (
    <SequencerContext.Provider value={value}>
      <GrooveLockContext.Provider value={locked}>{children}</GrooveLockContext.Provider>
    </SequencerContext.Provider>
  );
}

export function useSequencer(): SequencerContextValue {
  const ctx = useContext(SequencerContext);
  if (!ctx) throw new Error('useSequencer must be within SequencerProvider');
  return ctx;
}
