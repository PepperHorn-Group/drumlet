// SPDX-License-Identifier: MIT
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Knob from '../components/Knob.js';
import type { SequencerState } from '../state/sequencerReducer.js';
import StackedGrid from './StackedGrid.js';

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
  state: SequencerState;
  step: number;
  isPlaying: boolean;
  display: 'grid' | 'notation';
  playButton: ReactNode;
  setDisplay(display: 'grid' | 'notation'): void;
  setBpm(bpm: number): void;
  setLoop(loop: boolean): void;
  onSeek(globalStep: number): void;
  onClose(): void;
}

interface Size {
  dialog: HTMLDialogElement;
  width: number;
  height: number;
  top: number;
}

export default function FullView({
  state, step, isPlaying, playButton, setBpm, setLoop, onSeek, onClose,
}: FullViewProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState<Size>();
  const loop = state.loopGroove ?? true;

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const doc = dialog.ownerDocument;
    dialog.showModal();
    closeRef.current!.focus({ preventScroll: true });

    const measure = () => {
      const width = bodyRef.current!.clientWidth;
      const height = dialog.clientHeight;
      const top = barRef.current!.offsetHeight;
      if (!width || !height) return;
      setSize(previous => previous?.width === width && previous.height === height && previous.top === top
        ? previous : { dialog, width, height, top });
    };
    // Opening the dialog and drawing the groove are separate tasks, so notes can be scheduled between them.
    const observer = new ResizeObserver(measure);
    const timer = setTimeout(() => {
      measure();
      observer.observe(dialog);
      observer.observe(bodyRef.current!);
    });
    const onKeyDown = (event: KeyboardEvent) => keepScrollInside(dialog, event);
    doc.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      doc.removeEventListener('keydown', onKeyDown);
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="full-view [position:revert]! inset-0! m-0! h-full! max-h-none! w-full! max-w-none! overflow-x-hidden! overflow-y-auto! overscroll-contain! border-0! bg-card! p-0! text-text! open:block! [container:dp-player/inline-size]!"
      aria-label="Full view"
      onClose={event => { if (!event.currentTarget.open) onClose(); }}
    >
      <div className="full-view-page min-h-[calc(100%+1px)] pb-[env(safe-area-inset-bottom)]">
        <div ref={barRef} className="full-view-bar transport-bar sticky top-0 z-20 flex items-center gap-1 border-b border-border pt-[env(safe-area-inset-top)] pr-[calc(8px+env(safe-area-inset-right))] pl-[calc(8px+env(safe-area-inset-left))]">
          {playButton}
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
          <button type="button" className="full-view-loop-btn hw-btn size-10" aria-label="Loop" aria-pressed={loop} onClick={() => setLoop(!loop)}>L</button>
          <button ref={closeRef} type="button" className="full-view-close-btn hw-btn ml-auto size-11" aria-label="Close full view" onClick={() => dialogRef.current?.close()}>X</button>
        </div>
        <div className="full-view-body mr-[env(safe-area-inset-right)] ml-[env(safe-area-inset-left)]">
          <div ref={bodyRef} className="full-view-groove">
            {size && (
              <StackedGrid
                state={state}
                step={step}
                isPlaying={isPlaying}
                scroller={size.dialog}
                width={size.width}
                height={size.height}
                top={size.top}
                onSeek={onSeek}
              />
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
