// SPDX-License-Identifier: MIT
import {
  forwardRef, useCallback, useEffect, useEffectEvent, useImperativeHandle, useMemo,
  useReducer, useRef, useState, type CSSProperties, type Ref,
} from 'react';
import EndlessGrid from '../components/EndlessGrid.js';
import Knob from '../components/Knob.js';
import NotationBoundary from '../components/NotationBoundary.js';
import { sequencerReducer, type SequencerState } from '../state/sequencerReducer.js';
import type { AudioHost } from '../audio/sharedAudioContext.js';
import Freeze from './Freeze.js';
import { afterFrame } from './afterFrame.js';
import { resolveChrome, type PlayerChrome } from './chrome.js';
import { resolveGrooveAsync, type GrooveError, type GrooveInput } from './resolveGroove.js';
import { usePlayerPlayback } from './usePlayerPlayback.js';

type PlayerView = 'endless' | 'paged';
type PlayerDisplay = 'grid' | 'notation';

export interface DrumletPlayerProps {
  groove: GrooveInput;
  chrome?: PlayerChrome;
  view?: PlayerView;
  display?: PlayerDisplay;
  theme?: 'light' | 'dark';
  bpm?: number;
  assetBaseUrl?: string;
  audioHost?: AudioHost;
  fullView?: boolean;
  className?: string;
  onReady?(): void;
  onPlay?(): void;
  onStop?(): void;
  onError?(error: GrooveError | Error): void;
  onStep?(globalStep: number): void;
}

export interface DrumletPlayerHandle {
  play(): Promise<void>;
  stop(): void;
  seek(globalStep: number): void;
}

type Playback = ReturnType<typeof usePlayerPlayback>;
type ResolvedGroove = { state: SequencerState } | { error: Error };
type GrooveKey = string | object;

function grooveKey(input: GrooveInput): GrooveKey {
  if (typeof input === 'string') return `string:${input}`;
  if (!input || typeof input !== 'object') return input;
  if ('stock' in input) return typeof input.stock === 'string' ? `stock:${input.stock}` : input;
  if ('share' in input) return typeof input.share === 'string' ? `share:${input.share}` : input;
  try {
    return `project:${JSON.stringify(input, (_key, value: unknown) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, Reflect.get(value, key)]))
        : value)}`;
  } catch {
    // Non-JSON input still goes through the resolver's error handling.
    return input;
  }
}

export const DrumletPlayer = forwardRef<DrumletPlayerHandle, DrumletPlayerProps>(function DrumletPlayer(
  { groove, chrome = 'full', theme = 'light', className, onReady, onError, ...options }, ref,
) {
  const key = useMemo(() => grooveKey(groove), [groove]);
  const [resolution, setResolution] = useState<{ key: GrooveKey; result?: ResolvedGroove }>({ key });
  const playbackRef = useRef<DrumletPlayerHandle>(null);
  const reportError = useEffectEvent((error: Error) => onError?.(error));
  const reportReady = useEffectEvent(() => onReady?.());
  const resolveCurrentGroove = useEffectEvent(() => resolveGrooveAsync(groove));
  const grooveChanged = !Object.is(resolution.key, key);
  if (grooveChanged) setResolution({ key });

  useImperativeHandle(ref, () => ({
    async play() { await playbackRef.current?.play(); },
    stop() { playbackRef.current?.stop(); },
    seek(step) { playbackRef.current?.seek(step); },
  }), []);

  useEffect(() => {
    let active = true;
    void resolveCurrentGroove().then(
      state => { if (active) setResolution({ key, result: { state } }); },
      cause => {
        if (!active) return;
        const error = cause instanceof Error ? cause : new Error(String(cause));
        setResolution({ key, result: { error } });
        reportError(error);
      },
    );
    return () => { active = false; };
  }, [key]);

  const current = grooveChanged ? undefined : resolution.result;
  useEffect(() => {
    if (current && 'state' in current) reportReady();
  }, [current]);

  return (
    <div className={`drumlet-player grid min-w-0 gap-2 text-text${className ? ` ${className}` : ''}`} data-theme={theme}>
      {current && 'state' in current ? (
        <ResolvedPlayer {...options} chrome={chrome} initialState={current.state} playbackRef={playbackRef} onError={onError} />
      ) : current ? (
        <p className="drumlet-player-empty rounded-2xl border border-border bg-card p-4 text-sm" role="alert">
          {current.error.message}
        </p>
      ) : (
        <p className="drumlet-player-loading rounded-2xl border border-border bg-card p-4 text-sm" role="status">
          Loading groove…
        </p>
      )}
    </div>
  );
});

