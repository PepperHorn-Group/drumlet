// SPDX-License-Identifier: MIT
import {
  memo, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type KeyboardEvent, type MouseEvent,
} from 'react';
import { useMeasuredAutoFollow } from '../components/useAutoFollow.js';
import { getVelocityLabel, getVelocityOpacity } from '../audio/velocityConfig.js';
import { NOTE_VALUES, type SequencerState, type Step, type Track } from '../state/sequencerReducer.js';
import { effectiveStep, masterVelocity } from '../util/stepHelpers.js';
import { afterFrame } from './afterFrame.js';
import { BEAT_GAP, gridWidth, labelWidth, PAD_GAP, ROW_PADDING, rowLayout, shortLabels, type Row } from './rowLayout.js';

const HEADING_HEIGHT = 14;
const ROW_GAP = 5;
const MIN_TARGET = 24;
/** Pads get no smaller than this to make room for a second row. */
const MIN_PAD = 16;

const STRENGTHS: Record<string, string> = {
  '': 'off', '●': 'on', S: 'soft', M: 'medium', H: 'hard',
  pp: 'very soft', p: 'soft', mp: 'moderately soft', mf: 'moderately loud', f: 'loud', ff: 'very loud',
};
const HANDS: Record<string, string> = { R: 'right hand', L: 'left hand', B: 'both hands' };

interface Meter {
  stepsPerPage: number;
  stepsPerBar: number;
  stepsPerBeat: number;
  /** The first page's place in the groove. */
  firstPage: number;
}

type Range = [first: number, last: number];

function position(step: number, { stepsPerPage, stepsPerBar, stepsPerBeat, firstPage }: Meter) {
  const page = Math.floor(step / stepsPerPage);
  const pageStep = step % stepsPerPage;
  return {
    page,
    pageStep,
    bar: (firstPage + page) * Math.ceil(stepsPerPage / stepsPerBar) + Math.floor(pageStep / stepsPerBar) + 1,
    beat: Math.floor((pageStep % stepsPerBar) / stepsPerBeat) + 1,
    part: (pageStep % stepsPerBar) % stepsPerBeat,
  };
}

function offset(step: number, { pitch }: Row, stepsPerBeat: number) {
  return step * pitch + Math.floor(step / stepsPerBeat) * BEAT_GAP;
}

function litVars(color: string, level: number) {
  return { '--pad-color': color, '--pad-mix': `${Math.round(level * 100)}%`, '--pad-glow': level.toFixed(2) };
}

const Pad = memo(function Pad({ data, sticking, color, velMode, size, beatStart, active, muted }: {
  data: Step;
  sticking: string | undefined;
  color: string;
  velMode: Track['velMode'];
  size: number;
  beatStart: boolean;
  active: boolean;
  muted: boolean;
}) {
  const effective = effectiveStep(data);
  const velocity = masterVelocity(effective);
  const split = Array.isArray(effective);
  const lit = velocity > 0 && !split;
  const hand = sticking && HANDS[sticking] ? sticking : '';
  const small = size < 28;
  const letter = hand || (split || small ? '' : getVelocityLabel(velocity, velMode));
  return (
    <span
      className={`full-view-pad pad relative flex shrink-0 items-stretch justify-center overflow-hidden ${lit ? 'pad-on' : 'pad-off'} ${active ? 'playhead-active' : ''} ${muted ? 'track-muted' : ''}`}
      style={{
        width: size, height: size, marginLeft: beatStart ? PAD_GAP + BEAT_GAP : PAD_GAP, borderRadius: Math.min(7, size / 4),
        ...(lit && litVars(color, getVelocityOpacity(velocity, velMode))),
      } as CSSProperties}
    >
      {split && effective.map((part, index) => (
        <span
          key={index}
          className={`full-view-split flex-1 ${part > 0 ? 'split-segment-on' : 'split-segment-off'}`}
          style={part > 0 ? litVars(color, getVelocityOpacity(part, velMode)) as CSSProperties : undefined}
        />
      ))}
      {letter && (
        <span
          className={`full-view-pad-letter absolute inset-0 flex items-center justify-center font-mono font-semibold leading-none ${velocity > 0 ? 'text-slate-900' : 'text-text'}`}
          // On a small split pad the letter sits low, so that every part shows above it.
          // The font draws its dot low, so padding lifts that by 1 px.
          style={{ fontSize: Math.min(14, size * 0.75), ...(split && small && { top: '30%', bottom: 1 }), ...(letter === '●' && { paddingBottom: 2 }) }}
        >
          {letter}
        </span>
      )}
    </span>
  );
});

