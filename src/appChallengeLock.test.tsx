import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.js';
import { createInitialState, type SequencerState } from './state/sequencerReducer.js';

const { audio } = vi.hoisted(() => {
  // The grid reads it while loading.
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  return { audio: { openedAt: 0, played: [] as { id: string; time: number }[], volume: vi.fn(), decode: vi.fn(async (_file: File) => ({})), startError: false } };
});

vi.mock('./audio/useAudioEngine.js', () => {
  const now = () => (Date.now() - audio.openedAt) / 1000;
  const gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
  const ctx = {
    get currentTime() { return now(); },
    destination: {},
    createGain: () => ({ gain, connect() {}, disconnect() {} }),
    createOscillator: () => ({ frequency: {}, connect() {}, start() {}, stop() {} }),
  };
  const engine = {
    getContext: () => ctx,
    ensureRunning: async () => {
      if (audio.startError) throw new Error('no audio');
      return ctx;
    },
    loadTrackInstrument: async () => ({}),
    loadCustomSample: audio.decode,
    previewSound: async () => {},
    triggerNote: ({ id }: { id: string }, _velocity: number, time: number) => { audio.played.push({ id, time }); },
    updateTrackVolume: audio.volume,
    instrumentsRef: { current: new Map() },
  };
  return { useAudioEngine: () => engine };
});
vi.mock('./components/NotationBoundary.js', () => ({ default: () => null }));
vi.mock('./components/notationPrefetch.js', () => ({
  prefetchNotation: async () => undefined,
  shouldPrefetchOnIdle: () => false,
}));

/** Two bars at 120 bpm. */
const COUNT_IN = 4_000;
const BAR = 2_000;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const press = (name: string) => fireEvent.click(one(`[aria-label="${name}"]`) ?? screen.getByText(name, { selector: 'button' }));
const key = (init: KeyboardEventInit) => fireEvent.keyDown(window, init);
const page = () => all('.page-tab').findIndex((tab) => tab.getAttribute('aria-pressed') === 'true');
const locked = () => one('.page-tab').closest('[inert]') !== null;
const result = () => one('.plugin-results')?.textContent;

/** The groove as the app saves it a second after a change. */
async function savedGroove() {
  await wait(1_000);
  return JSON.parse(localStorage.getItem('drumlet-state-v2')!) as SequencerState;
}

async function open(change: (state: SequencerState) => void = () => {}) {
  const state = createInitialState();
  const first = state.pages[0]!;
  first.tracks = first.tracks.slice(0, 2);
  first.tracks.forEach((track, index) => {
    Object.assign(track, { id: `track-${index}`, name: `Track ${index}`, mute: false, solo: false });
    track.steps = track.steps.map((_, step) => step % 4 === 0 ? 3 : 0);
  });
  Object.assign(state, {
    bpm: 120, stepValue: '1/16', stepsPerPage: 16, swing: 0, humanize: 0, chainMode: false,
    pages: [first, { ...structuredClone(first), id: 'second', name: 'Bar 2' }],
  });
  change(state);
  localStorage.setItem('drumlet-state-v2', JSON.stringify(state));
  render(<App />);
  await act(async () => { fireEvent.click(one('.audio-start-btn')); });
}

