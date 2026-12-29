import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { flushSync } from 'react-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.js';
import { createInitialState, type SequencerState } from './state/sequencerReducer.js';
import { readViewMode, writeViewMode } from './state/viewMode.js';

const { transport } = vi.hoisted(() => ({
  transport: {
    state: undefined as SequencerState | undefined,
    position: { isPlaying: false, currentStep: -1, currentPlayPage: -1, currentGlobalStep: -1 },
    seek: vi.fn(),
    toggle: vi.fn(),
    stop: vi.fn(),
  },
}));

vi.mock('react-dom', { spy: true });

vi.mock('./audio/useTransport.js', () => ({
  useTransport: (ref: { current: SequencerState }) => {
    transport.state = ref.current;
    return { ...transport, ...transport.position };
  },
}));

vi.mock('./components/Grid.js', () => ({
  default: ({ currentStep }: { currentStep: number }) => (
    <div data-testid="paged-grid" data-step={currentStep} />
  ),
}));

vi.mock('./components/Library.js', () => ({ default: () => null }));

vi.mock('./components/NotationBoundary.js', () => ({
  default: ({ layout, currentGlobalStep }: { layout: string; currentGlobalStep: number }) => (
    <div data-testid="notation" data-layout={layout} data-step={currentGlobalStep} />
  ),
}));

vi.mock('./components/notationPrefetch.js', () => ({
  prefetchNotation: async () => undefined,
  shouldPrefetchOnIdle: () => false,
}));

function press(name: string) {
  fireEvent.click(document.querySelector(`button[aria-label="${name}"]`) ?? screen.getByText(name, { selector: 'button' }));
}

beforeEach(() => {
  localStorage.clear();
  transport.position = { isPlaying: false, currentStep: -1, currentPlayPage: -1, currentGlobalStep: -1 };
  const state = createInitialState();
  state.pages[0]!.tracks = state.pages[0]!.tracks.slice(0, 1);
  state.pages[0]!.tracks[0]!.steps[0] = 1;
  state.pages.push({ ...structuredClone(state.pages[0]!), id: 'second-bar' });
  localStorage.setItem('drumlet-state-v2', JSON.stringify(state));
});

describe('view preference', () => {
  it('defaults to Paged, accepts both modes, and ignores invalid or inaccessible storage', () => {
    expect(readViewMode()).toBe('paged');
    writeViewMode('endless');
    expect(readViewMode()).toBe('endless');
    writeViewMode('paged');
    expect(readViewMode()).toBe('paged');
    localStorage.setItem('drumlet-view-mode', 'unknown');
    expect(readViewMode()).toBe('paged');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readViewMode()).toBe('paged');
    expect(() => writeViewMode('endless')).not.toThrow();
  });
});

