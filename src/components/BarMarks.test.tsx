import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BarMarks from './BarMarks.js';
import { layoutBarMarks } from './barMarkLayout.js';

const VIEW = 400;
const LABEL = 100;
/** Two bars to a page. */
const PAGE = 400;

function box(left: number, width: number) {
  return new DOMRect(left, 0, width, 40);
}

let scrollEl: HTMLDivElement;

function mount({ pageCount = 6, isPlaying = false, following = true, step = -1 } = {}) {
  scrollEl = document.createElement('div');
  const strip = document.createElement('div');
  strip.className = 'endless-grid-strip';
  strip.innerHTML = '<i class="endless-label-spacer"></i>' + '<i class="endless-page-heading"></i>'.repeat(pageCount);
  const host = document.createElement('div');
  scrollEl.append(strip);
  document.body.append(scrollEl, host);
  let left = 0;
  const max = LABEL + pageCount * PAGE - VIEW;
  Object.defineProperties(scrollEl, {
    clientWidth: { value: VIEW },
    scrollLeft: { get: () => left, set: (value: number) => { left = Math.max(0, Math.min(max, value)); } },
    scrollTo: { value: (options: ScrollToOptions) => {
      scrollEl.scrollLeft = options.left!;
      fireEvent.scroll(scrollEl);
    } },
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this === strip) return box(-left, LABEL + pageCount * PAGE);
    if (this.className === 'endless-label-spacer') return box(0, LABEL);
    if (this.className === 'endless-page-heading') {
      return box(LABEL - left + [...strip.children].slice(1).indexOf(this) * PAGE, PAGE);
    }
    return box(0, 0);
  });
  const node = (props: { isPlaying: boolean; following: boolean; step?: number }) => (
    <BarMarks
      scrollEl={scrollEl} pages={Array(pageCount).fill(null)} stepsPerPage={32} stepsPerBar={16}
      playhead={{ page: Math.floor((props.step ?? step) / 32), step: (props.step ?? step) % 32 }}
      isPlaying={props.isPlaying} following={props.following}
    />
  );
  const { rerender } = render(node({ isPlaying, following }), { container: host });
  const slider = () => host.querySelector<HTMLElement>('[role="slider"]')!;
  return {
    host,
    slider,
    update: (props: { isPlaying: boolean; following: boolean; step?: number }) => rerender(node(props)),
    lit: () => Array.from(host.querySelectorAll<HTMLElement>('.bar-mark-lit'), mark => Number(mark.style.opacity)),
    hidden: () => slider().hasAttribute('data-idle'),
    markX: (index: number) => {
      const { marks, pitch } = layoutBarMarks(pageCount, 2, VIEW - 24);
      return marks[index]!.x + pitch / 2;
    },
  };
}

function scrollBy(left: number) {
  scrollEl.scrollLeft = left;
  fireEvent.scroll(scrollEl);
}

