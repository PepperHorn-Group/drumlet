// SPDX-License-Identifier: MIT
import { fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { barMeter, labelPages } from '../state/bars.js';
import { createNewPatternState, type SequencerState, type Step } from '../state/sequencerReducer.js';
import StackedGrid from './StackedGrid.js';

const BAR = 48;

function groove(tracks: number, pages: number, steps = 16): SequencerState {
  const state = createNewPatternState();
  const [page] = state.pages;
  const [track] = page!.tracks;
  return {
    ...state,
    stepsPerPage: steps,
    pages: Array.from({ length: pages }, (_, index) => ({
      ...page!,
      id: `page-${index}`,
      tracks: Array.from({ length: tracks }, (_, id) => ({
        ...track!, id: `track-${id}`, steps: new Array<Step>(steps).fill(id === 0 ? 3 : 0), sticking: 'RL'.repeat(steps / 2),
      })),
    })),
  };
}

function show(state: SequencerState, width: number, height: number, step = 0, firstPage = 0) {
  const onSeek = vi.fn();
  const { container } = render(
    <StackedGrid
      state={state} firstPage={firstPage} step={step} isPlaying={false} scroller={document.createElement('div')}
      width={width} height={height} top={BAR} onSeek={onSeek} onDrawn={() => {}}
    />,
  );
  const all = (selector: string) => Array.from(container.querySelectorAll<HTMLElement>(selector));
  return { all, onSeek };
}

const px = (value: string) => Number.parseFloat(value);
const padSizes = (pads: HTMLElement[]) => new Set(pads.flatMap(pad => [pad.style.width, pad.style.height]));

describe('StackedGrid', () => {
  beforeEach(() => {
    Element.prototype.scrollTo = () => {};
    // Only the current row is drawn. The others wait for a frame.
    vi.stubGlobal('requestAnimationFrame', () => 0);
  });

  it.each([
    [320, 568, 13.9], [375, 812, 17.3], [390, 844, 18.3], [768, 1024, 18], [1280, 800, 33.6], [1920, 1080, 44],
    // A phone on its side.
    [812, 375, 18.9], [667, 375, 31.4],
  ])('draws square pads at %i x %i', (width, height, size) => {
    const { all } = show(groove(4, 4), width, height);
    const pads = all('.full-view-pad');
    expect(pads.length).toBeGreaterThan(0);
    const sizes = padSizes(pads);
    expect(sizes.size).toBe(1);
    expect(px([...sizes][0]!)).toBeCloseTo(size, 0);
  });

  it('shrinks pads for a second row, but not below 16 px, and not when there is only one row', () => {
    const size = (tracks: number, pages: number) => [...padSizes(show(groove(tracks, pages), 812, 375).all('.full-view-pad'))];
    expect(size(8, 4)).toEqual(['16px']);
    expect(size(16, 4)).toEqual(['16px']);
    expect(size(8, 1)).toEqual(['36px']);
  });

  it('centres names and pads, and moves the beat targets and playhead with them', () => {
    const { all, onSeek } = show(groove(4, 1), 1280, 800, 5);
    const left = px(all('.full-view-row')[0]!.style.paddingLeft);
    // 112 px of names, then 16 pads of 44 px with their gaps.
    expect(left).toBe(Math.floor((1280 - 112 - 16 * 46 - 3 * 2) / 2));
    const beats = all('.full-view-beats')[0]!;
    expect(px(beats.style.left)).toBe(left + 112);
    expect(all('.full-view-playhead')[0]!.style.transform).toBe(`translateX(${left + 112 + 5 * 46 + 2}px)`);

    const beat = all('.full-view-beat')[2]!;
    expect(px(beat.style.left)).toBe(8 * 46 + 2 * 2);
    vi.spyOn(beats, 'getBoundingClientRect').mockReturnValue({ left: left + 112 } as DOMRect);
    fireEvent.click(beat, { detail: 1, clientX: left + 112 + 9 * 46 + 4 + 20 });
    expect(onSeek).toHaveBeenLastCalledWith(9);
  });

  it('leaves the top of a small split pad clear of its hand letter', () => {
    const state = groove(1, 1);
    state.pages[0]!.tracks[0]!.steps[0] = [3, 0, 2, 1];
    const top = (width: number, step: number) => show(state, width, 800, step).all('.full-view-pad-letter')[0]!.style.top;
    expect(top(320, 0)).toBe('30%');
    expect([top(320, 1), top(1280, 0)]).toEqual(['', '']);
  });

  it.each([
    [[true, false], ' muted; ', ''], [[false, true], '', ' muted; '],
  ])('takes the mute of each pad from its own page: %j', async (mutes, first, second) => {
    vi.stubGlobal('requestAnimationFrame', (task: () => void) => setTimeout(task));
    const state = groove(2, 2);
    state.pages.forEach((page, index) => { page.tracks[0]!.mute = mutes[index]!; });
    const at = (step: number) => {
      const { all } = show(state, 1280, 800, step);
      expect(all('.full-view-row')).toHaveLength(1);
      const [playing, other] = all('.full-view-playhead .full-view-pad').map(pad => pad.classList.contains('track-muted'));
      expect(other).toBe(false);
      return { all, playing };
    };
    expect([at(0).playing, at(16).playing]).toEqual(mutes);
    const { all } = at(0);
    await waitFor(() => expect(all('.full-view-track-label')).toHaveLength(2));
    const pads = all('.full-view-row-track .full-view-pad').slice(0, 32).map(pad => pad.classList.contains('track-muted'));
    expect(pads).toEqual([...Array(16).fill(mutes[0]), ...Array(16).fill(mutes[1])]);
    expect(all('.full-view-track-label')[0]!.classList.contains('track-muted')).toBe(false);
    const hits = all('.full-view-track-hits')[0]!.textContent!;
    expect(hits).not.toContain('(muted)');
    expect(hits).toContain(`bar 1 beat 1 hard right hand${first || '; '}`);
    expect(hits).toContain(`bar 2 beat 1 hard right hand${second || '; '}`);
  });

  it('dims the name of a track that is muted on every page of the row', async () => {
    vi.stubGlobal('requestAnimationFrame', (task: () => void) => setTimeout(task));
    const state = groove(2, 2);
    for (const page of state.pages) page.tracks[0]!.mute = true;
    const { all } = show(state, 1280, 800);
    await waitFor(() => expect(all('.full-view-track-label').map(name => name.classList.contains('track-muted'))).toEqual([true, false]));
    expect(all('.full-view-track-hits')[0]!.textContent).toMatch(/\(muted\): bar 1 beat 1 hard right hand;/);
  });

  it.each([
    [16, 0, ['Bar 1', 'Bar 2 · Verse', 'Bar 3']],
    [32, 0, ['Bar 1', 'Bar 2', 'Bar 3 · Verse', 'Bar 4', 'Bar 5', 'Bar 6']],
    [16, 4, ['Bar 5', 'Bar 6 · Verse', 'Bar 7']],
  ])('says each bar once with %i steps to a page, from page %i', async (steps, firstPage, headings) => {
    vi.stubGlobal('requestAnimationFrame', (task: () => void) => setTimeout(task));
    const state = groove(1, 3, steps);
    state.pages[1]!.name = 'Verse';
    // As in the app, where one page is labelled by its place in the groove.
    const before = Array.from({ length: firstPage }, () => state.pages[0]!);
    const pages = labelPages([...before, ...state.pages], barMeter(state).barsPerPage).slice(firstPage);
    const { all } = show({ ...state, pages }, 375, 2000, 0, firstPage);
    await waitFor(() => expect(all('.full-view-row-heading').map(heading => heading.textContent)).toEqual(headings));
    expect(all('.full-view-beat')[0]!.getAttribute('aria-label')).toMatch(new RegExp(`^${headings[0]}, `));
  });

  it('keeps the names that someone chose, even when they look like bars', async () => {
    vi.stubGlobal('requestAnimationFrame', (task: () => void) => setTimeout(task));
    const state = groove(1, 2, 32);
    state.pages[1]!.name = 'Bars 3–4';
    state.pages[1]!.sectionHeadings = [{ id: 'section', step: 18, label: 'Bars 4–5' }];
    const { all } = show({ ...state, pages: labelPages(state.pages, 2) }, 375, 2000);
    await waitFor(() => expect(all('.full-view-row-heading').map(heading => heading.textContent))
      .toEqual(['Bar 1', 'Bar 2', 'Bar 3 · Bars 3–4', 'Bar 4', 'Bars 4–5']));
  });

  it('keeps letters inside the smallest pads', () => {
    const letterSize = (width: number) => px(show(groove(4, 2), width, 800).all('.full-view-pad-letter')[0]!.style.fontSize);
    expect(letterSize(320)).toBeLessThan(11);
    expect(letterSize(1280)).toBe(14);
  });
});
