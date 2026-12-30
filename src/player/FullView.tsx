// SPDX-License-Identifier: MIT
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import GrooveLock from '../components/GrooveLock.js';
import Knob from '../components/Knob.js';
import NotationBoundary from '../components/NotationBoundary.js';
import type { SequencerState } from '../state/sequencerReducer.js';
import type { PreparedScore } from '../components/NotationView.js';
import { afterFrame } from './afterFrame.js';
import Freeze from './Freeze.js';
import StackedGrid from './StackedGrid.js';

/** The dialog stays this long after Close is pressed, in ms, so a double tap can't reach the page behind. As in useFullView.ts. */
const DOUBLE_TAP = 300;

const SCROLL_KEYS: Record<string, -1 | 1> = {
  PageUp: -1, Home: -1, ArrowUp: -1, PageDown: 1, End: 1, ArrowDown: 1,
};

/** Browsers can pass a key that the dialog can't use on to the page behind it. */
function keepScrollInside(dialog: HTMLElement, event: KeyboardEvent) {
  if (event.defaultPrevented) return;
  const space = event.key === ' ';
  if (space && event.target instanceof Element && event.target.closest('button, input')) return;
  const direction = space ? (event.shiftKey ? -1 : 1) : SCROLL_KEYS[event.key];
  if (!direction) return;
  const room = direction < 0 ? dialog.scrollTop : dialog.scrollHeight - dialog.clientHeight - dialog.scrollTop;
  if (room < 1) event.preventDefault();
}

interface FullViewProps {
  name?: string;
  state: SequencerState;
  /** The place in the groove of the first page in `state`. */
  firstPage?: number;
  step: number;
  isPlaying: boolean;
  display: 'grid' | 'notation';
  playButton: ReactNode;
  leaving: boolean;
  dropScore: boolean;
  setDisplay(display: 'grid' | 'notation'): void;
  setBpm(bpm: number): void;
  /** Leave out where looping isn't a choice. */
  setLoop?(loop: boolean): void;
  onSeek(globalStep: number): void;
  /** The groove is on screen in the current display. */
  onDrawn(score?: PreparedScore): void;
  /** Someone wants to close the view. It closes once `leaving` is set. */
  onClose(event?: { timeStamp: number }): void;
  /** The browser closes the view now, without waiting. */
  onDismiss(): void;
  onClosed(): void;
}

interface Size {
  dialog: HTMLDialogElement;
  width: number;
  height: number;
  top: number;
}

const ICONS = {
  loop: <path className="full-view-loop-glyph" d="M3 8V6.5A2.5 2.5 0 0 1 5.5 4H13M10.5 1.5 13 4l-2.5 2.5M13 8v1.5a2.5 2.5 0 0 1-2.5 2.5H3M5.5 9.5 3 12l2.5 2.5" />,
  grid: <path className="full-view-grid-glyph" d="M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z" />,
  notation: <path className="full-view-notation-glyph" d="M6 12V3l7-1.5V10M6 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM13 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />,
};

function Toggle({ name, pressed, showName, onClick }: {
  name: 'Loop' | 'Grid' | 'Notation';
  pressed: boolean;
  showName: boolean;
  onClick(): void;
}) {
  const key = name.toLowerCase() as keyof typeof ICONS;
  return (
    <button
      type="button"
      className={`full-view-${key}-btn hw-btn relative flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-sm text-text ${pressed ? 'font-bold' : 'font-medium'}`}
      aria-label={name}
      aria-pressed={pressed}
      title={name}
      onClick={onClick}
    >
      <span className={`full-view-${key}-led hw-led absolute top-1 right-1 ${pressed ? 'hw-led-on text-play' : ''}`} aria-hidden="true" />
      <svg className="full-view-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ICONS[key]}
      </svg>
      {showName && <span className="full-view-toggle-name pr-1.5">{name}</span>}
    </button>
  );
}

