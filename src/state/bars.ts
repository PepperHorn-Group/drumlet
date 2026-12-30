// SPDX-License-Identifier: MIT
import { NOTE_VALUES, type Page, type SequencerState } from './sequencerReducer.js';

type Meter = Pick<SequencerState, 'stepsPerPage' | 'beatsPerBar' | 'noteValue' | 'stepValue'>;

/** How the grids divide the groove. A page with part of a bar counts as one bar. */
export function barMeter({ stepsPerPage, beatsPerBar, noteValue, stepValue }: Meter) {
  const beat = NOTE_VALUES.find(value => value.key === noteValue) ?? NOTE_VALUES[3];
  const step = NOTE_VALUES.find(value => value.key === stepValue) ?? beat;
  const stepsPerBeat = Math.max(1, Math.round(beat.beatsPerStep / step.beatsPerStep));
  const stepsPerBar = beatsPerBar * stepsPerBeat;
  return { stepsPerBeat, stepsPerBar, barsPerPage: Math.ceil(stepsPerPage / stepsPerBar) };
}

/** "3", or "5–6" when a page holds more bars. */
export function barNumbers(page: number, barsPerPage: number) {
  const last = (page + 1) * barsPerPage;
  return barsPerPage > 1 ? `${last - barsPerPage + 1}–${last}` : `${last}`;
}

export function barLabel(page: number, barsPerPage: number) {
  return `Bar${barsPerPage > 1 ? 's' : ''} ${barNumbers(page, barsPerPage)}`;
}

/** A page from `labelPages`. */
export interface LabelledPage extends Page {
  /** Its name is a bar label, because nobody named it. */
  unnamed?: boolean;
}

/**
 * The pages with the names that people see. Bars replace a name that Drumlet stored by default, so numbers
 * never skip or repeat. For drawing only: don't save or share these.
 */
export function labelPages(pages: Page[], barsPerPage: number): LabelledPage[] {
  return pages.map((page, index) => /^((Page|Bar) \d+|Page)?$/.test(page.name)
    ? { ...page, name: barLabel(index, barsPerPage), unnamed: true }
    : page);
}
