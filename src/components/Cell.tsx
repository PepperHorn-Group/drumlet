// SPDX-License-Identifier: MIT
import { memo, useRef, useState, useEffect, type CSSProperties, type KeyboardEvent } from 'react';
import { getVelocityLabel, getVelocityOpacity } from '../audio/velocityConfig.js';
import type { VelMode } from '../state/sequencerReducer.js';
import { stickingFromKey, type Sticking } from '../state/typesSticking.js';

const BAR_LINE_STYLE: CSSProperties = {
  borderLeftWidth: 2,
  borderLeftStyle: 'dashed',
  borderLeftColor: 'color-mix(in srgb, var(--color-sky) 30%, transparent)',
};

const VELOCITY_NAMES: Record<string, string> = {
  '': 'empty', '●': 'on', S: 'soft', M: 'medium', H: 'hard',
  pp: 'very soft', p: 'soft', mp: 'moderately soft', mf: 'moderately loud', f: 'loud', ff: 'very loud',
};

const HAND_NAMES: Record<string, string> = { R: 'right hand', L: 'left hand', B: 'both hands' };

/** Inline vars that drive the `.pad-on` LED lighting (see styles/hardware.css). */
function padVars(color: string, level: number): CSSProperties {
  return {
    '--pad-color': color,
    '--pad-mix': `${Math.round(level * 100)}%`,
    '--pad-glow': level.toFixed(2),
  } as CSSProperties;
}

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
  isExpanded?: boolean;
  onExpandToggle?: () => void;
  onToggleSubStep?: (i: number) => void;
  onClearSubStep?: (i: number) => void;
}