export default function FullView({
  name, state, firstPage = 0, step, isPlaying, display, playButton, leaving, dropScore,
  setDisplay, setBpm, setLoop, onSeek, onDrawn, onClose, onDismiss, onClosed,
}: FullViewProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  /** When Close was first pressed. Escape can't press anything behind the view, so it doesn't count. */
  const pressed = useRef(-Infinity);
  /** A tap that began after that keeps the view until its click, which lands on whatever is there by then. */
  const tapUntil = useRef(-Infinity);
  // Opening, adding the controls and drawing the groove are separate tasks, so notes can be scheduled between them.
  const [opened, setOpened] = useState(false);
  const [size, setSize] = useState<Size>();
  const loop = state.loopGroove ?? true;
  const notation = display === 'notation';
  const showNames = !!size && size.width >= 560;
  // Engraving stops the notes for a moment. Do it once, then keep the score while Grid is showing.
  const [engraved, setEngraved] = useState(notation);
  if (notation && !engraved) setEngraved(true);
  const stacked = useMemo(
    () => size && { scroller: size.dialog, top: size.top, isPlaying },
    [size, isPlaying],
  );

  useEffect(() => {
    if (!leaving) return;
    const close = () => dialogRef.current?.close();
    if (pressed.current < 0) return afterFrame(close);
    let cancel = () => {};
    // A tap made just in time can take a few frames to arrive.
    const settle = (frames = 3) => {
      cancel = afterFrame(() => {
        if (frames > 1) settle(frames - 1);
        else if (tapUntil.current > performance.now()) settle();
        else close();
      });
    };
    const timer = setTimeout(() => settle(), pressed.current + DOUBLE_TAP - performance.now());
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [leaving]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const doc = dialog.ownerDocument;
    dialog.showModal();
    closeRef.current!.focus({ preventScroll: true });

    const timer = setTimeout(() => setOpened(true));
    const onKeyDown = (event: KeyboardEvent) => keepScrollInside(dialog, event);
    doc.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      doc.removeEventListener('keydown', onKeyDown);
      dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!opened) return;
    const dialog = dialogRef.current!;
    const measure = () => {
      const width = bodyRef.current!.clientWidth;
      const height = dialog.clientHeight;
      const top = barRef.current!.offsetHeight;
      if (!width || !height) return;
      setSize(previous => previous?.width === width && previous.height === height && previous.top === top
        ? previous : { dialog, width, height, top });
    };
    const observer = new ResizeObserver(measure);
    const timer = setTimeout(() => {
      measure();
      observer.observe(dialog);
      observer.observe(bodyRef.current!);
    });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [opened]);

  return (
    <dialog
      ref={dialogRef}
      className="full-view [position:revert]! inset-0! m-0! h-full! max-h-none! w-full! max-w-none! overflow-x-hidden! overflow-y-auto! overscroll-contain! rounded-none! border-0! bg-card! p-0! text-text! opacity-100! [animation:none]! [filter:none]! [transform:none]! [transition:none]! backdrop:hidden! open:block! [container:dp-player/inline-size]!"
      aria-label="Full view"
      onCancel={event => {
        if (!event.cancelable) return onDismiss();
        event.preventDefault();
        onClose();
      }}
      onClose={event => { if (!event.currentTarget.open) onClosed(); }}
      onPointerDown={() => { if (pressed.current > 0) tapUntil.current = Infinity; }}
      // A drag ends without a click.
      onPointerUp={() => { if (pressed.current > 0) tapUntil.current = performance.now() + 100; }}
      onPointerCancel={() => { tapUntil.current = -Infinity; }}
      onClickCapture={() => { tapUntil.current = -Infinity; }}
    >
      <div className="full-view-page min-h-[calc(100%+1px)] pb-[env(safe-area-inset-bottom)]">
        <div ref={barRef} className="full-view-bar transport-bar sticky top-0 z-20 flex min-h-12 items-center gap-1 border-b border-border pt-[env(safe-area-inset-top)] shadow-sm! pr-[calc(8px+env(safe-area-inset-right))] pl-[calc(8px+env(safe-area-inset-left))]">
          {playButton}
          {opened && (
            <>
              <GrooveLock>
                <Knob
                  className="full-view-tempo flex-row! [&_.knob-label]:text-text!"
                  label="Tempo (BPM)"
                  value={state.bpm}
                  min={20}
                  max={300}
                  size={36}
                  alwaysShowValue
                  onChange={setBpm}
                />
                {setLoop && <Toggle name="Loop" pressed={loop} showName={showNames} onClick={() => setLoop(!loop)} />}
              </GrooveLock>
              <div className="full-view-display flex gap-1" role="group" aria-label="Display">
                <Toggle name="Grid" pressed={!notation} showName={showNames} onClick={() => setDisplay('grid')} />
                <Toggle name="Notation" pressed={notation} showName={showNames} onClick={() => setDisplay('notation')} />
              </div>
            </>
          )}
          <button
            ref={closeRef}
            type="button"
            className="full-view-close-btn hw-btn ml-auto flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-text"
            aria-label="Close full view"
            title="Close"
            onClick={event => {
              if (pressed.current < 0) pressed.current = event.timeStamp;
              onClose(event);
            }}
          >
            <svg className="full-view-close-icon" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path className="full-view-close-glyph" d="M3 3l10 10M13 3 3 13" />
            </svg>
          </button>
        </div>
        <div className="full-view-body mr-[env(safe-area-inset-right)] ml-[env(safe-area-inset-left)]">
          <div ref={bodyRef} className="full-view-groove">
            {size && !notation && (
              <StackedGrid
                state={state}
                firstPage={firstPage}
                step={step}
                isPlaying={isPlaying}
                scroller={size.dialog}
                width={size.width}
                height={size.height}
                top={size.top}
                onSeek={onSeek}
                onDrawn={onDrawn}
              />
            )}
            {engraved && stacked && !dropScore && (
              <div className={`full-view-notation ${notation ? '' : 'hidden'}`}>
                <Freeze when={!notation}>
                  {name && (
                    <h2 className="full-view-title m-0 truncate px-3 pt-3 text-center font-display text-lg font-bold text-text">{name}</h2>
                  )}
                  <NotationBoundary
                    pages={state.pages}
                    firstPage={firstPage}
                    stepsPerPage={state.stepsPerPage}
                    beatsPerBar={state.beatsPerBar}
                    noteValue={state.noteValue}
                    stepValue={state.stepValue}
                    currentStep={step < 0 ? -1 : step % state.stepsPerPage}
                    currentPageIndex={step < 0 ? state.currentPageIndex : Math.floor(step / state.stepsPerPage)}
                    stacked={stacked}
                    onDrawn={onDrawn}
                  />
                </Freeze>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
