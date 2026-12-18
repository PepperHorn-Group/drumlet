// SPDX-License-Identifier: MIT
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  acquireAudioContext, releaseAudioContext, setAudioActive, waitForAudioContext, type AudioHost, type PlaybackOwner,
} from './sharedAudioContext.js';
import { useAudioEngine } from './useAudioEngine.js';
import { usePlayerPlayback } from '../player/usePlayerPlayback.js';
import { resolveGroove } from '../player/resolveGroove.js';
import { decodeShare } from '../codec/share.js';
import stickingFixture from '../state/__fixtures__/sticking-v4.json';
import { createNewPatternState } from '../state/sequencerReducer.js';

function gain() {
  return { connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1 } };
}

class Context {
  static instances: Context[] = [];
  state = 'suspended';
  destination = {};
  currentTime = 1;
  resume = vi.fn(async () => { this.state = 'running'; });
  suspend = vi.fn(async () => { this.state = 'suspended'; });
  close = vi.fn(async () => { this.state = 'closed'; });
  createGain = vi.fn(gain);

  constructor() { Context.instances.push(this); }
}

const mockInstrument = vi.hoisted(() => ({
  load: vi.fn(() => Promise.resolve()),
  start: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock('smplr', () => {
  class Instrument {
    constructor(readonly ctx: Context, readonly options: { destination: ReturnType<typeof gain> }) {}
    load = mockInstrument.load();
    disconnect = vi.fn(() => mockInstrument.disconnect());
    stop = vi.fn();
    getGroupNames = () => ['kick', 'snare', 'hihat-close'];
    start = vi.fn((...args: unknown[]) => mockInstrument.start(...args));
    output = { addEffect: vi.fn(), setVolume: vi.fn(), sendEffect: vi.fn() };
  }

  class Reverb {
    input = gain();
    connect = vi.fn();
    ready = async () => this;
  }

  return { Sampler: Instrument, DrumMachine: Instrument, Soundfont: Instrument, Reverb };
});

function mockWebAudio() {
  Context.instances = [];
  vi.stubGlobal('AudioContext', Context);
}

const track = {
  ...createNewPatternState().pages[0]!.tracks[0]!,
  sourceType: 'custom' as const,
  _audioBuffer: {} as AudioBuffer,
};

describe('shared audio context', () => {
  it('submits resume synchronously even when the previous suspend is pending', async () => {
    mockWebAudio();
    acquireAudioContext();
    const ctx = Context.instances[0]!;
    try {
      setAudioActive('a', true);
      await waitForAudioContext();
      let suspended!: () => void;
      const suspendPending = new Promise<void>(resolve => {
        suspended = () => { ctx.state = 'suspended'; resolve(); };
      });
      ctx.suspend.mockReturnValueOnce(suspendPending);
      ctx.resume.mockImplementationOnce(async () => {
        await suspendPending;
        ctx.state = 'running';
      });
      setAudioActive('a', false);
      expect(ctx.state).toBe('running');
      setAudioActive('b', true);
      expect(ctx.resume).toHaveBeenCalledTimes(2);
      suspended();
      await waitForAudioContext();
      expect(ctx.state).toBe('running');
    } finally {
      releaseAudioContext();
    }
  });

  it('lazily shares one context across eight engines and closes on the final release', async () => {
    mockWebAudio();
    const engines = Array.from({ length: 8 }, () => renderHook(useAudioEngine));
    expect(Context.instances).toHaveLength(0);

    const contexts = [];
    for (const { result } of engines) {
      contexts.push(await result.current.ensureRunning());
      result.current.stopAudio();
      await waitForAudioContext();
    }

    expect(Context.instances).toHaveLength(1);
    const ctx = Context.instances[0]!;
    expect(contexts).toEqual(Array(8).fill(ctx));
    expect(ctx.createGain).toHaveBeenCalledTimes(8);
    expect(ctx.state).toBe('suspended');
    engines.slice(0, -1).forEach(engine => engine.unmount());
    expect(ctx.close).not.toHaveBeenCalled();
    engines.at(-1)!.unmount();
    expect(ctx.close).toHaveBeenCalledTimes(1);
    expect(ctx.state).toBe('closed');

    const next = renderHook(useAudioEngine);
    expect(await next.result.current.ensureRunning()).not.toBe(ctx);
    expect(Context.instances).toHaveLength(2);
  });

  it('keeps app audio running while a player stops and unmounts, with separate dry and wet paths', async () => {
    mockWebAudio();
    const app = renderHook(useAudioEngine);
    const player = renderHook(useAudioEngine);
    const appCtx = await app.result.current.ensureRunning();
    expect(await player.result.current.ensureRunning()).toBe(appCtx);
    const ctx = Context.instances[0]!;
    const [appMaster, playerMaster] = ctx.createGain.mock.results.map(result => result.value);
    const appVoice = await app.result.current.loadTrackInstrument(track);
    const playerVoice = await player.result.current.loadTrackInstrument(track);
    expect(appVoice).not.toBe(playerVoice);
    expect(appVoice.options.destination).toBe(appMaster);
    expect(playerVoice.options.destination).toBe(playerMaster);
    const appReverb = appVoice.output.addEffect.mock.calls[0][1];
    const playerReverb = playerVoice.output.addEffect.mock.calls[0][1];
    expect(appReverb).not.toBe(playerReverb);
    expect(appReverb.connect).toHaveBeenCalledWith(appMaster);
    expect(playerReverb.connect).toHaveBeenCalledWith(playerMaster);

    app.result.current.triggerNote(track, 2, 1.1);
    player.result.current.stopAudio();
    expect(playerMaster!.gain.value).toBe(0);
    expect(playerVoice.stop).toHaveBeenCalledExactlyOnceWith({ time: 0 });
    expect(appMaster!.gain.value).toBe(1);
    expect(ctx.suspend).not.toHaveBeenCalled();
    player.unmount();
    expect(playerMaster!.disconnect).toHaveBeenCalledOnce();
    expect(playerVoice.disconnect).toHaveBeenCalledOnce();
    expect(playerReverb.input.disconnect).toHaveBeenCalledOnce();
    expect(appVoice.stop).not.toHaveBeenCalled();
    expect(appVoice.disconnect).not.toHaveBeenCalled();
    expect(appMaster!.disconnect).not.toHaveBeenCalled();
    expect(ctx.state).toBe('running');
    expect(ctx.close).not.toHaveBeenCalled();
    await app.result.current.previewSound(track);
    expect(appVoice.start).toHaveBeenCalledTimes(2);
    app.unmount();
    expect(ctx.state).toBe('closed');
  });

  it('suspends when the active engine unmounts but an idle engine still holds the context', async () => {
    mockWebAudio();
    const idle = renderHook(useAudioEngine);
    const active = renderHook(useAudioEngine);
    const ctx = idle.result.current.getContext();
    await active.result.current.ensureRunning();
    active.unmount();
    await waitForAudioContext();
    expect(ctx.state).toBe('suspended');
    idle.unmount();
    expect(ctx.state).toBe('closed');
  });

  it('does not register an instrument that finishes loading after unmount', async () => {
    mockWebAudio();
    const engine = renderHook(useAudioEngine);
    const { loadTrackInstrument, instrumentsRef } = engine.result.current;
    const pending = loadTrackInstrument(track);
    engine.unmount();
    expect(await pending).toBeNull();
    expect(instrumentsRef.current.size).toBe(0);
    expect(Context.instances).toHaveLength(1);
    expect(Context.instances[0]!.state).toBe('closed');
  });
});

function fakeHost() {
  let audio: ReturnType<AudioHost['getAudio']> = null;
  let owner: PlaybackOwner | undefined;
  const host = {
    getAudio: vi.fn((): ReturnType<AudioHost['getAudio']> => {
      if (!audio) {
        const context = new Context();
        const master = context.createGain();
        master.connect(context.destination);
        audio = { context: context as unknown as AudioContext, master: master as unknown as AudioNode };
      }
      return audio;
    }),
    resume: vi.fn(async (context: AudioContext) => {
      await context.resume();
      return context.state === 'running';
    }),
    claim: vi.fn((next: PlaybackOwner) => {
      const previous = owner;
      owner = next;
      if (previous !== next) previous?.stop();
    }),
    release: vi.fn((released: PlaybackOwner) => {
      if (owner === released) owner = undefined;
    }),
  } satisfies AudioHost;
  return { host, owner: () => owner };
}

describe('player host audio', () => {
  const state = resolveGroove(decodeShare(stickingFixture.share)!);

  it('uses one lazy host context, claims playback, plays the 0154 voice keys and releases the same owner', async () => {
    mockWebAudio();
    mockInstrument.start.mockClear();
    vi.useFakeTimers();
    try {
      const { host, owner } = fakeHost();
      const onStop = vi.fn();
      const first = renderHook(() => usePlayerPlayback(state, { audioHost: host, onStop }));
      const second = renderHook(() => usePlayerPlayback(state, { audioHost: host }));
      expect(Context.instances).toHaveLength(0);
      expect(host.getAudio).not.toHaveBeenCalled();

      await act(async () => first.result.current.play());
      const ctx = Context.instances[0]!;
      const firstOwner = owner()!;
      expect(first.result.current.isPlaying).toBe(true);
      expect(host.claim).toHaveBeenLastCalledWith(firstOwner);
      expect(host.resume).toHaveBeenCalledExactlyOnceWith(ctx);
      expect(ctx.resume).toHaveBeenCalledOnce();
      const [hostMaster, firstGain] = ctx.createGain.mock.results.map(result => result.value);
      expect(firstGain!.connect).toHaveBeenCalledExactlyOnceWith(hostMaster);
      ctx.currentTime += 0.1;
      act(() => vi.advanceTimersByTime(25));
      expect(mockInstrument.start).toHaveBeenCalledWith(expect.objectContaining({ note: 'kick' }));
      expect(mockInstrument.start).toHaveBeenCalledWith(expect.objectContaining({ note: 'hihat-close' }));

      await act(async () => second.result.current.play());
      const secondOwner = owner()!;
      expect(secondOwner).not.toBe(firstOwner);
      expect(host.release).toHaveBeenCalledWith(firstOwner);
      expect(first.result.current.isPlaying).toBe(false);
      expect(onStop).toHaveBeenCalledOnce();
      expect(second.result.current.isPlaying).toBe(true);

      act(() => secondOwner.stop());
      expect(owner()).toBeUndefined();
      expect(host.release).toHaveBeenLastCalledWith(secondOwner);
      expect(second.result.current.isPlaying).toBe(false);

      await act(async () => second.result.current.play());
      expect(owner()).toBe(secondOwner);
      second.unmount();
      first.unmount();
      expect(owner()).toBeUndefined();
      expect(host.release).toHaveBeenCalledTimes(3);
      expect(host.resume).toHaveBeenCalledTimes(3);
      expect(Context.instances).toEqual([ctx]);
      expect(ctx.suspend).not.toHaveBeenCalled();
      expect(ctx.close).not.toHaveBeenCalled();
      expect(ctx.state).toBe('running');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['missing graph', 'declined resume', 'rejected resume'])('releases the owner on %s and allows retry', async failure => {
    mockWebAudio();
    mockInstrument.load.mockClear();
    const { host, owner } = fakeHost();
    let message = 'Host audio unavailable.';
    if (failure === 'missing graph') host.getAudio.mockReturnValueOnce(null);
    else if (failure === 'declined resume') {
      host.resume.mockResolvedValueOnce(false);
      message = 'Host audio did not resume.';
    } else {
      message = 'Host resume failed.';
      host.resume.mockRejectedValueOnce(new Error(message));
    }
    const onError = vi.fn();
    const player = renderHook(() => usePlayerPlayback(state, { audioHost: host, onError }));

    await act(async () => {
      await expect(player.result.current.play()).rejects.toThrow(message);
    });
    const failedOwner = host.claim.mock.calls[0]![0];
    expect(host.release).toHaveBeenCalledExactlyOnceWith(failedOwner);
    expect(owner()).toBeUndefined();
    expect(onError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message }));
    expect(player.result.current.isStarting).toBe(false);
    expect(player.result.current.isPlaying).toBe(false);
    expect(mockInstrument.load).not.toHaveBeenCalled();
    expect(Context.instances).toHaveLength(failure === 'missing graph' ? 0 : 1);

    await act(async () => player.result.current.play());
    expect(owner()).toBe(failedOwner);
    expect(player.result.current.isPlaying).toBe(true);
    expect(Context.instances).toHaveLength(1);
    player.unmount();
  });

  it('claims before loading, then honors a host stop during load without releasing a later play', async () => {
    mockWebAudio();
    mockInstrument.load.mockClear();
    let finishLoad!: () => void;
    mockInstrument.load.mockReturnValueOnce(new Promise<void>(resolve => { finishLoad = resolve; }));
    const { host, owner } = fakeHost();
    const onPlay = vi.fn();
    const player = renderHook(() => usePlayerPlayback(state, { audioHost: host, onPlay }));
    let firstPlay!: Promise<void>;
    let nextPlay!: Promise<void>;

    act(() => {
      firstPlay = player.result.current.play();
      expect(owner()).toBeDefined();
      expect(host.resume).toHaveBeenCalledOnce();
      expect(mockInstrument.load).not.toHaveBeenCalled();
    });
    await waitFor(() => expect(mockInstrument.load).toHaveBeenCalledTimes(3));
    const activeOwner = owner()!;
    act(() => activeOwner.stop());
    expect(host.release).toHaveBeenCalledExactlyOnceWith(activeOwner);
    expect(owner()).toBeUndefined();
    expect(player.result.current.isStarting).toBe(false);
    expect(onPlay).not.toHaveBeenCalled();

    act(() => { nextPlay = player.result.current.play(); });
    expect(owner()).toBe(activeOwner);
    await act(async () => {
      finishLoad();
      await Promise.all([firstPlay, nextPlay]);
    });
    expect(onPlay).toHaveBeenCalledOnce();
    expect(owner()).toBe(activeOwner);
    expect(host.release).toHaveBeenCalledOnce();
    expect(host.resume).toHaveBeenCalledTimes(2);
    expect(player.result.current.isPlaying).toBe(true);
    player.unmount();
  });

  it('does not schedule or reclaim playback when a load completes after hosted unmount', async () => {
    mockWebAudio();
    mockInstrument.load.mockClear();
    mockInstrument.disconnect.mockClear();
    let finishLoad!: () => void;
    const pending = new Promise<void>(resolve => { finishLoad = resolve; });
    mockInstrument.load.mockReturnValueOnce(pending);
    const { host, owner } = fakeHost();
    const onPlay = vi.fn();
    const player = renderHook(() => usePlayerPlayback(state, { audioHost: host, onPlay }));
    let play!: Promise<void>;

    await act(async () => { play = player.result.current.play(); });
    const initialOwner = owner();
    expect(initialOwner).toBeDefined();
    expect(player.result.current.isStarting).toBe(true);
    await waitFor(() => expect(mockInstrument.load).toHaveBeenCalledTimes(3));
    player.unmount();
    expect(owner()).toBeUndefined();
    expect(host.release).toHaveBeenCalledExactlyOnceWith(initialOwner);
    const disconnectedBefore = mockInstrument.disconnect.mock.calls.length;
    await act(async () => {
      finishLoad();
      await play;
    });
    expect(mockInstrument.disconnect.mock.calls.length).toBe(disconnectedBefore + 1);
    expect(onPlay).not.toHaveBeenCalled();
    expect(Context.instances).toHaveLength(1);
    expect(Context.instances[0]!.suspend).not.toHaveBeenCalled();
    expect(Context.instances[0]!.close).not.toHaveBeenCalled();
  });
});
