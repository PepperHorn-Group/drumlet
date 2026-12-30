import { fireEvent, render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { barMeter, labelPages } from '../state/bars.js';
import { createInitialState } from '../state/sequencerReducer.js';
import NotationView from './NotationView.js';

const renderOptions = vi.hoisted(() => vi.fn());
vi.mock('../notation/renderStaff.js', () => ({
  // One bar takes 8px for each unit of scale.
  fitStaffToWidth: (width: number, _steps: number, scale: number) => {
    const bars = Math.max(1, Math.floor(width / (scale * 8)));
    return { bars, scale: Math.min(scale, width / 8) };
  },
  renderDrumStaff: (host: HTMLElement, options: { layout: string }, signal?: AbortSignal) => {
    if (signal?.aborted) return Promise.reject(signal.reason);
    const { layout } = options;
    renderOptions(options);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.dataset.scoreLayout = layout;
    svg.innerHTML = '<g class="pgHead" />';
    host.replaceChildren(svg);
    return Promise.resolve({ stepPositions: [] });
  },
}));

it('shows one score through a wrapped → endless → wrapped switch', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const { pages, stepsPerPage, noteValue, stepValue } = createInitialState();
  const props = { pages, stepsPerPage, noteValue, stepValue, currentStep: -1, currentPageIndex: 0 };
  const { container, rerender, getByRole } = render(<NotationView {...props} layout="wrapped" />);
  fireEvent.click(getByRole('button', { name: '2' }));

  const expectScore = (layout: 'wrapped' | 'endless') => waitFor(() => {
    const scores = container.querySelectorAll('svg[data-score-layout]');
    expect(scores).toHaveLength(1);
    expect(scores[0]).toBe(container.querySelector(`.verovio-container > svg[data-score-layout="${layout}"]`));
    expect(Boolean(scores[0]!.closest('.notation-endless-scroll'))).toBe(layout === 'endless');
  });

  await expectScore('wrapped');
  rerender(<NotationView {...props} layout="endless" />);
  await expectScore('endless');
  rerender(<NotationView {...props} layout="wrapped" />);
  await expectScore('wrapped');
});

it.each([
  [1600, 2, 62],
  [800, 2, 50],
  [300, 1, 37],
])('fills a %ipx full view with %i bars per line at scale %i, without a toolbar', async (width, bars, scale) => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private notify: (entries: { contentRect: { width: number } }[]) => void) {}
    observe() { this.notify([{ contentRect: { width } }]); }
    disconnect() {}
  });
  const { pages, stepsPerPage, noteValue, stepValue } = createInitialState();
  const props = { pages, stepsPerPage, noteValue, stepValue, currentStep: -1, currentPageIndex: 0 };
  const stacked = { scroller: document.createElement('div'), top: 48, isPlaying: false };
  const { container } = render(<NotationView {...props} stacked={stacked} />);
  await waitFor(() => expect(container.querySelector('svg[data-score-layout]')).not.toBeNull());
  expect(renderOptions.mock.lastCall![0]).toMatchObject({ barsPerLine: bars, scale });
  expect(container.querySelectorAll('button')).toHaveLength(0);
});

it('keeps the last score on screen while a change is drawn', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const { pages, stepsPerPage, noteValue, stepValue } = createInitialState();
  const props = { pages, stepsPerPage, noteValue, stepValue, currentStep: -1, currentPageIndex: 0 };
  const { container, getByRole, queryByRole } = render(<NotationView {...props} layout="endless" />);
  expect(queryByRole('status')).not.toBeNull();
  await waitFor(() => expect(queryByRole('status')).toBeNull());
  const first = container.querySelector('svg[data-score-layout]');
  fireEvent.click(getByRole('button', { name: 'Color On' }));
  expect(container.querySelector('svg[data-score-layout]')).not.toBeNull();
  expect(queryByRole('status')).toBeNull();
  await waitFor(() => expect(container.querySelector('svg[data-score-layout]')).not.toBe(first));
});

it('drops the score title in the full view only', async () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private notify: (entries: { contentRect: { width: number } }[]) => void) {}
    observe() { this.notify([{ contentRect: { width: 375 } }]); }
    disconnect() {}
  });
  const { pages, stepsPerPage, noteValue, stepValue } = createInitialState();
  const props = { pages, stepsPerPage, noteValue, stepValue, currentStep: -1, currentPageIndex: 0 };
  const stacked = { scroller: document.createElement('div'), top: 48, isPlaying: false };
  const onDrawn = vi.fn();
  const { container } = render(<><NotationView {...props} /><NotationView {...props} stacked={stacked} onDrawn={onDrawn} /></>);
  await waitFor(() => expect(onDrawn).toHaveBeenCalled());
  await waitFor(() => expect(container.querySelectorAll('svg[data-score-layout]')).toHaveLength(2));
  expect([...container.querySelectorAll('.verovio-container')].map(score => score.querySelectorAll('.pgHead').length)).toEqual([1, 0]);
});

it.each([
  [8, ['', 'Bars 1–2', ''], 0],
  [24, ['', 'Bars 1–2', ''], 0],
  [16, ['Bar 1', 'Bars 1–2', 'Bar 3'], 1],
  [32, ['Bars 1–2', 'Bars 1–2', 'Bars 5–6'], 1],
])('shows bar labels and numbers only when a page of %i steps holds whole bars', async (stepsPerPage, names, firstBarNumber) => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const state = { ...createInitialState(), stepsPerPage, noteValue: '1/4', stepValue: '1/16', beatsPerBar: 4 } as const;
  const [page] = state.pages;
  const stored = ['Page 1', 'Bars 1–2', 'Page 3'].map((name, index) => ({
    ...page!, id: `${index}`, name, sectionHeadings: index === 2 ? [{ id: 'fill', step: 4, label: 'Fill' }] : [],
  }));
  const pages = labelPages(stored, barMeter(state).barsPerPage);
  const { container } = render(<NotationView {...state} pages={pages} layout="endless" currentStep={-1} currentPageIndex={0} />);
  await waitFor(() => expect(container.querySelector('svg[data-score-layout]')).not.toBeNull());
  const { sectionHeadings, ...options } = renderOptions.mock.lastCall![0];
  expect(sectionHeadings.map(({ label }: { label: string }) => label)).toEqual([...names, 'Fill']);
  expect(options.firstBarNumber).toBe(firstBarNumber);
});

it('draws a page again when its place in the groove changes, with the number of its first bar', async () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private notify: (entries: { contentRect: { width: number } }[]) => void) {}
    observe() { this.notify([{ contentRect: { width: 375 } }]); }
    disconnect() {}
  });
  const { pages } = createInitialState();
  const props = {
    pages, stepsPerPage: 32, noteValue: '1/4', stepValue: '1/16', beatsPerBar: 4, currentStep: -1, currentPageIndex: 0,
  } as const;
  const { rerender } = render(<NotationView {...props} firstPage={2} />);
  await waitFor(() => expect(renderOptions.mock.lastCall![0]).toMatchObject({ firstBarNumber: 5, totalSteps: 32 * pages.length }));
  rerender(<NotationView {...props} firstPage={3} />);
  await waitFor(() => expect(renderOptions.mock.lastCall![0]).toMatchObject({ firstBarNumber: 7, totalSteps: 32 * pages.length }));
});
