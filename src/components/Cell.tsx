// SPDX-License-Identifier: MIT
import { memo, useRef, useState, useEffect, type KeyboardEvent, type ReactNode } from 'react';
import { getVelocityLabel, getVelocityOpacity } from '../audio/velocityConfig.js';
import type { VelMode } from '../state/sequencerReducer.js';
import { stickingFromKey, type Sticking } from '../state/typesSticking.js';
import { padPosition, padVars, VELOCITY_NAMES } from './padHelpers.js';

const HAND_NAMES: Record<string, string> = { R: 'right hand', L: 'left hand', B: 'both hands' };

interface CellProps {
  trackName: string;
  bar: number;
  beat: number;
  stepNumber: number;
  velocity: number;
  sticking?: string;
  onSetSticking?: (sticking: Sticking) => void;
  velMode: VelMode;
  color: string;
  isPlayhead: boolean;
  isBeatStart: boolean;
  isBarStart: boolean;
  onClick?: () => void;
  onRightClick?: () => void;
  splitData: number[] | null;
  isActive?: boolean;
  onExpandToggle?: () => void;
  /** The parts of a split pad, while it is open. */
  children?: ReactNode;
}

interface SpinState {
  from: string;
  to: string;
  direction: 'normal' | 'reverse';
}

function Cell({
  trackName,
  bar,
  beat,
  stepNumber,
  velocity,
  sticking,
  onSetSticking,
  velMode,
  color,
  isPlayhead,
  isBeatStart,
  isBarStart,
  onClick,
  onRightClick,
  splitData,
  isActive,
  onExpandToggle,
  children,
}: CellProps) {
  const position = padPosition(trackName, bar, beat, stepNumber);
  const handName = sticking === undefined ? undefined : HAND_NAMES[sticking];
  const handSuffix = handName ? `, ${handName}` : '';
  const activeSubSteps = splitData?.filter(subVel => subVel > 0).length;
  const splitName = splitData
    ? `${position}, split into ${splitData.length}, ${activeSubSteps ? `${activeSubSteps} active` : 'empty'}${handSuffix}`
    : undefined;
  const label = getVelocityLabel(velocity, velMode);
  const opacity = getVelocityOpacity(velocity, velMode);
  const prevVelRef = useRef(velocity);
  const [spin, setSpin] = useState<SpinState | null>(null);

  useEffect(() => {
    const prev = prevVelRef.current;
    prevVelRef.current = velocity;
    if (prev === velocity) return;

    setSpin({ from: getVelocityLabel(prev, velMode), to: label, direction: velocity === 0 ? 'reverse' : 'normal' });

    const timer = setTimeout(() => setSpin(null), 200);
    return () => clearTimeout(timer);
  }, [velocity, velMode, label]);

  function handleStickingKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (!onSetSticking || event.altKey || event.ctrlKey || event.metaKey) return;
    const symbol = stickingFromKey(event.key);
    if (!symbol) return;
    event.preventDefault();
    event.stopPropagation();
    onSetSticking(symbol);
  }

  const splitHand = splitData && handName && (
    <span aria-hidden="true" className="step-cell-sticking pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-sm font-semibold leading-none md:text-xs">
      <span className="split-sticking-letter rounded-sm bg-white/80 text-slate-900">{sticking}</span>
    </span>
  );

  // Split cell: color-coded segments. While it is open, its parts are below it.
  if (splitData) {
    return (
      <div className={`${children ? 'step-cell-expanded-wrap' : 'step-cell-split-wrap'} ${isBarStart ? 'pl-0.5' : ''} ${isBeatStart ? 'ml-1 md:ml-1.5' : 'ml-0.5'}`}>
        <button
          className={`step-cell ${children ? 'step-cell-split-master' : 'step-cell-split'} relative w-[var(--cell-w,2.25rem)] h-[var(--cell-w,2.25rem)] md:w-10 md:h-10 lg:w-11 lg:h-11 pad pad-off cursor-pointer
            flex items-stretch gap-px overflow-hidden select-none
            ${isActive && !children ? 'cell-active' : ''}
            ${isPlayhead ? 'playhead-active' : ''}
            ${isBarStart ? 'step-cell-bar-start' : ''}
          `}
          onClick={() => { if (!children) onClick?.(); onExpandToggle?.(); }}
          onKeyDown={onSetSticking && handleStickingKey}
          onContextMenu={children ? undefined : (e) => {
            e.preventDefault();
            onRightClick?.();
          }}
          aria-label={splitName}
          aria-expanded={onExpandToggle && !!children}
          aria-pressed={onExpandToggle ? undefined : !!activeSubSteps}
          title={children ? 'Click to collapse' : `Split ${splitData.length} — click to edit`}
        >
          {splitData.map((subVel, i) => {
            const subOpacity = getVelocityOpacity(subVel, velMode);
            return (
              <div
                key={i}
                className={`split-segment flex-1 ${subVel > 0 ? 'split-segment-on' : 'split-segment-off'}`}
                style={subVel > 0 ? padVars(color, subOpacity) : undefined}
              />
            );
          })}
          {splitHand}
        </button>
        {children}
      </div>
    );
  }

  const velocityLabel = spin ? (
    <span className="step-cell-spin absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
      <span
        className="step-cell-label cell-spin-out"
        style={{ animationDirection: spin.direction }}
      >
        {spin.from || '\u00A0'}
      </span>
      <span
        className="step-cell-label cell-spin-in"
        style={{ animationDirection: spin.direction }}
      >
        {spin.to || '\u00A0'}
      </span>
    </span>
  ) : velocity > 0 ? <span className="step-cell-label">{label}</span> : null;

  return (
    <button
      data-vel={velMode}
      className={`step-cell pad relative w-[var(--cell-w,2.25rem)] h-[var(--cell-w,2.25rem)] md:w-10 md:h-10 lg:w-11 lg:h-11 cursor-pointer
        flex items-center justify-center text-sm md:text-xs lg:text-sm font-mono font-semibold select-none overflow-hidden
        ${velocity === 0 ? 'pad-off' : 'pad-on'}
        ${isActive ? 'cell-active' : ''}
        ${isPlayhead ? 'playhead-active' : ''}
        ${isBarStart ? 'step-cell-bar-start' : ''}
        ${isBeatStart ? 'ml-1 md:ml-1.5' : 'ml-0.5'}
      `}
      style={velocity > 0 ? padVars(color, opacity) : undefined}
      onClick={onClick}
      onKeyDown={onSetSticking && handleStickingKey}
      aria-label={`${position}, ${VELOCITY_NAMES[label]}${handSuffix}`}
      aria-pressed={velocity > 0}
      onContextMenu={(e) => {
        e.preventDefault();
        onRightClick?.();
      }}
    >
      {handName ? (
        <span aria-hidden="true" className="step-cell-legends flex w-full flex-col items-center leading-none">
          <span className="step-cell-sticking">{sticking}</span>
          {velocityLabel && (
            <span className="step-cell-velocity relative flex h-[1em] w-full items-center justify-center">
              {velocityLabel}
            </span>
          )}
        </span>
      ) : velocityLabel}
    </button>
  );
}

export default memo(Cell);
