import { memo, useMemo, type CSSProperties, type HTMLAttributes } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Cell from './Cell.js';
import { padPosition } from './padHelpers.js';
import SubCells from './SubCells.js';
import GrooveLock from './GrooveLock.js';
import TrackControls, { TrackMobilePanel } from './TrackControls.js';
import type { Strip } from './gridLayout.js';
import type { GridActions, GridView, PadRef } from './gridView.js';
import { shortTrackLabel } from '../util/trackLabel.js';
import { isSplit, masterVelocity, effectiveStep } from '../util/stepHelpers.js';
import type { Page, Step, Track, VelMode } from '../state/sequencerReducer.js';

const StepPad = memo(function StepPad({
  page, trackIndex, step, data, sticking, trackName, color, velMode, bar, beat, isPlayhead, isBeatStart, isBarStart, isActive, isOpen, canStick, actions,
}: {
  page: number;
  trackIndex: number;
  step: number;
  data: Step;
  sticking: string | undefined;
  trackName: string;
  color: string;
  velMode: VelMode;
  bar: number;
  beat: number;
  isPlayhead: boolean;
  isBeatStart: boolean;
  isBarStart: boolean;
  isActive: boolean;
  isOpen: boolean;
  canStick: boolean;
  actions: GridActions;
}) {
  const effective = effectiveStep(data);
  const split = isSplit(effective) ? effective as number[] : null;
  const pad: PadRef = { page, trackIndex, step };
  return (
    <Cell
      trackName={trackName}
      bar={bar}
      beat={beat}
      stepNumber={step + 1}
      velocity={split ? masterVelocity(effective) : typeof effective === 'number' ? effective : 0}
      sticking={sticking}
      onSetSticking={canStick ? symbol => actions.setSticking(pad, symbol) : undefined}
      velMode={velMode}
      color={color}
      isPlayhead={isPlayhead}
      isBeatStart={isBeatStart}
      isBarStart={isBarStart}
      splitData={split}
      isActive={isActive}
      onExpandToggle={() => actions.openSplit(pad)}
      onClick={() => actions.toggle(pad)}
      onRightClick={() => actions.toggle(pad, true)}
    >
      {split && isOpen && (
        <SubCells
          position={padPosition(trackName, bar, beat, step + 1)}
          splitData={split}
          velMode={velMode}
          color={color}
          onToggle={part => actions.togglePart(pad, part)}
          onClear={part => actions.clearPart(pad, part)}
        />
      )}
    </Cell>
  );
});

interface TrackBarProps {
  track: Track;
  trackIndex: number;
  strip: Strip;
  view: GridView;
  /** Dimmed here, because the track isn't muted all along the row. */
  muted: boolean;
  /** Steps on the page, or -1. */
  playStep: number;
  activeStep: number;
  openStep: number;
  actions: GridActions;
}

function TrackBar({ track, trackIndex, strip, view, muted, playStep, activeStep, openStep, actions }: TrackBarProps) {
  const { stepsPerBar, stepsPerBeat, barsPerPage, layout } = view;
  return (
    <div className={`track-steps flex items-start md:mt-0.5 ${muted ? 'track-muted' : ''}`}>
      {track.steps.slice(strip.start, strip.start + strip.count).map((data, index) => {
        const step = strip.start + index;
        return (
          <StepPad
            key={step}
            page={strip.page}
            trackIndex={trackIndex}
            step={step}
            data={data}
            sticking={track.sticking?.[step]}
            trackName={track.name}
            color={track.color}
            velMode={track.velMode || 3}
            bar={strip.page * barsPerPage + Math.floor(step / stepsPerBar) + 1}
            beat={Math.floor((step % stepsPerBar) / stepsPerBeat) + 1}
            isPlayhead={step === playStep}
            isBeatStart={index > 0 && step % layout.gapEvery === 0}
            isBarStart={index > 0 && step % stepsPerBar === 0}
            isActive={step === activeStep}
            isOpen={step === openStep}
            canStick={view.canStick}
            actions={actions}
          />
        );
      })}
    </div>
  );
}

/** Every edit copies the whole groove, so a bar goes by what its steps hold. */
function sameSteps(a: Track, b: Track, { start, count }: Strip) {
  if (a === b) return true;
  if (a.name !== b.name || a.color !== b.color || a.velMode !== b.velMode || a.steps.length !== b.steps.length) return false;
  for (let step = start; step < start + count; step++) {
    if (a.sticking?.[step] !== b.sticking?.[step]) return false;
    const before = a.steps[step];
    const after = b.steps[step];
    if (before === after) continue;
    if (typeof before === 'number' || typeof after === 'number' || JSON.stringify(before) !== JSON.stringify(after)) return false;
  }
  return true;
}

const MemoTrackBar = memo(TrackBar, ({ track, ...before }, { track: next, ...after }) =>
  (Object.keys(after) as (keyof typeof after)[]).every(key => before[key] === after[key]) && sameSteps(track, next, after.strip));

