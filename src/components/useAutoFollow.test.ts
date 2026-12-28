import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { useCallback } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useAutoFollow, useMeasuredAutoFollow } from './useAutoFollow.js';

function setup(targetX = 50, isPlaying = true) {
  const { container } = render(null);
  const scrollEl = container;
  Object.defineProperty(scrollEl, 'clientWidth', { value: 200 });

  const hook = renderHook(
    ({ targetX, isPlaying }) => useAutoFollow(scrollEl, targetX, { isPlaying }),
    { initialProps: { targetX, isPlaying } },
  );
  return { scrollEl, ...hook };
}

describe('useAutoFollow', () => {
  it('scrolls past the right margin, pauses on horizontal wheel, and resumes at the latest target', () => {
    const { scrollEl, result, rerender } = setup();
    rerender({ targetX: 180, isPlaying: true });
    expect(scrollEl.scrollLeft).toBe(30);
    fireEvent.scroll(scrollEl);
    expect(result.current.following).toBe(true);

    fireEvent.wheel(scrollEl, { deltaX: -20, deltaY: 10 });
    expect(result.current.following).toBe(false);
    rerender({ targetX: 220, isPlaying: true });
    expect(scrollEl.scrollLeft).toBe(30);

    act(() => result.current.resume());
    expect(result.current.following).toBe(true);
    expect(scrollEl.scrollLeft).toBe(70);
  });

  it.each([
    { deltaX: 0, deltaY: 20, shiftKey: false },
    { deltaX: 10, deltaY: -20, shiftKey: false },
    { deltaX: 20, deltaY: -20, shiftKey: false },
    { deltaX: 0, deltaY: 0, shiftKey: true },
  ])('keeps following after wheel input %j', (wheel) => {
    const { scrollEl, result, rerender } = setup();
    fireEvent.wheel(scrollEl, wheel);
    expect(result.current.following).toBe(true);

    rerender({ targetX: 180, isPlaying: true });
    expect(scrollEl.scrollLeft).toBe(30);
  });

  it('follows on play after several scrolls while stopped', () => {
    const { scrollEl, result, rerender } = setup(50, false);
    for (let left = 10; left <= 60; left += 10) {
      scrollEl.scrollLeft = left;
      fireEvent.scroll(scrollEl);
    }
    expect(result.current.following).toBe(false);
    rerender({ targetX: 50, isPlaying: true });
    rerender({ targetX: 220, isPlaying: true });
    expect(result.current.following).toBe(true);
    expect(scrollEl.scrollLeft).toBe(70);
  });

  it('pauses on Shift plus vertical wheel', () => {
    const { scrollEl, result } = setup();
    fireEvent.wheel(scrollEl, { deltaY: -20, shiftKey: true });
    expect(result.current.following).toBe(false);
  });

  it('keeps following through a tap, pauses on a drag, and re-arms on the next play', () => {
    const { scrollEl, result, rerender } = setup(180);
    fireEvent.pointerDown(scrollEl, { pointerId: 1, clientX: 10 });
    expect(result.current.following).toBe(true);
    fireEvent.pointerUp(scrollEl, { pointerId: 1, clientX: 10 });
    expect(result.current.following).toBe(true);

    fireEvent.pointerDown(scrollEl, { pointerId: 2, clientX: 10 });
    fireEvent.pointerMove(scrollEl, { pointerId: 2, clientX: 12 });
    expect(result.current.following).toBe(true);
    fireEvent.pointerMove(scrollEl, { pointerId: 2, clientX: 30 });
    fireEvent.pointerUp(scrollEl, { pointerId: 2, clientX: 30 });
    expect(result.current.following).toBe(false);

    rerender({ targetX: 240, isPlaying: false });
    expect(result.current.following).toBe(false);
    expect(scrollEl.scrollLeft).toBe(30);

    rerender({ targetX: 240, isPlaying: true });
    expect(result.current.following).toBe(true);
    expect(scrollEl.scrollLeft).toBe(90);
  });

  it('pauses on an unowned scroll and follows a loop back to the left', () => {
    const { scrollEl, result, rerender } = setup(400);
    scrollEl.scrollLeft = 270;
    fireEvent.scroll(scrollEl);
    expect(result.current.following).toBe(false);

    rerender({ targetX: 70, isPlaying: true });
    expect(scrollEl.scrollLeft).toBe(270);

    act(() => result.current.resume());
    expect(scrollEl.scrollLeft).toBe(20);
  });

  it('uses the supplied margin and does not scroll while stopped', () => {
    const scrollEl = document.createElement('div');
    Object.defineProperty(scrollEl, 'clientWidth', { value: 200 });
    const { rerender } = renderHook(
      ({ isPlaying }) => useAutoFollow(scrollEl, 185, { isPlaying, margin: 20 }),
      { initialProps: { isPlaying: false } },
    );
    expect(scrollEl.scrollLeft).toBe(0);
    rerender({ isPlaying: true });
    expect(scrollEl.scrollLeft).toBe(5);
  });
});

