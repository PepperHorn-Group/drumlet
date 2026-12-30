import { act, renderHook } from '@testing-library/react';
import { useCallback, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngineApi } from '../audio/useAudioEngine.js';
import { audioFollowCorePlugin, type AudioFollowSession, type CreateSessionOptions } from '../plugins/audioFollowCore.js';
import { CHALLENGE_PLUGIN_ID, PRACTICE_PLUGIN_ID, TELEPHONE_PLUGIN_ID } from '../plugins/modePlugins.js';
import type { ScoreResult } from '../plugins/timeline.js';
import { createInitialState, type SequencerState, type Track } from './sequencerReducer.js';
import { useCount } from './useCount.js';
import { usePluginSession } from './usePluginSession.js';
import { useRunTransport } from './useRunTransport.js';

const createSession: (options: CreateSessionOptions) => AudioFollowSession = audioFollowCorePlugin.createSession;

const TRACK = 'kick';
/** Two bars at 120 bpm. */
const COUNT_IN = 4_000;
const RUN = 2_000;

const BAR = Array.from({ length: 16 }, (_, step) => step % 4 === 0 ? 3 : 0);
/** smplr passes notes this close on to the browser, where `stop` can drop them. It queues the rest, and `stop` can't. */
const SMPLR_LOOKAHEAD = 0.2;

interface Options {
  /** One bar each, in the order of the pages. Each page's track has its own id. */
  bars?: number[][];
  changes?: Partial<SequencerState>;
  /** In seconds, as the browser reports it. */
  outputLatency?: number;
  initialPlayMode?: boolean;
}

