// SPDX-License-Identifier: MIT
import { createElement, createRef } from 'react';
import { DrumletEditor, type DrumletEditorHandle } from './DrumletEditor.js';
import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { claimPlayback } from '../player/claimPlayback.js';
import { createBlankGroove, edit, openGroove, type Edit } from './model.js';
import { useEditorPlayback } from './useEditorPlayback.js';

const sound = vi.hoisted(() => ({
  load: vi.fn(async () => {}),
  start: vi.fn(),
  stop: vi.fn(),
  disconnect: vi.fn(),
  volume: vi.fn(),
}));

vi.mock('smplr', () => {
  class Instrument {
    load = sound.load();
    id = sound.load.mock.calls.length;
    stop(options: unknown) { sound.stop(this.id, options); }
    disconnect() { sound.disconnect(this.id); }
    output = { setVolume: sound.volume, addEffect: vi.fn() };
    getGroupNames = () => [];
    start(event: unknown) { sound.start(event, this.id); }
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
  const load = pendingLoad();
  await h.change(choose('snare'));
  expect(sound.stop).toHaveBeenCalledWith(1, { time: 0 });
  expect(sound.disconnect).toHaveBeenCalledWith(1);
  await tick(250);
  expect(notes()).toEqual(['hihat-close']);
  await h.change(choose('kick'));
  await tick(150);
  await act(async () => load.resolve());
  await tick(150);
  expect(notes().slice(1)).toEqual(['kick', 'kick', 'kick']);
  expect(sound.start.mock.calls.map(([, id]) => id)).toEqual([1, 3, 3, 3]);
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
  const load = pendingLoad();
  await h.change(choose('kick'));
  await tick(100);
  const error = new Error('bad sample');
  await act(async () => load.reject(error));
  await tick(300);
  expect(h.onError).toHaveBeenCalledWith(error);
  expect(h.result.current.isPlaying).toBe(true);
  expect(notes()).toEqual(['snare']);
});

it('wraps into a shortened bar without a missing beat and plays an added page without reloading', async () => {
  const h = setup();
  await act(h.result.current.play);
  await tick(1120);
  expect(h.result.current.step).toBe(8);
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
  const load = pendingLoad();
  let start!: Promise<void>;
  await act(async () => { start = h.result.current.play(); });
  await tick(5);
  expect(sound.load).toHaveBeenCalled();
  act(() => { claimPlayback('other', () => {})(); });
  await act(async () => { load.resolve(); await start; });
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

function pendingLoad() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  sound.load.mockReturnValueOnce(new Promise<void>((yes, no) => { resolve = yes; reject = no; }));
  return { resolve, reject };
}

it.each(['retry', 'replace'])('names the failed track until a successful %s and supports ref.stop()', async action => {
  const ref = createRef<DrumletEditorHandle>();
  const onError = vi.fn();
  const onStop = vi.fn();
  const groove = createBlankGroove();
  groove.pg[0]!.s[0] = '1000000000000000';
  const { getByText, queryByRole, getByLabelText } = render(createElement(DrumletEditor, { groove, ref, onError, onStop }));
  sound.load.mockRejectedValueOnce(new Error('offline'));
  await act(async () => { fireEvent.click(getByText('Play')); });
  expect(onError).toHaveBeenCalledTimes(1);
  expect(sound.load).toHaveBeenCalledTimes(1);
  expect(queryByRole('alert')?.textContent).toContain(groove.t[0]!.n);
  act(() => ref.current!.stop());
  expect(onStop).toHaveBeenCalledTimes(1);
  if (action === 'replace') {
    const select = getByLabelText('Sound') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: [...select.options].find(o => !o.selected)!.value } });
    expect(queryByRole('alert')).toBeNull();
  }
  await act(async () => { fireEvent.click(getByText('Play')); });
  await tick(100);
  expect(sound.load).toHaveBeenCalledTimes(2);
  expect(notes()).toHaveLength(1);
  expect(queryByRole('alert')).toBeNull();
});

it.each(['stop', 'replace', 'stop and replace', 'unmount'])('reports a late failure only for the selected track after %s', async action => {
  const h = setup();
  await act(h.result.current.play);
  const load = pendingLoad();
  await h.change(choose('snare'));
  if (action.includes('stop')) act(h.result.current.stop);
  if (action.includes('replace')) await h.change(choose('clap'));
  if (action === 'unmount') h.unmount();
  await act(async () => load.reject(new Error('offline')));
  expect(h.onError).toHaveBeenCalledTimes(action === 'stop' ? 1 : 0);
  if (action === 'stop') {
    await act(h.result.current.play);
    await tick(100);
    expect(sound.load).toHaveBeenCalledTimes(3);
    expect(notes().at(-1)).toBe('snare');
  }
});

it('keeps the latest load pending when an older one finishes and applies volume edits on arrival', async () => {
  const h = setup();
  await act(h.result.current.play);
  const old = pendingLoad();
  await h.change(choose('snare'));
  const latest = pendingLoad();
  await h.change(choose('kick'));
  await act(async () => old.resolve());
  await h.change({ type: 'VOLUME', trackIndex: 0, value: 10 });
  await act(async () => latest.resolve());
  await tick(100);
  expect(sound.start).toHaveBeenLastCalledWith(expect.objectContaining({ note: 'kick' }), 3);
  expect(sound.volume).toHaveBeenLastCalledWith(13);
});

it('reloads instruments and clears old failures when moving to another audio host', async () => {
  const host = () => {
    const context = new AudioContext();
    return { getAudio: () => ({ context, master: context.createGain() }), resume: async () => true,
      claim: vi.fn(), release: vi.fn() };
  };
  const groove = createBlankGroove();
  groove.pg[0]!.s[0] = '1000000000000000';
  const initial = openGroove(groove);
  const h = renderHook(({ state, audioHost }) => useEditorPlayback(state, { audioHost }), {
    initialProps: { state: initial.state, audioHost: host() },
  });
  await act(h.result.current.play);
  act(h.result.current.stop);
  h.rerender({ state: initial.state, audioHost: host() });
  await act(h.result.current.play);
  await tick(100);
  expect(sound.start).toHaveBeenLastCalledWith(expect.objectContaining({ note: 'hihat-close' }), 2);
  act(h.result.current.stop);

  h.rerender({ state: initial.state, audioHost: host() });
  sound.load.mockRejectedValueOnce(new Error('offline'));
  await act(h.result.current.play);
  expect(h.result.current.failedTracks.map(track => track.name)).toEqual(['Hihat']);
  act(h.result.current.stop);
  const audioHost = host();
  h.rerender({ state: initial.state, audioHost });
  h.rerender({ state: edit(initial, choose('kick')).state, audioHost });
  expect(h.result.current.failedTracks).toHaveLength(0);
});
