// SPDX-License-Identifier: MIT
export interface Row {
  /** Global step of the first pad. */
  start: number;
  steps: number;
  /** From one pad to the next. The same in every row. */
  pitch: number;
}

export const ROW_PADDING = 8;
export const BEAT_GAP = 2;
export const PAD_GAP = 2;
/** The app's largest pad. */
const MAX_PAD = 44;
const MIN_PITCH = 14;
const TWO_BAR_PITCH = 18;

export function labelWidth(width: number) {
  return width < 600 ? 44 : 112;
}

export function rowWidth({ steps, pitch }: Omit<Row, 'start'>, stepsPerBeat: number) {
  return steps * pitch + BEAT_GAP * (Math.ceil(steps / stepsPerBeat) - 1);
}

/** Rows of whole bars where they fit, with the largest pads that fit the width of the longest row. */
export function rowLayout({ width, pages, stepsPerPage, stepsPerBar, stepsPerBeat }: {
  width: number;
  pages: number;
  stepsPerPage: number;
  stepsPerBar: number;
  stepsPerBeat: number;
}): Row[] {
  const usable = width - labelWidth(width) - 2 * ROW_PADDING;
  const pitch = (steps: number) => (usable - BEAT_GAP * (Math.ceil(steps / stepsPerBeat) - 1)) / steps;
  const twoBars = pitch(2 * stepsPerBar) >= TWO_BAR_PITCH;
  const rows: Omit<Row, 'pitch'>[] = [];
  let canPair = false;

  for (let page = 0; page < pages; page++) {
    for (let bar = 0; bar < stepsPerPage; bar += stepsPerBar) {
      const end = page * stepsPerPage + Math.min(bar + stepsPerBar, stepsPerPage);
      let start = page * stepsPerPage + bar;
      const whole = end - start === stepsPerBar;
      if (whole && canPair) {
        const steps = 2 * stepsPerBar;
        rows[rows.length - 1] = { start: start - stepsPerBar, steps };
        canPair = false;
        continue;
      }
      while (start < end) {
        let steps = end - start;
        while (pitch(steps) < MIN_PITCH && steps > stepsPerBeat) {
          steps = (Math.ceil(steps / stepsPerBeat) - 1) * stepsPerBeat;
        }
        rows.push({ start, steps });
        start += steps;
      }
      canPair = whole && twoBars;
    }
  }
  const widest = Math.max(...rows.map(row => row.steps));
  const shared = Math.min(MAX_PAD + PAD_GAP, pitch(widest));
  return rows.map(row => ({ ...row, pitch: shared }));
}

/** Labels of up to four characters, different for every track. */
export function shortLabels(names: string[]): string[] {
  const used = new Set<string>();
  return names.map(name => {
    const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const word = words[0] ?? '?';
    const label = words.length > 1
      ? words.map(part => part[0]).join('').slice(0, 3).toUpperCase()
      : word.length > 4 ? word.slice(0, 3) : word;
    let unique = label;
    for (let n = 2; used.has(unique.toLowerCase()); n++) unique = label.slice(0, n < 10 ? 2 : 1) + n;
    used.add(unique.toLowerCase());
    return unique;
  });
}
