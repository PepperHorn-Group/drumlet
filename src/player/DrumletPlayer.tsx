// SPDX-License-Identifier: MIT
import {
  forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo,
  useReducer, useRef, useState, type CSSProperties, type RefObject,
} from 'react';
import EndlessGrid from '../components/EndlessGrid.js';
import Knob from '../components/Knob.js';
import NotationBoundary from '../components/NotationBoundary.js';
import { sequencerReducer, type SequencerState } from '../state/sequencerReducer.js';
import { barMeter, labelPages } from '../state/bars.js';
import type { AudioHost } from '../audio/sharedAudioContext.js';
import Freeze from './Freeze.js';
import { resolveChrome, type PlayerChrome } from './chrome.js';
import { grooveName, resolveGrooveAsync, type GrooveError, type GrooveInput } from './resolveGroove.js';
import { useFullView } from './useFullView.js';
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
type ResolvedGroove = { state: SequencerState; name?: string } | { error: Error };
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
  const [source, setSource] = useState({ key, groove });
  const [resolution, setResolution] = useState<{ source: typeof source; result: ResolvedGroove }>();
  const playbackRef = useRef<DrumletPlayerHandle>(null);
  const reported = useRef<ResolvedGroove>(undefined);
  if (!Object.is(source.key, key)) setSource({ key, groove });

  // On unmount, let the audio child run its usual cleanup.
  useLayoutEffect(() => () => { playbackRef.current = null; }, []);

  useImperativeHandle(ref, () => ({
    async play() { await playbackRef.current?.play(); },
    stop() { playbackRef.current?.stop(); },
    seek(step) { playbackRef.current?.seek(step); },
  }), []);

  useEffect(() => {
    let active = true;
    void resolveGrooveAsync(source.groove).then(
      state => {
        if (active) setResolution({
          source,
          result: {
            state: { ...state, pages: labelPages(state.pages, barMeter(state).barsPerPage) },
            name: grooveName(source.groove),
          },
        });
      },
      cause => {
        if (!active) return;
        const error = cause instanceof Error ? cause : new Error(String(cause));
        setResolution({ source, result: { error } });
      },
    );
    return () => { active = false; };
  }, [source]);

  const current = resolution?.source === source ? resolution.result : undefined;
  useEffect(() => {
    if (!current || reported.current === current) return;
    reported.current = current;
    if ('state' in current) onReady?.();
    else onError?.(current.error);
  }, [current, onReady, onError]);

  return (
    <div className={`drumlet-player grid min-w-0 gap-2 text-text${className ? ` ${className}` : ''}`} data-theme={theme}>
      {current && 'state' in current ? (
        <ResolvedPlayer {...options} chrome={chrome} name={current.name} initialState={current.state} playbackRef={playbackRef} onError={onError} />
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
  name?: string;
  initialState: SequencerState;
  playbackRef: RefObject<DrumletPlayerHandle | null>;
};

function ResolvedPlayer({
  name, initialState, view: initialView = 'endless', display: initialDisplay = 'grid', chrome = 'full',
  fullView = true, bpm, playbackRef, ...playbackOptions
}: ResolvedPlayerProps) {
  const [state, dispatch] = useReducer(sequencerReducer, initialState);
  // Stop before the audible child clears its handle and disposes its audio.
  useLayoutEffect(() => () => playbackRef.current?.stop(), [playbackRef]);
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
    name,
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
  playbackRef: RefObject<DrumletPlayerHandle | null>;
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
  /** The groove's name, when its source has one. */
  name?: string;
}

function PlayerSurface({
  name, state, controls, fullView, display, view, setDisplay, setView, setBpm, setLoop, setPage, playback,
}: PlayerSurfaceProps) {
  const { pages, stepsPerPage, beatsPerBar, noteValue, stepValue } = state;
  const endless = view === 'endless';
  const pageIndex = playback && playback.page >= 0 ? playback.page : state.currentPageIndex;
  const page = pages[pageIndex] ?? pages[0]!;
  const firstPage = endless ? 0 : pageIndex;
  const visiblePages = useMemo(() => endless ? pages : [page], [endless, pages, page]);
  const step = playback?.step ?? -1;
  const pageStep = step < 0 ? -1 : step % stepsPerPage;
  const gridStep = endless ? step : pageStep;
  const loop = state.loopGroove ?? true;
  const active = !!(playback?.isPlaying || playback?.isStarting);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const expandRef = useRef<HTMLButtonElement>(null);
  const full = useFullView({
    surface: surfaceRef, button: expandRef, enabled: fullView, display, active, trackCount: page.tracks.length,
  });
  const { gridTracks } = full;
  const gridPages = useMemo(() => gridTracks === Infinity
    ? visiblePages
    : visiblePages.map(entry => ({ ...entry, tracks: entry.tracks.slice(0, gridTracks) })), [visiblePages, gridTracks]);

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
      <span className={`drumlet-player-play-led hw-led absolute right-1.5 top-1.5 ${active ? 'hw-led-on text-play' : ''}`} aria-hidden="true" />
      <svg className="drumlet-player-play-icon text-text" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        {active
          ? <rect className="drumlet-player-stop-glyph" x="2" y="2" width="12" height="12" rx="1" />
          : <path className="drumlet-player-play-glyph" d="M4 2 L14 8 L4 14 Z" />}
      </svg>
    </button>
  );

  return (
    <>
      <div ref={surfaceRef} className="drumlet-player-surface relative grid min-w-0 content-start gap-2">
        <Freeze when={full.covered}>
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
            <div className="drumlet-player-pages flex flex-wrap gap-1" role="group" aria-label="Bars">
              {pages.map((entry, index) => (
                <Keycap key={entry.id} className="drumlet-player-page-btn" pressed={index === pageIndex} onClick={() => changePage(index)}>
                  {entry.name}
                </Keycap>
              ))}
            </div>
          )}
        </Freeze>
        {(['grid', 'notation'] as const).map(kind => {
          const shown = kind === full.shown;
          if (!shown && !full.both) return;
          const drawn = kind === 'notation' || gridTracks > page.tracks.length;
          return (
            <div
              key={kind}
              className={`drumlet-player-drawing min-w-0 ${shown ? '' : `invisible absolute inset-x-0 top-0 h-0 overflow-hidden ${full.covered ? '' : '[content-visibility:hidden]'}`}`}
            >
              <Freeze when={shown ? full.covered : drawn}>
                {kind === 'notation' ? (
                  <NotationBoundary
                    pages={full.preview ? pages : visiblePages}
                    firstPage={firstPage}
                    stepsPerPage={stepsPerPage}
                    beatsPerBar={beatsPerBar}
                    noteValue={noteValue}
                    stepValue={stepValue}
                    currentStep={shown ? pageStep : -1}
                    currentPageIndex={0}
                    preview={full.preview}
                    onDrawn={full.previewDrawn}
                    currentGlobalStep={shown ? step : -1}
                    layout={endless ? 'endless' : 'wrapped'}
                  />
                ) : (
                  <EndlessGrid
                    pages={gridPages}
                    stepsPerPage={stepsPerPage}
                    beatsPerBar={beatsPerBar}
                    noteValue={noteValue}
                    stepValue={stepValue}
                    currentGlobalStep={shown ? gridStep : -1}
                    isPlaying={shown && (playback?.isPlaying ?? false)}
                    editable={false}
                    onePage={endless ? undefined : pageIndex}
                    onSeek={playback && (target => playback.seek(firstPage * stepsPerPage + target))}
                  />
                )}
              </Freeze>
            </div>
          );
        })}
        {fullView && (
          <>
            <button
              ref={expandRef}
              type="button"
              className={`drumlet-player-full-view-btn hw-btn absolute flex cursor-pointer items-center justify-center rounded-lg text-text ${controls.transport ? 'top-[22px] right-[13px] size-10' : 'top-0 right-0 size-11'}`}
              aria-label="Full view"
              aria-busy={full.loading}
              title="Full view"
              onClick={full.open}
            >
              {full.loading ? (
                <span className="drumlet-player-full-view-spinner size-4 rounded-full border-2 border-text/30 border-t-text motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <svg className="drumlet-player-full-view-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path className="drumlet-player-full-view-glyph" d="M10 2h4v4M14 2 9.5 6.5M6 14H2v-4M2 14l4.5-4.5" />
                </svg>
              )}
            </button>
            <span
              className={`drumlet-player-full-view-status ${full.failed ? `pointer-events-none absolute right-2 z-20 rounded-lg border border-border bg-card px-3 py-2 text-sm text-text shadow-sm ${controls.transport ? 'top-[66px]' : 'top-12'}` : 'sr-only'}`}
              role="status"
            >
              {full.loading && 'Loading full view'}
              {full.failed && "Full view didn't load. Tap again, or reload the page."}
            </span>
          </>
        )}
      </div>
      {full.View && playback && (
        <full.View
          name={name}
          state={state}
          step={step}
          isPlaying={playback.isPlaying}
          display={display}
          playButton={playButton}
          leaving={full.leaving}
          dropScore={full.dropScore}
          setDisplay={setDisplay}
          setBpm={setBpm}
          setLoop={setLoop}
          onSeek={playback.seek}
          onDrawn={full.drawInMessage}
          onClose={full.close}
          onDismiss={full.dismiss}
          onClosed={full.closed}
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
