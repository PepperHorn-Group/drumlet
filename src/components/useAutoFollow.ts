// SPDX-License-Identifier: MIT
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const DRAG_THRESHOLD = 6;
/** `x` keeps a point inside the side margins. `y` puts a row at the top. */
type FollowTarget = { x: number; margin?: number } | { y: number };

/** Limits `y` to how far the element scrolls now. */
function reachable(element: HTMLElement, y: number) {
  return Math.max(0, Math.min(y, element.scrollHeight - element.clientHeight));
}

function scrollToRow(element: HTMLElement, y: number, jump: boolean) {
  const top = reachable(element, y);
  const distance = Math.abs(top - element.scrollTop);
  if (distance >= 1) {
    const smooth = !jump && distance <= element.clientHeight
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
  }
  return { top, distance };
}

function scrollToTarget(element: HTMLElement, { x, margin }: { x: number; margin?: number }): number | null {
  const width = element.clientWidth;
  if (!width) return null;

  const inset = Math.min(width / 2, Math.max(0, margin ?? width / 4));
  const left = element.scrollLeft;
  const minLeft = x - width + inset;
  const maxLeft = x - inset;
  const next = Math.max(0, Math.min(maxLeft, Math.max(minLeft, left)));
  if (next === left) return null;

  element.scrollLeft = next;
  // Read back the offset because the browser may clamp or round it.
  const actual = element.scrollLeft;
  return actual !== left ? actual : null;
}

export function useMeasuredAutoFollow(
  scrollEl: HTMLElement | null,
  isPlaying: boolean,
  getTarget: (element: HTMLElement) => FollowTarget | null,
  axis: 'x' | 'y' = 'x',
) {
  const [following, setFollowing] = useState(true);
  const [wasPlaying, setWasPlaying] = useState(isPlaying);
  const expectedScrollLeft = useRef<number | null>(null);
  const rowScroll = useRef<{ top: number; distance: number } | null>(null);
  const followNow = useRef<(() => void) | null>(null);
  const followingRef = useRef(following);
  const dragged = useRef(false);

  if (wasPlaying !== isPlaying) {
    setWasPlaying(isPlaying);
    if (isPlaying) setFollowing(true);
  }

  const resume = useCallback(() => setFollowing(true), []);
  const isTap = useCallback((clickDetail: number) => clickDetail === 0 || !dragged.current, []);

  useLayoutEffect(() => {
    if (!scrollEl) return;

    const doc = scrollEl.ownerDocument;
    let pointer: { id: number; x: number; y: number; wasFollowing: boolean } | null = null;
    const pause = () => {
      followingRef.current = false;
      setFollowing(false);
    };
    // Turning the tempo knob or pressing a button isn't scrolling.
    const onTransport = ({ target }: Event) => target instanceof Element && !!target.closest('.transport-bar');
    const onWheel = (event: WheelEvent) => {
      if (onTransport(event)) return;
      const { deltaX, deltaY, shiftKey } = event;
      if (axis === 'y') {
        if (Math.abs(deltaY) > Math.abs(deltaX) && !shiftKey) pause();
        return;
      }
      if (Math.abs(deltaX) > Math.abs(deltaY) || (shiftKey && deltaY !== 0)) pause();
    };
    const pointerDown = (event: PointerEvent) => {
      if (onTransport(event)) return;
      dragged.current = false;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, wasFollowing: followingRef.current };
    };
    const pointerMove = (event: PointerEvent) => {
      if (!pointer || pointer.id !== event.pointerId || dragged.current) return;
      if (Math.max(Math.abs(event.clientX - pointer.x), Math.abs(event.clientY - pointer.y)) < DRAG_THRESHOLD) return;
      dragged.current = true;
      if (pointer.wasFollowing || followingRef.current) pause();
    };
    const pointerEnd = (event: PointerEvent) => {
      if (pointer?.id === event.pointerId) pointer = null;
    };
    const onScroll = () => {
      if (axis === 'y') {
        const scroll = rowScroll.current;
        if (!scroll) return;
        // A smooth scroll to a row sends many events. Each one must get closer to it. Turning the phone
        // can leave less to scroll, and the browser then moves as near to the row as it can.
        const distance = Math.abs(reachable(scrollEl, scroll.top) - scrollEl.scrollTop);
        if (distance <= scroll.distance) {
          scroll.distance = distance;
          return;
        }
        rowScroll.current = null;
        if (pointer) dragged.current = true;
        pause();
        return;
      }
      const ownScroll = scrollEl.scrollLeft === expectedScrollLeft.current;
      expectedScrollLeft.current = null;
      if (ownScroll) return;
      if (pointer) dragged.current = true;
      pause();
    };

    scrollEl.addEventListener('wheel', onWheel, { passive: true });
    scrollEl.addEventListener('pointerdown', pointerDown, { passive: true });
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    doc.addEventListener('pointermove', pointerMove, { passive: true });
    doc.addEventListener('pointerup', pointerEnd, { passive: true });
    doc.addEventListener('pointercancel', pointerEnd, { passive: true });

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => followNow.current?.());
    observer?.observe(scrollEl);
    if (scrollEl.firstElementChild) observer?.observe(scrollEl.firstElementChild);

    return () => {
      scrollEl.removeEventListener('wheel', onWheel);
      scrollEl.removeEventListener('pointerdown', pointerDown);
      scrollEl.removeEventListener('scroll', onScroll);
      doc.removeEventListener('pointermove', pointerMove);
      doc.removeEventListener('pointerup', pointerEnd);
      doc.removeEventListener('pointercancel', pointerEnd);
      observer?.disconnect();
      expectedScrollLeft.current = null;
      rowScroll.current = null;
      dragged.current = false;
    };
  }, [scrollEl, axis]);

  useLayoutEffect(() => {
    followingRef.current = following;
    followNow.current = () => {
      if (!scrollEl || !isPlaying || !followingRef.current) return;
      const target = getTarget(scrollEl);
      if (!target) return;
      if ('y' in target) {
        rowScroll.current = scrollToRow(scrollEl, target.y, !rowScroll.current);
        return;
      }
      const offset = scrollToTarget(scrollEl, target);
      if (offset !== null) expectedScrollLeft.current = offset;
    };
    followNow.current();
  }, [scrollEl, isPlaying, following, getTarget]);

  return { following, resume, isTap };
}

export function useAutoFollow(
  scrollEl: HTMLElement | null,
  targetX: number | null,
  { isPlaying, margin }: { isPlaying: boolean; margin?: number },
): { following: boolean; resume(): void } {
  const getTarget = useCallback(() => targetX === null ? null : { x: targetX, margin }, [targetX, margin]);
  const { following, resume } = useMeasuredAutoFollow(scrollEl, isPlaying, getTarget);
  return { following, resume };
}
