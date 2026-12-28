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

// A loop, because a long groove has more rows than Math.max takes arguments.
const mostSteps = (rows: Pick<Row, 'steps'>[]) => rows.reduce((most, { steps }) => Math.max(most, steps), 1);

export function gridWidth(rows: Row[], stepsPerBeat: number) {
  const steps = mostSteps(rows);
  return steps * rows[0]!.pitch + BEAT_GAP * (Math.ceil(steps / stepsPerBeat) - 1);
}

/**
 * Rows of whole bars where they fit. A longer bar shares its beats evenly between rows. The pads are the largest that
 * fit the width of the longest row.
 */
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
  let beatsPerRow = 1;
  while (pitch((beatsPerRow + 1) * stepsPerBeat) >= MIN_PITCH) beatsPerRow++;
  const fits = (steps: number) => steps <= stepsPerBeat || pitch(steps) >= MIN_PITCH;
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
      let parts = 1;
      while (!fits(end - start - (parts - 1) * beatsPerRow * stepsPerBeat)) parts++;
      for (; parts > 0; parts--) {
        const beats = Math.min(beatsPerRow, Math.ceil(Math.ceil((end - start) / stepsPerBeat) / parts));
        const steps = parts === 1 ? end - start : beats * stepsPerBeat;
        rows.push({ start, steps });
        start += steps;
      }
      canPair = whole && twoBars;
    }
  }
  const shared = Math.min(MAX_PAD + PAD_GAP, pitch(mostSteps(rows)));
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
