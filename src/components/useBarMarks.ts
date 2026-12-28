// SPDX-License-Identifier: MIT
import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { barAt, layoutBarMarks, shareInView } from './barMarkLayout.js';

/** How long the marks stay after the last action while playing, in ms. */
const LINGER = 2500;
const DRAG_THRESHOLD = 4;
/** Space at each side of the row, in px. */
const INSET = 12;

export interface BarMarksProps {
  scrollEl: HTMLElement;
  pages: readonly unknown[];
  stepsPerPage: number;
  stepsPerBar: number;
  playhead: { page: number; step: number };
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
}

/** Reads one box per page. The bars in a page are the same width. */
function measure(scrollEl: HTMLElement, stepsPerPage: number, stepsPerBar: number): Strip | null {
  const strip = scrollEl.querySelector('.endless-grid-strip');
  const row = scrollEl.clientWidth;
  if (!strip || strip.getBoundingClientRect().width <= row + 1) return null;
  const label = scrollEl.querySelector('.endless-label-spacer')!.getBoundingClientRect().width;
  const origin = strip.getBoundingClientRect().left + label;
  const starts: number[] = [];
  let end = 0;
  for (const heading of scrollEl.querySelectorAll('.endless-page-heading')) {
    const { left, width } = heading.getBoundingClientRect();
    for (let step = 0; step < stepsPerPage; step += stepsPerBar) {
      starts.push(left - origin + width * step / stepsPerPage);
    }
    end = left - origin + width;
  }
  return { starts: [...starts, end], view: row - label, row };
}

/**
 * The marks work as the strip's scroll bar. Scrolling changes their DOM directly, because it goes on during
 * playback, when a render can make notes late.
 */
