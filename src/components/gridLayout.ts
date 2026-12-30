/** Steps of one page that sit together on a row: a bar, or part of one that wraps. */
export interface Strip {
  page: number;
  start: number;
  count: number;
}

export interface GridLayout {
  rows: Strip[][];
  /** Pad size in px, or null to leave it to the stylesheet. */
  pad: number | null;
  /** A wider gap comes before every step that this divides. */
  gapEvery: number;
  /** Width of the names, when they give way to the pads. */
  labelWidth: number | null;
  /** Changes when the same bars land on different rows. */
  shape: string;
}

interface Meter {
  stepsPerPage: number;
  stepsPerBar: number;
  /** Steps in a beat. */
  stepsPerBeat: number;
  /** Where the grid of a single bar puts its gaps. In a quarter-note meter, before every step. */
  gridBeat: number;
}

interface Screen {
  /** The Tailwind breakpoints. */
  md: boolean;
  lg: boolean;
}

/** The smallest comfortable pads. A phone's pads always go by touch. */
const MOUSE_PAD = 28;
export const TOUCH_PAD = 30;
const PHONE_MAX_PAD = 48;
export const BAR_GAP = 12;
const PHONE_NAMES = 84 + 6 + 2;
/** Names, padding and the gap between them, as the classes in `Grid` set them, and the least they can shrink to. */
const chrome = ({ md, lg }: Screen) => !md
  ? { names: 84, rest: 16 + 6 + 2 }
  : { names: lg ? 220 : 96, rest: 32 + 12 };
const TIGHT = { names: 176, rest: 16 + 8 };

const maxPad = ({ md, lg }: Screen) => lg ? 44 : md ? 40 : PHONE_MAX_PAD;

/** The margins in `Cell`: 2 px before a step, and 6 px before a beat (4 px on a phone). */
function stripGaps(steps: number, every: number, md: boolean) {
  return steps * 2 + Math.floor((steps - 1) / every) * (md ? 4 : 2);
}

export function stripWidth(steps: number, { pad, gapEvery }: GridLayout, md: boolean) {
  return pad === null ? undefined : steps * pad + stripGaps(steps, gapEvery, md);
}

/** How many steps of a long bar go on a line: whole beats, as even as they can be. */
function wrapSteps(steps: number, beat: number, padFor: (steps: number) => number, floor: number) {
  const fits = (count: number) => padFor(count) >= floor;
  const lines = Array.from({ length: Math.max(1, Math.ceil(steps / beat)) }, (_, index) => Math.min(steps, (index + 1) * beat)).reverse();
  // Prefer a length that splits the bar evenly (16 → 8 + 8, not 6 + 6 + 4), so lines match musically.
  const longest = lines.find(count => steps % count === 0 && fits(count)) ?? lines.find(fits) ?? beat;
  // Balance the lines, so that the last one isn't a stub (12 + 4).
  const balanced = Math.ceil(Math.ceil(steps / Math.ceil(steps / longest)) / beat) * beat;
  return Math.min(longest, Math.max(beat, balanced));
}

function cut(page: number, from: number, to: number, size: number): Strip[] {
  const strips: Strip[] = [];
  for (let start = from; start < to; start += size) strips.push({ page, start, count: Math.min(size, to - start) });
  return strips;
}

/** One page on its own, with pads of a fixed size on a wide screen. For the embed route, whose hosts fix its height. */
export function pageLayout({ width, page, md, lg, ...meter }: Meter & Screen & {
  /** Inside the padding. */
  width: number;
  page: number;
}): GridLayout {
  const { stepsPerPage, stepsPerBar, stepsPerBeat, gridBeat } = meter;
  let size = stepsPerPage;
  let pad: number | null = null;
  if (width > 0 && !md) {
    const padFor = (steps: number) => Math.floor((width - PHONE_NAMES - stripGaps(steps, gridBeat, false)) / steps);
    size = wrapSteps(stepsPerPage, gridBeat, padFor, TOUCH_PAD);
    pad = Math.max(24, Math.min(PHONE_MAX_PAD, padFor(size)));
  } else if (width > 0) {
    const bar = stepsPerBar * (maxPad({ md, lg }) + 2) + (stepsPerBar / stepsPerBeat - 1) * 4;
    const { names, rest } = chrome({ md, lg });
    size = Math.max(1, Math.floor((width - names - rest) / bar)) * stepsPerBar;
  }
  return { rows: cut(page, 0, stepsPerPage, size).map(strip => [strip]), pad, gapEvery: gridBeat, labelWidth: null, shape: '' };
}

/**
 * Every bar of the groove, as many to a row as fit with comfortable pads, up to four. A bar that doesn't fit wraps by
 * beats.
 */
export function verticalLayout({ width, touch, pages, md, lg, ...meter }: Meter & Screen & {
  /** With the padding. 0 when it isn't known. */
  width: number;
  touch: boolean;
  pages: number;
}): GridLayout {
  const { stepsPerPage, stepsPerBar, stepsPerBeat, gridBeat } = meter;
  const barsPerPage = Math.ceil(stepsPerPage / stepsPerBar);
  const bars = Array.from({ length: pages }, (_, page) => cut(page, 0, stepsPerPage, stepsPerBar)).flat();
  // A phone, or a single bar, looks as it did when each page had the screen to itself.
  const gapEvery = !md || bars.length === 1 ? gridBeat : stepsPerBeat;
  if (width <= 0) return { rows: bars.map(bar => [bar]), pad: null, gapEvery, labelWidth: null, shape: '' };

  const floor = touch || !md ? TOUCH_PAD : MOUSE_PAD;
  const barSteps = Math.min(stepsPerBar, stepsPerPage);
  const usual = chrome({ md, lg });
  const padFor = (count: number, steps: number, { names, rest } = usual) => Math.min(maxPad({ md, lg }), Math.floor(
    (width - names - rest - (count - 1) * BAR_GAP - count * stripGaps(steps, gapEvery, md)) / (count * steps),
  ));
  const most = (space = usual) => {
    let count = Math.min(4, bars.length);
    while (count > 1 && padFor(count, barSteps, space) < floor) count--;
    return count;
  };

  // Next to a mouse the names can give up some room, when that fits another bar.
  let space = usual;
  let count = most();
  if (lg && most(TIGHT) > count) {
    space = TIGHT;
    count = most(TIGHT);
  }
  // Three read less well than two or four. They only fit alone when their pads are below full size, so they stay unless
  // one bar would be left over, or a page of two bars would be cut.
  if (count === 3 && bars.length > 3 && (bars.length % 3 === 1 || barsPerPage === 2)) {
    space = usual;
    count = 2;
  }

  let pad = padFor(count, barSteps, space);
  let lineSteps = barSteps;
  if (count === 1 && pad < floor) {
    lineSteps = wrapSteps(barSteps, gapEvery, steps => padFor(1, steps), floor);
    pad = Math.max(24, padFor(1, lineSteps));
  }
  const labelWidth = space === usual ? null : Math.min(
    usual.names, width - TIGHT.rest - (count - 1) * BAR_GAP - count * (barSteps * pad + stripGaps(barSteps, gapEvery, md)),
  );
  const rows: Strip[][] = [];
  if (lineSteps < barSteps) {
    for (const { page, start, count: steps } of bars) for (const line of cut(page, start, start + steps, lineSteps)) rows.push([line]);
  } else {
    for (let index = 0; index < bars.length; index += count) rows.push(bars.slice(index, index + count));
  }
  return { rows, pad, gapEvery, labelWidth, shape: `${count}/${lineSteps}` };
}
