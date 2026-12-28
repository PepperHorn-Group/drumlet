import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App.js';
import { createInitialState } from './state/sequencerReducer.js';

// The real audio engine, with a request for a sound that the test holds.
const audio = vi.hoisted(() => {
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  return { openedAt: 0, clicks: 0, notes: [] as number[], request: Promise.resolve() };
});

const param = { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
class Context {
  state = 'running';
  destination = {};
  outputLatency = 0;
  get currentTime() { return (Date.now() - audio.openedAt) / 1000; }
  resume = async () => {};
  suspend = async () => {};
  close = async () => {};
  createGain = () => ({ gain: { ...param }, connect() {}, disconnect() {} });
  createOscillator = () => ({ frequency: {}, connect() {}, start() { audio.clicks += 1; }, stop() {} });
}

vi.mock('smplr', () => {
  class Instrument {
    load = audio.request;
    output = { input: { gain: param }, addEffect() {}, setVolume() {}, sendEffect() {} };
    getGroupNames = () => ['kick'];
    start = ({ time }: { time: number }) => { audio.notes.push(time); };
    stop() {}
    disconnect() {}
  }
  class Reverb {
    input = { disconnect() {} };
    connect() {}
    ready = async () => this;
  }
  return { Sampler: Instrument, DrumMachine: Instrument, Soundfont: Instrument, Reverb };
});
vi.mock('./components/NotationBoundary.js', () => ({ default: () => null }));
vi.mock('./components/notationPrefetch.js', () => ({ prefetchNotation: async () => undefined, shouldPrefetchOnIdle: () => false }));

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const one = (selector: string) => document.querySelector<HTMLElement>(selector);
const announced = () => one('.plugin-announcer')?.textContent;
const locked = () => one('.page-tab')!.closest('[inert]') !== null;

/** Presses Start while the only sound of the groove is still loading. */
async function startWhileLoading() {
  let finish = () => {};
  audio.request = new Promise((resolve) => { finish = resolve; });
  const state = createInitialState();
  const page = state.pages[0]!;
  const steps = Array.from({ length: 16 }, (_, step) => step % 4 === 0 ? 3 : 0);
  page.tracks = [{ ...page.tracks[0]!, sourceType: 'drumMachine', instrument: 'TR-808', group: 'kick', mute: false, solo: false, steps }];
  Object.assign(state, { bpm: 120, stepValue: '1/16', stepsPerPage: 16, swing: 0, humanize: 0, chainMode: false, pages: [page] });
  localStorage.setItem('drumlet-state-v2', JSON.stringify(state));
  render(<App />);
  await act(async () => { fireEvent.click(one('.audio-start-btn')!); });
  await wait(100);
  await act(async () => { fireEvent.click([...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Plugins')!); });
  await act(async () => { fireEvent.click(one('.plugin-start-btn')!); });
  return () => act(async () => { finish(); });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.clear();
  Object.assign(audio, { openedAt: Date.now(), clicks: 0, notes: [] });
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('counts in once a sound that was already loading is there, and plays it', async () => {
  const finish = await startWhileLoading();
  await wait(7_000);
  expect(audio.clicks).toBe(0);
  expect(one('.challenge-bar')!.textContent).toContain('Getting ready…');
  expect(announced()).toBe('Getting ready…');
  await finish();
  await wait(200);
  expect(audio.clicks).toBe(6);
  expect(one('.challenge-bar')!.textContent).not.toContain('Getting ready…');
  await wait(6_500);
  expect(audio.notes).toHaveLength(4);
  expect(one('.plugin-results')).not.toBeNull();
});

it('gives the settings back when the sound never comes', async () => {
  await startWhileLoading();
  await wait(20_500);
  expect(one('.plugin-error')!.textContent).toContain('sounds didn’t load');
  expect(locked()).toBe(false);
  expect(audio.clicks).toBe(0);
});

it('can be stopped while it waits', async () => {
  const finish = await startWhileLoading();
  await wait(1_000);
  await act(async () => { fireEvent.click(one('.challenge-bar-stop-btn')!); });
  expect(locked()).toBe(false);
  expect(one('.plugin-start-btn')).not.toBeNull();
  await finish();
  await wait(25_000);
  expect(audio.clicks).toBe(0);
  expect(one('.plugin-error')).toBeNull();
});