describe('BarMarks', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('draws nothing and leaves the scroll bar when the strip fits', () => {
    const { slider } = mount({ pageCount: 0 });
    expect(slider()).toBeNull();
    expect(scrollEl.hasAttribute('data-bar-marks')).toBe(false);
  });

  it('lights the bars in view, some of them partly, and says which they are', () => {
    const { lit, slider } = mount();
    expect(scrollEl.hasAttribute('data-bar-marks')).toBe(true);
    expect(lit()).toEqual([1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    scrollBy(400);
    expect(lit().slice(0, 5)).toEqual([0, 0, 1, 0.5, 0]);
    expect(slider().getAttribute('aria-valuetext')).toBe('Bars 3 to 4 of 12');
    expect(slider().getAttribute('aria-valuenow')).toBe('3');
  });

  it('moves by a bar, by a view and to the ends from the keyboard', () => {
    const { slider } = mount();
    const press = (key: string) => {
      fireEvent.keyDown(slider(), { key });
      return scrollEl.scrollLeft;
    };
    expect(['ArrowRight', 'ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown', 'End', 'ArrowRight', 'Home'].map(press))
      .toEqual([200, 400, 200, 500, 200, 2100, 2100, 0]);
    expect(fireEvent.keyDown(slider(), { key: 'ArrowRight', shiftKey: true })).toBe(true);
    expect(scrollEl.scrollLeft).toBe(0);
  });

  it('jumps to an unlit mark at once, and to a lit one when the press ends', () => {
    const { slider, markX } = mount();
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(4) });
    expect(scrollEl.scrollLeft).toBe(800);
    fireEvent.pointerUp(slider(), { pointerId: 1, clientX: markX(4) });
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(5) });
    expect(scrollEl.scrollLeft).toBe(800);
    fireEvent.pointerUp(slider(), { pointerId: 1, clientX: markX(5) });
    expect(scrollEl.scrollLeft).toBe(1000);
  });

  it('drags from a lit mark to both ends, without a jump at the start', () => {
    const { slider, markX } = mount();
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(0) });
    fireEvent.pointerMove(slider(), { pointerId: 1, clientX: markX(0) + 6 });
    expect(scrollEl.scrollLeft).toBeGreaterThan(0);
    expect(scrollEl.scrollLeft).toBeLessThan(100);
    fireEvent.pointerMove(slider(), { pointerId: 1, clientX: 900 });
    expect(scrollEl.scrollLeft).toBe(2100);
    fireEvent.pointerMove(slider(), { pointerId: 1, clientX: -900 });
    fireEvent.pointerUp(slider(), { pointerId: 1, clientX: -900 });
    expect(scrollEl.scrollLeft).toBe(0);
  });

  it('signals a manual scroll before moving, so that following stops first', () => {
    const { slider } = mount();
    const at: number[] = [];
    scrollEl.addEventListener('wheel', () => at.push(scrollEl.scrollLeft));
    fireEvent.keyDown(slider(), { key: 'ArrowRight' });
    expect(at).toEqual([0]);
  });

  it('hides while playing, whatever the strip does by itself', () => {
    const { hidden, update } = mount();
    expect(hidden()).toBe(false);
    update({ isPlaying: true, following: true });
    expect(hidden()).toBe(true);
    scrollBy(300);
    expect(hidden()).toBe(true);
    update({ isPlaying: false, following: true });
    expect(hidden()).toBe(false);
  });

  it.each(['pointerDown', 'focusIn', 'keyDown'] as const)('comes back on %s with the right marks lit, then goes again', type => {
    const { hidden, lit, update } = mount();
    update({ isPlaying: true, following: true });
    scrollBy(400);
    fireEvent[type](scrollEl);
    expect(hidden()).toBe(false);
    expect(lit().slice(0, 4)).toEqual([0, 0, 1, 0.5]);
    act(() => { vi.advanceTimersByTime(2600); });
    expect(hidden()).toBe(true);
  });

  it("comes back on a user's scroll", () => {
    const { hidden, update } = mount();
    update({ isPlaying: true, following: true });
    update({ isPlaying: true, following: false });
    expect(hidden()).toBe(false);
    act(() => { vi.advanceTimersByTime(2600); });
    expect(hidden()).toBe(true);
    scrollBy(120);
    expect(hidden()).toBe(false);
  });

  it('ignores a still mouse with the strip moving under it', () => {
    const { hidden, update } = mount();
    update({ isPlaying: true, following: true });
    fireEvent.pointerMove(scrollEl, { clientX: 50, clientY: 5 });
    expect(hidden()).toBe(false);
    act(() => { vi.advanceTimersByTime(2600); });
    fireEvent.pointerMove(scrollEl, { clientX: 50, clientY: 5 });
    expect(hidden()).toBe(true);
  });

  it('only shows hidden marks on the first tap, and stays while one is held', () => {
    const { hidden, slider, markX, update } = mount();
    update({ isPlaying: true, following: true });
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(6) });
    fireEvent.pointerUp(slider(), { pointerId: 1, clientX: markX(6) });
    expect(hidden()).toBe(false);
    expect(scrollEl.scrollLeft).toBe(0);
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(6) });
    expect(scrollEl.scrollLeft).toBe(1200);
    act(() => { vi.advanceTimersByTime(9000); });
    expect(hidden()).toBe(false);
    fireEvent.pointerUp(slider(), { pointerId: 1, clientX: markX(6) });
    act(() => { vi.advanceTimersByTime(2600); });
    expect(hidden()).toBe(true);
  });

  it('keeps focus while hidden, and does not speak every bar that goes by', () => {
    const { hidden, slider, update } = mount();
    slider().focus();
    update({ isPlaying: true, following: true });
    expect(hidden()).toBe(true);
    expect(document.activeElement).toBe(slider());
    scrollBy(800);
    expect(slider().getAttribute('aria-valuetext')).toBe('Bars 1 to 2 of 12');
    slider().blur();
    scrollBy(1000);
    expect(slider().getAttribute('aria-valuetext')).toBe('Bars 6 to 7 of 12');
  });

  it('marks the bar that is playing', () => {
    const { host, update } = mount();
    expect(host.querySelector('.bar-mark-playing')).toBeNull();
    update({ isPlaying: true, following: true, step: 55 });
    expect(Array.from(host.querySelectorAll('.bar-mark'), mark => mark.classList.contains('bar-mark-playing')).indexOf(true)).toBe(3);
  });
});