type ResolvedPlayerProps = Omit<DrumletPlayerProps, 'groove' | 'theme' | 'className' | 'onReady'> & {
  initialState: SequencerState;
  playbackRef: Ref<DrumletPlayerHandle>;
};

function ResolvedPlayer({
  initialState, view: initialView = 'endless', display: initialDisplay = 'grid', chrome = 'full',
  fullView = true, bpm, playbackRef, ...playbackOptions
}: ResolvedPlayerProps) {
  const [state, dispatch] = useReducer(sequencerReducer, initialState);
  const [viewSetting, setView] = useState({ prop: initialView, value: initialView });
  const [display, setDisplay] = useState(initialDisplay);
  const [tempoEdit, setBpm] = useState<{ prop?: number; value?: number }>({ prop: bpm });

  if (viewSetting.prop !== initialView) setView({ prop: initialView, value: initialView });
  if (!Object.is(tempoEdit.prop, bpm)) setBpm({ prop: bpm });
  const view = viewSetting.prop === initialView ? viewSetting.value : initialView;
  const tempo = bpm !== undefined && Number.isFinite(bpm)
    ? Math.max(20, Math.min(300, bpm))
    : state.bpm;
  const playerState: SequencerState = {
    ...state,
    bpm: Object.is(tempoEdit.prop, bpm) ? tempoEdit.value ?? tempo : tempo,
    playMode: 'groove',
  };
  const controls = resolveChrome(chrome);
  const surface: PlayerSurfaceProps = {
    state: playerState,
    controls,
    fullView: fullView && controls.audio,
    display: chrome === 'none' ? initialDisplay : display,
    view,
    setDisplay,
    setView: value => setView({ prop: initialView, value }),
    setBpm: value => setBpm({ prop: bpm, value }),
    setLoop: loopGroove => dispatch({ type: 'SET_LOOP_GROOVE', loopGroove }),
    setPage: pageIndex => dispatch({ type: 'SET_CURRENT_PAGE', pageIndex }),
  };

  return controls.audio ? (
    <AudiblePlayer key={playbackOptions.assetBaseUrl} {...surface} options={playbackOptions} playbackRef={playbackRef} />
  ) : (
    <PlayerSurface {...surface} />
  );
}

function AudiblePlayer({ options, playbackRef, ...surface }: PlayerSurfaceProps & {
  options: Parameters<typeof usePlayerPlayback>[1];
  playbackRef: Ref<DrumletPlayerHandle>;
}) {
  const playback = usePlayerPlayback(surface.state, options);
  const { play, stop, seek: seekTransport } = playback;
  const { setPage, state: { pages, stepsPerPage } } = surface;
  const seek = useCallback((step: number) => {
    if (!Number.isFinite(step)) return;
    const page = Math.floor(step / stepsPerPage);
    setPage(Math.max(0, Math.min(page, pages.length - 1)));
    seekTransport(step);
  }, [pages.length, seekTransport, setPage, stepsPerPage]);
  useImperativeHandle(playbackRef, () => ({ play, stop, seek }), [play, stop, seek]);

  return <PlayerSurface {...surface} playback={{ ...playback, seek }} />;
}

const loadFullView = () => import('./FullView.js');

const PADS_PER_FRAME = 32;

/**
 * Opening or closing a modal restyles every element behind it, and drawing many pads at once takes
 * as long. Skip the message's pads while the modal is open, so a long groove doesn't hold up the
 * notes. The returned function hands them back over a few frames, the ones on screen first, and stops
 * if the view opens again.
 */
function parkPads(surface: HTMLElement, stepsPerPage: number, reopened: () => boolean) {
  const parked: { element: HTMLElement; page: number }[] = [];
  for (const row of surface.querySelectorAll('.endless-track-row')) {
    row.querySelectorAll<HTMLElement>('.endless-track-page').forEach((element, page) => parked.push({ element, page }));
  }
  const sizes = parked.map(({ element }) => element.getBoundingClientRect());
  parked.forEach(({ element }, index) => {
    const { width, height } = sizes[index]!;
    Object.assign(element.style, { width: `${width}px`, height: `${height}px`, contentVisibility: 'hidden' });
  });

  return () => {
    const onScreen: HTMLElement[] = [];
    const pages: HTMLElement[][] = [];
    for (const { element, page } of parked) {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      if (right > 0 && left < innerWidth && bottom > 0 && top < innerHeight) onScreen.push(element);
      else (pages[page] ??= []).push(element);
    }
    const perFrame = Math.ceil(Math.max(PADS_PER_FRAME / stepsPerPage, onScreen.length / 8));
    const batches: HTMLElement[][] = [];
    while (onScreen.length) batches.push(onScreen.splice(0, perFrame));
    batches.push(...pages.filter(Boolean));
    const next = () => {
      if (reopened()) return;
      for (const { style } of batches.shift() ?? []) Object.assign(style, { width: '', height: '', contentVisibility: '' });
      if (batches.length) afterFrame(next);
    };
    next();
  };
}

