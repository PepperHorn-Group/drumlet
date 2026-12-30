import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type DragEvent } from 'react';
import { DndContext, PointerSensor, KeyboardSensor, useSensor, useSensors, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import GridRow from './GridRow.js';
import GridTools, { type CountMode, type SizeKey } from './GridTools.js';
import GrooveLock from './GrooveLock.js';
import SectionHeadingEditor from './SectionHeadingEditor.js';
import { pageLayout, verticalLayout } from './gridLayout.js';
import { headingAt, type GridActions, type GridView, type PadRef } from './gridView.js';
import { useDrawnRows } from './useDrawnRows.js';
import { scrollPageTo, usePageFollow } from './usePageFollow.js';
import { barMeter, type LabelledPage } from '../state/bars.js';
import { NOTE_VALUES } from '../state/sequencerReducer.js';
import type { Track, SectionHeading, CellRef, NoteValueKey, VelMode } from '../state/sequencerReducer.js';
import type { Sticking } from '../state/typesSticking.js';

function mediaQuery(query: string, fallback: boolean) {
  const list = typeof window !== 'undefined' ? window.matchMedia(query) : null;
  const subscribe = (cb: () => void) => { list?.addEventListener('change', cb); return () => list?.removeEventListener('change', cb); };
  const matches = () => list?.matches ?? fallback;
  return () => useSyncExternalStore(subscribe, matches);
}
const useIsLg = mediaQuery('(min-width: 1024px)', false);
const useIsMd = mediaQuery('(min-width: 768px)', true);
const useIsTouch = mediaQuery('(pointer: coarse)', false);

/**
 * The width that Vertical gets in this window, without its border. A first drawing that waits for a measurement lays
 * out the whole app twice.
 */
function likelyWidth() {
  const margins = window.matchMedia?.('(min-width: 1024px)').matches ? 64 : window.matchMedia?.('(min-width: 768px)').matches ? 48 : 24;
  return innerWidth - margins - 2;
}

const BEAT_LABELS: Record<number, string[]> = {
  1: [''],
  2: ['', '&'],
  3: ['', '&', 'a'],
  4: ['', 'e', '&', 'a'],
  6: ['', 'ta', 'ta', '&', 'ta', 'ta'],
  8: ['', 'e', '&', 'a', 'e', '&', 'a', 'e'],
};

function buildDivisorLabels(stepsPerPage: number, stepsPerBeat: number): string[] {
  const labels: string[] = [];
  const subLabels = BEAT_LABELS[stepsPerBeat] ?? BEAT_LABELS[1]!;
  for (let i = 0; i < stepsPerPage; i++) {
    const beatNum = Math.floor(i / stepsPerBeat) + 1;
    const subIdx = i % stepsPerBeat;
    labels.push(subIdx === 0 ? String(beatNum) : (subLabels[subIdx] ?? ''));
  }
  return labels;
}

const SIZE_PX: Record<SizeKey, [number, number]> = {
  sm: [9, 11],
  md: [11, 13],
  lg: [13, 15],
};
/** Step-number font sizes on portrait mobile (< md) — DESIGN.md min 14px. */
const SIZE_PX_MOBILE: Record<SizeKey, number> = { sm: 14, md: 16, lg: 18 };

const COL_WIDTH = 'grid-names w-[84px] md:w-24 lg:w-[220px] shrink-0 transition-[width] duration-200 overflow-hidden';
/** `w-64` in SectionHeadingEditor. */
const EDITOR_WIDTH = 256;

interface EditingHeading {
  page: number;
  step: number;
  heading: SectionHeading | null;
  anchorRect: { left: number; bottom: number };
}

/** Handlers that always call the latest ones, so they can stay the same. */
function stable(latest: { current: GridActions }): GridActions {
  const call = <K extends keyof GridActions>(name: K) =>
    ((...args: unknown[]) => (latest.current[name] as (...args: unknown[]) => void)(...args)) as GridActions[K];
  return {
    selectBar: call('selectBar'), toggle: call('toggle'), setSticking: call('setSticking'), openSplit: call('openSplit'),
    togglePart: call('togglePart'), clearPart: call('clearPart'), selectStep: call('selectStep'), editHeading: call('editHeading'),
    dragHeading: call('dragHeading'), dragHeadingOver: call('dragHeadingOver'), dropHeading: call('dropHeading'),
    dragHeadingEnd: call('dragHeadingEnd'), toggleExpand: call('toggleExpand'), changeProp: call('changeProp'),
    changeVelMode: call('changeVelMode'), openSoundPicker: call('openSoundPicker'), dropFile: call('dropFile'),
    pickForDelete: call('pickForDelete'),
  };
}

interface GridProps {
  /** From `labelPages`. */
  pages: LabelledPage[];
  /** The selected page. */
  currentPageIndex: number;
  /** Shows the selected page alone, at the size it always had. */
  onePage?: boolean;
  /** The page that plays, or -1, and its step. */
  playPage: number;
  currentStep: number;
  isPlaying: boolean;
  /** The music moves on to other bars by itself. Editing then stops the page from following it. */
  chained: boolean;
  /** Scroll to this page's first bar, then call `onJumped`. */
  jumpTo?: number | null;
  onJumped?: () => void;
  stepsPerPage: number;
  noteValue: NoteValueKey;
  stepValue: NoteValueKey;
  beatsPerBar?: number;
  selectedStep: number | null;
  activeCell: CellRef | null;
  /** A handler that takes a page also selects it. */
  onSelectPage: (pageIndex: number) => void;
  onSelectStep?: (pageIndex: number, step: number | null) => void;
  onAddSectionHeading: (pageIndex: number, step: number, label: string) => void;
  onUpdateSectionHeading: (pageIndex: number, id: string, label: string) => void;
  onMoveSectionHeading: (pageIndex: number, id: string, step: number) => void;
  onRemoveSectionHeading: (pageIndex: number, id: string) => void;
  onToggleCell: (pageIndex: number, trackIndex: number, stepIndex: number, isRightClick?: boolean) => void;
  onSetSticking?: (pageIndex: number, trackIndex: number, stepIndex: number, sticking: Sticking) => void;
  onToggleSubStep: (pageIndex: number, trackIndex: number, stepIndex: number, subIndex: number) => void;
  onClearSubStep: (pageIndex: number, trackIndex: number, stepIndex: number, subIndex: number) => void;
  onChangeProp: (trackIndex: number, prop: keyof Track, value: unknown) => void;
  onChangeVelMode: (trackIndex: number, mode: VelMode) => void;
  onAddTrack?: () => void;
  onReorderTracks?: (fromIndex: number, toIndex: number) => void;
  onOpenSoundPicker: (trackIndex: number) => void;
  onDrop: (file: File, trackIndex: number) => void;
  deleteMode?: boolean;
  onToggleDeleteMode?: () => void;
  onPickTrackForDelete?: (trackIndex: number) => void;
  canCopy?: boolean;
  canPaste?: boolean;
  onCopyCell?: () => void;
  onCutCell?: () => void;
  onPasteCell?: () => void;
}

/** Every bar of the groove, down the page. */
function Grid(props: GridProps) {
  const {
    pages, currentPageIndex, onePage = false, playPage, currentStep, isPlaying, jumpTo = null, onJumped,
    stepsPerPage, noteValue, stepValue, beatsPerBar = 4, selectedStep, activeCell,
    onSelectStep, onSetSticking, onAddTrack, onReorderTracks,
    deleteMode = false, onToggleDeleteMode, canCopy = false, canPaste = false, onCopyCell, onCutCell, onPasteCell,
  } = props;
  const [countMode, setCountMode] = useState<CountMode>('step');
  const [countSize, setCountSize] = useState<SizeKey>('sm');
  const [expandedTracks, setExpandedTracks] = useState<ReadonlySet<number>>(new Set());
  const [openPad, setOpenPad] = useState<PadRef | null>(null);
  const [editingHeading, setEditingHeading] = useState<EditingHeading | null>(null);
  const [dragHeading, setDragHeading] = useState<{ page: number; heading: SectionHeading } | null>(null);
  const outerRef = useRef<HTMLDivElement | null>(null);
  /** Null until it's measured, when there's nothing to draw yet. */
  const [width, setWidth] = useState<number | null>(() => onePage ? null : likelyWidth());
  const lg = useIsLg();
  const md = useIsMd();
  const touch = useIsTouch();

  useLayoutEffect(() => {
    const element = outerRef.current;
    if (!element) return;
    // Vertical narrows its padding when that fits another bar, so it counts the padding itself.
    const measure = () => {
      if (!onePage) return setWidth(element.clientWidth);
      const { paddingLeft, paddingRight, width: box } = getComputedStyle(element);
      const edges = element.offsetWidth - element.clientWidth + (parseFloat(paddingLeft) || 0) + (parseFloat(paddingRight) || 0);
      setWidth(Math.max(0, parseFloat(box) - edges) || 0);
    };
    if (onePage) measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onePage]);

  const { stepsPerBeat, stepsPerBar, barsPerPage } = barMeter({ stepsPerPage, beatsPerBar, noteValue, stepValue });
  const beat = NOTE_VALUES.find(value => value.key === noteValue) ?? NOTE_VALUES[3];
  const gridBeat = Math.round(1 / beat.beatsPerStep) || 1;
  const named = !onePage && pages.length * barsPerPage > 1;
  const pageCount = pages.length;
  const layoutPage = onePage ? currentPageIndex : -1;
  const layout = useMemo(() => {
    const meter = { stepsPerPage, stepsPerBar, stepsPerBeat, gridBeat, md, lg };
    return layoutPage >= 0
      ? pageLayout({ ...meter, width: width ?? 0, page: layoutPage })
      : verticalLayout({ ...meter, width: width ?? 0, touch, pages: pageCount });
  }, [layoutPage, width, touch, pageCount, stepsPerPage, stepsPerBar, stepsPerBeat, gridBeat, md, lg]);

  const canSelectStep = !!onSelectStep;
  const canStick = !deleteMode && !!onSetSticking;
  const view = useMemo<GridView>(() => ({
    layout, md, stepsPerBar, stepsPerBeat, gridBeat, barsPerPage, named, canSelectStep, canStick,
    colWidth: COL_WIDTH,
    counts: countMode === 'step' ? Array.from({ length: stepsPerPage }, (_, step) => `${step + 1}`) : buildDivisorLabels(stepsPerPage, gridBeat),
    strongBeats: countMode === 'beat',
    fontSize: md ? SIZE_PX[countSize][lg ? 1 : 0] : SIZE_PX_MOBILE[countSize],
  }), [layout, md, lg, stepsPerBar, stepsPerBeat, gridBeat, barsPerPage, named, canSelectStep, canStick, countMode, countSize, stepsPerPage]);

  /** A groove from elsewhere can have a track that its first page lacks. */
  const tracks = useMemo(() => {
    const shown = layoutPage >= 0 ? pages.slice(layoutPage, layoutPage + 1) : pages;
    const longest = shown.reduce((most, page) => Math.max(most, page.tracks.length), 0);
    return Array.from({ length: longest }, (_, index) => shown.find(page => page.tracks[index])!.tracks[index]!);
  }, [layoutPage, pages]);

  const { drawnIn, rowRef } = useDrawnRows(layout, onePage);
  const rowOf = (page: number, step: number) => layout.rows.findIndex(row =>
    row.some(strip => strip.page === page && step >= strip.start && step < strip.start + strip.count));
  const playRow = isPlaying && playPage >= 0 ? rowOf(playPage, Math.max(0, currentStep)) : -1;
  /** A tab moves the page to its bar at once. The music gets there when it's due. */
  const [ahead, setAhead] = useState<{ row: number; from: number } | null>(null);
  if (ahead && (ahead.from !== playRow || !isPlaying)) setAhead(null);
  const followRow = ahead?.row ?? playRow;
  const findRow = useCallback(
    () => outerRef.current?.querySelector<HTMLElement>(`[data-row="${followRow}"]`) ?? null,
    // The rows move when they're laid out again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [followRow, layout],
  );
  const { resume, pause } = usePageFollow(isPlaying, named, findRow);

  const jumpRow = jumpTo === null || width === null || !named ? -1 : rowOf(jumpTo, 0);
  useLayoutEffect(() => {
    if (jumpTo === null || width === null) return;
    onJumped?.();
    const row = outerRef.current?.querySelector<HTMLElement>(`[data-row="${jumpRow}"]`);
    if (!row) return;
    if (!isPlaying) return scrollPageTo(row);
    setAhead({ row: jumpRow, from: playRow });
    resume();
  }, [jumpTo, jumpRow, width, isPlaying, playRow, onJumped, resume]);

  /** Editing a bar holds the page where it is while the music moves on, unless the pad is the one that plays. */
  const hold = ({ page, step }: PadRef) => {
    if (!isPlaying || !props.chained) return;
    if (page === playPage && step === currentStep) resume();
    else pause();
  };
  const handlers: GridActions = {
    selectBar: props.onSelectPage,
    toggle: (pad, clear) => { hold(pad); props.onToggleCell(pad.page, pad.trackIndex, pad.step, clear); },
    setSticking: (pad, sticking) => { hold(pad); onSetSticking?.(pad.page, pad.trackIndex, pad.step, sticking); },
    openSplit: pad => {
      const closes = openPad?.page === pad.page && openPad.trackIndex === pad.trackIndex && openPad.step === pad.step;
      setOpenPad(closes ? null : pad);
      // The touch that opens a split has been through `toggle`. The one that closes it does nothing else.
      if (!closes) return;
      hold(pad);
      props.onSelectPage(pad.page);
    },
    togglePart: (pad, part) => { hold(pad); props.onToggleSubStep(pad.page, pad.trackIndex, pad.step, part); },
    clearPart: (pad, part) => { hold(pad); props.onClearSubStep(pad.page, pad.trackIndex, pad.step, part); },
    selectStep: (page, step) => {
      if (isPlaying && props.chained) pause();
      onSelectStep?.(page, page === currentPageIndex && step === selectedStep ? null : step);
    },
    editHeading: (page, step, slot) => {
      if (isPlaying && props.chained) pause();
      props.onSelectPage(page);
      const grid = outerRef.current!.getBoundingClientRect();
      const { left, bottom } = slot.getBoundingClientRect();
      const rightmost = named ? Math.max(0, grid.width - EDITOR_WIDTH - 8) : Infinity;
      setEditingHeading({
        page, step, heading: headingAt(pages[page]?.sectionHeadings, step) ?? null,
        anchorRect: { left: Math.min(left - grid.left, rightmost), bottom: bottom - grid.top },
      });
    },
    dragHeading: (page, heading, event: DragEvent) => {
      setDragHeading({ page, heading });
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', heading.id);
    },
    dragHeadingOver: (page, event) => {
      if (dragHeading?.page !== page) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    },
    dropHeading: (page, step) => {
      if (dragHeading?.page !== page) return;
      props.onMoveSectionHeading(page, dragHeading.heading.id, step);
      setDragHeading(null);
    },
    dragHeadingEnd: () => setDragHeading(null),
    toggleExpand: trackIndex => setExpandedTracks(previous => {
      const next = new Set(previous);
      if (!next.delete(trackIndex)) next.add(trackIndex);
      return next;
    }),
    changeProp: props.onChangeProp,
    changeVelMode: props.onChangeVelMode,
    openSoundPicker: props.onOpenSoundPicker,
    dropFile: props.onDrop,
    pickForDelete: trackIndex => props.onPickTrackForDelete?.(trackIndex),
  };
  const latest = useRef(handlers);
  useLayoutEffect(() => { latest.current = handlers; });
  const [actions] = useState(() => stable(latest));

  const handleHeadingSave = (label: string) => {
    if (!editingHeading) return;
    const { page, step, heading } = editingHeading;
    if (heading) props.onUpdateSectionHeading(page, heading.id, label);
    else props.onAddSectionHeading(page, step, label);
    setEditingHeading(null);
  };
  const handleHeadingDelete = () => {
    if (editingHeading?.heading) props.onRemoveSectionHeading(editingHeading.page, editingHeading.heading.id);
    setEditingHeading(null);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const trackIds = useMemo(() => tracks.map((t) => t.id), [tracks]);
  const handleTrackDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !onReorderTracks) return;
    const fromIndex = trackIds.indexOf(active.id as string);
    const toIndex = trackIds.indexOf(over.id as string);
    if (fromIndex < 0 || toIndex < 0) return;
    onReorderTracks(fromIndex, toIndex);
  }, [trackIds, onReorderTracks]);

  const tools = useMemo(() => (
    <GridTools
      countMode={countMode} countSize={countSize} onSetCountMode={setCountMode} onSetCountSize={setCountSize}
      deleteMode={deleteMode} onToggleDeleteMode={onToggleDeleteMode} canCopy={canCopy} canPaste={canPaste}
      onCopyCell={onCopyCell} onCutCell={onCutCell} onPasteCell={onPasteCell}
    />
  ), [countMode, countSize, deleteMode, onToggleDeleteMode, canCopy, canPaste, onCopyCell, onCutCell, onPasteCell]);
  const activePad = useMemo(() => activeCell && { page: currentPageIndex, trackIndex: activeCell.trackIndex, step: activeCell.stepIndex }, [activeCell, currentPageIndex]);

  return (
    <div
      ref={outerRef}
      className={`sequencer-grid bg-card rounded-2xl shadow-sm border border-border p-2 md:p-4 relative
        ${onePage ? 'overflow-x-auto grid-scroll' : 'vertical-grid'} ${named ? 'vertical-grid-bars' : ''} ${named && isPlaying ? 'vertical-grid-playing' : ''} ${layout.labelWidth === null ? '' : 'vertical-grid-tight'}`}
      style={{
        '--cell-w': layout.pad === null ? undefined : `${layout.pad}px`,
        '--names-w': layout.labelWidth === null ? undefined : `${layout.labelWidth}px`,
      } as CSSProperties}
    >
      <div className="grid-toolbar-mobile md:hidden flex items-center justify-end gap-1.5 mb-1.5">
        {tools}
      </div>
      <GrooveLock>
        {deleteMode && (
          <div className="track-delete-banner mb-2 px-3 py-2 rounded-lg bg-coral/10 border border-coral/30 text-xs lg:text-sm text-coral flex items-center justify-between gap-2">
            <span className="track-delete-banner-text">Pick a track to delete — it will be removed from all bars.</span>
            {onToggleDeleteMode && (
              <button
                className="track-delete-banner-cancel px-2 py-0.5 rounded text-[10px] lg:text-xs font-medium bg-white/40 hover:bg-white/60 cursor-pointer"
                onClick={onToggleDeleteMode}
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </GrooveLock>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleTrackDragEnd}>
        <SortableContext items={trackIds} strategy={verticalListSortingStrategy}>
          {width !== null && layout.rows.map((strips, index) => {
            const has = (page: number | undefined) => page !== undefined && strips.some(strip => strip.page === page);
            const selected = has(currentPageIndex);
            return (
              <GridRow
                key={index}
                index={index}
                strips={strips}
                pages={pages}
                tracks={tracks}
                view={view}
                drawn={drawnIn(index)}
                rowRef={rowRef}
                playPage={index === playRow ? playPage : -1}
                playStep={index === playRow ? currentStep : -1}
                selectedPage={selected && (onePage || pages.length > 1) ? currentPageIndex : -1}
                selectedStep={selected ? selectedStep ?? -1 : -1}
                activePad={selected ? activePad : null}
                openPad={has(openPad?.page) ? openPad : null}
                dragPage={dragHeading && has(dragHeading.page) ? dragHeading.page : -1}
                expandedTracks={index === 0 ? expandedTracks : null}
                sortable={index === 0 && !!onReorderTracks && !deleteMode}
                deleteMode={deleteMode}
                tools={index === 0 ? tools : null}
                hint={index > 0 || !canSelectStep ? null : selectedStep === null ? 'shown' : named ? 'held' : null}
                actions={actions}
              />
            );
          })}
        </SortableContext>
      </DndContext>

      <GrooveLock>
        {onAddTrack && (
          <div className="add-track mt-1.5 md:mt-2">
            <button
              className="add-track-btn w-full md:w-24 lg:w-[220px] h-10 md:h-auto px-4 py-1.5 rounded-lg bg-gray-50 text-muted text-sm hover:bg-gray-100 hover:text-text transition-colors cursor-pointer border border-dashed border-border"
              onClick={onAddTrack}
            >
              + Add Track
            </button>
          </div>
        )}
      </GrooveLock>

      <GrooveLock>
        {editingHeading && (
          <SectionHeadingEditor
            heading={editingHeading.heading}
            anchorRect={editingHeading.anchorRect}
            onSave={handleHeadingSave}
            onDelete={handleHeadingDelete}
            onClose={() => setEditingHeading(null)}
          />
        )}
      </GrooveLock>
    </div>
  );
}

export default memo(Grid);
