// SPDX-License-Identifier: MIT
/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';

/** Whether a challenge is using the groove, so that nobody may change it. */
export const GrooveLockContext = createContext(false);

export const useGrooveLocked = () => useContext(GrooveLockContext);

/**
 * Controls that change the groove. While it's locked they can't be pressed or focused, and they're dimmed unless
 * they also show something the person needs. The wrapper has no box, so nothing moves.
 */
export default function GrooveLock({ dim = true, children }: { dim?: boolean; children: ReactNode }) {
  const locked = useGrooveLocked();
  // A knob sets its own opacity, so this has to win.
  return (
    <div className={`groove-lock contents ${locked && dim ? '*:opacity-50!' : ''}`} inert={locked}>
      {children}
    </div>
  );
}
