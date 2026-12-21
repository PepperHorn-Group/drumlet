// SPDX-License-Identifier: MIT
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { afterFrame } from './afterFrame.js';
import { holdHeight, parkPads, releasePads, showAllPads, showPadsInFrames } from './parkPads.js';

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

/** The view went without waiting for the message. Gets it ready before the browser draws again. */
function restore(element: HTMLElement | null, { display, openedWith, shown }: { display: Display; openedWith: Display; shown: boolean }) {
  if (!element || !shown) return;
  if (display !== openedWith && !element.style.minHeight) holdHeight(element);
  showAllPads(element);
}

/** Takes back the last request to open a view, on any player in the page. */
let dropLatest: (() => void) | undefined;

/**
 * Opens and closes the full view, and gets the message ready behind it, so that nothing is left to draw, and no note
 * is late, when the view closes. The message engraves a score along with the view, and draws a grid after it.
 */
export function useFullView({ surface, button, enabled, display, trackCount }: {
  surface: RefObject<HTMLElement | null>;
  button: RefObject<HTMLElement | null>;
  enabled: boolean;
  display: Display;
  trackCount: number;
}) {
  const [phase, setPhase] = useState<'closed' | 'loading' | 'failed' | 'opening' | 'open' | 'closing' | 'uncovered' | 'leaving'>('closed');
  const [openedWith, setOpenedWith] = useState(display);
  /** The message holds both displays, one of them out of sight. */
  const [both, setBoth] = useState(false);
  /** Tracks drawn so far in a grid that the message draws behind the view, one per frame. */
  const [drawnTracks, setDrawnTracks] = useState(0);
  /** The message has engraved a score behind the view. */
  const [engraved, setEngraved] = useState(false);
  const request = useRef<symbol>(undefined);

  const covered = phase === 'open' || phase === 'closing';
  // In the same commit as the view's score, so that the notes stop once for both.
  if (covered && display === 'notation' && openedWith === 'grid' && !both) setBoth(true);
  const drawingGrid = both && openedWith === 'notation' && phase !== 'closed';
  const ready = display === openedWith
    || (both && !(drawingGrid && drawnTracks <= trackCount) && (display === 'grid' || engraved));

  // Load before the first tap, outside the size that every host pays for up front.
  useEffect(() => { if (enabled && !FullViewComponent) loadFullView().catch(() => {}); }, [enabled]);

  const latest = useRef({ display, openedWith, shown: false });
  useLayoutEffect(() => {
    latest.current = { display, openedWith, shown: phase !== 'closed' && phase !== 'loading' && phase !== 'failed' };
  });

  useLayoutEffect(() => {
    const element = surface.current;
    if (!enabled) return;
    return () => {
      request.current = undefined;
      restore(element, latest.current);
      setPhase('closed');
    };
  }, [enabled, surface]);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    if (phase === 'opening') {
      parkPads(element);
      return afterFrame(() => setPhase('open'));
    }
    // Closing takes a frame for each step, because together they hold up the notes.
    if (phase === 'closing' && ready) {
      return afterFrame(() => {
        // React would hold the height after removing the old drawing, when WebKit has already moved the page.
        if (display !== openedWith) holdHeight(element);
        setPhase('uncovered');
      });
    }
    if (phase === 'uncovered') return showPadsInFrames(element, () => setPhase('leaving'));
    if (phase === 'closed') return releasePads(element, () => setBoth(false));
    if (phase === 'failed') {
      const timer = setTimeout(() => setPhase('closed'), 8000);
      return () => clearTimeout(timer);
    }
  }, [surface, phase, ready, display, openedWith]);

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
    setEngraved(false);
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
    drawInMessage();
    setPhase('closing');
  }

  /** The browser closes the dialog at once, as after a second Escape. */
  function dismiss() {
    request.current = undefined;
    restore(surface.current, latest.current);
    flushSync(() => setPhase('closed'));
    button.current?.focus({ preventScroll: true });
  }

  function closed() {
    const mine = request.current;
    afterFrame(() => {
      if (!mine || request.current !== mine) return;
      request.current = undefined;
      setPhase('closed');
      button.current?.focus({ preventScroll: true });
    });
  }

  return {
    View: enabled && (covered || phase === 'uncovered' || phase === 'leaving') ? FullViewComponent : undefined,
    loading: phase === 'loading',
    failed: phase === 'failed',
    /** Time for the dialog to go. The message is ready. */
    leaving: phase === 'leaving',
    /** The message keeps its drawing as it was. */
    covered,
    shown: covered ? openedWith : display,
    both,
    gridTracks: drawingGrid ? drawnTracks : Infinity,
    open, close, closed, dismiss, drawInMessage,
    /** Works when called from an old render, as the hidden score keeps the props it mounted with. */
    scoreEngraved: () => setEngraved(true),
  };
}
