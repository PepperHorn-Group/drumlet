import { describe, expect, it } from 'vitest';
import { barAt, layoutBarMarks, shareInView } from './barMarkLayout.js';

const bars = (pageCount: number, barsPerPage: number, width: number) =>
  layoutBarMarks(pageCount, barsPerPage, width).marks.map(mark => mark.bars);

describe('layoutBarMarks', () => {
  it('gives every bar a mark when there is room, with a wider gap before each page', () => {
    const { marks, pitch, width } = layoutBarMarks(2, 2, 1000);
    expect(marks.map(mark => mark.bar)).toEqual([0, 1, 2, 3]);
    const [first, second, third] = marks.map(mark => mark.x);
    expect(second! - first!).toBe(pitch);
    expect(third! - second!).toBeGreaterThan(pitch);
    expect(width).toBe(marks[3]!.x + pitch);
  });

  it('has no gaps when every page is one bar', () => {
    const { marks, pitch } = layoutBarMarks(4, 1, 1000);
    expect(marks.map(mark => mark.x)).toEqual([0, pitch, 2 * pitch, 3 * pitch]);
  });

  it.each([
    ['48 one-bar pages', 48, 1, 340, 2, 24],
    ['12 pages of 4 bars', 12, 4, 340, 4, 12],
    ['32 pages of 8 bars', 32, 8, 340, 16, 16],
  ])('groups %s', (_name, pageCount, barsPerPage, width, size, count) => {
    const result = bars(pageCount, barsPerPage, width);
    expect(result).toEqual(Array(count).fill(size));
  });

  it.each([1, 2, 3, 4, 5, 8])('never lets a mark hold parts of two pages, with %i bars to a page', barsPerPage => {
    for (const width of [40, 100, 200, 340, 700, 1200]) {
      const { marks, pitch, width: used } = layoutBarMarks(13, barsPerPage, width);
      expect(marks.reduce((sum, mark) => sum + mark.bars, 0)).toBe(13 * barsPerPage);
      expect(used).toBeLessThanOrEqual(width + 0.001);
      if (marks.length > 1) expect(pitch).toBeGreaterThanOrEqual(12);
      for (const { bar, bars } of marks) {
        const samePage = Math.floor(bar / barsPerPage) === Math.floor((bar + bars - 1) / barsPerPage);
        expect(samePage || (bar % barsPerPage === 0 && bars % barsPerPage === 0)).toBe(true);
      }
    }
  });
});

it('finds the bar under a point, and stops at the ends', () => {
  const layout = layoutBarMarks(2, 2, 1000);
  const { marks, pitch } = layout;
  expect(barAt(layout, -50)).toEqual({ index: 0, bar: 0 });
  expect(barAt(layout, marks[2]!.x + pitch / 2)).toEqual({ index: 2, bar: 2.5 });
  expect(barAt(layout, marks[2]!.x - 1)).toEqual({ index: 1, bar: 2 });
  expect(barAt(layout, 5000)).toEqual({ index: 3, bar: 4 });
});

it('measures how much of a bar is in view', () => {
  expect(shareInView(0, 100, 0, 250)).toBe(1);
  expect(shareInView(200, 300, 0, 250)).toBe(0.5);
  expect(shareInView(300, 400, 0, 250)).toBe(0);
  // Wider than the view, and filling it.
  expect(shareInView(0, 600, 100, 350)).toBe(1);
});
