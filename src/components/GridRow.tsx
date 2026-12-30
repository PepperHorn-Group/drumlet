import { memo, type CSSProperties, type ReactNode } from 'react';
import TrackRow from './TrackRow.js';
import GrooveLock from './GrooveLock.js';
import { stripWidth, type Strip } from './gridLayout.js';
import { headingAt, type GridActions, type GridView, type PadRef } from './gridView.js';
import type { LabelledPage } from '../state/bars.js';
import type { SectionHeading, Track } from '../state/sequencerReducer.js';

const BAR_LINE_STYLE: CSSProperties = {
  borderLeftWidth: 2,
  borderLeftStyle: 'dashed',
  borderLeftColor: 'color-mix(in srgb, var(--color-sky) 30%, transparent)',
};

interface StripProps {
  strip: Strip;
  view: GridView;
  actions: GridActions;
}

const steps = ({ start, count }: Strip) => Array.from({ length: count }, (_, index) => start + index);
const isBarStart = (step: number, { start }: Strip, { stepsPerBar }: GridView) => step > start && step % stepsPerBar === 0;
/** The margins of the pads below. See `Cell`. */
const gap = (step: number, { start }: Strip, { layout }: GridView) =>
  step > start && step % layout.gapEvery === 0 ? 'ml-1 md:ml-1.5' : 'ml-0.5';

const HeadingStrip = memo(function HeadingStrip({ strip, view, headings, dragging, actions }: StripProps & {
  headings: SectionHeading[] | undefined;
  /** A heading from this page is being dragged. */
  dragging: boolean;
}) {
  return (
    <div className="section-headings-cells flex items-center">
      {steps(strip).map(step => {
        const heading = headingAt(headings, step);
        const next = steps(strip).find(later => later > step && headingAt(headings, later)) ?? strip.start + strip.count;
        return (
          <div
            key={step}
            className={`section-heading-slot w-[var(--cell-w,2.25rem)] h-6 md:w-10 md:h-6 lg:w-11 lg:h-6 flex items-center justify-start
              border border-transparent rounded-md cursor-pointer select-none
              ${gap(step, strip, view)}
              ${heading ? '' : 'hover:bg-sky/5'}
              ${dragging && !heading ? 'hover:bg-sky/10' : ''}
            `}
            style={isBarStart(step, strip, view) ? BAR_LINE_STYLE : undefined}
            onClick={event => actions.editHeading(strip.page, step, event.currentTarget)}
            onDragOver={event => actions.dragHeadingOver(strip.page, event)}
            onDrop={() => actions.dropHeading(strip.page, step)}
          >
            {heading ? (
              <span
                className="section-heading-label text-sm md:text-[10px] lg:text-xs font-display font-semibold text-sky truncate leading-tight px-0.5 cursor-grab active:cursor-grabbing"
                draggable
                onDragStart={event => actions.dragHeading(strip.page, heading, event)}
                onDragEnd={actions.dragHeadingEnd}
                style={{ '--heading-room': `${stripWidth(next - step, view.layout, view.md) ?? 0}px` } as CSSProperties}
                title={`${heading.label} (drag to move, click to edit)`}
              >
                {heading.label}
              </span>
            ) : (
              <span className="section-heading-placeholder text-[10px] text-transparent hover:text-muted/30 transition-colors">+</span>
            )}
          </div>
        );
      })}
    </div>
  );
});

const NumberStrip = memo(function NumberStrip({ strip, view, playStep, selectedStep, actions }: StripProps & {
  playStep: number;
  selectedStep: number;
}) {
  const { counts, strongBeats, fontSize, canSelectStep, gridBeat } = view;
  return (
    <div className="step-numbers-cells flex items-center">
      {steps(strip).map(step => {
        const isSelected = step === selectedStep;
        return (
          <div
            key={step}
            className={`step-number w-[var(--cell-w,2.25rem)] h-7 md:w-10 md:h-10 lg:w-11 lg:h-11 flex items-center justify-center
              rounded-md border font-mono select-none transition-colors
              ${canSelectStep ? 'cursor-pointer' : ''}
              ${gap(step, strip, view)}
              ${isSelected
                ? 'bg-sky/15 border-sky text-sky font-bold'
                : `border-transparent hover:bg-sky/5 ${playStep === step ? 'text-sky font-bold' : ''} ${strongBeats && step % gridBeat === 0 ? 'font-semibold text-text' : 'text-muted'}`
              }
            `}
            style={{ fontSize, ...(isBarStart(step, strip, view) ? BAR_LINE_STYLE : {}) }}
            onClick={canSelectStep ? () => actions.selectStep(strip.page, step) : undefined}
            title={canSelectStep ? `Step ${step + 1} — click to ${isSelected ? 'deselect' : 'select for section heading'}` : undefined}
          >
            {counts[step]}
          </div>
        );
      })}
    </div>
  );
});

