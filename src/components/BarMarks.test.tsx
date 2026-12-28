import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BarMarks from './BarMarks.js';
import { layoutBarMarks } from './barMarkLayout.js';

const VIEW = 400;
const LABEL = 100;
/** Two bars to a page. */
const PAGE = 400;

let scrollEl: HTMLDivElement;

/**
 * `scale` is the host page's zoom. Client rects are in its px, offsets and `scrollLeft` aren't. `short` is how
 * far a scroll stops before its target, as WebKit's do when zoomed.
 */
function mount({ pageCount = 6, isPlaying = false, following = true, step = -1, view = VIEW, scale = 1, short = 0 } = {}) {
  scrollEl = document.createElement('div');
  const strip = document.createElement('div');
  strip.className = 'endless-grid-strip';
  strip.innerHTML = '<i class="endless-label-spacer"></i>' + '<i class="endless-page-heading"></i>'.repeat(pageCount)
    + Array.from({ length: pageCount }, (_, page) => `<i data-global-step="${page * 32 + 16}"></i>`).join('');
  const host = document.createElement('div');
  scrollEl.append(strip);
  document.body.append(scrollEl, host);
  let left = 0;
  const max = LABEL + pageCount * PAGE - view;
  Object.defineProperties(scrollEl, {
    clientWidth: { value: view },
    scrollWidth: { value: LABEL + pageCount * PAGE },
    scrollLeft: { configurable: true, get: () => left, set: (value: number) => { left = Math.max(0, Math.min(max, value) - short); } },
    scrollTo: { value: (options: ScrollToOptions) => {
      scrollEl.scrollLeft = options.left!;
      fireEvent.scroll(scrollEl);
    } },
  });
  const headings = [...strip.querySelectorAll('.endless-page-heading')];
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.globalStep) return LABEL + Number(this.dataset.globalStep) * PAGE / 32;
    return LABEL + headings.indexOf(this) * PAGE;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.className === 'endless-label-spacer' ? LABEL : PAGE;
  });
  const layout = layoutBarMarks(pageCount, 2, view - 24);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, layout.width * scale, 28));
  const node = (props: { isPlaying: boolean; following: boolean; step?: number }) => (
    <BarMarks
      scrollEl={scrollEl} pages={Array(pageCount).fill({ tracks: [{}] })} stepsPerPage={32} stepsPerBar={16}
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
    markX: (index: number) => (layout.marks.at(index)!.x + layout.pitch / 2) * scale,
    text: () => slider().getAttribute('aria-valuetext'),
    max,
    end: layout.width * scale,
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
    expect(slider().getAttribute('aria-valuenow')).toBe('19');
  });

  it('says what is in view at both ends, and everywhere between', () => {
    const { slider, text, max } = mount();
    const now = () => slider().getAttribute('aria-valuenow');
    expect([text(), now()]).toEqual(['Bars 1 to 2 of 12', '0']);
    fireEvent.keyDown(slider(), { key: 'End' });
    expect([scrollEl.scrollLeft, text(), now()]).toEqual([max, 'Bars 11 to 12 of 12', '100']);
    fireEvent.keyDown(slider(), { key: 'Home' });
    expect([scrollEl.scrollLeft, text(), now()]).toEqual([0, 'Bars 1 to 2 of 12', '0']);
    const said = Array.from({ length: 11 }, (_, i) => {
      scrollBy(200 * i);
      return text();
    });
    expect(said).toEqual([...Array.from({ length: 10 }, (_, i) => `Bars ${i + 1} to ${i + 2} of 12`), 'Bars 11 to 12 of 12']);
  });

  it('says what is in view when a focused slider moves the strip during playback', () => {
    const { slider, text, update } = mount();
    slider().focus();
    update({ isPlaying: true, following: true });
    scrollBy(1200);
    expect(text()).toBe('Bars 1 to 2 of 12');
    // Before React has heard that following stopped.
    fireEvent.keyDown(slider(), { key: 'End' });
    expect(text()).toBe('Bars 11 to 12 of 12');
  });

  it.each([
    ['following stops', { isPlaying: true, following: false }],
    ['playback stops', { isPlaying: false, following: true }],
  ])('says what is in view when %s', (_name, next) => {
    const { slider, text, update } = mount();
    slider().focus();
    update({ isPlaying: true, following: true });
    scrollBy(1200);
    update(next);
    expect(text()).toBe('Bars 7 to 8 of 12');
  });

  it('says what is in view when it gets focus', () => {
    const { slider, text, update } = mount();
    update({ isPlaying: true, following: true });
    slider().focus();
    scrollBy(1200);
    slider().blur();
    expect(text()).toBe('Bars 1 to 2 of 12');
    slider().focus();
    expect(text()).toBe('Bars 7 to 8 of 12');
  });

  it.each([0.67, 0.8, 0.9, 1.1, 1.25, 1.5])('taps, drags and lights the right marks in a page scaled by %d', scale => {
    const { slider, lit, markX, max, end } = mount({ scale });
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(4) });
    fireEvent.pointerUp(slider(), { pointerId: 1, clientX: markX(4) });
    expect(scrollEl.scrollLeft).toBe(800);
    expect(lit().slice(3, 7)).toEqual([0, 1, 0.5, 0]);
    fireEvent.pointerDown(slider(), { pointerId: 1, clientX: markX(4) });
    fireEvent.pointerMove(slider(), { pointerId: 1, clientX: end - 1 });
    expect(scrollEl.scrollLeft).toBe(max);
    expect(lit().at(-1)).toBe(1);
  });

  describe('with two bars to a mark', () => {
    // 24 pages of two bars in a 390 px view.
    const grouped = () => mount({ pageCount: 24, view: 390 });

    it('taps either bar of a mark, and both ends', () => {
      const { slider, lit, markX, text, end, max } = grouped();
      expect(lit()).toHaveLength(24);
      const tap = (clientX: number) => {
        fireEvent.pointerDown(slider(), { pointerId: 1, clientX });
        fireEvent.pointerUp(slider(), { pointerId: 1, clientX });
        return scrollEl.scrollLeft;
      };
      expect(tap(markX(10) - 3)).toBe(20 * 200);
      expect(tap(markX(12) + 3)).toBe(25 * 200);
      expect(tap(end - 1)).toBe(max);
      expect(text()).toBe('Bars 47 to 48 of 48');
      expect(tap(1)).toBe(0);
    });

    it('drags to both ends from any point of a mark', () => {
      for (const at of [-5, 0, 5]) {
        const { slider, markX, max } = grouped();
        const drag = (from: number, to: number) => {
          fireEvent.pointerDown(slider(), { pointerId: 1, clientX: from });
          fireEvent.pointerMove(slider(), { pointerId: 1, clientX: (from + to) / 2 });
          fireEvent.pointerMove(slider(), { pointerId: 1, clientX: to });
          fireEvent.pointerUp(slider(), { pointerId: 1, clientX: to });
          return scrollEl.scrollLeft;
        };
        expect(drag(markX(0) + at, markX(-1))).toBe(max);
        expect(drag(markX(-1) + at, markX(0))).toBe(0);
      }
    });
  });

  it('scrolls the strip from a sideways wheel, and leaves up and down to the page', () => {
    const { slider } = mount();
    expect(fireEvent.wheel(slider(), { deltaX: 120 })).toBe(false);
    expect(scrollEl.scrollLeft).toBe(120);
    expect(fireEvent.wheel(slider(), { deltaY: 100, shiftKey: true })).toBe(false);
    expect(scrollEl.scrollLeft).toBe(220);
    expect(fireEvent.wheel(slider(), { deltaY: 100 })).toBe(true);
    expect(scrollEl.scrollLeft).toBe(220);
  });

  it("takes over the room that the grid kept, and the scroll bar's height", () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-bar-marks') ? 200 : 206;
    });
    const { slider } = mount();
    expect(slider().style.paddingBottom).toBe('6px');
    expect(scrollEl.hasAttribute('data-overflow')).toBe(false);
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

  it('moves by a bar when a zoomed page rounds the scroll offset', () => {
    const { slider, text } = mount({ short: 2 });
    const press = (key: string) => {
      fireEvent.keyDown(slider(), { key });
      return scrollEl.scrollLeft;
    };
    expect(['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft'].map(press)).toEqual([198, 398, 598, 398]);
    expect(text()).toBe('Bars 3 to 4 of 12');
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
    update({ isPlaying: false, following: true });
    expect(slider().getAttribute('aria-valuetext')).toBe('Bars 5 to 6 of 12');
  });

  it('does nothing for the steps and scrolls that go by while hidden', async () => {
    const { host, text, lit, update } = mount();
    update({ isPlaying: true, following: true, step: 0 });
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver(records => changes.push(...records));
    observer.observe(host, { attributes: true, childList: true, subtree: true, characterData: true });
    const reads = vi.spyOn(scrollEl, 'scrollLeft', 'get');
    for (let step = 1; step < 100; step++) {
      update({ isPlaying: true, following: true, step });
      fireEvent.scroll(scrollEl);
    }
    changes.push(...observer.takeRecords());
    observer.disconnect();
    expect(changes).toHaveLength(0);
    expect(reads).not.toHaveBeenCalled();
    reads.mockRestore();

    scrollBy(1200);
    fireEvent.pointerDown(scrollEl);
    expect(text()).toBe('Bars 7 to 8 of 12');
    expect(lit().slice(5, 9)).toEqual([0, 1, 0.5, 0]);
    expect(host.querySelectorAll('.bar-mark')[6]!.classList.contains('bar-mark-playing')).toBe(true);
  });

  it('gives the scroll bar back when a listener fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { host, slider } = mount();
    vi.spyOn(scrollEl, 'scrollLeft', 'get').mockImplementation(() => { throw new Error('No layout'); });
    fireEvent.scroll(scrollEl);
    expect(slider()).toBeNull();
    expect(host.childElementCount).toBe(0);
    expect(scrollEl.hasAttribute('data-bar-marks')).toBe(false);
  });

  it('marks the bar that is playing', () => {
    const { host, update } = mount();
    expect(host.querySelector('.bar-mark-playing')).toBeNull();
    update({ isPlaying: true, following: true, step: 55 });
    fireEvent.pointerDown(scrollEl);
    expect(Array.from(host.querySelectorAll('.bar-mark'), mark => mark.classList.contains('bar-mark-playing')).indexOf(true)).toBe(3);
  });
});
