// SPDX-License-Identifier: MIT
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createRef, StrictMode, useState } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getKitBaseUrl } from '../audio/customKits.js';
import { serializeProject } from '../state/projectSerializer.js';
import { createInitialState, createNewPatternState } from '../state/sequencerReducer.js';
import { encodeState } from '../state/shareCodec.js';
import { DrumletPlayer, GrooveError, type DrumletPlayerHandle, type GrooveInput } from './index.js';
import { loadStockRhythms } from './resolveGroove.js';

const audio = vi.hoisted(() => {
  const context = {
    get currentTime() { return Date.now() / 1000; },
  };
  return {
    getContext: () => context,
    ensureRunning: vi.fn(async () => context),
    stopAudio: vi.fn(),
    dispose: vi.fn(),
    loadTrackInstrument: vi.fn(async () => ({})),
    triggerNote: vi.fn(),
    instrumentsRef: { current: new Map() },
  };
});
const useAudioEngine = vi.hoisted(() => vi.fn(() => audio));
vi.mock('../audio/useAudioEngine.js', async () => {
  const { useLayoutEffect } = await import('react');
  return { useAudioEngine: () => {
    const engine = useAudioEngine();
    useLayoutEffect(() => () => engine.dispose(), [engine]);
    return engine;
  } };
});

const loadNotation = vi.hoisted(() => vi.fn(async () => ({
  default: ({ currentGlobalStep, layout, firstPage }: { currentGlobalStep: number; layout: string; firstPage: number }) => (
    <div className="test-notation">{layout} score from page {firstPage}, step {currentGlobalStep}</div>
  ),
})));
vi.mock('../components/notationPrefetch.js', () => ({ loadNotation }));

const groove = 'country-shuffle';
const share = encodeState(createNewPatternState())!;
const project = serializeProject(createNewPatternState());
const playKey = (container: HTMLElement) => container.querySelector<HTMLButtonElement>('.drumlet-player-play-btn');
async function readyKey(container: HTMLElement) {
  return waitFor(() => {
    const button = playKey(container);
    expect(button).not.toBeNull();
    return button!;
  }, { timeout: 5000 });
}

