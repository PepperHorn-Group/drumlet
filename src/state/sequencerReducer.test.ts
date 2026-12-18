import { describe, expect, it } from 'vitest';
import { createNewPatternState, sequencerReducer, type SequencerAction } from './sequencerReducer.js';

describe('page sticking', () => {
  it('edits the addressed page without changing velocities or the selected page', () => {
    const initial = sequencerReducer(createNewPatternState(), { type: 'ADD_PAGE' });
    const edit: SequencerAction = { type: 'SET_STICKING', pageIndex: 1, trackIndex: 1, stepIndex: 4, sticking: 'B' };
    const edited = sequencerReducer(initial, edit);

    expect(edited.currentPageIndex).toBe(initial.currentPageIndex);
    expect(edited.pages[0]).toBe(initial.pages[0]);
    const track = edited.pages[1]!.tracks[1]!;
    expect(track.sticking).toBe('----B-----------');
    expect(track.steps).toBe(initial.pages[1]!.tracks[1]!.steps);
    expect(sequencerReducer(edited, edit)).toBe(edited);
    expect(sequencerReducer(edited, { ...edit, sticking: '-' }).pages[1]!.tracks[1]!.sticking).toBeUndefined();
  });

  it('starts added pages blank and clears sticking with the active page', () => {
    const initial = createNewPatternState();
    initial.pages[0]!.tracks[0]!.sticking = 'R---------------';
    const expanded = sequencerReducer(initial, { type: 'ADD_PAGE' });
    expect(expanded.pages[1]!.tracks[0]!.sticking).toBeUndefined();
    expect(expanded.pages[0]!.tracks[0]!.sticking).toBe('R---------------');
    expect(sequencerReducer(expanded, { type: 'CLEAR_PAGE' }).pages[0]!.tracks[0]!.sticking).toBeUndefined();
  });

  it('truncates and pads sticking when the step count or time signature changes', () => {
    const initial = createNewPatternState();
    initial.pages[0]!.tracks[0]!.sticking = 'R--B--------L---';
    const shorter = sequencerReducer(initial, { type: 'SET_STEPS_PER_PAGE', stepsPerPage: 8 });
    expect(shorter.pages[0]!.tracks[0]!.sticking).toBe('R--B----');
    const longer = sequencerReducer(shorter, { type: 'SET_TIME_SIG', beatsPerBar: 3, noteValue: '1/4' });
    expect(longer.stepsPerPage).toBe(12);
    expect(longer.pages[0]!.tracks[0]!.sticking).toBe('R--B--------');
  });
});
