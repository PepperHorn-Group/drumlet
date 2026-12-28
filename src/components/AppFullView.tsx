import { useEffect, useMemo, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useGrooveLocked } from './GrooveLock.js';
import Freeze from '../player/Freeze.js';
import type { useFullView } from '../player/useFullView.js';
import type { SequencerState } from '../state/sequencerReducer.js';

type Display = 'grid' | 'notation';

interface AppFullViewProps {
  full: ReturnType<typeof useFullView>;
  surface: RefObject<HTMLDivElement | null>;
  /** The app's own drawings of the groove. The view covers them, and they wait underneath. */
  drawings: Record<Display, ReactNode>;
  name?: string;
  state: SequencerState;
  /** Only the current page plays, so only that page shows. */
  onePage: boolean;
  /** Step in the whole groove, or -1 when nothing plays. */
  step: number;
  isPlaying: boolean;
  display: Display;
  setDisplay(display: Display): void;
  setBpm(bpm: number): void;
  setLoop?(loop: boolean): void;
  onTogglePlay(): void;
  onSeek(globalStep: number): void;
  /** The view starts to close. It can also go without this. */
  onClosing(): void;
}

export default function AppFullView({
  full, surface, drawings, name, state, onePage, step, isPlaying, display,
  setDisplay, setBpm, setLoop, onTogglePlay, onSeek, onClosing,
}: AppFullViewProps) {
  const { both, View } = full;
  const locked = useGrooveLocked();
  // The page keeps its height when a shorter drawing replaces a taller one, so that it doesn't move. Let go of the part
  // below the screen, now and as the page scrolls up.
  useEffect(() => {
    const element = surface.current;
    if (both || View || !element) return;
    const trim = () => {
      if (!element.style.minHeight) return;
      const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
      const spare = element.offsetHeight - (element.firstElementChild as HTMLElement).offsetHeight;
      // On a phone, innerHeight grows when the address bar goes.
      const below = scrollTop > 0 ? Math.floor(scrollHeight - Math.max(clientHeight, innerHeight) - scrollTop) : spare;
      if (below >= spare) element.style.removeProperty('min-height');
      else if (below > 0) element.style.setProperty('min-height', `${element.offsetHeight - below}px`);
    };
    trim();
    addEventListener('scroll', trim, { passive: true });
    addEventListener('resize', trim);
    return () => {
      removeEventListener('scroll', trim);
      removeEventListener('resize', trim);
    };
  }, [surface, both, View]);

  // Another groove, or a page added or removed. Edits keep the height.
  const groove = [name, ...state.pages.map(({ id }) => id)].join();
  useEffect(() => { surface.current?.style.removeProperty('min-height'); }, [surface, groove]);

  const { currentPageIndex, stepsPerPage } = state;
  const page = state.pages[currentPageIndex];
  const pages = useMemo(() => {
    if (!onePage || !page) return state.pages;
    // The view counts bars from 1. Next to that, a page called "Bar 3" would read as another bar.
    return [/^Bar \d+$/.test(page.name) ? { ...page, name: `Page ${currentPageIndex + 1}` } : page];
  }, [onePage, page, state.pages, currentPageIndex]);
  const firstStep = onePage ? currentPageIndex * stepsPerPage : 0;
  const viewStep = step - firstStep;

  const playButton = (
    <button
      type="button"
      className="app-full-view-play-btn hw-btn hw-btn-accent relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-default disabled:opacity-50"
      style={{ '--hw-accent': isPlaying ? 'var(--color-stop)' : 'var(--color-play)' } as CSSProperties}
      onClick={onTogglePlay}
      disabled={locked && !isPlaying}
      aria-label={isPlaying ? 'Stop' : 'Play'}
      title={isPlaying ? 'Stop' : 'Play'}
    >
      <span className={`app-full-view-play-led hw-led absolute right-1.5 top-1.5 ${isPlaying ? 'hw-led-on text-play' : ''}`} aria-hidden="true" />
      <svg className="app-full-view-play-icon text-text" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        {isPlaying
          ? <rect className="app-full-view-stop-glyph" x="2" y="2" width="12" height="12" rx="1" />
          : <path className="app-full-view-play-glyph" d="M4 2 L14 8 L4 14 Z" />}
      </svg>
    </button>
  );

  return (
    <>
      <div ref={surface} className="groove-surface relative">
        {(['grid', 'notation'] as const).map(kind => {
          const shown = kind === full.shown;
          if (!shown && !both) return;
          // Underneath the view a drawing is made once and then left alone. A grid is made a track at a time.
          const drawn = kind === 'notation' || full.gridTracks > (page?.tracks.length ?? 0);
          return (
            <div
              key={kind}
              className={`groove-drawing ${shown ? '' : `invisible absolute inset-x-0 top-0 h-0 overflow-hidden ${full.covered ? '' : '[content-visibility:hidden]'}`}`}
            >
              <Freeze when={shown ? full.covered : drawn}>{drawings[kind]}</Freeze>
            </div>
          );
        })}
        <span
          className={`groove-full-view-status ${full.failed ? 'pointer-events-none absolute top-2 left-2 z-20 rounded-lg border border-border bg-card px-3 py-2 text-sm text-text shadow-sm' : 'sr-only'}`}
          role="status"
        >
          {full.loading && 'Loading full view'}
          {full.failed && "Full view didn't load. Tap again, or reload the page."}
        </span>
      </div>
      {View && (
        <View
          name={name}
          state={{ ...state, pages, currentPageIndex: onePage ? 0 : currentPageIndex }}
          step={step >= 0 && viewStep >= 0 && viewStep < pages.length * stepsPerPage ? viewStep : -1}
          isPlaying={isPlaying}
          display={display}
          playButton={playButton}
          leaving={full.leaving}
          dropScore={full.dropScore}
          setDisplay={setDisplay}
          setBpm={setBpm}
          setLoop={setLoop}
          onSeek={target => onSeek(firstStep + target)}
          onDrawn={full.drawInMessage}
          onClose={event => { onClosing(); full.close(event); }}
          onDismiss={full.dismiss}
          onClosed={full.closed}
        />
      )}
    </>
  );
}
