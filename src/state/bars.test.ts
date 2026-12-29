import { describe, expect, it } from 'vitest';
import { barLabel, barMeter, labelPages } from './bars.js';
import { createNewPatternState, sequencerReducer, type NoteValueKey, type SequencerState } from './sequencerReducer.js';

function groove(names: string[]): SequencerState['pages'] {
  const [page] = createNewPatternState().pages;
  return names.map((name, index) => ({ ...page!, id: `${index}`, name }));
}

const labels = (pages: SequencerState['pages'], barsPerPage = 1) => labelPages(pages, barsPerPage).map(({ name }) => name);

describe('bar labels', () => {
  it.each<[string, number, number, NoteValueKey, NoteValueKey, string]>([
    ['4/4, 8 eighths', 8, 4, '1/4', '1/8', 'Bar 3'],
    ['4/4, half a bar of sixteenths', 8, 4, '1/4', '1/16', 'Bar 3'],
    ['4/4, 16 steps', 16, 4, '1/4', '1/16', 'Bar 3'],
    ['4/4, 32 steps', 32, 4, '1/4', '1/16', 'Bars 5–6'],
    ['4/4, a bar and a step', 17, 4, '1/4', '1/16', 'Bars 5–6'],
    ['4/4, 64 steps', 64, 4, '1/4', '1/16', 'Bars 9–12'],
    ['3/4, 12 steps', 12, 3, '1/4', '1/16', 'Bar 3'],
    ['3/4, 24 steps', 24, 3, '1/4', '1/16', 'Bars 5–6'],
    ['12/8, 12 steps', 12, 12, '1/8', '1/8', 'Bar 3'],
    ['12/8, 24 steps', 24, 12, '1/8', '1/8', 'Bars 5–6'],
  ])('names the third page in %s', (_name, stepsPerPage, beatsPerBar, noteValue, stepValue, label) => {
    expect(barLabel(2, barMeter({ stepsPerPage, beatsPerBar, noteValue, stepValue }).barsPerPage)).toBe(label);
  });

  it('replaces the stored defaults and keeps every name that someone chose', () => {
    expect(labels(groove(['', 'Page', 'Page 9', 'Bar 1', 'Verse', 'Page 2 fill', 'Bars', 'page 1', 'Bar one'])))
      .toEqual(['Bar 1', 'Bar 2', 'Bar 3', 'Bar 4', 'Verse', 'Page 2 fill', 'Bars', 'page 1', 'Bar one']);
    expect(labels(groove(['Page 1', 'Chorus', 'Page 3']), 2)).toEqual(['Bars 1–2', 'Chorus', 'Bars 5–6']);
    expect(labelPages(groove(['Page 1', 'Bars 3–4', 'Bar 3']), 2).map(({ unnamed }) => !!unnamed)).toEqual([true, false, true]);
  });

  it('counts on after a page in the middle goes and another is added, and leaves the stored names alone', () => {
    let state = createNewPatternState();
    for (let i = 0; i < 3; i++) state = sequencerReducer(state, { type: 'ADD_PAGE' });
    state = sequencerReducer(state, { type: 'REMOVE_PAGE', pageIndex: 1 });
    state = sequencerReducer(state, { type: 'ADD_PAGE' });
    const stored = ['Page 1', 'Page 3', 'Page 4', 'Page 4'];
    expect(state.pages.map(({ name }) => name)).toEqual(stored);
    expect(labels(state.pages)).toEqual(['Bar 1', 'Bar 2', 'Bar 3', 'Bar 4']);
    expect(state.pages.map(({ name }) => name)).toEqual(stored);
  });
});
