// SPDX-License-Identifier: MIT
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { afterFrame } from './afterFrame.js';
import { holdHeight, parkPads, releasePads, showPads } from './parkPads.js';

type Display = 'grid' | 'notation';
type FullView = typeof import('./FullView.js').default;

let FullViewComponent: FullView | undefined;
let again = false;

/** WebKit remembers that a module failed to load, so the next try needs another address. */
function loadFullView() {
  const second = again;
  return (second
    // @ts-expect-error The query is for the bundler, which makes a second copy of the chunk.
    ? import('./FullView.js?again') as Promise<typeof import('./FullView.js')>
    : import('./FullView.js')
  ).then(module => { FullViewComponent = module.default; }, error => {
    again = !second;
    throw error;
  });
}

/** Takes back the last request to open a view, on any player in the page. */
let dropLatest: (() => void) | undefined;

/**
 * Opens and closes the full view, and gets the message ready behind it. The message draws a new display
 * as soon as the view has, so that nothing is left to draw, and no note is late, when the view closes.
 */
export function useFullView({ surface, button, enabled, display, trackCount }: {
  surface: RefObject<HTMLElement | null>;
  button: RefObject<HTMLElement | null>;
  enabled: boolean;
  display: Display;
  trackCount: number;
}) {
  const [phase, setPhase] = useState<'closed' | 'loading' | 'failed' | 'opening' | 'open' | 'closing'>('closed');
  const [openedWith, setOpenedWith] = useState(display);
  /** The message holds both displays, one of them out of sight. */
  const [both, setBoth] = useState(false);
  /** Tracks drawn so far in a grid that the message draws behind the view, one per frame. */
  const [drawnTracks, setDrawnTracks] = useState(0);
  const request = useRef<symbol>(undefined);

  const drawingGrid = both && openedWith === 'notation' && phase !== 'closed';
  const ready = display === openedWith || (both && !(drawingGrid && drawnTracks <= trackCount));
  const covered = phase === 'open' || (phase === 'closing' && !ready);

  // Load before the first tap, outside the size that every host pays for up front.
  useEffect(() => { if (enabled && !FullViewComponent) loadFullView().catch(() => {}); }, [enabled]);

  useLayoutEffect(() => {
    if (!enabled) return;
    return () => {
      request.current = undefined;
      setPhase('closed');
    };
  }, [enabled]);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    if (phase === 'opening') {
      parkPads(element);
      return afterFrame(() => setPhase('open'));
    }
    if (phase === 'closing' && ready) showPads(element);
    if (phase === 'closed') {
      showPads(element);
      return releasePads(element, () => setBoth(false));
    }
    if (phase === 'failed') {
      const timer = setTimeout(() => setPhase('closed'), 8000);
      return () => clearTimeout(timer);
    }
  }, [surface, phase, ready]);

  useEffect(() => {
    if (!drawingGrid || ready) return;
    return afterFrame(() => {
      if (surface.current) parkPads(surface.current);
      setDrawnTracks(count => count + 1);
    });
  }, [surface, drawingGrid, ready, drawnTracks]);

  function open() {
    dropLatest?.();
    const mine = Symbol();
    const current = () => request.current === mine;
    request.current = mine;
    dropLatest = () => {
      if (!current()) return;
      request.current = undefined;
      setPhase('closed');
    };
    setOpenedWith(display);
    setBoth(false);
    if (FullViewComponent) {
      setPhase('opening');
      return;
    }
    setPhase('loading');
    loadFullView().then(
      () => { if (current()) setPhase('opening'); },
      () => { if (current()) setPhase('failed'); },
    );
  }

  function drawInMessage() {
    if (both || display === openedWith) return;
    setDrawnTracks(1);
    setBoth(true);
  }

  function close() {
    if (phase !== 'open') return;
    // React would hold the height after removing the old drawing, when WebKit has already moved the page.
    if (surface.current && display !== openedWith) holdHeight(surface.current);
    drawInMessage();
    setPhase('closing');
  }

  function closed() {
    if (surface.current) showPads(surface.current);
    const mine = request.current;
    afterFrame(() => {
      if (!mine || request.current !== mine) return;
      request.current = undefined;
      setPhase('closed');
      button.current?.focus({ preventScroll: true });
    });
  }

  return {
    View: enabled && (phase === 'open' || phase === 'closing') ? FullViewComponent : undefined,
    loading: phase === 'loading',
    failed: phase === 'failed',
    /** Time for the dialog to go. The message is ready. */
    leaving: phase === 'closing' && ready,
    /** The message keeps its drawing as it was. */
    covered,
    shown: covered ? openedWith : display,
    both,
    gridTracks: drawingGrid ? drawnTracks : Infinity,
    open, close, closed, drawInMessage,
  };
}
