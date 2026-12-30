// SPDX-License-Identifier: MIT
/** "bar" or "2 bars", for what a control does to a page. Not in bars.ts, because the player doesn't need it. */
export function barCount(barsPerPage: number) {
  return barsPerPage > 1 ? `${barsPerPage} bars` : 'bar';
}
