import { act, renderHook } from '@testing-library/react';
import { useCallback, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngineApi } from '../audio/useAudioEngine.js';
import { useTransport } from '../audio/useTransport.js';
import { audioFollowCorePlugin, type AudioFollowSession, type CreateSessionOptions } from '../plugins/audioFollowCore.js';
import { CHALLENGE_PLUGIN_ID, PRACTICE_PLUGIN_ID } from '../plugins/modePlugins.js';
import type { ScoreResult } from '../plugins/timeline.js';
import { createInitialState, type SequencerState } from './sequencerReducer.js';
import { usePluginSession } from './usePluginSession.js';

const createSession: (options: CreateSessionOptions) => AudioFollowSession = audioFollowCorePlugin.createSession;

const TRACK = 'kick';
const COUNT_IN = 2_000;
const RUN = 2_000;

/** One bar of 4/4, with a hit on each beat unless told otherwise, played by the real transport on a fake clock. */
function setup({ bpm = 120, steps = Array.from({ length: 16 }, (_, step) => step % 4 === 0 ? 3 : 0) } = {}) {
  const base = createInitialState();
  const state: SequencerState = {
    ...base, bpm, stepValue: '1/16', stepsPerPage: 16, swing: 0, humanize: 0, currentPageIndex: 0,
    pages: [{
      ...base.pages[0]!,
      tracks: [{ ...base.pages[0]!.tracks[0]!, id: TRACK, mute: false, solo: false, steps }],
    }],
  };

  const openedAt = Date.now();
  const now = () => (Date.now() - openedAt) / 1000;
  const speaker = {} as AudioNode;
  const clickOutputs: { connected: boolean }[] = [];
  const ctx = {
    get currentTime() { return now(); },
    destination: speaker,
    createGain() {
      const node = { connected: false };
      return Object.assign(node, {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect(target: unknown) {
          if (target !== speaker) return;
          node.connected = true;
          clickOutputs.push(node);
        },
        disconnect() { node.connected = false; },
      });
    },
    createOscillator: () => ({ frequency: {}, connect() {}, start() {}, stop() {} }),
  } as unknown as AudioContext;

  let submitted: number[] = [];
  let fadedAt = Infinity;
  let clicks = 0;
  const instrument = {
    output: {
      input: {
        gain: {
          setValueAtTime(value: number) { if (value === 1) fadedAt = Infinity; },
          linearRampToValueAtTime(_value: number, time: number) { fadedAt = time; },
        },
      },
    },
    // Like smplr with a kit sample: notes to come never sound, and one that's sounding is cut off.
    stop() {
      if (now() < fadedAt && submitted.some((time) => time <= now() && time > now() - 0.4)) clicks += 1;
      submitted = submitted.filter((time) => time <= now());
    },
  };
  const engine = {
    getContext: () => ctx,
    ensureRunning: vi.fn(async () => ctx),
    triggerNote: (_track: unknown, _velocity: number, time: number) => { submitted.push(time); },
    instrumentsRef: { current: new Map([[TRACK, { instrument, type: 'kit', key: TRACK }]]) },
  } as unknown as AudioEngineApi;

  const hook = renderHook(() => {
    const stateRef = useRef(state);
    const transport = useTransport(stateRef, engine);
    const { toggle } = transport;
    const handlePlay = useCallback(async () => { toggle(); }, [toggle]);
    const session = usePluginSession({
      audioEngine: engine, audioFollowCore: audioFollowCorePlugin as never, state, currentPage: state.pages[0],
      isPlaying: transport.isPlaying, stop: transport.stop, handlePlay, activePreset: null, setPlayMode: vi.fn(),
    });
    return { transport, session };
  });
  act(() => hook.result.current.session.openPluginModal(PRACTICE_PLUGIN_ID));
  return {
    engine,
    now,
    view: () => hook.result.current,
    /** Notes heard from `since` on, in seconds from it. */
    heard: (since: number) => submitted.filter((time) => time >= since - 0.001 && time <= now()).map((time) => +(time - since).toFixed(2)),
    clicks: () => clicks,
    countInAudible: () => clickOutputs.some((output) => output.connected),
    start: () => act(async () => { await hook.result.current.session.handleStartPlugin(); }),
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const BEATS = [0, 0.5, 1, 1.5];

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('the rhythm of a run', () => {
  it('stops with a run that ends by itself, before the next loop sounds', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN);
    const start = app.now() + 0.1;
    await wait(RUN + 200);
    expect(app.view().session.pluginStatus).toBe('results');
    expect(app.view().transport.isPlaying).toBe(false);
    await wait(1_000);
    expect(app.heard(start)).toEqual(BEATS);
  });

  it.each([20, 120, 300])('plays every step once at %i bpm', async (bpm) => {
    const app = setup({ bpm, steps: Array(16).fill(3) });
    await app.start();
    const beat = 60_000 / bpm;
    await wait(4 * beat);
    const start = app.now() + 0.1;
    await wait(4 * beat + 1_000);
    expect(app.heard(start - 0.1)).toHaveLength(16);
    expect(app.clicks()).toBe(0);
  });

  it('plays again on Retry', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    await act(async () => app.view().session.handleRetryPlugin());
    await wait(COUNT_IN);
    const start = app.now() + 0.1;
    await wait(RUN);
    expect(app.view().session.pluginStatus).toBe('running');
    expect(app.heard(start)).toEqual(BEATS);
  });

  it('stops a groove that was playing for the count-in, then plays from the first step', async () => {
    const app = setup();
    await act(async () => app.view().transport.toggle());
    await wait(610);
    const pressed = app.now();
    await app.start();
    await wait(COUNT_IN);
    expect(app.heard(pressed)).toEqual([]);
    const start = app.now() + 0.1;
    await wait(RUN);
    expect(app.heard(start)).toEqual(BEATS);
    expect(app.clicks()).toBe(0);
  });

  it('starts from the first step once, whatever Play did during the count-in', async () => {
    const app = setup();
    await app.start();
    await wait(1_300);
    await act(async () => app.view().transport.toggle());
    await wait(COUNT_IN - 1_300);
    // The groove from the count-in takes 40 ms to fade.
    const start = app.now() + 0.14;
    await wait(140);
    for (let beat = 0; beat < 4; beat += 1) {
      act(() => app.view().session.recordPadEvent(TRACK));
      await wait(500);
    }
    await wait(100);
    expect(app.heard(start - 0.14)).toEqual(BEATS.map((beat) => +(beat + 0.14).toFixed(2)));
    expect(app.view().session).toMatchObject({ pluginStatus: 'results', pluginResult: { accuracy: 100 } });
    expect(app.view().transport.isPlaying).toBe(false);
    expect(app.clicks()).toBe(0);
  });
});

