// SPDX-License-Identifier: MIT
import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { barAt, layoutBarMarks, shareInView } from './barMarkLayout.js';

/** How long the marks stay after the last action while playing, in ms. */
const LINGER = 2500;
const DRAG_THRESHOLD = 4;
/** How far from its target a scroll can stop on a zoomed page, in px. */
const ROUNDING = 3;
/** What a wheel's line is worth, in px. */
const LINE = 40;
/** Space at each side of the row, in px. */
const INSET = 12;

export interface MarksProps {
  scrollEl: HTMLElement;
  pages: readonly { tracks: readonly unknown[] }[];
  stepsPerPage: number;
  stepsPerBar: number;
  /** The bar that is playing, counted from 0. Negative for none. */
  playing: number;
  isPlaying: boolean;
  following: boolean;
}

interface Strip {
  /** Where each bar starts, in px from the end of the track names, then where the last one ends. */
  starts: number[];
  /** The width of the strip in view, clear of the track names. */
  view: number;
  /** The width of the marks' row. */
  row: number;
  /** How far the strip scrolls. */
  max: number;
}

/**
 * Reads the first pad of each bar, in one track. Offsets are in the same px as `scrollLeft`, also when the
 * host page has a CSS `zoom` or `transform`. Client rects aren't. A page without tracks has no pads, so its
 * bars share its width.
 */
function measure(scrollEl: HTMLElement, stepsPerPage: number, stepsPerBar: number): Strip | null {
  const row = scrollEl.clientWidth;
  if (scrollEl.scrollWidth <= row + 1) return null;
  const headings = [...scrollEl.querySelectorAll<HTMLElement>('.endless-page-heading')];
  const starts = headings.flatMap((heading, page) => {
    const bars = [heading.offsetLeft];
    for (let step = stepsPerBar; step < stepsPerPage; step += stepsPerBar) {
      const pad = scrollEl.querySelector<HTMLElement>(`[data-global-step="${page * stepsPerPage + step}"]`);
      bars.push(pad ? pad.offsetLeft : heading.offsetLeft + heading.offsetWidth * step / stepsPerPage);
    }
    return bars;
  });
  const last = headings.at(-1)!;
  const label = scrollEl.querySelector<HTMLElement>('.endless-label-spacer')!.offsetWidth;
  return {
    starts: [...starts, last.offsetLeft + last.offsetWidth].map(start => start - starts[0]!),
    view: row - label,
    row,
    max: scrollEl.scrollWidth - row,
  };
}

/** Runs a listener. React only catches faults in renders and effects. */
type Guard = <A extends unknown[]>(run: (...args: A) => void) => (...args: A) => void;

/**
 * The marks work as the strip's scroll bar. Scrolling changes their DOM directly, because it goes on during
 * playback, when a render can make notes late. While they are hidden and the strip follows the playhead, a
 * scroll does nothing here.
 */