/** 4/4 with a hit on each beat unless told otherwise, played by the real transport on a fake clock. */
function setup({ bars = [BAR], changes = {}, outputLatency = 0, initialPlayMode = false }: Options = {}) {
  const base = createInitialState();
  const initial: SequencerState = {
    ...base, bpm: 120, stepValue: '1/16', stepsPerPage: 16, swing: 0, humanize: 0, currentPageIndex: 0,
    pages: bars.map((steps, page) => ({
      ...base.pages[0]!,
      id: `page-${page}`,
      tracks: [{ ...base.pages[0]!.tracks[0]!, id: page === 0 ? TRACK : `${TRACK}-${page}`, mute: false, solo: false, steps }],
    })),
    ...changes,
  };

  const openedAt = Date.now();
  const now = () => (Date.now() - openedAt) / 1000;
  const speaker = {} as AudioNode;
  const clickOutputs: { connected: boolean }[] = [];
  const countInClicks: { time: number; accent: boolean }[] = [];
  const ctx = {
    get currentTime() { return now(); },
    destination: speaker,
    outputLatency,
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
    createOscillator: () => {
      const frequency = { value: 0 };
      return { frequency, connect() {}, start: (time: number) => countInClicks.push({ time, accent: frequency.value > 1_000 }), stop() {} };
    },
  } as unknown as AudioContext;

  let submitted: { page: number; time: number }[] = [];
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
    // Like smplr with a kit sample: a note the browser has never sounds, and one that's sounding is cut off.
    stop() {
      if (now() < fadedAt && submitted.some(({ time }) => time <= now() && time > now() - 0.4)) clicks += 1;
      submitted = submitted.filter(({ time }) => time <= now() || time > now() + SMPLR_LOOKAHEAD);
    },
  };
  const trackIds = initial.pages.map(({ tracks }) => tracks[0]!.id);
  const engine = {
    getContext: () => ctx,
    ensureRunning: vi.fn(async () => ctx),
    triggerNote: (track: { id: string }, _velocity: number, time: number) => {
      submitted.push({ page: trackIds.indexOf(track.id), time });
    },
    instrumentsRef: { current: new Map(trackIds.map((id) => [id, { instrument, type: 'kit', key: id }])) },
  } as unknown as AudioEngineApi;
  const loadInstruments = vi.fn(async (tracks: Track[]): Promise<unknown[]> => tracks.map(() => ({})));
  const onClaimChange = vi.fn();
  const onSessionModeChange = vi.fn();

  const hook = renderHook(() => {
    const [state, setState] = useState(initial);
    const [playMode, choosePlayMode] = useState(initialPlayMode);
    const setPlayMode = useCallback((mode: boolean) => {
      onSessionModeChange(mode);
      choosePlayMode(mode);
    }, []);
    const stateRef = useRef(state);
    stateRef.current = {
      ...state,
      _onPageAdvance: (currentPageIndex) => setState((previous) => ({ ...previous, currentPageIndex })),
    };
    const transport = useRunTransport(stateRef, engine, onClaimChange);
    const session = usePluginSession({
      audioEngine: engine, audioFollowCore: audioFollowCorePlugin as never, state, endless: state.playMode === 'groove',
      isPlaying: transport.isPlaying, stop: transport.stop, run: transport.run, loadInstruments,
      activePreset: null, playMode, setPlayMode,
    });
    return { transport, session, state, playMode, choosePlayMode, count: useCount(session.pluginCountIn) };
  });
  act(() => hook.result.current.session.openPluginModal(PRACTICE_PLUGIN_ID));
  const heard = (since: number) => submitted
    .map(({ page, time }) => ({ page, time: time + outputLatency }))
    .filter(({ time }) => time >= since - 0.001 && time <= now())
    .sort((a, b) => a.time - b.time);
  return {
    engine,
    loadInstruments,
    onClaimChange,
    onSessionModeChange,
    unmount: hook.unmount,
    now,
    view: () => hook.result.current,
    /** Notes heard from `since` on, in seconds from it. */
    heard: (since: number) => heard(since).map(({ time }) => +(time - since).toFixed(2)),
    /** The page of each note heard from `since` on. */
    pagesHeard: (since: number) => heard(since).map(({ page }) => page),
    clicks: () => clicks,
    countInClicks,
    countInAudible: () => clickOutputs.some((output) => output.connected),
    start: () => act(async () => { await hook.result.current.session.handleStartPlugin(); }),
    startFailing: () => act(async () => { await hook.result.current.session.handleStartPlugin().catch(() => {}); }),
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const BEATS = [0, 0.5, 1, 1.5];

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('pad mode during a challenge', () => {
  it('restores Edit as soon as results show, including after Retry and another Start', async () => {
    const app = setup();
    for (const start of [
      app.start,
      () => act(async () => app.view().session.handleRetryPlugin()),
      app.start,
    ]) {
      await start();
      expect(app.view().playMode).toBe(true);
      await wait(COUNT_IN + RUN + 500);
      expect(app.view().session).toMatchObject({ pluginStatus: 'results', pluginResult: { accuracy: 0 } });
      expect(app.view().playMode).toBe(false);
    }
    act(() => app.view().session.closePluginModal());
    expect(app.view().playMode).toBe(false);
  });

  it('keeps Pads when the player was already using them', async () => {
    const app = setup({ initialPlayMode: true });
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    expect(app.view().session.pluginStatus).toBe('results');
    expect(app.view().playMode).toBe(true);
    expect(app.onSessionModeChange).not.toHaveBeenCalled();
  });

  it.each([200, COUNT_IN + 700])('restores Edit when stopped after %i ms', async (ms) => {
    const app = setup();
    await app.start();
    await wait(ms);
    expect(app.view().playMode).toBe(true);
    act(() => app.view().session.stopPluginSession());
    expect(app.view().session.pluginStatus).toBe('setup');
    expect(app.view().playMode).toBe(false);
  });

  it('restores Edit when the sounds fail to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setup();
    app.loadInstruments.mockRejectedValueOnce(new Error('offline'));
    await app.start();
    expect(app.view().session.pluginError).toMatch(/sounds didn’t load/);
    expect(app.onSessionModeChange.mock.calls).toEqual([[true], [false]]);
    expect(app.view().playMode).toBe(false);
  });

  it('restores Edit when the plugin closes during a run', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + 700);
    act(() => app.view().session.closePluginModal());
    expect(app.view().session.pluginOpen).toBe(false);
    expect(app.view().playMode).toBe(false);
  });

  it('restores Edit when the plugin hook is unmounted', async () => {
    const app = setup();
    await app.start();
    app.unmount();
    expect(app.onSessionModeChange.mock.calls).toEqual([[true], [false]]);
  });

  it('keeps the mode the player chooses during the run', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + 200);
    act(() => app.view().choosePlayMode(false));
    act(() => app.view().choosePlayMode(true));
    await wait(RUN + 500);
    expect(app.view().session.pluginStatus).toBe('results');
    expect(app.view().playMode).toBe(true);
    expect(app.onSessionModeChange.mock.calls).toEqual([[true]]);
  });
});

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
    const app = setup({ bars: [Array(16).fill(3)], changes: { bpm } });
    await app.start();
    const beat = 60_000 / bpm;
    await wait(8 * beat);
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
    const start = app.now() + 0.1;
    await wait(100);
    for (let beat = 0; beat < 4; beat += 1) {
      act(() => app.view().session.recordPadEvent(TRACK));
      await wait(500);
    }
    await wait(100);
    expect(app.heard(start - 1.4)).toEqual(BEATS.map((beat) => +(beat + 1.4).toFixed(2)));
    expect(app.view().session).toMatchObject({ pluginStatus: 'results', pluginResult: { accuracy: 100 } });
    expect(app.view().transport.isPlaying).toBe(false);
    expect(app.clicks()).toBe(0);
  });
});

