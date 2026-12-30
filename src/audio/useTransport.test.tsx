import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState, createNewPatternState, sequencerReducer, type SequencerState } from '../state/sequencerReducer.js';
import { historyReducer, type HistoryState } from '../state/history.js';
import type { AudioEngineApi } from './useAudioEngine.js';
import { useTransport } from './useTransport.js';

function setupTransport({ onEnded, playMode, loopGroove, chainMode = false }: {
  onEnded?: () => void;
  playMode?: 'page' | 'groove';
  chainMode?: boolean;
  loopGroove?: boolean;
} = {}) {
  const startedAt = Date.now();
  const ctx = {
    get currentTime() { return (Date.now() - startedAt) / 1000; },
  } as AudioContext;
  const triggerNote = vi.fn<AudioEngineApi['triggerNote']>();
  const ensureRunning = vi.fn(async () => ctx);
  const engine: AudioEngineApi = {
    getContext: () => ctx,
    ensureRunning,
    triggerNote,
    loadTrackInstrument: vi.fn(),
    updateTrackVolume: vi.fn(),
    updateTrackReverb: vi.fn(),
    previewSound: vi.fn(),
    loadCustomSample: vi.fn(),
    testAudio: vi.fn(),
    instrumentsRef: { current: new Map() },
  };
  const state = createInitialState();
  const track = state.pages[0]!.tracks[0]!;
  const stateRef: { current: SequencerState } = {
    current: {
      ...state,
      playMode,
      loopGroove,
      chainMode,
      stepsPerPage: 2,
      currentPageIndex: 1,
      pages: Array.from({ length: 3 }, (_, page) => ({
        id: `page-${page}`,
        name: `Page ${page + 1}`,
        tracks: [{ ...track, id: `track-${page}`, steps: [1, 2] }],
        sectionHeadings: [],
      })),
    },
  };
  const onPageAdvance = vi.fn((page: number) => { stateRef.current.currentPageIndex = page; });
  stateRef.current._onPageAdvance = onPageAdvance;
  const hook = renderHook(() => useTransport(stateRef, engine, { onEnded }));
  const noteIds = () => triggerNote.mock.calls.map(([track]) => track.id);
  return { ...hook, stateRef, ctx, ensureRunning, triggerNote, onPageAdvance, noteIds };
}

