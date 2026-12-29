// SPDX-License-Identifier: MIT
import type { CSSProperties } from 'react';

export const VELOCITY_NAMES: Record<string, string> = {
  '': 'empty', '●': 'on', S: 'soft', M: 'medium', H: 'hard',
  pp: 'very soft', p: 'soft', mp: 'moderately soft', mf: 'moderately loud', f: 'loud', ff: 'very loud',
};

/** Inline vars that drive the `.pad-on` lighting (see styles/hardware.css). */
export function padVars(color: string, level: number): CSSProperties {
  return {
    '--pad-color': color,
    '--pad-mix': `${Math.round(level * 100)}%`,
    '--pad-glow': level.toFixed(2),
  } as CSSProperties;
}

/** Where a pad is, for screen readers. */
export function padPosition(trackName: string, bar: number, beat: number, stepNumber: number) {
  return `${trackName}, bar ${bar} beat ${beat}, step ${stepNumber}`;
}