describe('App view mode', { timeout: 30_000 }, () => {
  it('wires playback and loop independently of chain mode and restores Endless on remount', () => {
    const app = render(<App />);
    expect(transport.state?.playMode).toBe('page');
    press('Endless');
    expect(transport.state?.playMode).toBe('groove');
    expect(localStorage.getItem('drumlet-view-mode')).toBe('endless');
    const chainMode = transport.state?.chainMode;
    const loopButtons = document.querySelectorAll('button[aria-label="Loop groove"]');
    expect(loopButtons).toHaveLength(2);
    for (const button of loopButtons) expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(loopButtons[0]!);
    expect(transport.state).toMatchObject({ playMode: 'groove', loopGroove: false, chainMode });
    for (const button of loopButtons) expect(button.getAttribute('aria-pressed')).toBe('false');
    app.unmount();

    render(<App />);
    expect(screen.getByLabelText('Endless').getAttribute('aria-pressed')).toBe('true');
    expect(transport.state?.playMode).toBe('groove');
    press('Paged');
    expect(transport.state?.playMode).toBe('page');
    expect(document.querySelector('button[aria-label="Loop groove"]')).toBeNull();
    press(chainMode ? 'Chain mode' : 'Loop mode');
    expect(transport.state?.chainMode).toBe(!chainMode);
  });

  it('edits the clicked page and undoes the edit without changing the view preference', () => {
    const { container } = render(<App />);
    press('Endless');
    const before = [0, 1].map((page) => transport.state?.pages[page]?.tracks[0]?.steps[0]);
    const pad = container.querySelector<HTMLButtonElement>(
      `.endless-track-row[data-track-index="0"] [data-global-step="${transport.state?.stepsPerPage}"] .step-cell`,
    );
    expect(pad).not.toBeNull();
    fireEvent.click(pad!);
    expect(transport.state?.pages[0]?.tracks[0]?.steps[0]).toEqual(before[0]);
    expect(transport.state?.pages[1]?.tracks[0]?.steps[0]).not.toEqual(before[1]);
    press('Undo');
    expect(transport.state?.pages[1]?.tracks[0]?.steps[0]).toEqual(before[1]);
    expect(transport.state?.playMode).toBe('groove');
    expect(container.querySelector<HTMLButtonElement>('button[aria-label="Undo"]')?.disabled).toBe(true);
  });

  it('moves the Endless grid and selects the editing page from tabs and number keys', () => {
    const { container } = render(<App />);
    press('Endless');
    const grid = container.querySelector<HTMLElement>('.endless-grid')!;
    const heading = grid.querySelectorAll('.endless-page-heading')[1]!;
    vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue(new DOMRect(640, 0, 0, 0));
    const manualScroll = vi.fn();
    grid.addEventListener('wheel', manualScroll);

    const tabs = container.querySelectorAll<HTMLButtonElement>('.page-tab');
    fireEvent.click(tabs[1]!);
    expect(tabs[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(grid.scrollLeft).toBe(640);
    expect(manualScroll).toHaveBeenCalledOnce();

    const first = transport.state?.pages[0]?.tracks[0]?.steps;
    press('Clear');
    expect(transport.state?.pages[1]?.tracks[0]?.steps.every(step => step === 0)).toBe(true);
    expect(transport.state?.pages[0]?.tracks[0]?.steps).toEqual(first);

    fireEvent.change(screen.getByLabelText('Split cells'), { target: { value: '2' } });
    fireEvent.click(grid.querySelectorAll('.endless-track-page')[1]!.querySelector('.step-cell')!);
    expect(transport.state?.pages[1]?.tracks[0]?.steps[0]).toMatchObject({ active: 2 });
    expect(transport.state?.pages[0]?.tracks[0]?.steps).toEqual(first);

    fireEvent.keyDown(window, { key: '1' });
    expect(tabs[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(grid.scrollLeft).toBe(0);
    expect(manualScroll).toHaveBeenCalledTimes(2);
  });

  it('goes back to the first page of a score without page names, once the score is drawn', async () => {
    render(<App />);
    press('Endless');
    press('Notation');
    const score = screen.getByTestId('notation');
    const tabs = document.querySelectorAll<HTMLButtonElement>('.page-tab');
    // The strip is there while its bars are drawn, but it has no width yet.
    score.innerHTML = '<div class="notation-endless-scroll"><svg class="drumlet-notation-strip"></svg></div>';
    const scroller = score.querySelector<HTMLElement>('.notation-endless-scroll')!;
    const strip = scroller.querySelector('svg')!;
    const manualScroll = vi.fn();
    scroller.addEventListener('wheel', manualScroll);
    scroller.scrollLeft = 300;
    fireEvent.click(tabs[0]!);
    expect(scroller.scrollLeft).toBe(300);

    strip.setAttribute('width', '900');
    strip.innerHTML = '<line class="drumlet-notation-page-join" />';
    await waitFor(() => expect(scroller.scrollLeft).toBe(0));
    expect(manualScroll).toHaveBeenCalledOnce();

    vi.spyOn(strip.querySelector('line')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(640, 0, 0, 0));
    fireEvent.click(tabs[1]!);
    expect(scroller.scrollLeft).toBe(640);
    fireEvent.click(tabs[0]!);
    expect(scroller.scrollLeft).toBe(0);
    expect(manualScroll).toHaveBeenCalledTimes(3);
  });

  it('switches both notation layouts and hides playheads while stopped or on a different grid page', () => {
    const app = render(<App />);
    press('Notation');
    const score = screen.getByTestId('notation');
    expect(score.dataset.layout).toBe('wrapped');
    press('Endless');
    expect(score.dataset.layout).toBe('endless');
    const globalStep = transport.state!.stepsPerPage + 1;
    transport.position = { isPlaying: true, currentStep: 1, currentPlayPage: 1, currentGlobalStep: globalStep };
    app.rerender(<App />);
    expect(score.dataset.step).toBe(String(globalStep));
    press('Paged');
    expect(score.dataset.layout).toBe('wrapped');
    expect(transport.state?.currentPageIndex).toBe(1);
    press('Switch to Grid Editor');
    expect(screen.getByTestId('paged-grid').dataset.step).toBe('1');
    transport.position.currentPlayPage = 0;
    app.rerender(<App />);
    expect(screen.getByTestId('paged-grid').dataset.step).toBe('-1');

    transport.position.isPlaying = false;
    press('Endless');
    expect(app.container.querySelector('.playhead-active')).toBeNull();
    press('Notation');
    expect(screen.getByTestId('notation').dataset.step).toBe('-1');
  });
});

describe('Full view in the app', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) { this.open = true; },
      close(this: HTMLDialogElement) {
        if (!this.open) return;
        this.open = false;
        this.dispatchEvent(new Event('close'));
      },
    });
    Element.prototype.scrollTo = () => {};
    for (const size of ['clientWidth', 'clientHeight'] as const) {
      vi.spyOn(HTMLElement.prototype, size, 'get').mockReturnValue(400);
    }
  });

  async function openFullView() {
    press('Full view');
    // The controls come a moment after the dialog. Role queries are slow on a page this big.
    await waitFor(() => expect(document.querySelector('.full-view-display')).not.toBeNull(), { timeout: 10_000 });
    return within(document.querySelector('dialog')!);
  }

  const steps = () => transport.state!.pages.map(page => page.tracks.map(track => track.steps));

  it('ignores shortcuts that edit or change page, and keeps the ones for playback', async () => {
    render(<App />);
    press('Endless');
    fireEvent.click(document.querySelector('.endless-grid .step-cell')!);
    const before = steps();
    const bpm = transport.state!.bpm;
    await openFullView();
    for (const [key, shiftKey] of [['z', false], ['z', true], ['y', false]] as const) {
      fireEvent.keyDown(window, { key, ctrlKey: true, shiftKey });
    }
    fireEvent.keyDown(window, { key: '2' });
    expect(steps()).toEqual(before);
    expect(transport.state?.currentPageIndex).toBe(0);

    transport.toggle.mockClear();
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(transport.toggle).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { code: 'ArrowRight', key: 'ArrowRight', shiftKey: true });
    expect(transport.state?.bpm).toBe(bpm + 1);

    fireEvent.click(screen.getByRole('button', { name: 'Close full view' }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 10_000 });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(steps()).not.toEqual(before);
  });

  it('takes shortcuts from the moment the dialog closes, and keeps what they did', async () => {
    render(<App />);
    press('Endless');
    fireEvent.click(document.querySelector('.endless-grid .step-cell')!);
    const edited = steps();
    await openFullView();
    const dialog = document.querySelector('dialog')!;
    const close = dialog.close;
    dialog.close = () => {
      if (!dialog.open) return;
      close.call(dialog);
      // The dialog has gone, but React hasn't taken the view away yet.
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      fireEvent.keyDown(window, { key: '2' });
    };

    fireEvent.click(screen.getByRole('button', { name: 'Close full view' }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 10_000 });
    expect(steps()).not.toEqual(edited);
    expect(transport.state?.currentPageIndex).toBe(1);
  });

  it.each([
    ['a page tab', () => fireEvent.click(document.querySelectorAll('.page-tab[aria-pressed]')[1]!), false],
    ['a pad', () => fireEvent.click(document.querySelector('.endless-grid [data-global-step="16"] .step-cell')!), false],
    ['a seek', () => fireEvent.click(document.querySelector('.endless-grid [data-global-step="16"] .step-cell')!), true],
    ['removing an earlier page', () => fireEvent.contextMenu(document.querySelector('.page-tab[aria-pressed]')!), false],
  ])('keeps what %s did the moment the dialog closes', async (action, act, padsOn) => {
    if (action === 'removing an earlier page') {
      // With the second of three pages selected, its place in the list stays selected, now holding the third.
      const saved = JSON.parse(localStorage.getItem('drumlet-state-v2')!) as SequencerState;
      saved.pages.push({ ...saved.pages[1]!, id: 'third-bar' });
      localStorage.setItem('drumlet-state-v2', JSON.stringify({ ...saved, currentPageIndex: 1 }));
    }
    transport.seek.mockImplementation((step: number) => {
      Object.assign(transport.position, { currentGlobalStep: step });
      (transport.state as SequencerState & { _onPageAdvance(page: number): void })._onPageAdvance(Math.floor(step / 16));
    });
    transport.position.currentGlobalStep = 5;
    render(<App />);
    press('Endless');
    if (padsOn) fireEvent.click(document.querySelector('.mobile-mode-btn')!);
    await openFullView();
    const dialog = document.querySelector('dialog')!;
    const close = dialog.close;
    dialog.close = () => {
      if (!dialog.open) return;
      close.call(dialog);
      act();
    };

    fireEvent.click(screen.getByRole('button', { name: 'Close full view' }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 10_000 });
    expect(transport.state?.currentPageIndex).toBe(1);
    expect(transport.position.currentGlobalStep).toBe(padsOn ? 16 : 5);
    transport.seek.mockReset();
  });

  it('flushes nothing for a pad tap, page click, seek or number key with no view to settle', () => {
    render(<App />);
    press('Endless');
    const pad = (step: number) => document.querySelector(`.endless-grid [data-global-step="${step}"] .step-cell`)!;
    vi.mocked(flushSync).mockClear();

    const before = steps();
    fireEvent.click(pad(0));
    expect(steps()).not.toEqual(before);
    fireEvent.click(document.querySelectorAll('.page-tab[aria-pressed]')[1]!);
    expect(transport.state?.currentPageIndex).toBe(1);
    fireEvent.keyDown(window, { key: '1' });
    expect(transport.state?.currentPageIndex).toBe(0);
    fireEvent.click(document.querySelector('.mobile-mode-btn')!);
    transport.seek.mockClear();
    fireEvent.click(pad(16));
    expect(transport.seek).toHaveBeenCalledWith(16);

    expect(flushSync).not.toHaveBeenCalled();
  });

  it('goes by when Close was tapped, not when the app got round to it', async () => {
    render(<App />);
    await openFullView();
    const button = screen.getByRole('button', { name: 'Close full view' });
    const tappedAt = performance.now();
    const tap = (timeStamp: number) => {
      const click = createEvent.click(button);
      Object.defineProperty(click, 'timeStamp', { value: timeStamp });
      fireEvent(button, click);
    };

    tap(tappedAt);
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + 1000);
    // The second half of a double tap, handled a second late.
    tap(tappedAt + 60);
    expect(document.querySelector('dialog')?.open).toBe(true);
    vi.mocked(performance.now).mockRestore();
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 10_000 });
  });

  it('shows and seeks in what will play: one page without chaining, the whole groove with it', async () => {
    const saved = JSON.parse(localStorage.getItem('drumlet-state-v2')!) as SequencerState;
    localStorage.setItem('drumlet-state-v2', JSON.stringify({ ...saved, currentPageIndex: 1, chainMode: false }));
    const { stepsPerPage } = saved;
    render(<App />);
    const bars = () => document.querySelectorAll('.full-view-row').length;
    let view = await openFullView();
    await waitFor(() => expect(bars()).toBe(1), { timeout: 10_000 });
    expect(view.queryByRole('button', { name: 'Loop' })).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Bar 2, beat 1' }));
    expect(transport.seek).toHaveBeenLastCalledWith(stepsPerPage);
    fireEvent.click(view.getByRole('button', { name: 'Close full view' }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 10_000 });

    press('Loop mode');
    view = await openFullView();
    await waitFor(() => expect(bars()).toBe(2), { timeout: 10_000 });
    fireEvent.click(view.getByRole('button', { name: 'Bar 1, beat 1' }));
    expect(transport.seek).toHaveBeenLastCalledWith(0);
  });

  it('puts the page and the start position back on closing, unless playing', async () => {
    const { stepsPerPage } = JSON.parse(localStorage.getItem('drumlet-state-v2')!) as SequencerState;
    transport.seek.mockImplementation((step: number) => {
      Object.assign(transport.position, { currentGlobalStep: step });
      (transport.state as SequencerState & { _onPageAdvance(page: number): void })._onPageAdvance(Math.floor(step / stepsPerPage));
    });
    transport.position.currentGlobalStep = 5;
    render(<App />);
    press('Loop mode');
    for (const playing of [false, true]) {
      transport.position.isPlaying = false;
      const view = await openFullView();
      await waitFor(() => expect(document.querySelectorAll('.full-view-row').length).toBe(2), { timeout: 10_000 });
      transport.position.isPlaying = playing;
      fireEvent.click(view.getByRole('button', { name: 'Bar 2, beat 1' }));
      expect(transport.state?.currentPageIndex).toBe(1);
      transport.stop.mockClear();
      fireEvent.click(view.getByRole('button', { name: 'Close full view' }));
      await waitFor(() => expect(document.querySelector('dialog')).toBeNull(), { timeout: 10_000 });
      expect(transport.position.currentGlobalStep).toBe(playing ? stepsPerPage : 5);
      expect(transport.state?.currentPageIndex).toBe(playing ? 1 : 0);
      expect(transport.stop).not.toHaveBeenCalled();
    }
    transport.seek.mockReset();
  });
});