function tick(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

describe('useTransport', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('clears the scheduler and animation frame on unmount and submits no further notes', async () => {
    const clear = vi.spyOn(globalThis, 'clearInterval');
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame');
    const { result, unmount, triggerNote } = setupTransport();
    await act(() => result.current.play());
    tick(150);
    expect(triggerNote).toHaveBeenCalled();
    const count = triggerNote.mock.calls.length;
    unmount();
    tick(1_000);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(triggerNote).toHaveBeenCalledTimes(count);
  });

  it('does not start after unmount if audio was still resuming', async () => {
    const { result, unmount, ctx, ensureRunning, triggerNote } = setupTransport();
    let resume!: (ctx: AudioContext) => void;
    ensureRunning.mockReturnValueOnce(new Promise((resolve) => { resume = resolve; }));
    const play = result.current.play();
    unmount();
    resume(ctx);
    await play;
    tick(1_000);
    expect(triggerNote).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('plays all groove pages, shows the final step until it finishes, and ends once', async () => {
    const onEnded = vi.fn();
    const { result, noteIds, onPageAdvance } = setupTransport({ playMode: 'groove', loopGroove: false, onEnded });
    await act(() => result.current.play());
    tick(800);
    expect(noteIds()).toEqual(['track-0', 'track-0', 'track-1', 'track-1', 'track-2', 'track-2']);
    expect(result.current).toMatchObject({ isPlaying: true, currentPlayPage: 2, currentStep: 1, currentGlobalStep: 5 });
    expect(onEnded).not.toHaveBeenCalled();
    tick(1_000);
    expect(noteIds()).toHaveLength(6);
    expect(result.current).toMatchObject({ isPlaying: false, currentStep: -1, currentGlobalStep: -1 });
    expect(onEnded).toHaveBeenCalledTimes(1);
    expect(onPageAdvance).not.toHaveBeenCalled();
  });

  it('continues on the next page when shortening a groove past its cursor', async () => {
    const { result, stateRef, noteIds } = setupTransport({ playMode: 'groove' });
    const state = stateRef.current;
    state.bpm = 120;
    state.stepsPerPage = 16;
    for (const page of state.pages) page.tracks[0]!.steps = Array(16).fill(1);
    await act(() => result.current.play());
    tick(1700);
    expect(noteIds()).toEqual(Array(14).fill('track-0'));
    state.stepsPerPage = 8;
    for (const page of state.pages) page.tracks[0]!.steps.length = 8;
    tick(400);
    expect(noteIds()[14]).toBe('track-1');
  });

  it('loops the whole groove with chain off and the default loop setting', async () => {
    const onEnded = vi.fn();
    const { result, noteIds } = setupTransport({ playMode: 'groove', onEnded });
    await act(() => result.current.play());
    tick(900);
    expect(noteIds().slice(0, 7)).toEqual(['track-0', 'track-0', 'track-1', 'track-1', 'track-2', 'track-2', 'track-0']);
    expect(result.current).toMatchObject({ isPlaying: true, currentPlayPage: 0, currentGlobalStep: 0 });
    expect(onEnded).not.toHaveBeenCalled();
    act(() => result.current.stop());
  });

  it('seeks while stopped and while playing', async () => {
    const { result, triggerNote } = setupTransport({ playMode: 'groove' });
    act(() => result.current.seek(3));
    expect(result.current).toMatchObject({ currentPlayPage: 1, currentStep: 1, currentGlobalStep: 3 });
    expect(triggerNote).not.toHaveBeenCalled();

    await act(() => result.current.play());
    tick(105);
    expect(triggerNote.mock.calls[0]?.slice(0, 2)).toEqual([expect.objectContaining({ id: 'track-1' }), 2]);
    act(() => result.current.seek(0));
    tick(150);
    expect(triggerNote.mock.calls[1]?.slice(0, 2)).toEqual([expect.objectContaining({ id: 'track-0' }), 1]);
    act(() => result.current.stop());
  });

  it('keeps the groove cursor on groove → page and selects its page once', async () => {
    const { result, stateRef, onPageAdvance, triggerNote } = setupTransport({ playMode: 'groove' });
    await act(() => result.current.play());
    tick(610);
    expect(result.current.currentPlayPage).toBe(2);
    expect(stateRef.current.currentPageIndex).toBe(1);
    const count = triggerNote.mock.calls.length;

    stateRef.current.playMode = 'page';
    tick(365);

    expect(onPageAdvance.mock.calls).toEqual([[2]]);
    expect(stateRef.current.currentPageIndex).toBe(2);
    expect(triggerNote.mock.calls.slice(count).map(([track, velocity]) => [track.id, velocity]))
      .toEqual([['track-2', 2], ['track-2', 1], ['track-2', 2]]);
    expect(result.current.isPlaying).toBe(true);
  });

  it('continues from the selected page at the next step on page → groove', async () => {
    const { result, stateRef, onPageAdvance, triggerNote } = setupTransport();
    await act(() => result.current.play());
    tick(105);
    expect(triggerNote.mock.calls).toHaveLength(1);

    stateRef.current.currentPageIndex = 2;
    stateRef.current.playMode = 'groove';
    tick(145);

    expect(triggerNote.mock.calls[1]?.slice(0, 2)).toEqual([expect.objectContaining({ id: 'track-2' }), 2]);
    expect(result.current).toMatchObject({ currentPlayPage: 2, currentGlobalStep: 5 });
    expect(onPageAdvance).not.toHaveBeenCalled();
  });

  it.each([
    { before: 610, after: 150, velocity: 2, globalStep: 3 },
    { before: 750, after: 140, velocity: 1, globalStep: 2 },
  ])('clamps a removed groove cursor and keeps playing (shrinks at $before ms)', async ({ before, after, velocity, globalStep }) => {
    const onEnded = vi.fn();
    const { result, stateRef, triggerNote } = setupTransport({ playMode: 'groove', loopGroove: false, onEnded });
    await act(() => result.current.play());
    tick(before);
    expect(result.current.currentPlayPage).toBe(2);
    const count = triggerNote.mock.calls.length;

    stateRef.current.pages = stateRef.current.pages.slice(0, 2);
    tick(after);

    expect(triggerNote.mock.calls[count]?.slice(0, 2)).toEqual([expect.objectContaining({ id: 'track-1' }), velocity]);
    expect(result.current).toMatchObject({ isPlaying: true, currentPlayPage: 1, currentGlobalStep: globalStep });
    expect(onEnded).not.toHaveBeenCalled();
  });

  it.each(['page', 'groove'] as const)('ends %s playback once when no pages remain', async (playMode) => {
    const onEnded = vi.fn();
    const { result, stateRef, triggerNote } = setupTransport({ playMode, loopGroove: false, onEnded });
    const clear = vi.spyOn(globalThis, 'clearInterval');
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame');
    await act(() => result.current.play());
    tick(750);
    expect(result.current.isPlaying).toBe(true);
    const count = triggerNote.mock.calls.length;

    stateRef.current.pages = [];
    tick(25);

    expect(result.current).toMatchObject({ isPlaying: false, currentGlobalStep: -1 });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
    tick(1_000);
    expect(triggerNote).toHaveBeenCalledTimes(count);
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it.each(['page', 'groove'] as const)('waits for the audio clock before showing the %s playhead', async (playMode) => {
    const { result, triggerNote } = setupTransport({ playMode });
    await act(() => result.current.play());
    tick(80);
    expect(triggerNote).toHaveBeenCalledTimes(1);
    expect(result.current.currentGlobalStep).toBe(-1);
    tick(35);
    expect(result.current.currentGlobalStep).toBe(playMode === 'page' ? 2 : 0);
  });

  it('selects the target page when seeking in page mode', async () => {
    const { result, stateRef, onPageAdvance, triggerNote } = setupTransport();
    act(() => result.current.seek(5));

    expect(onPageAdvance.mock.calls).toEqual([[2]]);
    expect(stateRef.current.currentPageIndex).toBe(2);
    await act(() => result.current.play());
    tick(115);

    expect(triggerNote.mock.calls[0]?.slice(0, 2)).toEqual([expect.objectContaining({ id: 'track-2' }), 2]);
    expect(result.current.currentGlobalStep).toBe(5);
  });

  it.each([
    { chainMode: false, pages: ['track-1', 'track-1', 'track-1', 'track-1'], advances: [] },
    { chainMode: true, pages: ['track-1', 'track-1', 'track-2', 'track-2'], advances: [[2], [0]] },
  ])('preserves paged playback with chain=$chainMode', async ({ chainMode, pages, advances }) => {
    const { result, noteIds, onPageAdvance } = setupTransport({ chainMode, loopGroove: false });
    await act(() => result.current.play());
    tick(425);
    expect(noteIds()).toEqual(pages);
    expect(onPageAdvance.mock.calls).toEqual(advances);
    expect(result.current.isPlaying).toBe(true);
    act(() => result.current.stop());
  });
});

it('initializes the playback options and applies both reducer actions', () => {
  expect(createInitialState()).toMatchObject({ playMode: 'page', loopGroove: true });
  const state = createNewPatternState();
  expect(state).toMatchObject({ playMode: 'page', loopGroove: true });
  const groove = sequencerReducer(state, { type: 'SET_PLAY_MODE', playMode: 'groove' });
  expect(sequencerReducer(groove, { type: 'SET_LOOP_GROOVE', loopGroove: false }))
    .toMatchObject({ playMode: 'groove', loopGroove: false });
});

describe('when pages move while the groove plays', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** Plays Cat, of five pages named by their ids, in a history like the app's. A page has two steps. */
  async function setup(mode: 'chain' | 'loop' | 'endless', pages = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve']) {
    const { result, stateRef, triggerNote, ctx } = setupTransport();
    const track = stateRef.current.pages[0]!.tracks[0]!;
    const groove = (ids: string[]) => ids.map((id) => ({ id, name: id, tracks: [{ ...track, id, steps: [1, 2] }], sectionHeadings: [] }));
    let hist: HistoryState = {
      past: [], future: [],
      present: { ...stateRef.current, pages: groove(pages), currentPageIndex: pages.indexOf('Cat') },
    };
    // In Vertical this is the page that plays, or the tab that was pressed.
    let current = hist.present.currentPageIndex;
    const update = (next: HistoryState) => {
      const id = hist.present.pages[current]?.id;
      const moved = next.present.pages.findIndex((page) => page.id === id);
      if (moved >= 0) current = moved;
      hist = next;
      stateRef.current = {
        ...next.present, chainMode: mode === 'chain', playMode: mode === 'endless' ? 'groove' : 'page',
        get currentPageIndex() { return Math.min(current, next.present.pages.length - 1); },
        _onPageAdvance: (page) => { current = page; },
      };
    };
    update(hist);
    const apply = (action: Parameters<typeof historyReducer>[1]) => update(historyReducer(hist, action));
    if (mode === 'endless') act(() => result.current.seek(current * 2));
    await act(() => result.current.play());
    const names = () => hist.present.pages.map(({ id }) => id);
    return {
      result,
      remove: (id: string) => apply({ type: 'REMOVE_PAGE', pageIndex: names().indexOf(id) }),
      undo: () => apply({ type: 'UNDO' }),
      redo: () => apply({ type: 'REDO' }),
      tab: (id: string) => { current = names().indexOf(id); },
      replace: (ids: string[]) => { update({ ...hist, present: { ...hist.present, pages: groove(ids) } }); },
      /** Stops after the pass that queues this many steps. */
      queue: (count: number) => { while (triggerNote.mock.calls.length < count) tick(25); },
      pass: () => tick(25),
      /** The first steps it played, each as its page and step number. */
      steps: (count: number) => {
        while (triggerNote.mock.calls.length < count) tick(25);
        return triggerNote.mock.calls.slice(0, count).map(([{ id }, step]) => `${id}${step}`).join(' ');
      },
      /** No step is early, late or missing. */
      even: () => {
        const times = triggerNote.mock.calls.map(([, , time]) => time);
        times.slice(1).forEach((time, index) => { expect(time - times[index]!).toBeCloseTo(0.125); });
        expect(times.at(-1)! - ctx.currentTime).toBeGreaterThan(0);
      },
    };
  }
  type Groove = Awaited<ReturnType<typeof setup>>;

  /** One step of Cat is queued, or both are and the next page's aren't. A pass later the transport has seen it move on. */
  const MOMENTS: [string, (groove: Groove) => void, boolean][] = [
    ['mid-bar', (groove) => groove.queue(1), false],
    ['as the last step is queued', (groove) => groove.queue(2), true],
    ['a pass after the last step is queued', (groove) => { groove.queue(2); groove.pass(); }, true],
  ];

  describe.each(MOMENTS)('%s', (_, reach, queued) => {
    const ALL = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve'];
    const onward = 'Cat1 Cat2 Dan1 Dan2 Eve1 Eve2';
    const loop = 'Cat1 Cat2 Cat1 Cat2 Cat1 Cat2';

    it.each([['chain', onward], ['endless', onward], ['loop', loop]] as const)('%s goes on when an earlier page is removed, or comes back', async (mode, expected) => {
      const removed = await setup(mode);
      reach(removed);
      removed.remove('Ann');
      expect(removed.steps(6)).toBe(expected);
      removed.even();

      const undone = await setup(mode);
      undone.remove('Ann');
      reach(undone);
      undone.undo();
      expect(undone.steps(6)).toBe(expected);
      undone.even();

      const redone = await setup(mode);
      redone.remove('Ann');
      redone.undo();
      reach(redone);
      redone.redo();
      expect(redone.steps(6)).toBe(expected);
      redone.even();
    });

    it.each(['chain', 'endless'] as const)('%s skips only the next page when that goes, and plays it when it comes back', async (mode) => {
      const removed = await setup(mode);
      reach(removed);
      removed.remove('Dan');
      expect(removed.steps(4)).toBe('Cat1 Cat2 Eve1 Eve2');

      const undone = await setup(mode);
      undone.remove('Dan');
      reach(undone);
      undone.undo();
      // Once Cat has ended, Eve is next, wherever it is by then.
      expect(undone.steps(4)).toBe(queued ? 'Cat1 Cat2 Eve1 Eve2' : 'Cat1 Cat2 Dan1 Dan2');

      const redone = await setup(mode);
      redone.remove('Dan');
      redone.undo();
      reach(redone);
      redone.redo();
      expect(redone.steps(4)).toBe('Cat1 Cat2 Eve1 Eve2');
    });

    it.each(['chain', 'endless'] as const)('%s goes on with the page after the playing one when that goes', async (mode) => {
      const expected = queued ? 'Cat1 Cat2 Dan1 Dan2 Eve1' : 'Cat1 Dan2 Eve1 Eve2 Ann1';
      const removed = await setup(mode);
      reach(removed);
      removed.remove('Cat');
      expect(removed.steps(5)).toBe(expected);

      const redone = await setup(mode);
      redone.remove('Cat');
      redone.undo();
      redone.tab('Cat');
      reach(redone);
      redone.redo();
      expect(redone.steps(5)).toBe(expected);
    });

    it('loop takes the page after the playing one when that goes', async () => {
      const groove = await setup('loop');
      reach(groove);
      groove.remove('Cat');
      expect(groove.steps(5)).toBe(queued ? 'Cat1 Cat2 Dan1 Dan2 Dan1' : 'Cat1 Dan2 Dan1 Dan2 Dan1');
    });

    it.each(['chain', 'loop'] as const)('%s takes a tab pressed in the same moment', async (mode) => {
      // Removing Ann puts Dan where Cat was, and Eve where Dan was.
      for (const tab of ['Bob', 'Dan', 'Eve']) {
        const groove = await setup(mode);
        reach(groove);
        groove.remove('Ann');
        groove.tab(tab);
        expect(groove.steps(queued ? 4 : 2)).toBe(queued ? `Cat1 Cat2 ${tab}1 ${tab}2` : `Cat1 ${tab}2`);
        groove.even();
      }
    });

    it.each(['chain', 'loop'] as const)('%s plays the page again when its own tab is pressed', async (mode) => {
      for (const remove of [false, true]) {
        const groove = await setup(mode);
        reach(groove);
        if (remove) groove.remove('Ann');
        groove.tab('Cat');
        const again = queued || mode === 'loop';
        expect(groove.steps(4)).toBe(again ? 'Cat1 Cat2 Cat1 Cat2' : 'Cat1 Cat2 Dan1 Dan2');
      }
    });

    it('endless goes on whichever tab is pressed', async () => {
      const groove = await setup('endless');
      reach(groove);
      groove.remove('Ann');
      groove.tab('Eve');
      expect(groove.steps(6)).toBe(onward);
    });

    it.each(['chain', 'loop', 'endless'] as const)('%s keeps its place when another groove replaces this one', async (mode) => {
      const groove = await setup(mode);
      reach(groove);
      groove.replace(ALL.map((name) => name.toUpperCase()));
      const next = mode === 'loop' ? 'CAT' : 'DAN';
      expect(groove.steps(4)).toBe(queued ? `Cat1 Cat2 ${next}1 ${next}2` : `Cat1 CAT2 ${next}1 ${next}2`);
    });
  });

  it('says which page is heard after the pages move', async () => {
    const groove = await setup('chain');
    groove.queue(2);
    tick(50);
    groove.remove('Ann');
    expect(groove.result.current).toMatchObject({ currentPageId: 'Cat', currentPlayPage: 2 });
  });
});