export function useBarMarks(row: RefObject<HTMLElement | null>, {
  scrollEl, pages, stepsPerPage, stepsPerBar, isPlaying, following,
}: BarMarksProps) {
  const [strip, setStrip] = useState<Strip | null>(null);
  const pageCount = pages.length;
  const barsPerPage = Math.ceil(stepsPerPage / stepsPerBar);
  const layout = useMemo(() => strip && layoutBarMarks(pageCount, barsPerPage, strip.row - 2 * INSET), [strip, pageCount, barsPerPage]);
  const hideTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const press = useRef<{ id: number; x: number; index: number; from: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const update = () => {
      const next = measure(scrollEl, stepsPerPage, stepsPerBar);
      setStrip(last => JSON.stringify(last) === JSON.stringify(next) ? last : next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(scrollEl);
    observer.observe(scrollEl.firstElementChild!);
    return () => observer.disconnect();
  }, [scrollEl, pageCount, stepsPerPage, stepsPerBar]);

  const isIdle = () => row.current!.hasAttribute('data-idle');

  const marksLeft = () => row.current!.querySelector('.bar-marks-list')!.getBoundingClientRect().left;

  const share = (bar: number, bars: number) => {
    const { starts, view } = strip!;
    const left = scrollEl.scrollLeft;
    return shareInView(starts[bar]!, starts[bar + bars]!, left, left + view);
  };

  const paint = useEffectEvent(() => {
    const slider = row.current;
    if (!strip || !layout || !slider) return;
    if (!isIdle()) {
      layout.marks.forEach(({ bar, bars }, index) => {
        const { style } = slider.querySelector('.bar-marks-list')!.children[index]!.firstElementChild as HTMLElement;
        const lit = String(share(bar, bars));
        if (style.opacity !== lit) style.opacity = lit;
      });
    }
    // Following would make a screen reader speak every bar.
    if (isPlaying && following && slider === slider.ownerDocument.activeElement) return;
    const total = strip.starts.length - 1;
    const inView = Array.from({ length: total }, (_, bar) => bar).filter(bar => share(bar, 1) > 0);
    const first = (inView[0] ?? 0) + 1;
    const last = (inView.at(-1) ?? 0) + 1;
    const text = `${first === last ? `Bar ${first}` : `Bars ${first} to ${last}`} of ${total}`;
    if (slider.getAttribute('aria-valuetext') === text) return;
    slider.setAttribute('aria-valuenow', String(first));
    slider.setAttribute('aria-valuetext', text);
  });

  const hide = useEffectEvent(() => {
    clearInterval(hideTimer.current);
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
    if (!row.current || !isIdle()) return;
    row.current.removeAttribute('data-idle');
    paint();
  });

  const scrollTo = (left: number) => {
    // The strip's signal for a manual scroll. The next step could otherwise scroll back first.
    scrollEl.dispatchEvent(new WheelEvent('wheel', { deltaX: 1 }));
    scrollEl.scrollTo({ left, behavior: 'instant' });
  };

  const onScroll = useEffectEvent(() => {
    if (!following) show();
    paint();
  });

  const onPointerDown = useEffectEvent((event: PointerEvent) => {
    // The first tap on hidden marks only shows them.
    if (!layout || !strip || press.current || event.button || isIdle()) return;
    const { index } = barAt(layout, event.clientX - marksLeft());
    const { bar, bars } = layout.marks[index]!;
    // Pressing a lit mark may be the start of a drag, so it waits.
    if (!share(bar, bars)) scrollTo(strip.starts[bar]!);
    row.current!.setPointerCapture?.(event.pointerId);
    press.current = { id: event.pointerId, x: event.clientX, index, from: scrollEl.scrollLeft, moved: false };
  });

  /** Where a point on the marks is on the strip. */
  const place = (clientX: number) => {
    const { bar } = barAt(layout!, clientX - marksLeft());
    const { starts } = strip!;
    const whole = Math.min(Math.floor(bar), starts.length - 2);
    return starts[whole]! + (bar - whole) * (starts[whole + 1]! - starts[whole]!);
  };

  const onPointerMove = useEffectEvent((event: PointerEvent) => {
    const held = press.current;
    if (held?.id !== event.pointerId || !layout || !strip) return;
    if (!held.moved && Math.abs(event.clientX - held.x) < DRAG_THRESHOLD) return;
    held.moved = true;
    scrollTo(held.from + place(event.clientX) - place(held.x));
  });

  const onPointerUp = useEffectEvent((event: PointerEvent) => {
    const held = press.current;
    if (held?.id !== event.pointerId) return;
    press.current = null;
    const mark = layout?.marks[held.index];
    if (event.type === 'pointerup' && !held.moved && mark) scrollTo(strip!.starts[mark.bar]!);
  });

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!strip || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { starts, view } = strip;
    const left = scrollEl.scrollLeft;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowDown': next = starts.filter(start => start < left - 1).at(-1) ?? 0; break;
      case 'ArrowRight': case 'ArrowUp': next = starts.find(start => start > left + 1) ?? left; break;
      case 'PageDown': next = left - view; break;
      case 'PageUp': next = left + view; break;
      case 'Home': next = 0; break;
      case 'End': next = starts.at(-1)!; break;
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
    slider.addEventListener('pointerdown', event => onPointerDown(event), options);
    slider.addEventListener('pointermove', event => onPointerMove(event), options);
    slider.addEventListener('pointerup', event => onPointerUp(event), options);
    slider.addEventListener('pointercancel', event => onPointerUp(event), options);
    slider.addEventListener('keydown', event => onKeyDown(event), { signal: listeners.signal });

    // Chromium also sends moves when the strip scrolls under a still mouse.
    let mouse = '';
    for (const element of [scrollEl, slider]) {
      element.addEventListener('pointermove', ({ clientX, clientY }) => {
        const at = `${clientX} ${clientY}`;
        if (at !== mouse) show();
        mouse = at;
      }, options);
      for (const type of ['pointerdown', 'focusin', 'keydown']) element.addEventListener(type, () => show(), options);
    }
    scrollEl.addEventListener('scroll', () => onScroll(), options);
    scrollEl.setAttribute('data-bar-marks', '');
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
  useLayoutEffect(() => paint(), [strip, layout]);

  return layout;
}