describe('DrumletPlayer', () => {
  beforeAll(async () => { await loadStockRhythms(); });

  beforeEach(() => {
    vi.clearAllMocks();
    audio.loadTrackInstrument.mockReset();
  });

  it('has one keycap and no transport bar in minimal chrome', async () => {
    const { container } = render(<DrumletPlayer groove={groove} chrome="minimal" />);
    await readyKey(container);
    expect(container.querySelectorAll('.drumlet-player-play-btn')).toHaveLength(1);
    expect(container.querySelector('.transport-bar')).toBeNull();
    expect(loadNotation).not.toHaveBeenCalled();
    expect(audio.ensureRunning).not.toHaveBeenCalled();
  });

  it('defaults to grid without audio or notation in none chrome', async () => {
    const ref = createRef<DrumletPlayerHandle>();
    const onReady = vi.fn();
    const { container } = render(<DrumletPlayer groove={groove} chrome="none" onReady={onReady} ref={ref} />);
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(container.querySelector('.endless-grid')).not.toBeNull();
    expect(container.querySelector('.drumlet-player-play-btn')).toBeNull();
    await ref.current?.play();
    ref.current?.stop();
    ref.current?.seek(5);
    expect(useAudioEngine).not.toHaveBeenCalled();
    expect(loadNotation).not.toHaveBeenCalled();
  });

  it('renders requested notation in none chrome without transport or audio', async () => {
    const { container } = render(<DrumletPlayer groove={groove} chrome="none" display="notation" />);
    expect(await screen.findByText('endless score from page 0, step -1')).toBeTruthy();
    expect(container.querySelector('.endless-grid, .transport-bar, .drumlet-player-play-btn')).toBeNull();
    expect(useAudioEngine).not.toHaveBeenCalled();
  });

  it.each<[string, () => GrooveInput, () => GrooveInput]>([
    ['stock', () => ({ stock: groove }), () => ({ stock: groove })],
    ['share', () => ({ share }), () => ({ share })],
    ['project', () => structuredClone(project), () => {
      const { version, ...fields } = structuredClone(project);
      return { ...fields, version };
    }],
  ])('keeps playing when a host recreates an equal %s input', async (_, first, next) => {
    const ref = createRef<DrumletPlayerHandle>();
    const onReady = vi.fn();
    const onStop = vi.fn();
    const updatedReady = vi.fn();
    const updatedStop = vi.fn();
    const element = (input: GrooveInput, updated = false) => (
      <DrumletPlayer groove={input} ref={ref} chrome="minimal"
        bpm={updated ? 94 : 120} view={updated ? 'paged' : 'endless'} display={updated ? 'notation' : 'grid'}
        onReady={updated ? updatedReady : onReady} onStop={updated ? updatedStop : onStop}
      />
    );
    const { container, rerender } = render(element(first()));
    const key = await readyKey(container);
    await act(async () => ref.current!.play());
    await act(async () => rerender(element(next(), true)));
    expect(playKey(container)).toBe(key);
    expect(key.getAttribute('aria-label')).toBe('Stop');
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onStop).not.toHaveBeenCalled();
    expect(updatedReady).not.toHaveBeenCalled();
    expect(updatedStop).not.toHaveBeenCalled();
    expect(audio.dispose).not.toHaveBeenCalled();
  });

  it('keeps playing when each step updates host state with an inline share input', async () => {
    const ref = createRef<DrumletPlayerHandle>();
    const onReady = vi.fn();
    function Host() {
      const [step, setStep] = useState(-1);
      return (
        <DrumletPlayer
          groove={{ share }}
          ref={ref}
          chrome="minimal"
          className={`host-step-${step}`}
          onReady={onReady}
          onStep={setStep}
        />
      );
    }
    const { container } = render(<Host />);
    const key = await readyKey(container);
    vi.useFakeTimers();
    try {
      await act(async () => ref.current!.play());
      act(() => vi.advanceTimersByTime(140));
      expect(container.querySelector('.host-step-0')).not.toBeNull();
      act(() => vi.advanceTimersByTime(500));
      expect(container.firstElementChild?.className).toMatch(/\bhost-step-[1-9]\d*\b/);
      expect(playKey(container)).toBe(key);
      expect(key.getAttribute('aria-label')).toBe('Stop');
      expect(onReady).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reloads a changed stock groove and tears down its previous playback', async () => {
    const ref = createRef<DrumletPlayerHandle>();
    const onReady = vi.fn();
    const onStop = vi.fn();
    const element = (stock: string) => (
      <DrumletPlayer groove={{ stock }} ref={ref} onReady={onReady} onStop={onStop} chrome="minimal" />
    );
    const { container, rerender } = render(element(groove));
    const first = await readyKey(container);
    await act(async () => ref.current!.play());
    rerender(element('rock-basic-8ths'));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(2));
    expect(container.querySelectorAll('.step-cell')).toHaveLength(256);
    const next = playKey(container);
    expect(next).not.toBe(first);
    expect(next?.getAttribute('aria-label')).toBe('Play');
    expect(audio.dispose).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('uses the last of two rapid groove changes and recovers from invalid input', async () => {
    const onReady = vi.fn();
    const onError = vi.fn();
    const updatedError = vi.fn();
    const element = (input: GrooveInput, reportError = onError) => (
      <DrumletPlayer groove={input} chrome="none" onReady={onReady} onError={reportError} />
    );
    const { container, rerender } = render(element(groove));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));

    const invalid = { share: 'bad-code' };
    rerender(element(invalid));
    rerender(element(project));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(2));
    expect(container.querySelectorAll('.step-cell')).toHaveLength(48);
    expect(onError).not.toHaveBeenCalled();

    rerender(element(invalid, updatedError));
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid groove share code.');
    await waitFor(() => expect(updatedError).toHaveBeenCalledTimes(1));
    expect(onError).not.toHaveBeenCalled();
    rerender(element({ stock: groove }));
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(3));
    expect(container.querySelectorAll('.step-cell')).toHaveLength(96);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each<[string, GrooveInput, GrooveError['code']]>([
    ['garbage share', { share: 'bad-code' }, 'invalid'],
    ['empty project', serializeProject({ ...createInitialState(), pages: [] }), 'empty'],
  ])('renders an error for %s without mounting audio', async (_, input, code) => {
    const onError = vi.fn();
    const { container } = render(<DrumletPlayer groove={input} onError={onError} />);
    await screen.findByRole('alert');
    expect(container.querySelector('.drumlet-player-empty')).not.toBeNull();
    await waitFor(() => expect(onError).toHaveBeenCalledExactlyOnceWith(expect.any(GrooveError)));
    expect(onError.mock.calls[0]?.[0]).toMatchObject({ code });
    expect(useAudioEngine).not.toHaveBeenCalled();
  });

  it('sets the theme and host class on the player root', async () => {
    const { container } = render(<DrumletPlayer groove={groove} theme="dark" className="host-class" />);
    await readyKey(container);
    expect(container.firstElementChild?.matches('.drumlet-player.host-class[data-theme="dark"]')).toBe(true);
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('stops the first player when the second takes playback', async () => {
    const onStop = vi.fn();
    const onPlay = vi.fn();
    const onPlayA = vi.fn();
    const a = render(<DrumletPlayer groove={groove} chrome="minimal" onPlay={onPlayA} onStop={onStop} />);
    const b = render(<DrumletPlayer groove={groove} chrome="minimal" onPlay={onPlay} />);
    const keyA = await readyKey(a.container);
    const keyB = await readyKey(b.container);
    fireEvent.click(keyA);
    await waitFor(() => expect(onPlayA).toHaveBeenCalledTimes(1));
    fireEvent.click(keyB);
    await waitFor(() => expect(onPlay).toHaveBeenCalledTimes(1));
    expect(keyB.getAttribute('aria-label')).toBe('Stop');
    expect(keyA.getAttribute('aria-label')).toBe('Play');
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(audio.stopAudio).toHaveBeenCalledTimes(1);
  });

  it('deactivates audio on stop and reactivates on immediate replay', async () => {
    const ref = createRef<DrumletPlayerHandle>();
    const { container } = render(<DrumletPlayer groove={groove} ref={ref} chrome="minimal" />);
    const key = await readyKey(container);
    await act(async () => ref.current!.play());
    await act(async () => {
      ref.current!.stop();
      await ref.current!.play();
    });
    expect(audio.stopAudio).toHaveBeenCalledTimes(1);
    expect(audio.ensureRunning).toHaveBeenCalledTimes(4);
    expect(key.getAttribute('aria-label')).toBe('Stop');
  });

  it('does not start an older request after another player claims during sample loading', async () => {
    let finishLoad!: () => void;
    const pending = new Promise<void>(resolve => { finishLoad = resolve; });
    audio.loadTrackInstrument.mockImplementationOnce(async () => { await pending; return {}; });
    const onPlayA = vi.fn();
    const onPlayB = vi.fn();
    const a = render(<DrumletPlayer groove={groove} onPlay={onPlayA} />);
    const b = render(<DrumletPlayer groove={groove} onPlay={onPlayB} />);
    const keyA = await readyKey(a.container);
    const keyB = await readyKey(b.container);
    fireEvent.click(keyA);
    await waitFor(() => expect(audio.loadTrackInstrument).toHaveBeenCalled());
    fireEvent.click(keyB);
    expect(keyA.getAttribute('aria-label')).toBe('Play');
    await act(async () => finishLoad());
    await waitFor(() => expect(onPlayB).toHaveBeenCalledTimes(1));
    expect(onPlayA).not.toHaveBeenCalled();
  });

  it('does not start queued kit loads after their player unmounts', async () => {
    let finishLoad!: () => void;
    const pending = new Promise<void>(resolve => { finishLoad = resolve; });
    audio.loadTrackInstrument.mockImplementation(async () => { await pending; return {}; });
    const first = render(<DrumletPlayer groove={groove} />);
    const second = render(<DrumletPlayer groove={groove} />);
    const firstKey = await readyKey(first.container);
    const secondKey = await readyKey(second.container);

    try {
      fireEvent.click(firstKey);
      await waitFor(() => expect(audio.loadTrackInstrument).toHaveBeenCalled());
      const firstLoads = audio.loadTrackInstrument.mock.calls.length;
      fireEvent.click(secondKey);
      await waitFor(() => expect(audio.ensureRunning).toHaveBeenCalledTimes(2));
      second.unmount();
      await act(async () => finishLoad());
      expect(audio.loadTrackInstrument).toHaveBeenCalledTimes(firstLoads);
    } finally {
      await act(async () => finishLoad());
    }
  });

  it('releases playback on a load error and allows retry', async () => {
    const error = new Error('Missing sample');
    audio.loadTrackInstrument.mockRejectedValueOnce(error);
    const onError = vi.fn();
    const onPlay = vi.fn();
    const ref = createRef<DrumletPlayerHandle>();
    const { container } = render(<DrumletPlayer groove={groove} ref={ref} onPlay={onPlay} onError={onError} />);
    const key = await readyKey(container);
    await act(async () => { await expect(ref.current!.play()).rejects.toBe(error); });
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(key.getAttribute('aria-label')).toBe('Play');
    await act(async () => ref.current!.play());
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it('seeks to a global step, reports it and stops scheduling on unmount', async () => {
    const ref = createRef<DrumletPlayerHandle>();
    const onStep = vi.fn();
    const onReady = vi.fn();
    const onStop = vi.fn();
    const { unmount } = render(<DrumletPlayer groove={groove} onStep={onStep} onReady={onReady} onStop={onStop} ref={ref} />);
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    vi.useFakeTimers();
    try {
      await act(async () => {
        ref.current?.seek(8);
        await ref.current?.play();
      });
      act(() => vi.advanceTimersByTime(140));
      expect(onStep.mock.calls[0]).toEqual([8]);
      expect(audio.triggerNote).toHaveBeenCalled();
      const scheduled = audio.triggerNote.mock.calls.length;
      await act(async () => unmount());
      expect(audio.dispose).toHaveBeenCalledTimes(1);
      expect(onStop).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1000));
      expect(audio.triggerNote).toHaveBeenCalledTimes(scheduled);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops at the end of the whole groove when Loop is off', async () => {
    const ref = createRef<DrumletPlayerHandle>();
    const onStop = vi.fn();
    const { container } = render(<DrumletPlayer groove={groove} bpm={300} onStop={onStop} ref={ref} />);
    const key = await readyKey(container);
    const toolbar = within(container.querySelector<HTMLElement>('.transport-bar')!);
    fireEvent.click(toolbar.getByRole('button', { name: 'Loop' }));
    vi.useFakeTimers();
    try {
      await act(async () => ref.current!.play());
      act(() => vi.advanceTimersByTime(5000));
      expect(onStop).toHaveBeenCalledTimes(1);
      expect(audio.stopAudio).toHaveBeenCalledTimes(1);
      expect(key.getAttribute('aria-label')).toBe('Play');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('loads a custom kit base only when starting audio and restores the default', async () => {
    const defaultBase = getKitBaseUrl();
    const observed = new Set<string>();
    audio.loadTrackInstrument.mockImplementation(async () => {
      observed.add(getKitBaseUrl());
      return {};
    });
    const ref = createRef<DrumletPlayerHandle>();
    const { container } = render(<DrumletPlayer groove={groove} assetBaseUrl="/embed-assets/" ref={ref} />);
    await readyKey(container);
    expect(getKitBaseUrl()).toBe(defaultBase);
    await act(async () => ref.current?.play());
    expect(observed).toEqual(new Set(['/embed-assets/kits/']));
    expect(getKitBaseUrl()).toBe(defaultBase);
  });

  it('has full chrome by default and switches grid, notation and pages', async () => {
    const { container } = render(<DrumletPlayer groove={groove} bpm={94} />);
    await readyKey(container);
    const toolbar = within(container.querySelector<HTMLElement>('.transport-bar')!);
    const loop = toolbar.getByRole('button', { name: 'Loop' });
    expect(container.firstElementChild?.getAttribute('data-theme')).toBe('light');
    expect(container.querySelectorAll('.endless-page-heading').length).toBeGreaterThan(1);
    expect(toolbar.getByRole('slider', { name: 'Tempo (BPM)' }).getAttribute('aria-valuenow')).toBe('94');
    expect(loop.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(loop);
    expect(loop.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toolbar.getByRole('button', { name: 'Paged' }));
    expect(container.querySelectorAll('.endless-page-heading')).toHaveLength(1);
    fireEvent.click(within(container.querySelector<HTMLElement>('.drumlet-player-pages')!).getByRole('button', { name: 'Bar 2' }));
    expect(container.querySelector('.endless-page-heading')?.textContent).toBe('Bar 2');
    expect(container.querySelector('.step-cell')?.getAttribute('aria-label')).toContain(', bar 2 beat 1, step 1,');
    fireEvent.click(toolbar.getByRole('button', { name: 'Notation' }));
    expect(await screen.findByText('wrapped score from page 1, step -1')).toBeTruthy();
    fireEvent.click(toolbar.getByRole('button', { name: 'Endless' }));
    expect(await screen.findByText('endless score from page 0, step -1')).toBeTruthy();
    fireEvent.click(toolbar.getByRole('button', { name: 'Grid' }));
    expect(container.querySelectorAll('.endless-page-heading').length).toBeGreaterThan(1);
  });
});

describe('full view', () => {
  // Role queries take seconds in a page with this many pads.
  const find = <T extends HTMLElement>(selector: string) => waitFor(() => {
    const element = document.querySelector<T>(selector);
    expect(element).not.toBeNull();
    return element!;
  });
  const openButton = () => document.querySelector<HTMLElement>('.drumlet-player-full-view-btn');
  const closeButton = () => find<HTMLButtonElement>('.full-view-close-btn');
  const dialog = () => document.querySelector('dialog');

  beforeAll(async () => {
    await loadStockRhythms();
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) { this.open = true; },
      close(this: HTMLDialogElement) {
        if (!this.open) return;
        this.open = false;
        setTimeout(() => this.dispatchEvent(new Event('close')));
      },
    });
    Element.prototype.scrollTo = () => {};
  });
  beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }); });

  it.each([{ fullView: false }, { chrome: 'none' }] as const)('has no button with %j', async props => {
    const { container } = render(<DrumletPlayer groove={groove} {...props} />);
    await waitFor(() => expect(container.querySelector('.endless-grid')).not.toBeNull());
    expect(openButton()).toBeNull();
    expect(dialog()).toBeNull();
  });

  it.each(['full', 'minimal'] as const)('opens over a playing %s player and closes without a play or stop', async chrome => {
    const onPlay = vi.fn();
    const onStop = vi.fn();
    const { container } = render(<DrumletPlayer groove={groove} chrome={chrome} onPlay={onPlay} onStop={onStop} />);
    fireEvent.click(await readyKey(container));
    await waitFor(() => expect(onPlay).toHaveBeenCalledTimes(1));

    for (let round = 0; round < 2; round++) {
      fireEvent.click(openButton()!);
      const close = await closeButton();
      expect(document.activeElement).toBe(close);
      expect(container.contains(dialog())).toBe(true);
      expect(container.querySelector<HTMLElement>('.endless-track-row .endless-track-page')!.style.width).not.toBe('');
      fireEvent.click(close);
      await waitFor(() => expect(dialog()).toBeNull());
      expect(document.activeElement).toBe(openButton());
    }
    await waitFor(() => expect([...container.querySelectorAll<HTMLElement>('.endless-track-page')]
      .every(({ style }) => !style.width && !style.height)).toBe(true));
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onStop).not.toHaveBeenCalled();
  });

  it('shares tempo, Loop and display with the player in the message', async () => {
    const { container } = render(<DrumletPlayer groove={groove} bpm={100} />);
    await readyKey(container);
    fireEvent.click(openButton()!);
    await closeButton();
    const messageTempo = container.querySelector('.drumlet-player-tempo [role=slider]')!;
    fireEvent.keyDown(await find('.full-view-tempo [role=slider]'), { key: 'ArrowUp' });
    fireEvent.click(await find('.full-view-loop-btn'));
    fireEvent.click(await find('.full-view-notation-btn'));
    expect(messageTempo.getAttribute('aria-valuenow')).toBe('100');

    fireEvent.click(await closeButton());
    await waitFor(() => expect(dialog()).toBeNull());
    expect(messageTempo.getAttribute('aria-valuenow')).toBe('101');
    expect(container.querySelector('.drumlet-player-loop-btn')!.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('.drumlet-player-notation-btn')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('closes when the groove changes or the player goes away, and survives Strict Mode', async () => {
    const element = (input: GrooveInput) => <StrictMode><DrumletPlayer groove={input} /></StrictMode>;
    const { container, rerender, unmount } = render(element(groove));
    await readyKey(container);
    fireEvent.click(openButton()!);
    await closeButton();
    await act(() => new Promise(resolve => setTimeout(resolve, 60)));
    expect(dialog()?.open).toBe(true);

    rerender(element(share));
    expect(dialog()).toBeNull();
    await readyKey(container);
    expect(container.querySelectorAll('.step-cell')).toHaveLength(48);
    fireEvent.click(openButton()!);
    await closeButton();
    unmount();
    expect(dialog()).toBeNull();
  });

  it('closes when the host turns it off, and gives the message its pads back', async () => {
    const { container, rerender } = render(<DrumletPlayer groove={groove} />);
    await readyKey(container);
    fireEvent.click(openButton()!);
    await closeButton();
    rerender(<DrumletPlayer groove={groove} fullView={false} />);
    expect(dialog()).toBeNull();
    expect(openButton()).toBeNull();
    const parked = () => [...container.querySelectorAll<HTMLElement>('.endless-track-page')].filter(({ style }) => style.contentVisibility);
    expect(parked().filter(({ style }) => style.contentVisibility === 'hidden')).toEqual([]);
    await waitFor(() => expect(parked()).toEqual([]));
  });

  it('opens the latest of two requests', async () => {
    render(<><DrumletPlayer groove={groove} /><DrumletPlayer groove={groove} /></>);
    await waitFor(() => expect(document.querySelectorAll('.drumlet-player-play-btn')).toHaveLength(2), { timeout: 5000 });
    const [first, second] = document.querySelectorAll<HTMLElement>('.drumlet-player-full-view-btn');
    fireEvent.click(first!);
    fireEvent.click(second!);
    await closeButton();
    await act(() => new Promise(resolve => setTimeout(resolve, 60)));
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(second!.closest('.drumlet-player')!.contains(dialog())).toBe(true);
  });
});