export function useBarMarks(row: RefObject<HTMLElement | null>, {
  scrollEl, pages, stepsPerPage, stepsPerBar, playing, isPlaying, following,
}: MarksProps) {
  const [strip, setStrip] = useState<Strip | null>(null);
  const [fault, setFault] = useState<{ error: unknown }>();
  if (fault) throw fault.error;
  const pageCount = pages.length;
  // Pages can trade widths without a change to the strip's.
  const widths = pages.map(page => page.tracks.length > 0).join();
  const barsPerPage = Math.ceil(stepsPerPage / stepsPerBar);
  const layout = useMemo(() => strip && layoutBarMarks(pageCount, barsPerPage, strip.row - 2 * INSET), [strip, pageCount, barsPerPage]);
  const hideTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const idle = useRef(false);
  const press = useRef<{ id: number; x: number; lit: boolean; from: number; moved: boolean } | null>(null);

  const guard: Guard = run => (...args) => {
    try {
      run(...args);
    } catch (error) {
      setFault({ error });
    }
  };

  useLayoutEffect(() => {
    const update = () => {
      const next = measure(scrollEl, stepsPerPage, stepsPerBar);
      // The marks take the room that the grid kept for them.
      scrollEl.removeAttribute('data-overflow');
      setStrip(last => JSON.stringify(last) === JSON.stringify(next) ? last : next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(guard(update));
    observer.observe(scrollEl);
    observer.observe(scrollEl.firstElementChild!);
    return () => observer.disconnect();
  }, [scrollEl, widths, stepsPerPage, stepsPerBar]);

  const share = (bar: number, bars: number, left: number) => {
    const { starts, view } = strip!;
    return shareInView(starts[bar]!, starts[bar + bars]!, left, left + view);
  };

  /**
   * Lights the marks and says which bars are in view. Following would make a screen reader speak every bar,
   * so the value then waits for `speak`.
   */
  const paintNow = (speak: boolean) => {
    const slider = row.current;
    const quiet = !speak && isPlaying && following;
    if (!strip || !layout || !slider || (quiet && idle.current)) return;
    const left = scrollEl.scrollLeft;
    if (!idle.current) {
      const { children } = slider.firstElementChild!;
      layout.marks.forEach(({ bar, bars }, index) => {
        const mark = children[index]!;
        const { style } = mark.firstElementChild as HTMLElement;
        const lit = String(share(bar, bars, left));
        if (style.opacity !== lit) style.opacity = lit;
        mark.classList.toggle('bar-mark-playing', playing >= bar && playing < bar + bars);
      });
    }
    if (quiet) return;
    const total = strip.starts.length - 1;
    let first = 0;
    let last = 0;
    for (let bar = 1; bar <= total; bar++) {
      if (!share(bar - 1, 1, left)) continue;
      first ||= bar;
      last = bar;
    }
    // The number is how far along the strip is, as in a scroll bar. The text names the bars.
    const values = {
      'aria-valuenow': `${Math.round(100 * Math.min(1, left / strip.max))}`,
      'aria-valuetext': `${first === last ? `Bar ${first}` : `Bars ${first} to ${last}`} of ${total}`,
    };
    for (const [name, value] of Object.entries(values)) {
      if (slider.getAttribute(name) !== value) slider.setAttribute(name, value);
    }
  };
  const paint = useEffectEvent((speak = false) => paintNow(speak));

  const hide = useEffectEvent(() => {
    clearInterval(hideTimer.current);
    idle.current = true;
    row.current?.setAttribute('data-idle', '');
  });

  /** Shows the marks. While playing, they go again after a while. */
  const show = useEffectEvent(() => {
    clearInterval(hideTimer.current);
    if (isPlaying) {
      hideTimer.current = setInterval(() => {
        if (!press.current) hide();
      }, LINGER);
    }
    if (!idle.current) return;
    idle.current = false;
    row.current?.removeAttribute('data-idle');
    paint(true);
  });

  const scrollTo = (left: number) => {
    // The strip's signal for a manual scroll. The next step could otherwise scroll back first.
    scrollEl.dispatchEvent(new WheelEvent('wheel', { deltaX: 1 }));
    scrollEl.scrollTo({ left, behavior: 'instant' });
    paintNow(true);
  };

  const onScroll = useEffectEvent(() => {
    if (!following) show();
    paint();
  });

  /** How far along the marks a point is, in the layout's px. The host page can be scaled. */
  const along = (clientX: number) => {
    const { left, width } = row.current!.querySelector('.bar-marks-list')!.getBoundingClientRect();
    return (clientX - left) * layout!.width / width;
  };

  /** Where a point on the marks is on the strip. */
  const place = (x: number) => {
    const { starts } = strip!;
    const { bar } = barAt(layout!, x);
    const whole = Math.min(Math.floor(bar), starts.length - 2);
    return starts[whole]! + (bar - whole) * (starts[whole + 1]! - starts[whole]!);
  };

  /** To the start of the bar at a point. The outer half of the last bar goes to the end of the strip. */
  const jump = (x: number) => {
    const { starts, max } = strip!;
    const { bar } = barAt(layout!, x);
    scrollTo(bar > starts.length - 1.5 ? max : starts[Math.floor(bar)]!);
  };

  const onPointerDown = useEffectEvent((event: PointerEvent) => {
    // The first tap on hidden marks only shows them.
    if (!layout || !strip || press.current || event.button || idle.current) return;
    const x = along(event.clientX);
    const { bar, bars } = layout.marks[barAt(layout, x).index]!;
    // Pressing a lit mark may be the start of a drag, so it waits.
    const lit = share(bar, bars, scrollEl.scrollLeft) > 0;
    if (!lit) jump(x);
    row.current!.setPointerCapture?.(event.pointerId);
    press.current = { id: event.pointerId, x, lit, from: scrollEl.scrollLeft, moved: false };
  });

  /** Moves with the pointer, and reaches the ends of the strip at the first and last marks. */
  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const held = press.current;
    if (held?.id !== event.pointerId || !layout || !strip) return;
    const x = along(event.clientX);
    if (!held.moved && Math.abs(x - held.x) < DRAG_THRESHOLD) return;
    held.moved = true;
    const half = layout.pitch / 2;
    const at = place(held.x);
    const by = place(x) - at;
    if (x > held.x) {
      const rest = strip.starts.at(-1)! - at;
      scrollTo(x >= layout.width - half ? strip.max : held.from + by * (strip.max - held.from) / rest);
    } else {
      scrollTo(x <= half ? 0 : held.from + by * held.from / at);
    }
  });

  const onPointerUp = useEffectEvent((event: PointerEvent) => {
    const held = press.current;
    if (held?.id !== event.pointerId) return;
    press.current = null;
    if (event.type === 'pointerup' && held.lit && !held.moved && layout) jump(held.x);
  });

  /** As over the strip: sideways, or with Shift. Up and down still scrolls the page. */
  const onWheel = useEffectEvent((event: WheelEvent) => {
    const { deltaX, deltaY, deltaMode, shiftKey, ctrlKey } = event;
    const by = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : shiftKey ? deltaY : 0;
    if (!strip || !by || ctrlKey) return;
    event.preventDefault();
    scrollTo(scrollEl.scrollLeft + by * [1, LINE, strip.view][deltaMode]!);
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!strip || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { starts, view, max } = strip;
    const left = scrollEl.scrollLeft;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowDown': next = starts.filter(start => start < left - ROUNDING).at(-1) ?? 0; break;
      case 'ArrowRight': case 'ArrowUp': next = starts.find(start => start > left + ROUNDING) ?? left; break;
      case 'PageDown': next = left - view; break;
      case 'PageUp': next = left + view; break;
      case 'Home': next = 0; break;
      case 'End': next = max; break;
      default: return;
    }
    event.preventDefault();
    scrollTo(next);
  });

  const visible = !!layout;
  useLayoutEffect(() => {
    const slider = row.current;
    if (!visible || !slider) return;
    const listeners = new AbortController();
    const options = { passive: true, signal: listeners.signal };
    slider.addEventListener('pointerdown', guard(event => onPointerDown(event)), options);
    slider.addEventListener('pointermove', guard(event => onPointerMove(event)), options);
    slider.addEventListener('pointerup', guard(event => onPointerUp(event)), options);
    slider.addEventListener('pointercancel', guard(event => onPointerUp(event)), options);
    slider.addEventListener('keydown', guard(event => onKeyDown(event)), { signal: listeners.signal });
    slider.addEventListener('wheel', guard(event => onWheel(event)), { signal: listeners.signal });
    slider.addEventListener('focus', guard(() => paint(true)), options);

    // Chromium also sends moves when the strip scrolls under a still mouse.
    let mouse = '';
    for (const element of [scrollEl, slider]) {
      element.addEventListener('pointermove', guard(({ clientX, clientY }) => {
        const at = `${clientX} ${clientY}`;
        if (at !== mouse) show();
        mouse = at;
      }), options);
      for (const type of ['pointerdown', 'focusin', 'keydown']) element.addEventListener(type, guard(() => show()), options);
    }
    scrollEl.addEventListener('scroll', guard(() => onScroll()), options);
    // Keep the height of the scroll bar that goes, so that nothing below moves.
    const { offsetHeight } = scrollEl;
    scrollEl.setAttribute('data-bar-marks', '');
    slider.style.setProperty('padding-bottom', `${offsetHeight - scrollEl.offsetHeight}px`);
    return () => {
      listeners.abort();
      press.current = null;
      scrollEl.removeAttribute('data-bar-marks');
    };
  }, [row, scrollEl, visible]);

  // Before the effects below, so that they paint the marks' new state.
  useLayoutEffect(() => {
    if (isPlaying) hide();
    else show();
    return () => clearInterval(hideTimer.current);
  }, [isPlaying, visible]);

  useLayoutEffect(() => { if (!following) show(); }, [following]);
  useLayoutEffect(() => paint(), [strip, layout, playing, isPlaying, following]);

  return layout;
}