describe('the count-in', () => {
  it.each([
    ['4/4', 120, { beatsPerBar: 4, noteValue: '1/4' }],
    ['3/4', 90, { beatsPerBar: 3, noteValue: '1/4' }],
    ['6/8', 180, { beatsPerBar: 6, noteValue: '1/8' }],
    ['12/8', 180, { beatsPerBar: 12, noteValue: '1/8' }],
  ] as const)('is followed by the first step exactly two bars after its first click in %s', async (_label, bpm, meter) => {
    // The other meters have fewer steps in a bar, and only the first one matters here.
    const app = setup({ bars: [[3, ...Array(15).fill(0)]], changes: { bpm, ...meter } });
    await app.start();
    await wait(20_000);
    const first = app.countInClicks[0]!.time;
    expect(app.heard(first)).toEqual([+((2 * meter.beatsPerBar * 60) / bpm).toFixed(2)]);
  });

  it('shows each number while its click is heard, and rests in the pauses', async () => {
    const app = setup({ outputLatency: 0.3 });
    await app.start();
    expect(app.countInClicks.map(({ time, accent }) => [+(time - app.countInClicks[0]!.time).toFixed(3), accent]))
      .toEqual([[0, true], [1, false], [2, true], [2.5, false], [3, false], [3.5, false]]);
    // The first click is scheduled a little ahead, and the speaker plays it 0.3 s later.
    await wait(350);
    expect(app.view().count).toBeNull();
    const seen: string[] = [];
    for (let half = 0; half < 8; half += 1) {
      await wait(half === 0 ? 100 : 500);
      const { number, resting, last } = app.view().count!;
      seen.push(`${number}${resting ? ' rests' : ''}${last ? ' last' : ''}`);
    }
    expect(seen).toEqual(['1', '1 rests', '2', '2 rests', '1', '2', '3', '4 last']);
    await wait(500);
    expect(app.view().count).toBeNull();
  });
});

const result = (app: ReturnType<typeof setup>) => app.view().session.pluginResult as ScoreResult;

describe('the transport during a session', () => {
  it.each(['toggle', 'play'] as const)('ignores %s between the last step and the score', async (press) => {
    const app = setup({ outputLatency: 0.08 });
    await app.start();
    await wait(COUNT_IN);
    const start = app.now() + 0.18;
    await wait(100 + RUN + 10);
    expect(app.view().session.pluginStatus).toBe('running');
    await act(async () => { await app.view().transport[press](); });
    await wait(1_500);
    expect(app.view().session).toMatchObject({ pluginStatus: 'results' });
    expect(app.view().transport.isPlaying).toBe(false);
    expect(app.heard(start)).toEqual(BEATS);
  });

  it('ends the run on Stop or Space, like Stop on the bar', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + 700);
    act(() => app.view().transport.toggle());
    const stopped = app.now();
    await wait(5_000);
    expect(app.view().session).toMatchObject({ pluginStatus: 'setup', pluginResult: null });
    expect(app.heard(stopped)).toEqual([]);
  });

  it('plays the groove again once the result shows', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    const pressed = app.now();
    act(() => app.view().transport.toggle());
    await wait(700);
    expect(app.view().transport.isPlaying).toBe(true);
    expect(app.heard(pressed).length).toBeGreaterThan(0);
  });

  it('plays no extra loop when timers are late', async () => {
    const app = setup({ bars: [Array(16).fill(3)] });
    await app.start();
    await wait(COUNT_IN);
    const start = app.now() + 0.1;
    // The page hangs from just before the last step until after the end.
    await wait(1_850);
    vi.setSystemTime(Date.now() + 400);
    await wait(1_000);
    expect(app.view().session.pluginStatus).toBe('results');
    expect(app.heard(start)).toHaveLength(16);
  });
});

