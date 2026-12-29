// SPDX-License-Identifier: MIT
import { memo, useLayoutEffect, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { fromGlobalStep, toGlobalStep } from '../audio/playPosition.js';
import { NOTE_VALUES, type NoteValueKey, type Page, type Step, type Track } from '../state/sequencerReducer.js';
import { stickingFromKey, type Sticking } from '../state/typesSticking.js';
import { effectiveStep, isSplit, masterVelocity } from '../util/stepHelpers.js';
import Cell from './Cell.js';
import { useMeasuredAutoFollow } from './useAutoFollow.js';

const STICKY_LABEL = 'sticky left-0 z-10 bg-card';

interface EndlessGridProps {
  pages: Page[];
  stepsPerPage: number;
  beatsPerBar: number;
  noteValue: NoteValueKey;
  stepValue: NoteValueKey;
  currentGlobalStep: number;
  isPlaying: boolean;
  editable: boolean;
  /** Nothing in it can be pressed or focused. It still scrolls. */
  inert?: boolean;
  onToggleStep?(page: number, track: number, step: number): void;
  onSetSticking?(page: number, track: number, step: number, sticking: Sticking): void;
  onSeek?(globalStep: number): void;
  /** One page of a paged view. It keeps the ticks and the scroll bar, not bar lines and marks. */
  paged?: boolean;
}

const EndlessStep = memo(function EndlessStep({
  data, sticking, name, color, velMode, globalStep, bar, beat, isPlayhead, isBeatStart, isBarStart,
}: Pick<Track, 'name' | 'color' | 'velMode'> & {
  data: Step | undefined;
  sticking: string | undefined;
  globalStep: number;
  bar: number;
  beat: number;
  isPlayhead: boolean;
  isBeatStart: boolean;
  isBarStart: boolean;
}) {
  const effective = effectiveStep(data ?? 0);
  return (
    <div className={`endless-step shrink-0 ${isBarStart ? 'endless-bar-start' : ''}`} data-global-step={globalStep}>
      <Cell
        trackName={name}
        bar={bar}
        beat={beat}
        stepNumber={globalStep + 1}
        velocity={masterVelocity(effective)}
        sticking={sticking}
        velMode={velMode || 3}
        color={color}
        isPlayhead={isPlayhead}
        isBeatStart={isBeatStart}
        isBarStart={isBarStart}
        splitData={isSplit(effective) ? effective : null}
      />
    </div>
  );
});

const EndlessTrackPage = memo(function EndlessTrackPage({
  track, pageIndex, stepsPerPage, stepsPerBeat, stepsPerBar, playheadStep,
}: {
  track: Track | undefined;
  pageIndex: number;
  stepsPerPage: number;
  stepsPerBeat: number;
  stepsPerBar: number;
  playheadStep: number;
}) {
  const firstBar = pageIndex * Math.ceil(stepsPerPage / stepsPerBar) + 1;
  return (
    <div className={`endless-track-page flex px-2 py-1 ${pageIndex > 0 ? 'endless-track-page-join' : ''} ${track?.mute ? 'track-muted' : ''}`}>
      {track && Array.from({ length: stepsPerPage }, (_, step) => (
        <EndlessStep
          key={step}
          data={track.steps[step]}
          sticking={track.sticking?.[step]}
          name={track.name + (track.mute ? ' (muted)' : '')}
          color={track.color}
          velMode={track.velMode}
          globalStep={toGlobalStep(pageIndex, step, stepsPerPage)}
          bar={firstBar + Math.floor(step / stepsPerBar)}
          beat={Math.floor((step % stepsPerBar) / stepsPerBeat) + 1}
          isPlayhead={step === playheadStep}
          isBeatStart={step > 0 && step % stepsPerBeat === 0}
          isBarStart={step > 0 && step % stepsPerBar === 0}
        />
      ))}
    </div>
  );
});

/** The pad that an event is on, its track's row and its step in the groove. */
function locate({ target }: { target: EventTarget }) {
  const pad = (target as Element).closest<HTMLButtonElement>('button.step-cell');
  return pad && {
    pad,
    row: pad.closest<HTMLElement>('.endless-track-row')!,
    globalStep: Number(pad.closest<HTMLElement>('.endless-step')!.dataset.globalStep),
  };
}

function activatePad(event: FocusEvent) {
  const at = locate(event);
  if (!at) return;
  at.row.querySelector<HTMLButtonElement>('.step-cell[tabindex="0"]')!.tabIndex = -1;
  at.pad.tabIndex = 0;
  at.row.dataset.focusStep = `${at.globalStep}`;
}

function movePadFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const at = locate(event);
  if (!at) return;
  const pads = [...at.row.querySelectorAll<HTMLButtonElement>('.step-cell')];
  const index = pads.indexOf(at.pad);
  const next = new Map([['ArrowLeft', index - 1], ['ArrowRight', index + 1], ['Home', 0], ['End', pads.length - 1]]).get(event.key);
  if (next === undefined) return;
  event.preventDefault();
  const target = pads[next];
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

export default function EndlessGrid({
  pages,
  stepsPerPage,
  beatsPerBar,
  noteValue,
  stepValue,
  currentGlobalStep,
  isPlaying,
  editable,
  inert,
  onToggleStep,
  onSetSticking,
  onSeek,
  paged,
}: EndlessGridProps) {
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [BarMarks, setBarMarks] = useState<typeof import('./BarMarks.js').default>();
  function getTarget(element: HTMLElement) {
    const cell = element.querySelector(`[data-global-step="${currentGlobalStep}"]`);
    if (!cell) return null;

    const { left, width } = cell.getBoundingClientRect();
    const viewportLeft = element.getBoundingClientRect().left + element.clientLeft;
    const labelWidth = element.querySelector('.endless-track-label')!.getBoundingClientRect().width;
    return {
      x: left + width / 2 - viewportLeft + element.scrollLeft,
      margin: Math.max(element.clientWidth / 4, labelWidth + width / 2),
    };
  }
  const { following, resume, isTap } = useMeasuredAutoFollow(scrollEl, isPlaying, getTarget);

  // Until the marks load, the grid has a scroll bar and leaves room for them, so that nothing below moves.
  // It keeps the scroll bar if they can't load.
  useLayoutEffect(() => {
    scrollEl?.toggleAttribute('data-overflow', scrollEl.scrollWidth > scrollEl.clientWidth + 1);
    if (!paged) import('./BarMarks.js').then(module => setBarMarks(() => module.default), () => {});
  }, [scrollEl, paged]);

  // Cell owns the buttons. Update tab stops only when the groove can change the DOM.
  useLayoutEffect(() => {
    for (const row of scrollEl?.querySelectorAll<HTMLDivElement>('.endless-track-row') ?? []) {
      const pads = row.querySelectorAll<HTMLButtonElement>('.step-cell');
      const selected = row.querySelector<HTMLButtonElement>(`[data-global-step="${row.dataset.focusStep}"] .step-cell`) ?? pads[0];
      for (const pad of pads) pad.tabIndex = pad === selected ? 0 : -1;
    }
  }, [scrollEl, pages, stepsPerPage]);

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const at = locate(event);
    if (!at || !isTap(event.detail)) return;
    if (at.pad.classList.contains('playhead-active')) resume();
    if (!editable) {
      onSeek?.(at.globalStep);
      return;
    }
    const { page, step } = fromGlobalStep(at.globalStep, stepsPerPage);
    onToggleStep?.(page, Number(at.row.dataset.trackIndex), step);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const symbol = stickingFromKey(event.key);
    if (!symbol || !editable || !onSetSticking || event.altKey || event.ctrlKey || event.metaKey) {
      movePadFocus(event);
      return;
    }
    const at = locate(event);
    if (!at) return;
    event.preventDefault();
    event.stopPropagation();
    const { page, step } = fromGlobalStep(at.globalStep, stepsPerPage);
    onSetSticking(page, Number(at.row.dataset.trackIndex), step, symbol);
  }

  const tracks = pages[0]?.tracks ?? [];
  if (!tracks.length) return null;
  const beat = NOTE_VALUES.find(value => value.key === noteValue) ?? NOTE_VALUES[3];
  const step = NOTE_VALUES.find(value => value.key === stepValue) ?? beat;
  const stepsPerBeat = Math.max(1, Math.round(beat.beatsPerStep / step.beatsPerStep));
  const stepsPerBar = beatsPerBar * stepsPerBeat;
  const playhead = fromGlobalStep(currentGlobalStep, stepsPerPage);

  const grid = (
    <div
      ref={setScrollEl}
      className="endless-grid grid-scroll @container w-full overflow-x-auto rounded-2xl border border-border bg-card shadow-sm"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onFocus={activatePad}
    >
      <div
        className="endless-grid-strip grid w-max py-2"
        inert={inert}
        style={{ gridTemplateColumns: `max-content repeat(${pages.length}, max-content)` }}
      >
        <div className={`endless-label-spacer ${STICKY_LABEL}`} aria-hidden="true" />
        {pages.map((page, index) => {
          const label = page.sectionHeadings?.find(heading => heading.step === 0)?.label || page.name;
          return (
            <div key={page.id} className={`endless-page-heading relative h-7 ${index > 0 ? 'endless-page-join' : ''}`}>
              <span className="endless-page-name absolute inset-x-2 top-0 truncate text-sm font-legend font-semibold text-text" title={label}>
                {label}
              </span>
            </div>
          );
        })}
        {tracks.map((track, trackIndex) => (
          <div className="endless-track-row contents" data-track-index={trackIndex} key={track.id}>
            <div
              className={`endless-track-label ${STICKY_LABEL} flex items-center border-l-[3px] px-2 text-sm font-display font-semibold text-text`}
              style={{ borderLeftColor: track.color }}
              title={track.name}
            >
              <span className="endless-track-name truncate">{track.name}</span>
            </div>
            {pages.map((page, pageIndex) => (
              <EndlessTrackPage
                key={page.id}
                track={page.tracks[trackIndex]}
                pageIndex={pageIndex}
                stepsPerPage={stepsPerPage}
                stepsPerBeat={stepsPerBeat}
                stepsPerBar={stepsPerBar}
                playheadStep={pageIndex === playhead.page ? playhead.step : -1}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
  // The marks are beside the grid, so that scrolling it doesn't draw them again.
  return (
    <div className="endless-view" data-paged={paged}>
      {grid}
      {!paged && BarMarks && scrollEl && (
        <BarMarks
          scrollEl={scrollEl}
          pages={pages}
          stepsPerPage={stepsPerPage}
          stepsPerBar={stepsPerBar}
          playhead={playhead}
          isPlaying={isPlaying}
          following={following}
        />
      )}
    </div>
  );
}