const RowTrack = memo(function RowTrack({ pages, meter, row, track, padHeight, only }: {
  pages: SequencerState['pages'];
  meter: Meter;
  row: Row;
  track: number;
  padHeight: number;
  /** Draw just this step, lit by the playhead. */
  only?: number;
}) {
  return (
    <div className="full-view-track flex" style={{ height: padHeight + PAD_GAP }}>
      {Array.from({ length: only === undefined ? row.steps : 1 }, (_, index) => {
        const step = only ?? index;
        const { page, pageStep } = position(row.start + step, meter);
        const data = pages[page]?.tracks[track];
        return (
          <Pad
            key={index}
            data={data?.steps[pageStep] ?? 0}
            sticking={data?.sticking?.[pageStep]}
            color={data?.color ?? 'transparent'}
            velMode={data?.velMode ?? 3}
            size={padHeight}
            beatStart={only === undefined && step > 0 && step % meter.stepsPerBeat === 0}
            active={only !== undefined}
            muted={!!data?.mute}
          />
        );
      })}
    </div>
  );
});

function hitText(pages: SequencerState['pages'], track: number, row: Row, meter: Meter, manyBars: boolean, muted: boolean) {
  const hits: string[] = [];
  for (let step = row.start; step < row.start + row.steps; step++) {
    const { page, pageStep, bar, beat, part } = position(step, meter);
    const data = pages[page]?.tracks[track];
    if (!data) continue;
    const effective = effectiveStep(data.steps[pageStep] ?? 0);
    const strength = (velocity: number) => STRENGTHS[getVelocityLabel(velocity, data.velMode || 3)];
    const hand = HANDS[data.sticking?.[pageStep] ?? ''];
    const hit = masterVelocity(effective) > 0;
    if (!hit && !hand) continue;
    const where = `${manyBars ? `bar ${bar} ` : ''}beat ${beat}${part ? ` step ${part + 1}` : ''}`;
    const what = !hit ? 'rest' : Array.isArray(effective) ? `split ${effective.map(strength).join(', ')}` : strength(effective);
    hits.push(`${where} ${what}${hand ? ` ${hand}` : ''}${data.mute && !muted ? ' muted' : ''}`);
  }
  return hits.join('; ') || 'no hits';
}

interface BeatTarget {
  name: string;
  start: number;
  left: number;
  width: number;
}

/** One target per beat. Neighbours merge within a bar until each is wide enough to tap. */
function beatTargets(row: Row, meter: Meter): BeatTarget[] {
  const targets: (BeatTarget & { bar: number; beat: number; last: number })[] = [];
  for (let step = 0; step < row.steps; step += meter.stepsPerBeat) {
    const { bar, beat } = position(row.start + step, meter);
    const left = offset(step, row, meter.stepsPerBeat);
    const steps = Math.min(meter.stepsPerBeat, row.steps - step);
    const width = steps * row.pitch + BEAT_GAP;
    const previous = targets[targets.length - 1];
    const lastInBar = position(row.start + step + steps, meter).bar !== bar || step + steps >= row.steps;
    if (previous?.bar === bar && (previous.width < MIN_TARGET || (lastInBar && width < MIN_TARGET))) {
      previous.width += width;
      previous.last = beat;
    } else targets.push({ name: '', start: row.start + step, left, width, bar, beat, last: beat });
  }
  return targets.map(({ bar, beat, last, ...target }) => ({
    ...target, name: `Bar ${bar}, ${beat === last ? `beat ${beat}` : `beats ${beat} to ${last}`}`,
  }));
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const beats = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.full-view-beat'));
  const index = beats.indexOf(event.target as HTMLButtonElement);
  const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: beats.length - 1 }[event.key];
  if (index < 0 || next === undefined) return;
  event.preventDefault();
  beats[next]?.focus({ preventScroll: true });
}