describe('useMeasuredAutoFollow by row', () => {
  function setupRows(scrollHeight = 2000) {
    const { container } = render(null);
    Object.defineProperties(container, {
      clientHeight: { configurable: true, value: 500 },
      scrollHeight: { value: scrollHeight },
      scrollTo: { value: vi.fn() },
    });
    const scrollTo = vi.mocked(container.scrollTo as (options: ScrollToOptions) => void);
    const hook = renderHook(
      ({ y, isPlaying }) => {
        const getTarget = useCallback(() => ({ y }), [y]);
        return useMeasuredAutoFollow(container, isPlaying, getTarget, 'y');
      },
      { initialProps: { y: 300, isPlaying: true } },
    );
    const scroll = (top: number) => {
      container.scrollTop = top;
      fireEvent.scroll(container);
    };
    return { container, scrollTo, scroll, ...hook };
  }

  it('jumps to the first row, then scrolls smoothly to rows up to a screen away', () => {
    const { scrollTo, scroll, rerender } = setupRows();
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 300, behavior: 'instant' });
    scroll(300);
    rerender({ y: 500, isPlaying: true });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'smooth' });
    scroll(500);
    rerender({ y: 1400, isPlaying: true });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1400, behavior: 'instant' });
    scroll(1400);
    rerender({ y: 1900, isPlaying: true });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1500, behavior: 'smooth' });
  });

  it('jumps when the player asks for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { scrollTo, scroll, rerender } = setupRows();
    scroll(300);
    rerender({ y: 500, isPlaying: true });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'instant' });
    vi.unstubAllGlobals();
  });

  it('keeps following through its own smooth scroll, and pauses when someone scrolls away', () => {
    const { scrollTo, scroll, result, rerender } = setupRows();
    for (const top of [100, 250, 300]) scroll(top);
    expect(result.current.following).toBe(true);

    scroll(260);
    expect(result.current.following).toBe(false);
    rerender({ y: 500, isPlaying: true });
    expect(scrollTo).toHaveBeenCalledTimes(1);

    act(() => result.current.resume());
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'instant' });
  });

  it('keeps following when the screen turns and leaves less to scroll', () => {
    const { container, scroll, result } = setupRows();
    scroll(300);
    Object.defineProperty(container, 'clientHeight', { value: 1900 });
    scroll(100);
    expect(result.current.following).toBe(true);
    scroll(40);
    expect(result.current.following).toBe(false);
  });

  it('pauses on a vertical wheel only', () => {
    const { container, result } = setupRows();
    fireEvent.wheel(container, { deltaX: 20 });
    fireEvent.wheel(container, { deltaY: 20, shiftKey: true });
    expect(result.current.following).toBe(true);
    fireEvent.wheel(container, { deltaY: 20 });
    expect(result.current.following).toBe(false);
  });

  it('keeps following while someone uses the transport', () => {
    const { container, scroll, result } = setupRows();
    scroll(300);
    container.insertAdjacentHTML('beforeend', '<div class="transport-bar"><button>Loop</button></div>');
    const button = container.querySelector('button')!;
    fireEvent.wheel(button, { deltaY: 20 });
    fireEvent.pointerDown(button, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 10, clientY: 40 });
    fireEvent.pointerUp(button, { pointerId: 1, clientX: 10, clientY: 40 });
    expect(result.current.following).toBe(true);
    scroll(200);
    expect(result.current.following).toBe(false);
  });
});
