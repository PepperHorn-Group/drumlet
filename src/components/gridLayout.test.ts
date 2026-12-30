import { describe, expect, it } from 'vitest';
import { pageLayout, stripWidth, verticalLayout, BAR_GAP, type GridLayout } from './gridLayout.js';

const FOUR_FOUR = { stepsPerPage: 16, stepsPerBar: 16, stepsPerBeat: 4, gridBeat: 1 };
const DESK = { md: true, lg: true, touch: false };
const PHONE = { md: false, lg: false, touch: true };
const desk = (width: number, pages: number, meter = {}) => verticalLayout({ ...FOUR_FOUR, ...DESK, ...meter, width, pages });
/** Bars on each row. */
const bars = ({ rows }: GridLayout) => rows.map(row => row.length);

describe('verticalLayout', () => {
  it('fits as many whole bars as it can, with pads from 28 px to 44 px', () => {
    for (let width = 1000; width < 3000; width += 7) {
      const layout = desk(width, 8);
      const [first] = layout.rows;
      expect(layout.pad).toBeGreaterThanOrEqual(28);
      expect(layout.pad).toBeLessThanOrEqual(44);
      const row = first!.reduce((sum, { count }) => sum + stripWidth(count, layout, true)!, (first!.length - 1) * BAR_GAP);
      const names = layout.labelWidth ?? 220;
      expect(names).toBeGreaterThanOrEqual(176);
      expect(names + row + (layout.labelWidth === null ? 44 : 24)).toBeLessThanOrEqual(width);
      expect(layout.rows.flat()).toHaveLength(8);
    }
    expect(bars(desk(1214, 6))).toEqual([2, 2, 2]);
    expect(bars(desk(2494, 6))).toEqual([4, 2]);
  });

  it('takes three only when that leaves no stub and the pads gain by it', () => {
    // Three would leave one bar over.
    expect(bars(desk(1854, 7))).toEqual([2, 2, 2, 1]);
    expect(bars(desk(1854, 6))).toEqual([3, 3]);
    expect(bars(desk(1854, 3))).toEqual([3]);
    // Four fit before three reach full size, so three never win with pads that two could have.
    const eighths = { stepsPerPage: 8, stepsPerBar: 8, stepsPerBeat: 2 };
    for (let width = 1000; width < 2000; width += 3) {
      const layout = desk(width, 6, eighths);
      if (layout.rows[0]!.length === 3) expect(layout.pad).toBeLessThan(44);
    }
    // Pages of two bars stay whole.
    expect(bars(desk(1854, 3, { stepsPerPage: 32 }))).toEqual([2, 2, 2]);
  });

  it('counts part of a bar as one, and starts each page on a new bar', () => {
    const { rows } = desk(2494, 2, { stepsPerPage: 24 });
    expect(rows).toEqual([[
      { page: 0, start: 0, count: 16 }, { page: 0, start: 16, count: 8 }, { page: 1, start: 0, count: 16 }, { page: 1, start: 16, count: 8 },
    ]]);
  });

  it('keeps larger pads under a finger', () => {
    const width = 1230;
    expect(bars(desk(width, 4))).toEqual([2, 2]);
    expect(bars(verticalLayout({ ...FOUR_FOUR, ...DESK, touch: true, width, pages: 4 }))).toEqual([1, 1, 1, 1]);
  });

  it('wraps a long bar by beats, as a phone does today', () => {
    const phone = verticalLayout({ ...FOUR_FOUR, ...PHONE, width: 364, pages: 2 });
    const today = pageLayout({ ...FOUR_FOUR, md: false, lg: false, width: 348, page: 0 });
    expect(phone.rows.slice(0, 4)).toEqual(today.rows);
    expect(phone.rows).toHaveLength(8);
    expect([phone.pad, phone.gapEvery]).toEqual([today.pad, today.gapEvery]);
    // Even lines, never a stub.
    const triplets = verticalLayout({ stepsPerPage: 24, stepsPerBar: 24, stepsPerBeat: 2, gridBeat: 2, md: true, lg: false, touch: false, width: 718, pages: 1 });
    expect(triplets.rows.map(([strip]) => strip!.count)).toEqual([12, 12]);
  });

  it('looks as it did before with one bar', () => {
    const one = desk(1214, 1);
    expect(one).toMatchObject({ pad: 44, gapEvery: 1, labelWidth: null });
  });

  it('gives each bar a row before the width is known', () => {
    expect(desk(0, 3)).toMatchObject({ pad: null, rows: [[{ page: 0 }], [{ page: 1 }], [{ page: 2 }]] });
  });
});

describe('pageLayout', () => {
  it('keeps the embed route at full size, on one page', () => {
    const at = (width: number, stepsPerPage = 32) => pageLayout({ ...FOUR_FOUR, stepsPerPage, md: true, lg: true, width, page: 2 });
    expect(at(1180).rows).toEqual([[{ page: 2, start: 0, count: 16 }], [{ page: 2, start: 16, count: 16 }]]);
    expect(at(1880).rows).toEqual([[{ page: 2, start: 0, count: 32 }]]);
    expect(at(500, 16)).toMatchObject({ rows: [[{ count: 16 }]], pad: null });
  });
});