describe('scoring', () => {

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

  it('counts a tap on the first beat even if the screen still shows the count-in', async () => {
    const app = setup();
    await app.start();
    await wait(COUNT_IN - 100);
    const { recordPadEvent } = app.view().session;
    await wait(200);
    act(() => recordPadEvent(TRACK));
    await wait(RUN + 500);
    expect(result(app).matches).toHaveLength(1);
  });

  it.each([
    ['110 ms, with no delay', 0, 0.11, 0], ['110 ms, with 80 ms of delay', 0.08, 0.11, 0],
    ['90 ms, with no delay', 0, 0.09, 1], ['90 ms, with 80 ms of delay', 0.08, 0.09, 1],
  ])('allows a tap on the first beat to be 100 ms early: %s', async (_what, outputLatency, early, matches) => {
    const app = setup({ outputLatency });
    await app.start();
    // The first step is heard two bars and the delay after the first click.
    await wait(Math.round((app.countInClicks[0]!.time - app.now() + outputLatency - early) * 1000) + COUNT_IN);
    act(() => app.view().session.recordPadEvent(TRACK));
    await wait(RUN + 1_000);
    expect(result(app)).toMatchObject({ matches: { length: matches }, extras: [] });
  });

  /**
   * Goes to `ms` before the first step is due to be heard, then makes every timer `late` ms late. The rhythm's timer
   * is due 100 ms before the first step plays.
   */
  async function delayTimers(app: ReturnType<typeof setup>, outputLatency: number, ms: number, late: number) {
    const due = app.countInClicks[0]!.time + COUNT_IN / 1000 + outputLatency;
    await wait(Math.round((due - app.now()) * 1000) - ms - late);
    vi.setSystemTime(Date.now() + late);
  }

  it.each([0, 0.08])('allows the same 100 ms when the timer that starts the rhythm is late, with a delay of %f s', async (outputLatency) => {
    const app = setup({ outputLatency });
    await app.start();
    // The timer comes 5 ms before the first step plays, after both taps.
    await delayTimers(app, outputLatency, 110, 95);
    act(() => app.view().session.recordPadEvent(TRACK));
    await wait(20);
    expect(app.view().session.pluginStatus).toBe('countdown');
    act(() => app.view().session.recordPadEvent(TRACK));
    await wait(RUN + 1_000);
    const { matches, extras } = result(app);
    expect(matches.map(({ offsetMs }) => Math.round(offsetMs))).toEqual([-90]);
    expect(extras).toEqual([]);
  });

  it('scores against what is heard when the rhythm itself starts late', async () => {
    const app = setup();
    await app.start();
    await delayTimers(app, 0, 0, 300);
    // On the beat as planned, but the rhythm starts 200 ms after it.
    act(() => app.view().session.recordPadEvent(TRACK));
    await wait(200);
    const start = app.now();
    for (let beat = 0; beat < 4; beat += 1) {
      act(() => app.view().session.recordPadEvent(TRACK));
      await wait(500);
    }
    await wait(500);
    expect(app.heard(start - 0.1)).toEqual(BEATS.map((beat) => +(beat + 0.1).toFixed(2)));
    expect(result(app)).toMatchObject({ accuracy: 100, extras: [] });
  });

  /** Taps the pad of the current page as each note is heard. */
  async function playAlong(app: ReturnType<typeof setup>, delay: number, notes: number[]) {
    let at = -delay * 1000 - 100;
    for (const note of notes) {
      await wait(note * 1000 - at);
      at = note * 1000;
      act(() => app.view().session.recordPadEvent(app.view().state.pages[app.view().state.currentPageIndex]!.tracks[0]!.id));
    }
  }

  it.each([
    ['80 ms', 0.08, 0.08], ['nothing', undefined, 0], ['a negative number', -1, 0], ['no number', NaN, 0], ['half a minute', 30, 0],
  ])('goes by what the person hears when the browser reports a delay of %s', async (_what, outputLatency, delay) => {
    const app = setup({ bars: [Array(16).fill(3)], outputLatency });
    await app.start();
    await wait(COUNT_IN);
    await playAlong(app, delay, Array.from({ length: 16 }, (_, step) => step / 8));
    await wait(500);
    expect(result(app)).toMatchObject({ accuracy: 100, misses: [], extras: [] });
    expect(result(app).matches.every(({ offsetMs }) => Math.abs(offsetMs) < 2)).toBe(true);
  });

  it('waits for the last note, however late it plays', async () => {
    // The last step starts at 1.875 s. Swing and its split put the last hit at 2.03 s, after the last bar line.
    const last = { v: 3, active: 4, s: { 4: [0, 0, 0, 3] } };
    const app = setup({ bars: [[...Array(15).fill(0), last] as never], changes: { swing: 100 }, outputLatency: 0.08 });
    await app.start();
    await wait(COUNT_IN);
    await playAlong(app, 0.08, [1.875 + 0.0625 + 0.09375]);
    await wait(500);
    expect(result(app)).toMatchObject({ accuracy: 100, misses: [], extras: [] });
  });

  it('counts humanized notes at the time they play', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(1);
    const app = setup({ changes: { humanize: 100 } });
    await app.start();
    await wait(COUNT_IN);
    const start = app.now() + 0.1;
    await playAlong(app, 0, BEATS.map((beat) => beat + 0.03));
    await wait(700);
    expect(app.heard(start)).toEqual(BEATS.map((beat) => +(beat + 0.03).toFixed(2)));
    expect(result(app).matches.filter(({ offsetMs }) => Math.abs(offsetMs) < 2)).toHaveLength(4);
  });

  const THREE = [BAR, BAR, BAR];
  it.each([
    ['the selected page, looped, without Chain', PRACTICE_PLUGIN_ID, { chainMode: false }, [1, 1]],
    ['every page from the selected one with Chain', PRACTICE_PLUGIN_ID, { chainMode: true }, [1, 2, 0, 1, 2, 0]],
    ['every page from the first in Endless', PRACTICE_PLUGIN_ID, { chainMode: false, playMode: 'groove' }, [0, 1, 2, 0, 1, 2]],
    ['every page from the first in Telephone', TELEPHONE_PLUGIN_ID, { chainMode: false }, [0, 1, 2, 0, 1, 2]],
  ] as const)('covers %s', async (_what, mode, changes, pages) => {
    const app = setup({ bars: THREE, changes: { currentPageIndex: 1, ...changes } });
    act(() => app.view().session.setSelectedModeId(mode));
    act(() => app.view().session.setPluginLoops(2));
    for (let round = 0; round < 2; round += 1) {
      await app.start();
      await wait(COUNT_IN);
      const start = app.now() + 0.1;
      await playAlong(app, 0, pages.flatMap((_, turn) => BEATS.map((beat) => turn * 2 + beat)));
      await wait(700);
      expect(app.pagesHeard(start)).toEqual(pages.flatMap((page) => BEATS.map(() => page)));
      expect(result(app)).toMatchObject({ accuracy: 100, misses: [], extras: [] });
      // The next round starts from the same page.
      expect(app.view().state.currentPageIndex).toBe(1);
    }
  });

  it('plays once when the Loops field is empty', async () => {
    const app = setup();
    act(() => app.view().session.setPluginLoops(0));
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    expect(result(app).misses).toHaveLength(4);
  });

  it('leaves out tracks that a solo silences', async () => {
    const app = setup();
    const page = app.view().state.pages[0]!;
    page.tracks = [page.tracks[0]!, { ...page.tracks[0]!, id: 'snare', solo: true, steps: [3, ...Array(15).fill(0)] }];
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    expect(result(app).misses.map(({ trackId }) => trackId)).toEqual(['snare']);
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
    act(() => { void app.view().session.handleStartPlugin(); });
    await wait(2_900);
    // Nothing comes between the count-in and the rhythm.
    expect(app.countInClicks).toEqual([]);
    await wait(100 + COUNT_IN);
    const start = app.now() + 0.1;
    await wait(RUN);
    expect(app.heard(start)).toEqual(BEATS);
    expect(setReferenceTime.mock.lastCall?.[0]).toBeCloseTo(start, 3);
    await wait(200);
    expect(capture.stop).toHaveBeenCalledOnce();
  });
});

