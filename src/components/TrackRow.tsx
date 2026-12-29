import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Cell from './Cell.js';
import { padPosition } from './padHelpers.js';
import SubCells from './SubCells.js';
import GrooveLock from './GrooveLock.js';
import TrackControls, { TrackMobilePanel } from './TrackControls.js';
import { shortTrackLabel } from '../util/trackLabel.js';
import { isSplit, masterVelocity, effectiveStep } from '../util/stepHelpers.js';
import type { Track, CellRef, VelMode } from '../state/sequencerReducer.js';
import type { Sticking } from '../state/typesSticking.js';

interface ExpandedSplitCell {
  trackIndex: number;
  stepIndex: number;
}

interface TrackRowProps {
  track: Track;
  trackIndex: number;
  currentStep: number;
  stepsPerPage: number;
  stepsPerBeat: number;
  musicalStepsPerBeat: number;
  stepsPerBar: number;
  barOffset: number;
  expanded: boolean;
  onToggleExpand: () => void;
  colWidth: string;
  activeCell: CellRef | null;
  expandedSplitCell: ExpandedSplitCell | null;
  onExpandSplitCell: (trackIndex: number, stepIndex: number) => void;
  onToggleCell: (trackIndex: number, stepIndex: number, isRightClick?: boolean) => void;
  onSetSticking?: (trackIndex: number, stepIndex: number, sticking: Sticking) => void;
  onToggleSubStep: (trackIndex: number, stepIndex: number, subIndex: number) => void;
  onClearSubStep: (trackIndex: number, stepIndex: number, subIndex: number) => void;
  onChangeProp: (trackIndex: number, prop: keyof Track, value: unknown) => void;
  onChangeVelMode: (trackIndex: number, mode: VelMode) => void;
  onOpenSoundPicker: (trackIndex: number) => void;
  onDrop: (file: File, trackIndex: number) => void;
  sortableEnabled: boolean;
  deleteMode?: boolean;
  onPickForDelete?: () => void;
  /** Step range to render. Defaults to the full page (0 .. stepsPerPage). */
  stepStart?: number;
  stepCount?: number;
  /** Slim mode: render a thin track-title strip on the left instead of the full TrackControls. */
  slimControls?: boolean;
}