async function start(mode = 'Practice Follow') {
  await act(async () => { press('Plugins'); });
  fireEvent.click(all('.plugin-mode-card').find((card) => card.textContent?.includes(mode))!);
  await act(async () => { fireEvent.click(one('.plugin-start-btn')); });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  audio.openedAt = Date.now();
  audio.played = [];
  audio.volume.mockClear();
  audio.decode.mockReset().mockImplementation(async () => ({}));
  audio.startError = false;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the groove during a challenge', { timeout: 30_000 }, () => {
  it('can\'t be changed from the count-in until the score', async () => {
    await open();
    // Gives Undo something to undo, and the cell shortcuts a cell.
    fireEvent.click(one('.track-steps .step-cell'));
    const before = await savedGroove();
    await start();
    const tryEverything = () => {
      press('Endless');
      press('Paged');
      for (const button of all('.page-tabs button, .page-tabs select, .transport-bar button, .mobile-transport button')) {
        if (!button.matches('.page-tabs-view-controls *, [class*="play-btn"]')) fireEvent.click(button);
      }
      fireEvent.contextMenu(one('.page-tab'));
      fireEvent.change(one('.transport-bpm-slider'), { target: { value: '90' } });
      fireEvent.change(one('.steps-select-mobile-input'), { target: { value: '8' } });
      for (const cell of all('.track-steps .step-cell').slice(0, 3)) fireEvent.click(cell);
      for (const letter of ['z', 'y', 'x', 'v']) key({ key: letter, ctrlKey: true });
      key({ key: '2' });
      key({ code: 'ArrowRight', key: 'ArrowRight', shiftKey: true });
    };
    tryEverything();
    expect(page()).toBe(0);
    await wait(COUNT_IN + 500);
    tryEverything();
    expect(page()).toBe(0);
    expect(await savedGroove()).toEqual(before);
    await wait(BAR);
    expect(result()).toBeTruthy();
    expect(await savedGroove()).toEqual(before);
  });

  it('leaves only what doesn\'t change the groove to press or focus', async () => {
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), {
      mediaDevices: { getUserMedia: () => new Promise(() => {}) },
    }));
    await open();
    await act(async () => { press('Plugins'); });
    press('Audio');
    await act(async () => { fireEvent.click(one('.plugin-start-btn')); });
    const live = all('button, input, select, a, [tabindex="0"]').filter((control) => !control.closest('[inert]') && !control.matches(':disabled'));
    const names = new Set(live.map((control) => control.className.split(' ')[0]));
    expect([...names].sort()).toEqual([
      'challenge-bar-stop-btn', 'count-mode-btn', 'count-size-btn', 'full-view-open-btn', 'knob-body',
      'notation-toggle-btn', 'page-tabs-view-btn', 'track-expand-btn', 'track-mute-btn',
    ]);
    expect(live.filter((control) => control.matches('.knob-body')).every((knob) => knob.closest('.track-volume-knob'))).toBe(true);
    press('Endless');
    expect(one('.endless-grid .step-cell').closest('[inert]')).not.toBeNull();
    expect(one('.endless-grid').closest('[inert]')).toBeNull();
  });

  it('closes a sound picker that was open, so a track can\'t be removed there', async () => {
    await open();
    fireEvent.click(one('.track-name-btn'));
    expect(one('.sound-picker-remove-btn')).not.toBeNull();
    await start();
    await wait(COUNT_IN + 300);
    const remove = one('.sound-picker-remove-btn');
    if (remove) fireEvent.click(remove);
    expect(all('.mpc-pad')).toHaveLength(2);
  });

  it('scores the same page on Retry after a change of view and a page key', async () => {
    await open();
    await start();
    await wait(COUNT_IN + 200);
    press('Endless');
    await wait(100);
    press('Paged');
    key({ key: '2' });
    await wait(200);
    expect(page()).toBe(0);
    await wait(BAR);
    expect(result()).toBeTruthy();
    expect(page()).toBe(0);
  });

  it('shows the page that plays, whatever the view was, and goes back to the first one', async () => {
    await open();
    await start('Telephone');
    await wait(COUNT_IN + 300);
    expect(page()).toBe(0);
    press('Endless');
    await wait(BAR);
    press('Paged');
    await wait(50);
    expect(page()).toBe(1);
    press('Endless');
    await wait(BAR);
    expect(result()).toBeTruthy();
    expect(page()).toBe(0);
  });

  it('starts on the first page it plays, from the first beat on', async () => {
    await open((state) => { state.currentPageIndex = 1; });
    press('Endless');
    await start();
    press('Paged');
    await wait(COUNT_IN + 50);
    expect(page()).toBe(0);
    await wait(2 * BAR + 500);
    expect(result()).toBeTruthy();
    expect(page()).toBe(1);
  });

  it('is free again after Stop, Escape and the score', async () => {
    await open();
    for (const end of [
      () => fireEvent.click(one('.challenge-bar-stop-btn')),
      () => key({ key: 'Escape' }),
      () => key({ code: 'Space', key: ' ' }),
      () => wait(BAR),
    ]) {
      await start();
      expect(locked()).toBe(true);
      await wait(COUNT_IN + 500);
      expect(locked()).toBe(true);
      await act(async () => { await end(); });
      expect(locked()).toBe(false);
      press('Close');
      key({ key: '2' });
      expect(page()).toBe(1);
      key({ key: '1' });
    }
  });

  it('is free again when the microphone is refused', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), {
      mediaDevices: { getUserMedia: () => new Promise((_, refuse) => { setTimeout(() => refuse(new DOMException('', 'NotAllowedError')), 500); }) },
    }));
    await open();
    await act(async () => { press('Plugins'); });
    press('Audio');
    await act(async () => { fireEvent.click(one('.plugin-start-btn')); });
    expect(locked()).toBe(true);
    await wait(600);
    expect(one('.plugin-error')).not.toBeNull();
    expect(locked()).toBe(false);
  });

  it('is free again when the sound doesn\'t start', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open();
    audio.startError = true;
    await start();
    await wait(100);
    expect(one('.plugin-error').textContent).toContain('sound didn’t start');
    expect(locked()).toBe(false);
  });

  it('doesn\'t score a track whose sample file is gone, and says what to do', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open((state) => { Object.assign(state.pages[0]!.tracks[1]!, { sourceType: 'custom', customSampleName: 'Clap.wav' }); });
    await start();
    await wait(100);
    expect(one('.plugin-error').textContent).toContain('“Track 1” has no sound');
    expect(locked()).toBe(false);
    press('Close');
    expect(all('button').some((button) => button.textContent?.trim() === 'Pads')).toBe(true);
    fireEvent.click(all('.track-mute-btn')[1]!);
    await start();
    await wait(COUNT_IN + BAR + 500);
    expect(result()).toBeTruthy();
  });

  it('says in the settings that a muted track still counts', async () => {
    await open();
    await act(async () => { press('Plugins'); });
    expect(one('.plugin-setup-panel, .plugin-modal').textContent).toContain('mute during a run still counts');
  });

  it('silences a track that\'s muted during the run, and still scores it', async () => {
    await open();
    await start();
    await wait(COUNT_IN + 700);
    fireEvent.click(one('.track-mute-btn'));
    fireEvent.keyDown(one('.track-volume-knob .knob-body'), { key: 'ArrowDown' });
    expect(audio.volume).toHaveBeenCalledOnce();
    const mutedAt = (Date.now() - audio.openedAt) / 1000;
    await wait(BAR);
    const later = audio.played.filter(({ time }) => time > mutedAt + 0.2).map(({ id }) => id);
    expect(later).toEqual(['track-1', 'track-1']);
    expect(result()).toContain('8 misses');
  });
});

