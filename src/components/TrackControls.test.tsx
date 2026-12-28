import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createNewPatternState, type Track } from '../state/sequencerReducer.js';
import TrackControls, { TrackMobilePanel } from './TrackControls.js';

const start: Track = { ...createNewPatternState().pages[0]!.tracks[0]!, velMode: 1, mute: false, solo: false };

function Wide() {
  const [track, setTrack] = useState(start);
  return <TrackControls
    track={track} trackIndex={0} expanded={false} colWidth="" dragHandleProps={null}
    onToggleExpand={vi.fn()} onOpenSoundPicker={vi.fn()} onDrop={vi.fn()}
    onChangeProp={(_, prop, value) => setTrack(t => ({ ...t, [prop]: value }))}
    onChangeVelMode={(_, velMode) => setTrack(t => ({ ...t, velMode }))}
  />;
}

function Narrow() {
  const [track, setTrack] = useState(start);
  return <TrackMobilePanel
    track={track} trackIndex={0} dragHandleProps={null}
    onChangeProp={(_, prop, value) => setTrack(t => ({ ...t, [prop]: value }))}
    onChangeVelMode={(_, velMode) => setTrack(t => ({ ...t, velMode }))}
  />;
}

const lightOf = (button: Element) => ['latch-on', 'latch-soft'].filter(name => button.classList.contains(name));

it.each([['wide', Wide], ['narrow', Narrow]])('latches mute and solo on the %s controls', (_, Controls) => {
  const { container } = render(<Controls />);
  expect(container.querySelector('.hw-led')).toBeNull();
  for (const title of ['Mute', 'Solo']) {
    const button = screen.getByTitle(title);
    const look = () => [button.getAttribute('aria-pressed'), ...lightOf(button)];
    expect(look()).toEqual(['false']);
    fireEvent.click(button);
    expect(look()).toEqual(['true', 'latch-on']);
    fireEvent.click(button);
    expect(look()).toEqual(['false']);
  }
});

it.each([['wide', Wide], ['narrow', Narrow]])('names and lights each velocity setting on the %s controls', (_, Controls) => {
  render(<Controls />);
  const button = screen.getByRole('button', { name: /^Velocity/ });
  const seen = [1, 2, 3, 4].map(() => {
    const look = [button.getAttribute('aria-label'), ...lightOf(button)];
    fireEvent.click(button);
    return look;
  });
  expect(seen).toEqual([
    ['Velocity: 1 level'],
    ['Velocity: 3 levels', 'latch-on', 'latch-soft'],
    ['Velocity: 7 levels', 'latch-on'],
    ['Velocity: 1 level'],
  ]);
});

it('goes down under the pointer, comes up when it leaves, and only a click latches', () => {
  render(<Wide />);
  const mute = screen.getByTitle('Mute');
  const look = () => ['down' in mute.dataset, mute.getAttribute('aria-pressed')];
  fireEvent.pointerDown(mute, { button: 2 });
  expect(look()).toEqual([false, 'false']);
  fireEvent.pointerDown(mute);
  expect(look()).toEqual([true, 'false']);
  fireEvent.pointerLeave(mute);
  expect(look()).toEqual([false, 'false']);
  fireEvent.pointerDown(mute);
  fireEvent.pointerUp(mute);
  fireEvent.click(mute);
  expect(look()).toEqual([false, 'true']);
});