describe('a run that can\'t start', () => {
  it.each([
    ['NotAllowedError', /isn’t allowed to use the microphone.*Allow it/],
    ['NotFoundError', /no microphone.*Connect one/],
    ['NotReadableError', /didn’t start.*Close other apps/],
  ])('returns to the settings on %s and says what to do', async (name, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => { throw new DOMException('', name); } } });
    const app = setup();
    act(() => app.view().session.setPluginInputMode('audio'));
    await app.start();
    await wait(COUNT_IN + 100);
    expect(app.view().session).toMatchObject({ pluginOpen: true, pluginStatus: 'setup', pluginInputMode: 'audio' });
    expect(app.view().session.pluginError).toMatch(message);
    await wait(RUN);
    expect(app.heard(0)).toEqual([]);
    act(() => app.view().session.setPluginInputMode('pads'));
    expect(app.view().session.pluginError).toBe('');
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    expect(app.view().session.pluginStatus).toBe('results');
  });

  it.each([
    ['later', async () => { throw new Error('no audio'); }],
    ['at once', () => { throw new Error('no audio'); }],
  ])('returns to the settings when the count-in fails %s', async (_when, startCountIn) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setup();
    const create = vi.spyOn(audioFollowCorePlugin, 'createSession')
      .mockImplementationOnce((options) => ({ ...createSession(options), startCountIn }));
    await app.startFailing();
    await wait(COUNT_IN + RUN);
    expect(create).toHaveBeenCalledOnce();
    expect(app.view().session).toMatchObject({ pluginOpen: true, pluginStatus: 'setup', pluginCountIn: null, pluginError: expect.stringMatching(/sound didn’t start/) });
    expect(app.onClaimChange).toHaveBeenLastCalledWith(false);
    expect(app.heard(0)).toEqual([]);
    await app.start();
    await wait(COUNT_IN + RUN + 500);
    expect(app.view().session).toMatchObject({ pluginStatus: 'results', pluginError: '' });
  });

  it('returns to the settings when the session can\'t be made', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setup();
    vi.spyOn(audioFollowCorePlugin, 'createSession').mockImplementationOnce(() => { throw new Error('no session'); });
    await app.startFailing();
    expect(app.view().session).toMatchObject({ pluginStatus: 'setup', pluginError: expect.stringMatching(/sound didn’t start/) });
    expect(app.onClaimChange).toHaveBeenLastCalledWith(false);
  });

  it('waits for a sound that was already loading, and says so', async () => {
    const app = setup();
    app.loadInstruments.mockResolvedValue([null]);
    act(() => { void app.view().session.handleStartPlugin(); });
    await wait(200);
    expect(app.view().session.pluginPreparing).toBe(false);
    await wait(5_000);
    expect(app.view().session).toMatchObject({ pluginStatus: 'countdown', pluginPreparing: true });
    expect(app.countInClicks).toEqual([]);
    app.loadInstruments.mockResolvedValue([{}]);
    await wait(150);
    expect(app.view().session.pluginPreparing).toBe(false);
    expect(app.countInClicks).toHaveLength(6);
    await wait(COUNT_IN + RUN + 500);
    expect(app.view().session.pluginStatus).toBe('results');
  });

  it('needs only the sounds it plays', async () => {
    const app = setup();
    const page = app.view().state.pages[0]!;
    page.tracks = [...page.tracks, { ...page.tracks[0]!, id: 'muted', mute: true }, { ...page.tracks[0]!, id: 'empty', steps: Array(16).fill(0) }];
    await app.start();
    expect(app.loadInstruments.mock.calls.map(([tracks]) => tracks.map(({ id }) => id))).toEqual([[TRACK]]);
  });

  it.each([
    ['its own', () => new Promise<unknown[]>(() => {})],
    ['one that was already under way', async () => [null]],
  ])('gives up on a request that never ends: %s', async (_whose, load) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setup();
    app.loadInstruments.mockImplementation(load);
    act(() => { void app.view().session.handleStartPlugin(); });
    await wait(19_000);
    expect(app.view().session.pluginStatus).toBe('countdown');
    await wait(1_100);
    expect(app.view().session).toMatchObject({ pluginStatus: 'setup', pluginPreparing: false, pluginError: expect.stringMatching(/sounds didn’t load/) });
    expect(app.onClaimChange).toHaveBeenLastCalledWith(false);
    const asked = app.loadInstruments.mock.calls.length;
    await wait(5_000);
    expect(app.loadInstruments).toHaveBeenCalledTimes(asked);
    expect(app.countInClicks).toEqual([]);
  });

  it.each([
    ['Stop in the pause between two requests', 'pause', (app: ReturnType<typeof setup>) => act(() => app.view().session.stopPluginSession())],
    ['Stop during a request', 'request', (app: ReturnType<typeof setup>) => act(() => app.view().session.stopPluginSession())],
    ['leaving the page', 'pause', (app: ReturnType<typeof setup>) => app.unmount()],
  ] as const)('asks for no more sounds after %s', async (_what, when, end) => {
    const app = setup();
    let answer = () => {};
    app.loadInstruments.mockImplementation(() => new Promise((resolve) => { answer = () => resolve([null]); }));
    act(() => { void app.view().session.handleStartPlugin(); });
    if (when === 'pause') await act(async () => answer());
    await wait(50);
    end(app);
    await act(async () => answer());
    await wait(25_000);
    expect(app.loadInstruments).toHaveBeenCalledOnce();
    expect(app.countInClicks).toEqual([]);
  });

  it('returns to the settings when a sound doesn\'t load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setup();
    app.loadInstruments.mockRejectedValueOnce(new Error('offline'));
    await app.start();
    await wait(COUNT_IN + 100);
    expect(app.view().session).toMatchObject({ pluginStatus: 'setup', pluginError: expect.stringMatching(/sounds didn’t load/) });
  });
});

