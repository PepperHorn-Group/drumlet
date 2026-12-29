// SPDX-License-Identifier: MIT
import { getVelocityLabel, getVelocityOpacity } from '../audio/velocityConfig.js';
import type { VelMode } from '../state/sequencerReducer.js';
import { padVars, VELOCITY_NAMES } from './padHelpers.js';

interface SubCellsProps {
  position: string;
  splitData: number[];
  velMode: VelMode;
  color: string;
  onToggle: (i: number) => void;
  onClear: (i: number) => void;
}

/** The parts of an open split pad. Only the app's Paged grid opens one, so the player doesn't carry this. */
export default function SubCells({ position, splitData, velMode, color, onToggle, onClear }: SubCellsProps) {
  return (
    <div className="split-subcells flex flex-col gap-0.5 mt-0.5">
      {splitData.map((subVel, i) => {
        const subLabel = getVelocityLabel(subVel, velMode);
        const subOpacity = getVelocityOpacity(subVel, velMode);
        return (
          <button
            key={i}
            data-vel={velMode}
            className={`step-subcell w-[var(--cell-w,2.25rem)] h-7 md:w-10 md:h-8 lg:w-11 lg:h-9 pad cursor-pointer
              flex items-center justify-center text-xs md:text-[10px] lg:text-xs font-mono font-semibold select-none
              ${subVel === 0 ? 'pad-off' : 'pad-on'}`}
            style={subVel > 0 ? padVars(color, subOpacity) : undefined}
            onClick={() => onToggle(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              onClear(i);
            }}
            aria-label={`${position}, sub-step ${i + 1} of ${splitData.length}, ${VELOCITY_NAMES[subLabel]}`}
            aria-pressed={subVel > 0}
            title={`Sub-step ${i + 1}`}
          >
            {subVel > 0 && (
              <span className="step-subcell-label step-cell-label">
                {subLabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
