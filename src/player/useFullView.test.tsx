// SPDX-License-Identifier: MIT
import { act, cleanup, createEvent, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNewPatternState } from '../state/sequencerReducer.js';
import { useFullView } from './useFullView.js';

const LIMIT = 2000;
const state = createNewPatternState();
const noop = () => {};

/** Wraps `closed` and `dismiss` as the app does, to hear that the view has gone. */
function Host({ enabled = true, onGone }: { enabled?: boolean; onGone(how: string): void }) {
  const surface = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const full = useFullView({ surface, button, enabled, display: 'grid', active: false, trackCount: 1 });
  return (
    <div className="host">
      <div ref={surface} className="host-surface">
        <div className="endless-track-row"><div className="endless-track-page"><i className="step-cell" /></div></div>
        <button ref={button} type="button" className="host-open-btn" onClick={full.open}>Full view</button>
      </div>
      {full.View && (
        <full.View
          state={state} step={-1} isPlaying={false} display="grid" playButton={null}
          leaving={full.leaving} dropScore={full.dropScore}
          setDisplay={noop} setBpm={noop} setLoop={noop} onSeek={noop}
          onDrawn={full.drawInMessage}
          onClose={full.close}
          onDismiss={() => { full.dismiss(); onGone('dismiss'); }}
          onClosed={() => { full.closed(); onGone('close'); }}
        />
      )}
    </div>
  );
}