describe('Stop', () => {
  // At 30 bpm in quarter notes, 100% swing plays step 2 a second after its place on the grid.
  const SWUNG = { bars: [[0, 3, 0, 0]], changes: { bpm: 30, stepsPerPage: 4, stepValue: '1/4', swing: 100 } } as const;
  const swung = () => setup({ ...SWUNG, bars: [[...SWUNG.bars[0]]] });

  it('drops a swung note that is still far off', async () => {
    const app = swung();
    await app.start();
    await wait(16_000 + 2_150);
    act(() => app.view().session.stopPluginSession());
    await wait(5_000);
    expect(app.heard(0)).toEqual([]);
  });

  it('drops the swung note of a groove that a session stops', async () => {
    const app = swung();
    await act(async () => app.view().transport.toggle());
    await wait(2_150);
    await app.start();
    await wait(5_000);
    expect(app.heard(0)).toEqual([]);
  });

  it.each([['the count-in', 200], ['a pause in the count-in', 1_800], ['the run', COUNT_IN + 700]])('ends %s with no score and keeps the settings', async (_when, ms) => {
    const app = setup();
    act(() => app.view().session.setSelectedModeId(CHALLENGE_PLUGIN_ID));
    act(() => {
      app.view().session.setPluginLoops(5);
      app.view().session.setPluginTargetScore(60);
    });
    await app.start();
    await wait(ms);
    if (ms === 1_800) expect(app.view().count).toMatchObject({ number: 2, resting: true });
    act(() => app.view().session.stopPluginSession());
    const stopped = app.now();
    expect(app.countInAudible()).toBe(false);
    expect(app.view().count).toBeNull();
    expect(app.onClaimChange).toHaveBeenLastCalledWith(false);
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
    act(() => { void app.view().session.handleStartPlugin(); });
    await wait(100);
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