const MarkerStrip = memo(function MarkerStrip({ strip, view, playBeat }: Omit<StripProps, 'actions'> & { playBeat: number }) {
  return (
    <div className="beat-markers-cells flex items-center">
      {steps(strip).map(step => (
        <div
          key={step}
          className={`beat-marker w-[var(--cell-w,2.25rem)] md:w-10 lg:w-11 h-0.5 rounded-full border border-transparent ${gap(step, strip, view)}`}
          style={{
            backgroundColor: Math.floor(step / view.gridBeat) === playBeat ? 'var(--color-sky)' : 'var(--color-border)',
            ...(isBarStart(step, strip, view) ? BAR_LINE_STYLE : {}),
          }}
        />
      ))}
    </div>
  );
});

/** The height of a row's tracks and the lines above them, up to its names. It holds the row's place while it's empty. */
function rowHeight({ layout, md }: GridView, tracks: number, headings: boolean) {
  const pad = layout.pad ?? 0;
  return md ? 26 + 32 + 10 + tracks * (pad + 6) : (headings ? 26 : 0) + 30 + 6 + tracks * (pad + 4);
}

interface GridRowProps {
  index: number;
  strips: Strip[];
  /** From `labelPages`. */
  pages: LabelledPage[];
  tracks: Track[];
  view: GridView;
  /** How many of the strips to draw. */
  drawn: number;
  rowRef: (element: HTMLElement | null) => (() => void) | undefined;
  /** These are -1 or null when they're in another row. */
  playPage: number;
  playStep: number;
  selectedPage: number;
  selectedStep: number;
  activePad: PadRef | null;
  openPad: PadRef | null;
  dragPage: number;
  expandedTracks: ReadonlySet<number> | null;
  sortable: boolean;
  deleteMode: boolean;
  /** Only the first row has these. */
  tools: ReactNode;
  hint: 'shown' | 'held' | null;
  actions: GridActions;
}