describe('closing the full view while no frames are drawn', () => {
  const frames = new Map<number, FrameRequestCallback>();
  const closes = vi.fn();
  const onGone = vi.fn();
  const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const dialog = () => find<HTMLDialogElement>('dialog');
  const pad = () => find('.endless-track-page').style.contentVisibility;
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const drawFrame = () => {
    act(() => {
      const due = [...frames.values()];
      frames.clear();
      for (const frame of due) frame(0);
    });
    pass(4);
  };
  const press = {
    Close: () => {
      const click = createEvent.click(find('.full-view-close-btn'));
      Object.defineProperty(click, 'timeStamp', { value: performance.now() });
      fireEvent(find('.full-view-close-btn'), click);
    },
    Escape: () => fireEvent(dialog(), new Event('cancel', { cancelable: true })),
  };
  const open = () => {
    fireEvent.click(find('.host-open-btn'));
    drawFrame();
    expect(dialog().open).toBe(true);
    expect(pad()).toBe('hidden');
  };

  beforeEach(async () => {
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) { this.open = true; },
      close(this: HTMLDialogElement) {
        if (!this.open) return;
        this.open = false;
        setTimeout(() => this.dispatchEvent(new Event('close')));
      },
    });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    await import('./FullView.js');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    let id = 0;
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => { frames.set(++id, frame); return id; });
    vi.stubGlobal('cancelAnimationFrame', (frame: number) => { frames.delete(frame); });
    document.addEventListener('close', closes, true);
  });
  afterEach(() => {
    cleanup();
    document.removeEventListener('close', closes, true);
    frames.clear();
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = async () => {
    const view = render(<Host onGone={onGone} />);
    await act(async () => { await import('./FullView.js'); });
    open();
    return view;
  };

  it.each(['Close', 'Escape'] as const)('closes at the limit after %s, and reports it once', async way => {
    await start();
    press[way]();
    pass(LIMIT - 1);
    expect(dialog().open).toBe(true);
    pass(1);
    expect(dialog().open).toBe(false);
    expect(pad()).not.toBe('hidden');
    expect(document.activeElement).toBe(find('.host-open-btn'));
    pass(LIMIT);
    drawFrame();
    expect(dialog()).toBeNull();
    pass(LIMIT);
    expect(closes).toHaveBeenCalledTimes(1);
    expect(onGone.mock.calls).toEqual([['close']]);
  });

  it.each(['Close', 'Escape'] as const)('ignores a second %s for 300 ms, then closes at once and leaves the next view open', async way => {
    await start();
    press[way]();
    pass(299);
    press[way]();
    expect(dialog().open).toBe(true);
    pass(1);
    press[way]();
    expect(dialog().open).toBe(false);
    pass(0);
    drawFrame();
    expect(closes).toHaveBeenCalledTimes(1);
    expect(onGone.mock.calls).toEqual([['close']]);

    open();
    pass(LIMIT * 2);
    expect(dialog().open).toBe(true);
    expect(closes).toHaveBeenCalledTimes(1);
  });

  /** Draws every frame that closing needs, one every 16 ms. The message is ready when this returns. */
  const drawUntilReady = () => {
    let drawn = 0;
    while (frames.size && drawn < 20) {
      pass(12);
      drawFrame();
      drawn++;
    }
    return drawn * 16;
  };

  it('keeps the view until 300 ms after Close, though the message is ready', async () => {
    await start();
    press.Close();
    const ready = drawUntilReady();
    expect(ready).toBeLessThan(200);
    expect(pad()).not.toBe('hidden');
    pass(200 - ready);
    press.Close();
    pass(99);
    expect(frames.size).toBe(0);
    pass(1);
    for (let drawn = 0; drawn < 3; drawn++) {
      expect(dialog().open).toBe(true);
      drawFrame();
    }
    expect(dialog().open).toBe(false);
    pass(1);
    drawFrame();
    expect(document.activeElement).toBe(find('.host-open-btn'));
    expect(onGone.mock.calls).toEqual([['close']]);

    open();
    pass(LIMIT * 2);
    expect(dialog().open).toBe(true);
    expect(closes).toHaveBeenCalledTimes(1);
  });

  it.each([['click', 0], ['pointerCancel', 0], ['pointerUp', 100]] as const)('waits for a second tap that has begun, until its %s', async (end, more) => {
    await start();
    press.Close();
    drawUntilReady();
    fireEvent.pointerDown(find('.full-view-page'));
    for (let drawn = 0; drawn < 20; drawn++) {
      pass(16);
      drawFrame();
    }
    expect(dialog().open).toBe(true);
    fireEvent[end](find('.full-view-page'));
    pass(more);
    for (let drawn = 0; drawn < 6; drawn++) drawFrame();
    expect(dialog()?.open ?? false).toBe(false);
  });

  it('closes as soon as the message is ready after Escape, or when that took over 300 ms', async () => {
    await start();
    press.Escape();
    expect(drawUntilReady()).toBeLessThan(200);
    expect(dialog()?.open ?? false).toBe(false);
    pass(0);
    drawFrame();

    open();
    press.Close();
    pass(300);
    drawUntilReady();
    pass(1);
    drawUntilReady();
    expect(dialog()?.open ?? false).toBe(false);
  });

  it.each(['closed by the browser', 'turned off', 'removed'])('drops the wait when the view is %s', async how => {
    const { rerender, unmount } = await start();
    press.Close();
    drawUntilReady();
    expect(dialog().open).toBe(true);
    if (how === 'closed by the browser') fireEvent(dialog(), new Event('cancel', { cancelable: false }));
    else if (how === 'turned off') rerender(<Host enabled={false} onGone={onGone} />);
    else unmount();
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close');
    pass(LIMIT * 2);
    expect(close).not.toHaveBeenCalled();
    close.mockRestore();
    expect(closes).not.toHaveBeenCalled();
  });

  it('goes by when Close was tapped, not when the page got round to it', async () => {
    await start();
    press.Close();
    const late = createEvent.click(find('.full-view-close-btn'));
    Object.defineProperty(late, 'timeStamp', { value: performance.now() + 60 });
    pass(1000);
    fireEvent(find('.full-view-close-btn'), late);
    expect(dialog().open).toBe(true);
  });

  it('leaves the next view open after the browser closes this one', async () => {
    await start();
    press.Close();
    fireEvent(dialog(), new Event('cancel', { cancelable: false }));
    expect(dialog()).toBeNull();
    expect(onGone.mock.calls).toEqual([['dismiss']]);
    open();
    pass(LIMIT * 2);
    expect(dialog().open).toBe(true);
  });

  it('leaves nothing behind when it is turned off or removed', async () => {
    const { rerender, unmount } = await start();
    press.Close();
    rerender(<Host enabled={false} onGone={onGone} />);
    expect(dialog()).toBeNull();
    pass(0);
    drawFrame();

    rerender(<Host onGone={onGone} />);
    open();
    pass(LIMIT * 2);
    expect(dialog().open).toBe(true);
    press.Close();
    unmount();
    pass(LIMIT * 2);
    expect(closes).not.toHaveBeenCalled();
    expect(onGone).not.toHaveBeenCalled();
  });
});