export interface TrackRowProps {
  /** What the names and controls show. */
  track: Track;
  trackIndex: number;
  pages: Page[];
  strips: Strip[];
  /** How many of the strips to draw. */
  drawn: number;
  view: GridView;
  /** The page that plays, in this row, and its step. */
  playPage: number;
  playStep: number;
  activePad: PadRef | null;
  openPad: PadRef | null;
  /** The full controls. Later rows have a slim title. */
  controls: boolean;
  expanded: boolean;
  sortable: boolean;
  deleteMode: boolean;
  actions: GridActions;
}

interface DragProps {
  style?: CSSProperties;
  dropRef?: (element: HTMLElement | null) => void;
  isDragging?: boolean;
  dragHandleProps?: HTMLAttributes<HTMLButtonElement> | null;
}

function Row({
  track, trackIndex, pages, strips, drawn, view, playPage, playStep, activePad, openPad, controls, expanded, deleteMode, actions,
  style, dropRef, isDragging = false, dragHandleProps = null,
}: TrackRowProps & DragProps) {
  const { colWidth } = view;
  const tracks = strips.map(({ page }) => pages[page]?.tracks[trackIndex]);
  const muted = tracks.every(data => !data || data.mute);
  const stepIn = (pad: PadRef | null, page: number) => pad?.page === page && pad.trackIndex === trackIndex ? pad.step : -1;
  return (
    <div
      ref={dropRef}
      style={style}
      className={`track-row py-0.5 md:py-1.5 relative ${muted ? 'track-muted' : ''} ${isDragging ? 'track-row-dragging' : ''} ${deleteMode ? 'track-row-delete-mode' : ''}`}
    >
      <GrooveLock>
        {deleteMode && controls && (
          <button
            className="track-row-delete-overlay absolute inset-0 z-20 rounded-lg border-2 border-coral/60 bg-coral/10 hover:bg-coral/20 cursor-pointer transition-colors flex items-center justify-center gap-2 text-coral font-semibold text-xs lg:text-sm"
            onClick={() => actions.pickForDelete(trackIndex)}
            title={`Delete "${track.name}" from all bars`}
          >
            <svg className="track-row-delete-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 4h11" />
              <path d="M6 4V2.5h4V4" />
              <path d="M3.5 4l.7 9a1 1 0 0 0 1 1h5.6a1 1 0 0 0 1-1l.7-9" />
            </svg>
            Delete "{track.name}"
          </button>
        )}
      </GrooveLock>
      <div className="track-row-main grid-line flex items-start gap-x-1.5 md:gap-3">
        {controls ? (
          <TrackControls
            track={track}
            trackIndex={trackIndex}
            expanded={expanded}
            onToggleExpand={actions.toggleExpand}
            colWidth={colWidth}
            onChangeProp={actions.changeProp}
            onChangeVelMode={actions.changeVelMode}
            onOpenSoundPicker={actions.openSoundPicker}
            onDrop={actions.dropFile}
            dragHandleProps={dragHandleProps}
          />
        ) : (
          <div
            className={`track-slim-title ${colWidth} flex items-center gap-2 pl-1.5 md:pl-2 pr-1 min-h-[var(--cell-w,2.25rem)] md:min-h-0 border-l-[3px] md:border-l-0 rounded-l-sm`}
            style={{ borderLeftColor: track.color }}
          >
            <span
              className="track-slim-dot hidden md:block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: track.color }}
            />
            <span className="track-slim-name-mobile md:hidden text-sm font-display font-semibold text-text leading-tight line-clamp-2 break-words min-w-0">
              {shortTrackLabel(track.name)}
            </span>
            <span className="track-slim-name hidden md:inline text-xs lg:text-sm font-medium text-text truncate">
              {track.name}
            </span>
          </div>
        )}

        <GrooveLock dim={false}>
          <div className="track-bars grid-bars-line flex items-start">
            {strips.slice(0, drawn).map((strip, index) => {
              const data = tracks[index];
              return data && (
                <MemoTrackBar
                  key={`${strip.page}-${strip.start}`}
                  track={data}
                  trackIndex={trackIndex}
                  strip={strip}
                  view={view}
                  muted={!muted && !!data.mute}
                  playStep={strip.page === playPage && playStep >= strip.start && playStep < strip.start + strip.count ? playStep : -1}
                  activeStep={stepIn(activePad, strip.page)}
                  openStep={stepIn(openPad, strip.page)}
                  actions={actions}
                />
              );
            })}
          </div>
        </GrooveLock>
      </div>

      {expanded && controls && (
        <TrackMobilePanel
          track={track}
          trackIndex={trackIndex}
          onChangeProp={actions.changeProp}
          onChangeVelMode={actions.changeVelMode}
          dragHandleProps={dragHandleProps}
        />
      )}
    </div>
  );
}

function SortableRow(props: TrackRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.track.id, disabled: !props.sortable });
  const dragHandleProps = useMemo(
    () => props.sortable ? { ...attributes, ...listeners } : null,
    [props.sortable, attributes, listeners],
  );
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.6 : undefined,
  };
  return <Row {...props} style={style} dropRef={setNodeRef} isDragging={isDragging} dragHandleProps={dragHandleProps} />;
}

/** One track across a row of bars. */
function TrackRow(props: TrackRowProps) {
  return props.controls ? <SortableRow {...props} /> : <Row {...props} />;
}

export default memo(TrackRow);
