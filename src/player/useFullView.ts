// SPDX-License-Identifier: MIT
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { PreparedScore } from '../components/NotationView.js';
import { afterFrame } from './afterFrame.js';
import { holdHeight, parkPads, releasePads, showAllPads, showPadsInFrames, showPlayingPads } from './parkPads.js';

type Display = 'grid' | 'notation';
type FullView = typeof import('./FullView.js').default;

let FullViewComponent: FullView | undefined;
let again = false;

/** The longest that closing may wait for slow frames, in ms. Only 1,024 pads on a slow device need longer. */
const CLOSE_LIMIT = 2000;

/** Closing at once can make notes late, so a second press within this time, in ms, counts as an accident. */
const DOUBLE_TAP = 300;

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
function restore(element: HTMLElement | null, { shown, changed }: { shown: boolean; changed: boolean }) {
  if (!element || !shown) return;
  if (changed) holdHeight(element);
  showAllPads(element);
}

/** Takes back the last request to open a view, on any player in the page. */
let dropLatest: (() => void) | undefined;

/**
 * Prepare a changed display behind the modal. While playing, reuse its score instead of engraving twice.
 */
export function useFullView({ surface, button, enabled, display, active, trackCount }: {
  surface: RefObject<HTMLElement | null>;
  button: RefObject<HTMLElement | null>;
  enabled: boolean;
  active: boolean;
  display: Display;
  trackCount: number;
}) {
  const [phase, setPhase] = useState<'closed' | 'loading' | 'failed' | 'opening' | 'open' | 'closing' | 'uncovered' | 'leaving'>('closed');
  const [openedWith, setOpenedWith] = useState(display);
  /** The message holds both displays, one of them out of sight. */
  const [both, setBoth] = useState(false);
  /** Tracks drawn so far in a grid that the message draws behind the view, one per frame. */
  const [drawnTracks, setDrawnTracks] = useState(0);
  const request = useRef<symbol>(undefined);

  // null means the score hasn't arrived. A fast close keeps Grid playing until Stop.
  const [preview, setPreview] = useState<PreparedScore | null>();
  const [previewDrawn, setPreviewDrawn] = useState(false);
  const covered = phase === 'open' || phase === 'closing';
  if (preview !== undefined && !covered && (!active || display === 'grid')) setPreview(undefined);
  if (covered && active && openedWith === 'grid' && display === 'notation' && !both && preview === undefined) setPreview(null);
  const inline = preview === null && active ? 'grid' : display;

  const drawingGrid = both && openedWith === 'notation' && phase !== 'closed';
  const ready = inline === openedWith || (both && !(drawingGrid && drawnTracks <= trackCount) && !(preview && !previewDrawn));

  // Load before the first tap, outside the size that every host pays for up front.
  useEffect(() => { if (enabled && !FullViewComponent) loadFullView().catch(() => {}); }, [enabled]);

  /** When someone first pressed Close. */
  const pressed = useRef(0);
  const parked = useRef(false);
  const latest = useRef({ shown: false, changed: false });
  useLayoutEffect(() => {
    if (parked.current && surface.current && inline === 'grid' && (phase === 'leaving' || phase === 'closed')) {
      showPlayingPads(surface.current);
    }
    latest.current = { changed: display !== openedWith, shown: phase !== 'closed' && phase !== 'loading' && phase !== 'failed' };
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
      parked.current = true;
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
    if (phase === 'closed') return releasePads(element, () => {
      parked.current = false;
      setBoth(false);
    });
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
    setOpenedWith(inline);
    setBoth(false);
    if (FullViewComponent) {
      setPhase('opening');
      return;
    }
    setPhase('loading');
    loadFullView().then(
      () => { if (current()) setPhase('opening'); },
      () => {
        if (!current()) return;
        setPhase('failed');
        setTimeout(() => { if (current()) setPhase('closed'); }, 8000);
      },
    );
  }

  function drawInMessage(score?: PreparedScore) {
    if (both || display === openedWith) return;
    if (display === 'notation' && active) {
      if (!score) return;
      setPreviewDrawn(false);
      setPreview({ ...score, svg: document.importNode(score.svg, true) });
    }
    setDrawnTracks(1);
    setBoth(true);
  }

  function close(event?: { timeStamp: number }) {
    // On a slow device, a press can wait a long time for its turn. Go by when it was made.
    // eslint-disable-next-line react-hooks/purity -- Runs when someone presses Close, not while rendering.
    const time = event?.timeStamp ?? performance.now();
    if (phase === 'open') {
      const mine = request.current;
      setTimeout(() => { if (request.current === mine) finish(); }, CLOSE_LIMIT);
      pressed.current = time;
      drawInMessage();
      setPhase('closing');
    } else if (time - pressed.current >= DOUBLE_TAP) finish();
  }

  /** Skips the rest of the steps. The dialog's own close event still reports that the view has gone. */
  function finish() {
    const dialog = surface.current?.parentElement?.querySelector<HTMLDialogElement>('.full-view[open]');
    if (!dialog) return;
    restore(surface.current, latest.current);
    flushSync(() => {
      setDrawnTracks(Infinity);
      setPhase('leaving');
    });
    dialog.close();
    button.current?.focus({ preventScroll: true });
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
    /** Closing without the score. Drawing it behind the closing view holds up the notes. */
    dropScore: preview === null && phase !== 'open',
    /** The message keeps its drawing as it was. */
    covered,
    shown: covered ? openedWith : inline,
    preview: preview ?? undefined,
    previewDrawn: () => setPreviewDrawn(true),
    both,
    gridTracks: drawingGrid ? drawnTracks : Infinity,
    open, close, closed, dismiss, drawInMessage,
  };
}
