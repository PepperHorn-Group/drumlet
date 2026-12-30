import { useCallback, useEffect } from 'react';
import { useMeasuredAutoFollow } from './useAutoFollow.js';

/** Kept clear above a row that the page scrolls to. */
const ROOM = 8;

/** The part of the window that nothing covers. */
function clearArea() {
  const top = document.querySelector('.challenge-bar')?.getBoundingClientRect().bottom ?? 0;
  const bottom = document.querySelector('.mpc-pads')?.getBoundingClientRect().top ?? innerHeight;
  return { top, bottom };
}

function rowTop(row: HTMLElement) {
  const { top, bottom } = row.getBoundingClientRect();
  const area = clearArea();
  const page = document.documentElement;
  return top >= area.top && bottom <= area.bottom ? page.scrollTop : page.scrollTop + top - area.top - ROOM;
}

/** Scrolls the page to a row, unless all of it is in sight. */
export function scrollPageTo(row: HTMLElement) {
  const page = document.documentElement;
  const top = Math.max(0, rowTop(row));
  const distance = Math.abs(top - page.scrollTop);
  if (distance < 1) return;
  const smooth = distance <= page.clientHeight && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  page.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
}

/** Keeps a row in sight while it plays, by the rule in `useMeasuredAutoFollow`. The whole page scrolls, not an element of it. */
export function usePageFollow(isPlaying: boolean, enabled: boolean, findRow: () => HTMLElement | null) {
  const page = enabled ? document.documentElement : null;
  const getTarget = useCallback(() => {
    const row = findRow();
    return row && { y: rowTop(row) };
  }, [findRow]);
  const { resume } = useMeasuredAutoFollow(page, isPlaying, getTarget, 'y');

  useEffect(() => {
    if (!page) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    // The document reports the page's scrolling, and the rule listens to its element.
    document.addEventListener('scroll', event => {
      if (event.target === document) page.dispatchEvent(new Event('scroll'));
    }, { signal, passive: true });
    // Dragging with a mouse, or turning a knob, doesn't scroll the page.
    const onKnob = ({ target }: Event) => target instanceof Element && !!target.closest('[role="slider"], input');
    document.body.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' || onKnob(event)) event.stopPropagation();
    }, { signal });
    document.body.addEventListener('wheel', event => { if (onKnob(event)) event.stopPropagation(); }, { signal, passive: true });
    return () => listeners.abort();
  }, [page]);

  /** Stops following, as scrolling does. */
  const pause = useCallback(() => { page?.dispatchEvent(new WheelEvent('wheel', { deltaY: 1 })); }, [page]);
  return { resume, pause };
}