describe('a sample file dropped on a track', { timeout: 30_000 }, () => {
  const drop = (row = 0) => act(async () => {
    fireEvent.drop(all('.track-row')[row]!.querySelector('.track-controls')!, { dataTransfer: { files: [new File([], 'Clap.wav')], types: ['Files'] } });
  });
  const samples = async () => (await savedGroove()).pages.map(({ tracks }) => tracks.map((track) => track.customSampleName ?? null));
  const NONE = [[null, null], [null, null]];
  const notice = () => one('.drop-notice')?.textContent;
  /** Leaves the file decoding until it's called. */
  const holdDecoding = () => {
    let finish = () => {};
    audio.decode.mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve({}); }));
    return () => act(async () => { finish(); });
  };

  it('replaces the sound of the track', async () => {
    await open();
    await drop(1);
    expect(await samples()).toEqual([[null, 'Clap.wav'], [null, 'Clap.wav']]);
    expect(notice()).toBeUndefined();
  });

  it('is refused during a run, whenever it would have been decoded', async () => {
    await open();
    await start();
    await wait(COUNT_IN + 300);
    const decoded = holdDecoding();
    await drop();
    const said = notice();
    fireEvent.click(one('.challenge-bar-stop-btn'));
    await decoded();
    expect(await samples()).toEqual(NONE);
    expect(said).toContain('can’t change during a challenge');
    expect(notice()).toBe(said);
    await wait(6_000);
    expect(notice()).toBeUndefined();
  });

  it('isn\'t lost without a word when a run starts while it\'s decoded', async () => {
    await open();
    const decoded = holdDecoding();
    await drop();
    await start();
    await wait(500);
    await decoded();
    expect(notice()).toContain('“Clap.wav” wasn’t loaded, because a challenge started');
    await wait(COUNT_IN + BAR + 500);
    expect(result()).toBeTruthy();
    expect(notice()).toBeTruthy();
    expect(await samples()).toEqual(NONE);
  });

  it('goes to the track it was dropped on, wherever that is by then', async () => {
    await open();
    const decoded = holdDecoding();
    await drop(1);
    key({ key: '2' });
    fireEvent.click(one('.track-name-btn'));
    fireEvent.click(one('.sound-picker-remove-btn'));
    await decoded();
    expect(await samples()).toEqual([['Clap.wav'], ['Clap.wav']]);
  });

  it('says so when its track is gone', async () => {
    await open();
    const decoded = holdDecoding();
    await drop(0);
    fireEvent.click(one('.track-name-btn'));
    fireEvent.click(one('.sound-picker-remove-btn'));
    await decoded();
    expect(notice()).toContain('its track is gone');
    expect(await samples()).toEqual([[null], [null]]);
  });
});