/** Up to four bars side by side: their names, headings, step numbers and tracks. */
function GridRow({
  index, strips, pages, tracks, view, drawn, rowRef, playPage, playStep, selectedPage, selectedStep, activePad, openPad,
  dragPage, expandedTracks, sortable, deleteMode, tools, hint, actions,
}: GridRowProps) {
  const { layout, md, stepsPerBar, barsPerPage, named, colWidth, gridBeat } = view;
  const shown = strips.slice(0, drawn);
  const hasHeadings = strips.some(({ page, start, count }) =>
    pages[page]?.sectionHeadings?.some(({ step }) => step >= start && step < start + count));
  const width = (strip: Strip) => stripWidth(strip.count, layout, md);
  const starts = strips.some(({ start }) => start % stepsPerBar === 0);
  const playStepIn = ({ page, start, count }: Strip) => page === playPage && playStep >= start && playStep < start + count ? playStep : -1;

  return (
    <div
      ref={rowRef}
      data-row={index}
      className={`grid-system ${named ? 'relative isolate' : ''} ${shown.length ? 'grid-system-drawn' : ''} ${index > 0 ? `mt-2 pt-2 ${named ? 'md:mt-3 md:pt-3' : 'md:mt-4 md:pt-4'} border-t border-dashed border-border/60` : ''}`}
    >
      {named && selectedPage >= 0 && (
        <div className="bar-backdrops grid-line pointer-events-none absolute inset-0 -z-10 flex gap-x-1.5 md:gap-3" aria-hidden="true">
          <div className={`bar-backdrops-spacer ${colWidth}`} />
          <div className="bar-backdrops-bars grid-bars-line flex">
            {strips.map(strip => (
              <div
                key={`${strip.page}-${strip.start}`}
                className={`bar-backdrop ${strip.page === selectedPage ? 'bar-backdrop-selected' : ''}`}
                style={{ width: width(strip) }}
              />
            ))}
          </div>
        </div>
      )}
      {named && starts && (
        <div className="bar-labels grid-line flex items-center gap-x-1.5 md:gap-3 h-5 mb-0.5">
          <div className={`bar-labels-spacer ${colWidth}`} />
          <GrooveLock dim={false}>
            <div className="bar-labels-bars grid-bars-line flex">
              {strips.map(strip => {
                const page = pages[strip.page]!;
                const bar = `Bar ${strip.page * barsPerPage + strip.start / stepsPerBar + 1}`;
                const name = strip.start === 0 && !page.unnamed ? page.name : bar;
                const selected = strip.page === selectedPage;
                return (
                  <button
                    key={`${strip.page}-${strip.start}`}
                    type="button"
                    className={`bar-label flex h-5 min-w-0 cursor-pointer items-center gap-1.5 px-1 font-display text-sm font-semibold ${selected ? 'bar-label-selected text-text' : ''}`}
                    style={{ width: width(strip) }}
                    // The tabs do the same for the keyboard.
                    tabIndex={-1}
                    data-page={strip.page}
                    aria-current={selected || undefined}
                    title={name === bar ? undefined : bar}
                    onClick={() => actions.selectBar(strip.page)}
                  >
                    {selected && <span className="bar-label-led hw-led hw-led-on text-sky" aria-hidden="true" />}
                    <span className="bar-label-text truncate">{name}</span>
                  </button>
                );
              })}
            </div>
          </GrooveLock>
        </div>
      )}

      {!shown.length ? (
        <div className="grid-system-empty" style={{ height: rowHeight(view, tracks.length, hasHeadings) }} />
      ) : (
        <>
          <div className={`section-headings grid-line items-center gap-x-1.5 md:gap-3 mb-0.5 ${hasHeadings ? 'flex' : 'hidden md:flex'}`}>
            <div className={`section-headings-spacer ${colWidth}`} />
            <GrooveLock dim={false}>
              <div className="section-headings-bars grid-bars-line flex h-6 items-center">
                {shown.map(strip => (
                  <HeadingStrip
                    key={`${strip.page}-${strip.start}`}
                    strip={strip}
                    view={view}
                    headings={pages[strip.page]?.sectionHeadings}
                    dragging={dragPage === strip.page}
                    actions={actions}
                  />
                ))}
              </div>
            </GrooveLock>
          </div>

          <GrooveLock>
            {hint && (
              <div className={`step-numbers-hint hidden md:flex items-center gap-5 mb-0.5 ${hint === 'held' ? 'invisible' : ''}`}>
                <div className={`step-numbers-hint-spacer ${colWidth}`} />
                <div className="step-numbers-hint-text text-[10px] lg:text-xs text-muted/70 italic">
                  click a count to add a Section title
                </div>
              </div>
            )}
          </GrooveLock>

          <div className="step-numbers grid-line flex items-center gap-x-1.5 md:gap-3 mb-0.5 md:mb-1">
            <div className={`grid-count-toggle ${colWidth} hidden md:flex justify-end gap-1`}>{tools}</div>
            <div className={`grid-count-toggle-spacer md:hidden ${colWidth}`} />
            <GrooveLock dim={false}>
              <div className="step-numbers-bars grid-bars-line flex items-center">
                {shown.map(strip => (
                  <NumberStrip
                    key={`${strip.page}-${strip.start}`}
                    strip={strip}
                    view={view}
                    playStep={playStepIn(strip)}
                    selectedStep={strip.page === selectedPage ? selectedStep : -1}
                    actions={actions}
                  />
                ))}
              </div>
            </GrooveLock>
          </div>

          <div className="beat-markers grid-line flex items-center gap-x-1.5 md:gap-3 mb-1 md:mb-2">
            <div className={`beat-markers-spacer ${colWidth}`} />
            <div className="beat-markers-bars grid-bars-line flex items-center">
              {shown.map(strip => (
                <MarkerStrip
                  key={`${strip.page}-${strip.start}`}
                  strip={strip}
                  view={view}
                  playBeat={strip.page === playPage && playStep >= 0 ? Math.floor(playStep / gridBeat) : -1}
                />
              ))}
            </div>
          </div>

          {tracks.map((track, trackIndex) => (
            <TrackRow
              key={track.id}
              track={track}
              trackIndex={trackIndex}
              pages={pages}
              strips={strips}
              drawn={drawn}
              view={view}
              playPage={playPage}
              playStep={playStep}
              activePad={activePad}
              openPad={openPad}
              controls={index === 0}
              expanded={!!expandedTracks?.has(trackIndex)}
              sortable={sortable}
              deleteMode={deleteMode}
              actions={actions}
            />
          ))}
        </>
      )}
    </div>
  );
}

export default memo(GridRow);
