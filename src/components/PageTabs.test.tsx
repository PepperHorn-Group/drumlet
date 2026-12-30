import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { labelPages } from '../state/bars.js';
import { createNewPatternState } from '../state/sequencerReducer.js';
import PageTabs from './PageTabs.js';

function show(names: string[], barsPerPage: number, currentPageIndex = 0) {
  const [page] = createNewPatternState().pages;
  const onSetPage = vi.fn();
  const noop = vi.fn();
  const { container } = render(<PageTabs
    pages={labelPages(names.map((name, index) => ({ ...page!, id: `${index}`, name })), barsPerPage)}
    currentPageIndex={currentPageIndex} stepsPerPage={16 * barsPerPage} barsPerPage={barsPerPage}
    splitMode={null} selectedStep={null} viewMode="paged" onSetViewMode={noop}
    onSetPage={onSetPage} onAddPage={noop} onRemovePage={noop} onSetStepsPerPage={noop} onSetSplitMode={noop} onClearPage={noop}
  />);
  const tabs = Array.from(container.querySelectorAll('.page-tab'), tab => [tab.textContent, tab.getAttribute('aria-label'), tab.getAttribute('title')]);
  return { container, onSetPage, tabs };
}

it('names tabs after bars and says the bar once', () => {
  const { container, tabs } = show(['Page 1', 'Verse', 'Page 4'], 1);
  expect(tabs).toEqual([
    ['Bar 1', null, 'Right-click to remove'],
    ['Verse', null, 'Bar 2. Right-click to remove'],
    ['Bar 3', null, 'Right-click to remove'],
  ]);
  screen.getByRole('button', { name: 'Add bar' });
  screen.getByTitle('Clear all steps in this bar');
  expect(container.innerHTML.replace(/class="[^"]*"/g, '')).not.toMatch(/\bpages?\b/i);
});

it('stays true when a page holds two bars, or is the only one', () => {
  expect(show(['Page 1', 'Page 2', 'Verse'], 2).tabs).toEqual([
    ['Bars 1–2', null, 'Right-click to remove'],
    ['Bars 3–4', null, 'Right-click to remove'],
    ['Verse', null, 'Bars 5–6. Right-click to remove'],
  ]);
  screen.getByRole('button', { name: 'Add 2 bars' });
  screen.getByTitle('Clear all steps in these 2 bars');
  expect(show(['Page 1'], 1).tabs).toEqual([['Bar 1', null, null]]);
});

it.each([
  [1, '6 / 12', ['1', '4', '5', '6', '7', '8', '12'], 'Next bar', [[12, 11], [13, null], [0, null]]],
  [2, '11–12 / 24', ['1–2', '7–8', '9–10', '11–12', '13–14', '15–16', '23–24'], 'Next 2 bars', [[5, 2], [6, 2], [24, 11], [25, null]]],
] as const)('counts bars in the pager with %i to a page', (barsPerPage, counter, numbers, next, jumps) => {
  const { container, onSetPage, tabs } = show(['Page 1', 'Page 2', 'Page 3', 'Page 4', 'Page 5', 'Page 6', 'Verse', ...Array<string>(5).fill('Page 1')], barsPerPage, 5);
  expect(container.querySelector('.page-counter')!.textContent).toBe(counter);
  expect(tabs.map(([text]) => text)).toEqual(numbers);
  expect(tabs[0]!.slice(1)).toEqual([`Bar${barsPerPage > 1 ? 's' : ''} ${numbers[0]}`, 'Right-click to remove']);
  expect(tabs[4]!.slice(1)).toEqual([`Bar${barsPerPage > 1 ? 's' : ''} ${numbers[4]}`, 'Verse. Right-click to remove']);
  fireEvent.click(screen.getByRole('button', { name: next }));
  expect(onSetPage).toHaveBeenLastCalledWith(6);
  const jump = screen.getByRole('spinbutton', { name: `Jump to bar (1–${12 * barsPerPage})` });
  for (const [bar, page] of jumps) {
    onSetPage.mockClear();
    fireEvent.change(jump, { target: { value: `${bar}` } });
    fireEvent.submit(jump.closest('form')!);
    expect(onSetPage.mock.calls).toEqual(page === null ? [] : [[page]]);
  }
});