describe('scoring', () => {
  const result = (app: ReturnType<typeof setup>) => app.view().session.pluginResult as ScoreResult;

  it('rates pads played with the sound as perfect', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + 100);
    for (let beat = 0; beat < 4; beat += 1) {
      act(() => app.view().session.recordPadEvent(TRACK));
      await wait(500);
    }
    await wait(100);
    expect(result(app).accuracy).toBe(100);
  });

  it('gives the microphone the time of the first note', async () => {
    const app = setup();
    const capture = { stop: vi.fn() };
    let setReferenceTime = vi.fn();
    vi.spyOn(audioFollowCorePlugin, 'createSession').mockImplementation((options) => {
      const session = createSession(options);
      setReferenceTime = vi.spyOn(session, 'setReferenceTime') as never;
      // The person takes a while to allow the microphone.
      session.startAudioCapture = () => new Promise((resolve) => setTimeout(() => resolve(capture), 3_000));
      return session;
    });
    act(() => app.view().session.setPluginInputMode('audio'));
    await app.start();
    await wait(COUNT_IN + 3_000);
    const start = app.now() + 0.1;
    await wait(RUN);
    expect(app.heard(start)).toEqual(BEATS);
    expect(setReferenceTime.mock.lastCall?.[0]).toBeCloseTo(start, 3);
    await wait(200);
    expect(capture.stop).toHaveBeenCalledOnce();
  });
});

describe('Stop', () => {
  it.each([['the count-in', 700], ['the run', COUNT_IN + 700]])('ends %s with no score and keeps the settings', async (_when, ms) => {
    const app = setup();
    act(() => app.view().session.setSelectedModeId(CHALLENGE_PLUGIN_ID));
    act(() => {
      app.view().session.setPluginLoops(5);
      app.view().session.setPluginTargetScore(60);
    });
    await app.start();
    await wait(ms);
    act(() => app.view().session.stopPluginSession());
    const stopped = app.now();
    expect(app.countInAudible()).toBe(false);
    await wait(15_000);
    expect(app.heard(stopped)).toEqual([]);
    expect(app.clicks()).toBe(0);
    expect(app.view().transport.isPlaying).toBe(false);
    expect(app.view().session).toMatchObject({
      pluginOpen: true, pluginStatus: 'setup', pluginResult: null, selectedModeId: CHALLENGE_PLUGIN_ID, pluginLoops: 5, pluginTargetScore: 60,
    });
  });

  it('lets a new session start straight away', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN - 200);
    act(() => app.view().session.stopPluginSession());
    await app.start();
    await wait(COUNT_IN);
    const start = app.now() + 0.1;
    await wait(RUN + 200);
    expect(app.heard(start - 0.1)).toEqual(BEATS.map((beat) => +(beat + 0.1).toFixed(2)));
    expect(app.view().session.pluginStatus).toBe('results');
  });

  it('ends a session that was still waiting for the sound to start', async () => {
    const app = setup();
    let ready = () => {};
    vi.mocked(app.engine.ensureRunning).mockImplementationOnce(() => new Promise((resolve) => {
      ready = () => resolve(app.engine.getContext());
    }));
    act(() => { void app.view().session.handleStartPlugin(); });
    act(() => app.view().session.stopPluginSession());
    await act(async () => ready());
    await wait(10_000);
    expect(app.view().session.pluginStatus).toBe('setup');
    expect(app.heard(0)).toEqual([]);
  });

  it('turns off a microphone that opens after it', async () => {
    const app = setup();
    const capture = { stop: vi.fn() };
    let allow = () => {};
    vi.spyOn(audioFollowCorePlugin, 'createSession').mockImplementation((options) => ({
      ...createSession(options),
      startAudioCapture: () => new Promise((resolve) => { allow = () => resolve(capture); }),
    }));
    act(() => app.view().session.setPluginInputMode('audio'));
    await app.start();
    await wait(COUNT_IN + 100);
    act(() => app.view().session.stopPluginSession());
    await act(async () => allow());
    await wait(5_000);
    expect(capture.stop).toHaveBeenCalledOnce();
    expect(app.heard(0)).toEqual([]);
  });

  it('is what opening the window again does to a session', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + 500);
    act(() => app.view().session.openPluginModal(CHALLENGE_PLUGIN_ID));
    await wait(10_000);
    expect(app.view().session).toMatchObject({ pluginStatus: 'setup', pluginResult: null, pluginLoops: 2 });
    expect(app.view().transport.isPlaying).toBe(false);
  });
});