function TrackRow({
  track,
  trackIndex,
  currentStep,
  stepsPerPage,
  stepsPerBeat,
  musicalStepsPerBeat,
  stepsPerBar,
  barOffset,
  expanded,
  onToggleExpand,
  colWidth,
  activeCell,
  expandedSplitCell,
  onExpandSplitCell,
  onToggleCell,
  onSetSticking,
  onToggleSubStep,
  onClearSubStep,
  onChangeProp,
  onChangeVelMode,
  onOpenSoundPicker,
  onDrop,
  sortableEnabled,
  deleteMode = false,
  onPickForDelete,
  stepStart = 0,
  stepCount,
  slimControls = false,
}: TrackRowProps) {
  // In slim mode we still call useSortable (rules of hooks), but with a
  // synthetic id so multiple wrap-systems don't collide on track.id, and
  // sorting is forcibly disabled.
  const sortableId = slimControls ? `${track.id}-slim-${stepStart}` : track.id;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortableId, disabled: slimControls || !sortableEnabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.6 : undefined,
  };

  const count = stepCount ?? (stepsPerPage - stepStart);
  const sliceEnd = stepStart + count;
  const slice = track.steps.slice(stepStart, sliceEnd);

  return (
    <div
      ref={slimControls ? undefined : setNodeRef}
      style={slimControls ? undefined : style}
      className={`track-row py-0.5 md:py-1.5 relative ${track.mute ? 'track-muted' : ''} ${isDragging ? 'track-row-dragging' : ''} ${deleteMode ? 'track-row-delete-mode' : ''}`}
    >
      <GrooveLock>
        {deleteMode && onPickForDelete && (
          <button
            className="track-row-delete-overlay absolute inset-0 z-20 rounded-lg border-2 border-coral/60 bg-coral/10 hover:bg-coral/20 cursor-pointer transition-colors flex items-center justify-center gap-2 text-coral font-semibold text-xs lg:text-sm"
            onClick={onPickForDelete}
            title={`Delete "${track.name}" from all bars`}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 4h11" />
              <path d="M6 4V2.5h4V4" />
              <path d="M3.5 4l.7 9a1 1 0 0 0 1 1h5.6a1 1 0 0 0 1-1l.7-9" />
            </svg>
            Delete "{track.name}"
          </button>
        )}
      </GrooveLock>
      <div className="track-row-main flex items-start gap-x-1.5 md:gap-3">
      {slimControls ? (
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
      ) : (
        <TrackControls
          track={track}
          trackIndex={trackIndex}
          expanded={expanded}
          onToggleExpand={onToggleExpand}
          colWidth={colWidth}
          onChangeProp={onChangeProp}
          onChangeVelMode={onChangeVelMode}
          onOpenSoundPicker={onOpenSoundPicker}
          onDrop={onDrop}
          dragHandleProps={sortableEnabled ? { ...attributes, ...listeners } : null}
        />
      )}

      <GrooveLock dim={false}>
        <div className="track-steps flex items-start md:mt-0.5">
          {slice.map((stepData, localIdx) => {
            const globalStepIdx = stepStart + localIdx;
            const effective = effectiveStep(stepData);
            const split = isSplit(effective);
            const isThisExpanded = expandedSplitCell?.trackIndex === trackIndex && expandedSplitCell?.stepIndex === globalStepIdx;
            const isActive = activeCell?.trackIndex === trackIndex && activeCell?.stepIndex === globalStepIdx;
            const vel = split ? masterVelocity(effective) : (typeof effective === 'number' ? effective : 0);
            const bar = barOffset + Math.floor(globalStepIdx / stepsPerBar) + 1;
            const beat = Math.floor((globalStepIdx % stepsPerBar) / musicalStepsPerBeat) + 1;

            return (
              <Cell
                key={globalStepIdx}
                trackName={track.name}
                bar={bar}
                beat={beat}
                stepNumber={globalStepIdx + 1}
                velocity={vel}
                sticking={track.sticking?.[globalStepIdx]}
                onSetSticking={onSetSticking && (symbol => onSetSticking(trackIndex, globalStepIdx, symbol))}
                velMode={track.velMode || 3}
                color={track.color}
                isPlayhead={currentStep === globalStepIdx}
                isBeatStart={localIdx > 0 && globalStepIdx % stepsPerBeat === 0}
                isBarStart={stepsPerBar ? localIdx > 0 && globalStepIdx % stepsPerBar === 0 : false}
                splitData={split ? (effective as number[]) : null}
                isActive={isActive}
                onExpandToggle={() => onExpandSplitCell(trackIndex, globalStepIdx)}
                onClick={() => onToggleCell(trackIndex, globalStepIdx)}
                onRightClick={() => onToggleCell(trackIndex, globalStepIdx, true)}
              >
                {split && isThisExpanded && (
                  <SubCells
                    position={padPosition(track.name, bar, beat, globalStepIdx + 1)}
                    splitData={effective as number[]}
                    velMode={track.velMode || 3}
                    color={track.color}
                    onToggle={(subIdx) => onToggleSubStep(trackIndex, globalStepIdx, subIdx)}
                    onClear={(subIdx) => onClearSubStep(trackIndex, globalStepIdx, subIdx)}
                  />
                )}
              </Cell>
            );
          })}
        </div>
      </GrooveLock>
      </div>

      {expanded && !slimControls && (
        <TrackMobilePanel
          track={track}
          trackIndex={trackIndex}
          onChangeProp={onChangeProp}
          onChangeVelMode={onChangeVelMode}
          dragHandleProps={sortableEnabled ? { ...attributes, ...listeners } : null}
        />
      )}
    </div>
  );
}

export default memo(TrackRow);
