// SPDX-License-Identifier: MIT
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { claimPlayback } from '../player/claimPlayback.js';
import { createBlankGroove, edit, openGroove, type Edit } from './model.js';
import { useEditorPlayback } from './useEditorPlayback.js';

const sound = vi.hoisted(() => ({
  load: vi.fn(async () => {}),
  start: vi.fn(),
  volume: vi.fn(),
}));

vi.mock('smplr', () => {
  class Instrument {
    load = sound.load();
    stop = vi.fn();
    disconnect = vi.fn();
    output = { setVolume: sound.volume, addEffect: vi.fn() };
    getGroupNames = () => [];
    start = sound.start;
  }
  class Reverb {
    input = { disconnect: vi.fn() };
    connect() {}
    async ready() {}
  }
  return { DrumMachine: Instrument, Soundfont: Instrument, Sampler: Instrument, Reverb };
});

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  vi.clearAllMocks();
  vi.stubGlobal('AudioContext', class {
    get currentTime() { return Date.now() / 1000; }
    state = 'running';
    createGain() { return { connect() {}, disconnect() {}, gain: { value: 1 } }; }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async close() {}
  });
});
afterEach(() => { vi.useRealTimers(); });

function setup(row = '1111111111111111', b = 120) {
  const blank = createBlankGroove();
  let model = openGroove({ ...blank, b, pg: [{ s: [row, 0, 0] }] });
  const onError = vi.fn();
  const onPlay = vi.fn();
  const hook = renderHook(state => useEditorPlayback(state, { onError, onPlay }), { initialProps: model.state });
  return {
    ...hook, onError, onPlay,
    async change(action: Edit) {
      const before = model;
      model = edit(model, action);
      await act(async () => hook.rerender(model.state));
      return () => { model = before; hook.rerender(before.state); };
    },
  };
}

const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const notes = () => sound.start.mock.calls.map(([event]) => event.note);
const choose = (group: string, trackIndex = 0): Edit => ({
  type: 'SET_TRACK_SOURCE', trackIndex, sourceType: 'drumMachine', instrument: 'TR-808', group, name: group,
});

it('keeps the submitted split intact and edits the next unscheduled step', async () => {
  const h = setup('(1,2,3)100000000000000', 20);
  await act(h.result.current.play);
  await tick(200);
  expect(sound.start.mock.calls.map(([n]) => n.time)).toEqual([0.1, 0.35, 0.6]);
  for (const stepIndex of [0, 1]) await h.change({ type: 'TOGGLE_CELL', pageIndex: 0, trackIndex: 0, stepIndex });
  await tick(700);
  expect(sound.start).toHaveBeenCalledTimes(4);
  expect(sound.start.mock.lastCall![0]).toMatchObject({ velocity: 80, time: 0.85 });
});

it('never plays the old voice while loading, even when the last choice resolves first', async () => {
  const h = setup();
  await act(h.result.current.play);
  await tick(100);
  let finish!: () => void;
  sound.load.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  await h.change(choose('snare'));
  await tick(250);
  expect(notes()).toEqual(['hihat-close']);
  await h.change(choose('kick'));
  await tick(150);
  await act(async () => finish());
  await tick(150);
  expect(notes().slice(1)).toEqual(['kick', 'kick', 'kick']);
  expect(h.onError).not.toHaveBeenCalled();
});

it('plays a first hit, keeps the other track going on a late failure and follows volume undo', async () => {
  const h = setup();
  await act(h.result.current.play);
  const undo = await h.change({ type: 'VOLUME', trackIndex: 0, value: 10 });
  expect(sound.volume).toHaveBeenLastCalledWith(13);
  undo();
  expect(sound.volume).toHaveBeenLastCalledWith(102);
  await h.change({ type: 'TOGGLE_CELL', pageIndex: 0, trackIndex: 1, stepIndex: 2 });
  let fail!: (error: Error) => void;
  sound.load.mockImplementationOnce(() => new Promise<void>((_, reject) => { fail = reject; }));
  await h.change(choose('kick'));
  await tick(100);
  const error = new Error('bad sample');
  await act(async () => fail(error));
  await tick(300);
  expect(h.onError).toHaveBeenCalledWith(error);
  expect(h.result.current.isPlaying).toBe(true);
  expect(notes()).toEqual(['snare']);
});

it('wraps into a shortened bar without a missing beat and plays an added page without reloading', async () => {
  const h = setup();
  await act(h.result.current.play);
  await tick(1100);
  expect(notes()).toHaveLength(9);
  await h.change({ type: 'SIGNATURE', label: '2/4' });
  expect(h.result.current.step).toBeLessThan(8);
  await tick(125);
  expect(notes()).toHaveLength(10);
  await h.change({ type: 'ADD_PAGE' });
  await h.change({ type: 'TOGGLE_CELL', pageIndex: 1, trackIndex: 0, stepIndex: 0 });
  await tick(1000);
  expect(sound.start.mock.lastCall![0].time).toBeCloseTo(2.225);
  expect(sound.load).toHaveBeenCalledTimes(1);
});

it('cannot restart after another player claims playback during preparation', async () => {
  const h = setup();
  let finish!: () => void;
  sound.load.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  let start!: Promise<void>;
  await act(async () => { start = h.result.current.play(); });
  await tick(5);
  expect(sound.load).toHaveBeenCalled();
  act(() => { claimPlayback('other', () => {})(); });
  await act(async () => { finish(); await start; });
  await tick(250);
  expect(h.onPlay).not.toHaveBeenCalled();
  expect(notes()).toEqual([]);
});

it('prepares added tracks and silent sound changes once before their first hit', async () => {
  const h = setup();
  await act(h.result.current.play);
  await h.change({ type: 'ADD_TRACK' });
  await h.change(choose('clap', 1));
  expect(sound.load).toHaveBeenCalledTimes(3);
  for (const trackIndex of [1, 3]) {
    await h.change({ type: 'TOGGLE_CELL', pageIndex: 0, trackIndex, stepIndex: 0 });
  }
  await tick(100);
  expect(notes()).toEqual(['hihat-close', 'clap', 'kick']);
  expect(sound.load).toHaveBeenCalledTimes(3);
});