interface PlayerSurfaceProps {
  state: SequencerState;
  controls: ReturnType<typeof resolveChrome>;
  fullView: boolean;
  display: PlayerDisplay;
  view: PlayerView;
  setDisplay(display: PlayerDisplay): void;
  setView(view: PlayerView): void;
  setBpm(bpm: number): void;
  setLoop(loop: boolean): void;
  setPage(pageIndex: number): void;
  playback?: Playback;
}

function PlayerSurface({
  state, controls, fullView, display, view, setDisplay, setView, setBpm, setLoop, setPage, playback,
}: PlayerSurfaceProps) {
  const { pages, stepsPerPage, beatsPerBar, noteValue, stepValue } = state;
  const endless = view === 'endless';
  const pageIndex = playback && playback.page >= 0 ? playback.page : state.currentPageIndex;
  const page = pages[pageIndex] ?? pages[0]!;
  const visiblePages = useMemo(() => endless ? pages : [page], [endless, pages, page]);
  const step = playback?.step ?? -1;
  const pageStep = step < 0 ? -1 : step % stepsPerPage;
  const gridStep = endless ? step : pageStep;
  const loop = state.loopGroove ?? true;
  const active = !!(playback?.isPlaying || playback?.isStarting);
  const [FullView, setFullView] = useState<Awaited<ReturnType<typeof loadFullView>>['default']>();
  const expanded = FullView !== undefined;
  const expandRef = useRef<HTMLButtonElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const openedWith = useRef(display);
  const unpark = useRef<ReturnType<typeof parkPads>>(undefined);

  // Load before the first tap, outside the size that every host pays for up front.
  useEffect(() => { if (fullView) loadFullView().catch(() => {}); }, [fullView]);

  function openFullView() {
    loadFullView().then(module => {
      if (!surfaceRef.current || unpark.current) return;
      openedWith.current = display;
      unpark.current = parkPads(surfaceRef.current, stepsPerPage, () => unpark.current !== undefined);
      afterFrame(() => setFullView(() => module.default));
    }, () => {});
  }

  function closeFullView() {
    if (!unpark.current) return;
    // A shorter drawing would move the page, so hold the old height until the next change in the message.
    // React would set it after removing the old drawing, when WebKit has already moved the page.
    const surface = surfaceRef.current;
    if (surface && display !== openedWith.current) surface.style.minHeight = `${surface.offsetHeight}px`;
    afterFrame(unpark.current);
    unpark.current = undefined;
    setFullView(undefined);
    expandRef.current?.focus({ preventScroll: true });
  }

  function releaseHeight() {
    if (surfaceRef.current) surfaceRef.current.style.minHeight = '';
  }

  function chooseDisplay(next: PlayerDisplay) {
    releaseHeight();
    setDisplay(next);
  }

  function chooseView(next: PlayerView) {
    releaseHeight();
    setView(next);
  }

  function changePage(index: number) {
    if (playback) playback.seek(index * stepsPerPage);
    else setPage(index);
  }

  const playButton = controls.playButton && playback && (
    <button
      type="button"
      className="drumlet-player-play-btn hw-btn hw-btn-accent relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl"
      style={{ '--hw-accent': active ? 'var(--color-stop)' : 'var(--color-play)' } as CSSProperties}
      onClick={() => { if (active) playback.stop(); else void playback.play().catch(() => {}); }}
      aria-label={active ? 'Stop' : 'Play'}
      title={active ? 'Stop' : 'Play'}
    >
      <span className={`drumlet-player-play-led hw-led absolute right-1.5 top-1.5${active ? ' hw-led-on text-play' : ''}`} aria-hidden="true" />
      <svg className="drumlet-player-play-icon text-text" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        {active
          ? <rect className="drumlet-player-stop-glyph" x="2" y="2" width="12" height="12" rx="1" />
          : <path className="drumlet-player-play-glyph" d="M4 2 L14 8 L4 14 Z" />}
      </svg>
    </button>
  );

  return (
    <>
      <Freeze when={expanded}>
        <div ref={surfaceRef} className="drumlet-player-surface relative grid min-w-0 content-start gap-2">
          {controls.transport ? (
            <div className={`drumlet-player-transport transport-bar flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-card p-3 ${fullView ? 'min-[440px]:pr-[58px] min-[440px]:gap-x-2 min-[600px]:gap-x-3 min-[440px]:[&_button:not(.drumlet-player-play-btn)]:px-[7px] min-[600px]:[&_button:not(.drumlet-player-play-btn)]:px-2.5' : ''}`} role="group" aria-label="Playback controls">
              <div className="drumlet-player-main-controls flex items-center gap-[inherit]">
                {playButton}
                {controls.bpm && (
                  <Knob
                    className="drumlet-player-tempo [&_.knob-label]:text-text!"
                    label="Tempo (BPM)"
                    value={state.bpm}
                    min={20}
                    max={300}
                    unit=" BPM"
                    size={40}
                    alwaysShowValue
                    onChange={setBpm}
                  />
                )}
                <Keycap className="drumlet-player-loop-btn" pressed={loop} onClick={() => setLoop(!loop)}>Loop</Keycap>
              </div>
              <div className="drumlet-player-view-controls flex flex-wrap items-center gap-[inherit]">
                {controls.displayToggle && (
                  <div className="drumlet-player-display-toggle flex gap-1" role="group" aria-label="Display">
                    <Keycap className="drumlet-player-grid-btn" pressed={display === 'grid'} onClick={() => chooseDisplay('grid')}>Grid</Keycap>
                    <Keycap className="drumlet-player-notation-btn" pressed={display === 'notation'} onClick={() => chooseDisplay('notation')}>Notation</Keycap>
                  </div>
                )}
                {controls.viewToggle && (
                  <div className="drumlet-player-view-toggle flex gap-1" role="group" aria-label="View">
                    <Keycap className="drumlet-player-endless-btn" pressed={endless} onClick={() => chooseView('endless')}>Endless</Keycap>
                    <Keycap className="drumlet-player-paged-btn" pressed={!endless} onClick={() => chooseView('paged')}>Paged</Keycap>
                  </div>
                )}
              </div>
            </div>
          ) : playButton}
          {!endless && pages.length > 1 && (
            <div className="drumlet-player-pages flex flex-wrap gap-1" role="group" aria-label="Groove pages">
              {pages.map((entry, index) => (
                <Keycap key={entry.id} className="drumlet-player-page-btn" pressed={index === pageIndex} onClick={() => changePage(index)}>
                  {entry.name || `Page ${index + 1}`}
                </Keycap>
              ))}
            </div>
          )}
          {display === 'notation' ? (
            <NotationBoundary
              pages={visiblePages}
              stepsPerPage={stepsPerPage}
              beatsPerBar={beatsPerBar}
              noteValue={noteValue}
              stepValue={stepValue}
              currentStep={pageStep}
              currentPageIndex={0}
              currentGlobalStep={gridStep}
              layout={endless ? 'endless' : 'wrapped'}
            />
          ) : (
            <EndlessGrid
              pages={visiblePages}
              stepsPerPage={stepsPerPage}
              beatsPerBar={beatsPerBar}
              noteValue={noteValue}
              stepValue={stepValue}
              currentGlobalStep={gridStep}
              isPlaying={playback?.isPlaying ?? false}
              editable={false}
              onSeek={playback && (target => playback.seek(endless ? target : pageIndex * stepsPerPage + target))}
            />
          )}
          {fullView && (
            <button
              ref={expandRef}
              type="button"
              className={`drumlet-player-full-view-btn hw-btn absolute flex cursor-pointer items-center justify-center rounded-lg text-text ${controls.transport ? 'top-[22px] right-[13px] size-10' : 'top-0 right-0 size-11'}`}
              aria-label="Full view"
              title="Full view"
              onClick={openFullView}
            >
              <svg className="drumlet-player-full-view-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path className="drumlet-player-full-view-glyph" d="M10 2h4v4M14 2 9.5 6.5M6 14H2v-4M2 14l4.5-4.5" />
              </svg>
            </button>
          )}
        </div>
      </Freeze>
      {FullView && playback && (
        <FullView
          state={state}
          step={step}
          isPlaying={playback.isPlaying}
          display={display}
          playButton={playButton}
          setDisplay={setDisplay}
          setBpm={setBpm}
          setLoop={setLoop}
          onSeek={playback.seek}
          onClosed={() => afterFrame(closeFullView)}
        />
      )}
    </>
  );
}

function Keycap({ className, pressed, onClick, children }: {
  className: string;
  pressed: boolean;
  onClick(): void;
  children: string;
}) {
  return (
    <button
      type="button"
      className={`${className} hw-btn min-h-10 cursor-pointer rounded-lg px-2.5 text-sm text-text ${pressed ? 'font-bold' : 'font-medium'}`}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