const StackedRow = memo(function StackedRow({
  pages, meter, row, index, labels, labelColumn, left, padHeight, height, drawn, activeStep, onSeek,
}: {
  pages: SequencerState['pages'];
  meter: Meter;
  row: Row;
  index: number;
  labels: string[];
  labelColumn: number;
  /** Where the names start. */
  left: number;
  padHeight: number;
  height: number;
  drawn: boolean;
  activeStep: number;
  onSeek(row: Row, index: number, event: MouseEvent<HTMLButtonElement>, start: number): void;
}) {
  const [tabStop, setTabStop] = useState(0);
  const first = position(row.start, meter);
  const last = position(row.start + row.steps - 1, meter);
  const targets = useMemo(() => beatTargets(row, meter), [row, meter]);
  const tracks = pages[0]!.tracks;
  /** On every page in the row. Pads and hits go by their own page. */
  const isMuted = (track: number) => pages.slice(first.page, last.page + 1).every(page => page.tracks[track]?.mute);
  const headings = Array.from({ length: row.steps }, (_, step) => {
    const { page, pageStep, bar, beat, part } = position(row.start + step, meter);
    const section = pages[page]!.sectionHeadings?.find(heading => heading.step === pageStep)?.label
      || (pageStep === 0 ? pages[page]!.name : '');
    const name = beat === 1 && part === 0 ? `Bar ${bar}` : '';
    // A page that nobody named is called after its bars, which are counted here already.
    const bars = `Bars ${bar}–${bar + Math.ceil(meter.stepsPerPage / meter.stepsPerBar) - 1}`;
    const text = [name, section !== name && section !== bars && section].filter(Boolean).join(' · ');
    return text && { text, left: offset(step, row, meter.stepsPerBeat) };
  }).filter(heading => !!heading);

  return (
    <div
      className="full-view-row relative"
      style={{ height, paddingLeft: left, paddingRight: ROW_PADDING }}
      role="group"
      aria-label={first.bar === last.bar ? `Bar ${first.bar}` : `Bars ${first.bar} and ${last.bar}`}
      data-row={index}
      data-current={activeStep >= 0 || undefined}
    >
      <ul className="full-view-row-hits sr-only">
        {tracks.map((track, trackIndex) => (
          <li key={track.id} className="full-view-track-hits">
            {track.name}{isMuted(trackIndex) && ' (muted)'}: {hitText(pages, trackIndex, row, meter, first.bar !== last.bar, isMuted(trackIndex))}
          </li>
        ))}
      </ul>
      {drawn && (
        <div className="full-view-row-drawing" aria-hidden="true">
          <div className="full-view-row-headings relative font-legend text-sm font-semibold text-text" style={{ height: HEADING_HEIGHT, lineHeight: `${HEADING_HEIGHT}px`, marginLeft: labelColumn }}>
            {headings.map(({ text, left }, heading) => (
              <span key={left} className="full-view-row-heading absolute truncate pr-2" style={{ left, right: heading + 1 < headings.length ? `calc(100% - ${headings[heading + 1]!.left}px)` : 0 }}>{text}</span>
            ))}
          </div>
          {tracks.map((track, trackIndex) => (
            <div key={track.id} className="full-view-row-track flex">
              <span
                className={`full-view-track-label shrink-0 truncate border-l-[3px] pl-1 font-display text-sm font-semibold text-text ${isMuted(trackIndex) ? 'track-muted' : ''}`}
                style={{ width: labelColumn, height: padHeight, lineHeight: `${padHeight}px`, borderLeftColor: track.color }}
              >
                {labels[trackIndex]}
              </span>
              <RowTrack pages={pages} meter={meter} row={row} track={trackIndex} padHeight={padHeight} />
            </div>
          ))}
        </div>
      )}
      {/* A layer of its own, so that moving it doesn't repaint the pads underneath. It can show before them. */}
      {activeStep >= 0 && (
        <div
          className="full-view-playhead absolute left-0 will-change-transform"
          style={{ top: HEADING_HEIGHT, transform: `translateX(${left + labelColumn + offset(activeStep, row, meter.stepsPerBeat)}px)` }}
          data-step={row.start + activeStep}
          aria-hidden="true"
        >
          {tracks.map((track, trackIndex) => (
            <RowTrack key={track.id} pages={pages} meter={meter} row={row} track={trackIndex} padHeight={padHeight} only={activeStep} />
          ))}
        </div>
      )}
      <div className="full-view-beats absolute" style={{ left: left + labelColumn, top: HEADING_HEIGHT, bottom: ROW_GAP }} onKeyDown={moveFocus}>
        {targets.map((target, beat) => (
          <button
            key={target.start}
            type="button"
            className="full-view-beat absolute top-0 h-full min-h-6 cursor-pointer rounded-lg focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-text"
            style={{ left: target.left, width: target.width }}
            aria-label={target.name}
            tabIndex={beat === Math.min(tabStop, targets.length - 1) ? 0 : -1}
            onFocus={() => setTabStop(beat)}
            onClick={event => onSeek(row, index, event, target.start)}
          />
        ))}
      </div>
    </div>
  );
});

