import { describe, expect, it } from 'vitest';
import { deserializeProject, serializeProject, type DottlProject } from './projectSerializer.js';
import { createNewPatternState, sequencerReducer, type SequencerState } from './sequencerReducer.js';
import { decodePayload } from './shareCodec.js';
import stickingFixture from './__fixtures__/sticking-v4.json';

function saveAndLoad(state: SequencerState) {
  const project: DottlProject = JSON.parse(JSON.stringify(serializeProject(state)));
  return deserializeProject(project);
}

describe('project sticking', () => {
  it('keeps distinct sticking for shared tracks across pages', () => {
    const state = decodePayload(stickingFixture.share)!.state;
    expect(saveAndLoad(state).pages?.map(page => page.tracks.map(({ steps, sticking }) => ({ steps, sticking }))))
      .toEqual(state.pages.map(page => page.tracks.map(({ steps, sticking }) => ({ steps, sticking }))));
  });

  it('restores sticking and steps on a new page whose tracks have fresh IDs', () => {
    const state = sequencerReducer(createNewPatternState(), { type: 'ADD_PAGE' });
    const edited = sequencerReducer(state, { type: 'SET_STICKING', pageIndex: 1, trackIndex: 1, stepIndex: 4, sticking: 'L' });
    const track = edited.pages[1]!.tracks[1]!;
    track.steps[4] = 3;

    expect(saveAndLoad(edited).pages?.[0]?.tracks[1]?.sticking).toBeUndefined();
    expect(saveAndLoad(edited).pages?.[1]?.tracks[1]).toMatchObject({
      id: track.id, steps: track.steps, sticking: '----L-----------',
    });
  });

  it('loads a legacy project without sticking', () => {
    const state = createNewPatternState();
    const project = serializeProject(state);
    const page = project.extensions.drumlet.pages[0]!;
    expect(page).toEqual({ id: state.pages[0]!.id, name: state.pages[0]!.name });
    expect(deserializeProject(project).pages?.[0]?.tracks[0]?.sticking).toBeUndefined();
  });
});
