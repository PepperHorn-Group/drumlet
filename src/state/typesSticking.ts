// SPDX-License-Identifier: MIT
export type Sticking = 'R' | 'L' | 'B' | '-';

export function isStickingSymbol(value: string): value is Sticking {
  return value === 'R' || value === 'L' || value === 'B' || value === '-';
}

export function stickingFromKey(key: string): Sticking | undefined {
  const symbol = key === 'Backspace' ? '-' : key.toUpperCase();
  return isStickingSymbol(symbol) ? symbol : undefined;
}

export function isStickingPattern(value: unknown, steps: number): value is string {
  return typeof value === 'string' && value.length === steps && !/[^RLB-]/.test(value);
}

export function resizeSticking(pattern: string | undefined, steps: number): string | undefined {
  const visible = pattern?.slice(0, steps);
  return visible && /[RLB]/.test(visible) ? visible.padEnd(steps, '-') : undefined;
}