/** Adds the undrawn row nearest to the top of `wanted`, or returns `drawn` when nothing is missing. */
function grow([first, last]: Range, wanted: Range): Range {
  if (last < wanted[1]) return [first, last + 1];
  if (first > wanted[0]) return [first - 1, last];
  return [first, last];
}

export default function StackedGrid({ state, firstPage, step, isPlaying, scroller, width, height, top, onSeek, onDrawn }: {
  state: SequencerState;
  /** The place in the groove of the first page in `state`. */
  firstPage: number;
  step: number;
  isPlaying: boolean;
  scroller: HTMLElement;
  width: number;
  /** Height of the scroller, and of the control bar that covers its top. */
  height: number;
  top: number;
  onSeek(globalStep: number): void;
  /** The rows on screen have their pads. */
  onDrawn(): void;
}) {
  const { pages, stepsPerPage, beatsPerBar, noteValue, stepValue } = state;
  const meter = useMemo<Meter>(() => {
    const beat = NOTE_VALUES.find(value => value.key === noteValue) ?? NOTE_VALUES[3];
    const unit = NOTE_VALUES.find(value => value.key === stepValue) ?? beat;
    const stepsPerBeat = Math.max(1, Math.round(beat.beatsPerStep / unit.beatsPerStep));
    return { stepsPerPage, stepsPerBar: beatsPerBar * stepsPerBeat, stepsPerBeat, firstPage };
  }, [beatsPerBar, noteValue, stepValue, stepsPerPage, firstPage]);
  const fitted = useMemo(() => rowLayout({ width, pages: pages.length, ...meter }), [width, pages.length, meter]);
  const tracks = pages[0]!.tracks;
  const labelColumn = labelWidth(width);
  const labels = useMemo(() => {
    const names = tracks.map(track => track.name);
    return labelColumn < 100 ? shortLabels(names) : names;
  }, [tracks, labelColumn]);

  // Leave room for the current row and the next one, if there is a next one.
  const room = Math.floor(
    ((height - top) / Math.min(2, fitted.length) - HEADING_HEIGHT - ROW_GAP) / Math.max(1, tracks.length) - PAD_GAP,
  );
  const padHeight = Math.min(fitted[0]!.pitch - PAD_GAP, Math.max(MIN_PAD, room));
  const pitch = padHeight + PAD_GAP;
  const rows = useMemo(() => fitted.map(row => ({ ...row, pitch })), [fitted, pitch]);
  const blockWidth = labelColumn + gridWidth(rows, meter.stepsPerBeat);
  const left = Math.max(ROW_PADDING, Math.floor((width - blockWidth) / 2));
  const rowHeight = Math.ceil(HEADING_HEIGHT + Math.max(MIN_TARGET, tracks.length * pitch) + ROW_GAP);
  const rowAt = useCallback((target: number) => {
    const next = rows.findIndex(row => row.start > target);
    return Math.max(0, next < 0 ? rows.length - 1 : next - 1);
  }, [rows]);
  const current = step < 0 ? -1 : rowAt(step);
  const [anchor, setAnchor] = useState(() => step < 0 ? state.currentPageIndex * stepsPerPage : step);

  const screenRows = Math.ceil((height - top) / rowHeight);
  const lastTop = Math.max(0, rows.length - Math.floor((height - top) / rowHeight));
  const topRow = Math.min(rowAt(anchor), lastTop);
  const visible: Range = [topRow, Math.min(rows.length - 1, topRow + screenRows)];
  const near: Range = [Math.max(0, topRow - screenRows), Math.min(rows.length - 1, visible[1] + screenRows)];
  const start = current >= visible[0] && current <= visible[1] ? current : topRow;
  const [kept, setKept] = useState<Range>([start, start - 1]);
  const drawn: Range = kept[1] < visible[0] - 1 || kept[0] > visible[1] + 1
    ? [start, start - 1]
    : [Math.max(near[0], kept[0]), Math.min(near[1], kept[1])];
  if (drawn[0] !== kept[0] || drawn[1] !== kept[1]) setKept(drawn);

  // Draw one row per frame. Drawing a whole screen at once holds up the note scheduler.
  const onScreen = drawn[0] <= visible[0] && drawn[1] >= visible[1];
  const [first, last] = grow(drawn, onScreen ? near : visible);
  const complete = first === drawn[0] && last === drawn[1];
  useEffect(() => {
    if (complete) return;
    return afterFrame(() => setKept([first, last]));
  }, [first, last, complete]);
  const reportDrawn = useEffectEvent(onDrawn);
  useEffect(() => { if (complete) reportDrawn(); }, [complete]);

  useEffect(() => {
    const onScroll = () => {
      // The screen just turned. The browser moved the old rows, and the new ones need the old place.
      if (scroller.clientHeight !== height) return;
      const row = rows[Math.max(0, Math.min(rows.length - 1, Math.floor((scroller.scrollTop + 1) / rowHeight)))];
      if (row) setAnchor(row.start);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [scroller, rows, rowHeight, height]);

  // Keep the same music at the top when the view opens or the rows change size.
  const anchorRef = useRef(anchor);
  useLayoutEffect(() => { anchorRef.current = anchor; }, [anchor]);
  useLayoutEffect(() => {
    scroller.scrollTo({ top: rowAt(anchorRef.current) * rowHeight, behavior: 'instant' });
  }, [scroller, rowAt, rowHeight]);

  const getTarget = useCallback(() => current < 0 ? null : { y: current * rowHeight }, [current, rowHeight]);
  const { resume, isTap } = useMeasuredAutoFollow(scroller, isPlaying, getTarget, 'y');

  const latest = useRef({ current, onSeek });
  useLayoutEffect(() => { latest.current = { current, onSeek }; });
  const { stepsPerBeat } = meter;
  const handleSeek = useCallback((row: Row, index: number, event: MouseEvent<HTMLButtonElement>, start: number) => {
    if (!isTap(event.detail)) return;
    if (index === latest.current.current) resume();
    if (event.detail === 0) {
      latest.current.onSeek(start);
      return;
    }
    const x = event.clientX - event.currentTarget.parentElement!.getBoundingClientRect().left;
    let target = row.steps - 1;
    while (target > 0 && offset(target, row, stepsPerBeat) > x) target--;
    latest.current.onSeek(row.start + target);
  }, [isTap, resume, stepsPerBeat]);

  return (
    <div className="full-view-grid" style={{ height: rows.length * rowHeight }}>
      {rows.map((row, index) => (
        <StackedRow
          key={row.start}
          pages={pages}
          meter={meter}
          row={row}
          index={index}
          labels={labels}
          labelColumn={labelColumn}
          left={left}
          padHeight={padHeight}
          height={rowHeight}
          drawn={index >= drawn[0] && index <= drawn[1]}
          activeStep={index === current ? step - row.start : -1}
          onSeek={handleSeek}
        />
      ))}
    </div>
  );
}