interface SpinState {
  from: string;
  to: string;
  direction: 'up' | 'down';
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
  isExpanded,
  onExpandToggle,
  onToggleSubStep,
  onClearSubStep,
}: CellProps) {
  const position = `${trackName}, bar ${bar} beat ${beat}, step ${stepNumber}`;
  const handName = sticking === undefined ? undefined : HAND_NAMES[sticking];
  const handSuffix = handName ? `, ${handName}` : '';
  const activeSubSteps = splitData?.reduce((count, subVel) => count + (subVel > 0 ? 1 : 0), 0) ?? 0;
  const splitName = splitData
    ? `${position}, split into ${splitData.length}, ${activeSubSteps ? `${activeSubSteps} active` : 'empty'}${handSuffix}`
    : undefined;
  const label = getVelocityLabel(velocity, velMode);
  const labelClass = velMode === 7 ? 'step-cell-label'
    : velMode === 1 ? 'step-cell-label step-cell-cap -translate-y-px'
    : 'step-cell-label step-cell-cap';
  const opacity = getVelocityOpacity(velocity, velMode);
  const prevVelRef = useRef(velocity);
  const [spin, setSpin] = useState<SpinState | null>(null);

  useEffect(() => {
    const prev = prevVelRef.current;
    prevVelRef.current = velocity;
    if (prev === velocity) return;

    const direction: 'up' | 'down' = velocity === 0 ? 'down' : 'up';
    setSpin({ from: getVelocityLabel(prev, velMode), to: label, direction });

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

  // Split cell — collapsed view: show color-coded segments
  if (splitData && !isExpanded) {
    return (
      <div className={`step-cell-split-wrap ${isBeatStart ? 'ml-1 md:ml-1.5' : 'ml-0.5'}`} style={isBarStart ? BAR_LINE_STYLE : undefined}>
        <button
          className={`step-cell step-cell-split relative w-[var(--cell-w,2.25rem)] h-[var(--cell-w,2.25rem)] md:w-10 md:h-10 lg:w-11 lg:h-11 pad pad-off cursor-pointer
            flex items-stretch gap-px overflow-hidden select-none
            ${isActive ? 'cell-active' : ''}
            ${isPlayhead ? 'playhead-active' : ''}
          `}
          onClick={() => { onClick?.(); onExpandToggle?.(); }}
          onKeyDown={onSetSticking && handleStickingKey}
          onContextMenu={(e) => {
            e.preventDefault();
            onRightClick?.();
          }}
          aria-label={splitName}
          aria-expanded={onExpandToggle ? false : undefined}
          aria-pressed={onExpandToggle ? undefined : activeSubSteps > 0}
          title={`Split ${splitData.length} — click to edit`}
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
      </div>
    );
  }

  // Split cell — expanded view: full-size sub-cells
  if (splitData && isExpanded) {
    return (
      <div className={`step-cell-expanded-wrap ${isBeatStart ? 'ml-1 md:ml-1.5' : 'ml-0.5'}`} style={isBarStart ? BAR_LINE_STYLE : undefined}>
        <button
          className={`step-cell step-cell-split-master relative w-[var(--cell-w,2.25rem)] h-[var(--cell-w,2.25rem)] md:w-10 md:h-10 lg:w-11 lg:h-11 pad pad-off cursor-pointer
            flex items-stretch gap-px overflow-hidden select-none
            ${isPlayhead ? 'playhead-active' : ''}
          `}
          onClick={onExpandToggle}
          onKeyDown={onSetSticking && handleStickingKey}
          aria-label={splitName}
          aria-expanded={true}
          title="Click to collapse"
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
        <div className="split-subcells flex flex-col gap-0.5 mt-0.5">
          {splitData.map((subVel, i) => {
            const subLabel = getVelocityLabel(subVel, velMode);
            const subOpacity = getVelocityOpacity(subVel, velMode);
            return (
              <button
                key={i}
                className={`step-subcell w-[var(--cell-w,2.25rem)] h-7 md:w-10 md:h-8 lg:w-11 lg:h-9 pad cursor-pointer
                  flex items-center justify-center text-xs md:text-[10px] lg:text-xs font-mono font-semibold select-none
                  ${subVel === 0 ? 'pad-off' : 'pad-on'}`}
                style={subVel > 0 ? padVars(color, subOpacity) : undefined}
                onClick={() => onToggleSubStep?.(i)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onClearSubStep?.(i);
                }}
                aria-label={`${position}, sub-step ${i + 1} of ${splitData.length}, ${VELOCITY_NAMES[subLabel]}`}
                aria-pressed={subVel > 0}
                title={`Sub-step ${i + 1}`}
              >
                {subVel > 0 && (
                  <span className={`step-subcell-label ${labelClass}`}>
                    {subLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const velocityLabel = spin ? (
    <span className="step-cell-spin absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
      <span
        className={`${labelClass} absolute cell-spin-out`}
        style={{ animationDirection: spin.direction === 'up' ? 'normal' : 'reverse' }}
      >
        {spin.from || '\u00A0'}
      </span>
      <span
        className={`${labelClass} absolute cell-spin-in`}
        style={{ animationDirection: spin.direction === 'up' ? 'normal' : 'reverse' }}
      >
        {spin.to || '\u00A0'}
      </span>
    </span>
  ) : velocity > 0 ? <span className={labelClass}>{label}</span> : null;

  return (
    <button
      className={`step-cell pad relative w-[var(--cell-w,2.25rem)] h-[var(--cell-w,2.25rem)] md:w-10 md:h-10 lg:w-11 lg:h-11 cursor-pointer
        flex items-center justify-center text-sm md:text-xs lg:text-sm font-mono font-semibold select-none overflow-hidden
        ${velocity === 0 ? 'pad-off' : 'pad-on'}
        ${isActive ? 'cell-active' : ''}
        ${isPlayhead ? 'playhead-active' : ''}
        ${isBeatStart ? 'ml-1 md:ml-1.5' : 'ml-0.5'}
      `}
      style={{
        ...(velocity > 0 ? padVars(color, opacity) : {}),
        ...(isBarStart ? BAR_LINE_STYLE : {}),
      }}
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
          <span className={`step-cell-sticking ${velocity > 0 ? 'text-slate-900' : 'text-text'}`}>{sticking}</span>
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
