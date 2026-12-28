// SPDX-License-Identifier: MIT

/** Marks closer together than this, in px, are hard to tell apart. */
const MIN_PITCH = 12;
const MAX_PITCH = 32;
/** The extra space before a page, as a share of the pitch. */
const PAGE_GAP = 0.6;

export interface BarMark {
  /** The first bar, counted from 0. */
  bar: number;
  bars: number;
  /** Where the mark's space starts, in px from the first mark. */
  x: number;
}

export interface BarMarkLayout {
  marks: BarMark[];
  pitch: number;
  width: number;
}

/** Up to `size` bars each. A mark holds part of one page or several whole pages. */
function groupBars(pageCount: number, barsPerPage: number, size: number) {
  const perMark = size < barsPerPage ? size : Math.floor(size / barsPerPage) * barsPerPage;
  const run = Math.max(perMark, barsPerPage);
  const total = pageCount * barsPerPage;
  const groups: { bar: number; bars: number; gap: boolean }[] = [];
  for (let start = 0; start < total; start += run) {
    for (let bar = start; bar < Math.min(start + run, total); bar += perMark) {
      groups.push({ bar, bars: Math.min(perMark, start + run - bar, total - bar), gap: perMark < run && bar === start && bar > 0 });
    }
  }
  return groups;
}

export function layoutBarMarks(pageCount: number, barsPerPage: number, available: number): BarMarkLayout {
  for (let size = 1; ; size *= 2) {
    const groups = groupBars(pageCount, barsPerPage, size);
    const units = groups.length + groups.filter(group => group.gap).length * PAGE_GAP;
    if (available / units < MIN_PITCH && groups.length > 1) continue;
    const pitch = Math.min(MAX_PITCH, available / units);
    let x = 0;
    const marks = groups.map(({ bar, bars, gap }) => {
      if (gap) x += pitch * PAGE_GAP;
      const mark = { bar, bars, x };
      x += pitch;
      return mark;
    });
    return { marks, pitch, width: x };
  }
}

/** The mark at `x`, and the bar there with its fraction. Between pages it is the end of the mark before. */
export function barAt({ marks, pitch }: BarMarkLayout, x: number) {
  const index = Math.max(0, marks.filter(mark => mark.x <= x).length - 1);
  const mark = marks[index]!;
  return { index, bar: mark.bar + Math.max(0, Math.min(1, (x - mark.x) / pitch)) * mark.bars };
}

/** How much of a stretch of the strip is in view, 0 to 1. One wider than the view counts as 1 when it fills it. */
export function shareInView(from: number, to: number, viewFrom: number, viewTo: number) {
  const seen = Math.min(to, viewTo) - Math.max(from, viewFrom);
  const share = seen / Math.min(to - from, viewTo - viewFrom);
  return share > 0.05 ? Math.min(1, Math.round(share * 50) / 50) : 0;
}
