import { describe, expect, it } from 'vitest';
import { gridWidth, rowLayout, shortLabels } from './rowLayout.js';

type Case = [width: number, stepsPerBar: number, stepsPerBeat: number, steps: number[], pitch: number];

describe('rowLayout', () => {
  it.each<Case>([
    // 4/4 in sixteenths, eighths, three steps per beat and thirty-seconds
    [320, 16, 4, [16, 16], 15.9], [360, 16, 4, [16, 16], 18.4], [375, 16, 4, [16, 16], 19.3],
    [390, 16, 4, [16, 16], 20.3], [812, 16, 4, [32], 20.9],
    [320, 8, 2, [8, 8], 31.8], [360, 8, 2, [8, 8], 36.8], [375, 8, 2, [16], 18.8], [390, 8, 2, [16], 19.8], [812, 8, 2, [16], 41.9],
    [320, 12, 3, [12, 12], 21.2], [375, 12, 3, [12, 12], 25.8], [812, 12, 3, [24], 27.9],
    [320, 32, 8, [16, 16, 16, 16], 16.1], [375, 32, 8, [16, 16, 16, 16], 19.6], [812, 32, 8, [32, 32], 21.2],
    // 3/4 and 7/8
    [320, 12, 4, [12, 12], 21.3], [375, 12, 4, [12, 12], 25.9], [812, 12, 4, [24], 28.1],
    [320, 14, 2, [14, 14], 17.7], [375, 14, 2, [14, 14], 21.6], [812, 14, 2, [28], 23.5],
  ])('at %ipx fits %i steps per bar, %i per beat, in rows of %j', (width, stepsPerBar, stepsPerBeat, steps, pitch) => {
    const rows = rowLayout({ width, pages: 2, stepsPerPage: stepsPerBar, stepsPerBar, stepsPerBeat });
    expect(rows.map(row => row.steps)).toEqual(steps);
    expect(rows.map(row => row.start)).toEqual(steps.map((_, index) => steps.slice(0, index).reduce((a, b) => a + b, 0)));
    expect(Math.round(rows[0]!.pitch * 10) / 10).toBe(pitch);
  });

  it('gives short rows the pitch of the widest row, up to the largest pad', () => {
    const layout = (width: number, stepsPerPage: number) =>
      rowLayout({ width, pages: 3, stepsPerPage, stepsPerBar: 16, stepsPerBeat: 4 });
    const mixed = layout(375, 24);
    expect(mixed.map(row => row.steps)).toEqual([16, 8, 16, 8, 16, 8]);
    expect(new Set(mixed.map(row => row.pitch)).size).toBe(1);
    expect(gridWidth(mixed, 4)).toBeCloseTo(375 - 44 - 16);
    expect(layout(1920, 16).map(row => row.pitch)).toEqual([46, 46]);
  });

  it('breaks a bar at a beat, and lets a beat that is too wide have its own row', () => {
    const layout = (stepsPerBar: number, stepsPerBeat: number) =>
      rowLayout({ width: 320, pages: 1, stepsPerPage: stepsPerBar, stepsPerBar, stepsPerBeat });
    expect(layout(24, 8).map(row => row.steps)).toEqual([16, 8]);
    expect(layout(64, 32).map(row => row.steps)).toEqual([32, 32]);
  });

  it('splits a long bar evenly, in as few rows as the smallest pad allows', () => {
    const steps = (width: number, stepsPerBar: number, stepsPerBeat: number, stepsPerPage = stepsPerBar) =>
      rowLayout({ width, pages: 1, stepsPerPage, stepsPerBar, stepsPerBeat }).map(row => row.steps);
    expect(steps(390, 24, 2)).toEqual([12, 12]);
    expect(steps(320, 20, 4)).toEqual([12, 8]);
    expect(steps(320, 28, 4)).toEqual([16, 12]);
    // The page cuts the last beat short, which is the only way its row fits.
    expect(steps(230, 20, 4, 18)).toEqual([8, 10]);
    expect(rowLayout({ width: 390, pages: 4, stepsPerPage: 24, stepsPerBar: 24, stepsPerBeat: 2 })[0]!.pitch).toBeCloseTo(26.7, 1);
  });

  it('lays out a groove with 300,000 steps', () => {
    const rows = rowLayout({ width: 320, pages: 1, stepsPerPage: 300_000, stepsPerBar: 1, stepsPerBeat: 1 });
    expect(rows).toHaveLength(150_000);
    expect(gridWidth(rows, 1)).toBe(2 * 46 + 2);
  });

  it('keeps a bar cut short by its page apart from the next page', () => {
    const rows = rowLayout({ width: 812, pages: 2, stepsPerPage: 10, stepsPerBar: 16, stepsPerBeat: 4 });
    expect(rows.map(({ start, steps }) => [start, steps])).toEqual([[0, 10], [10, 10]]);
    const long = rowLayout({ width: 812, pages: 2, stepsPerPage: 24, stepsPerBar: 16, stepsPerBeat: 4 });
    expect(long.map(({ start, steps }) => [start, steps])).toEqual([[0, 16], [16, 8], [24, 16], [40, 8]]);
  });

  it('pairs whole bars across pages', () => {
    const rows = rowLayout({ width: 812, pages: 3, stepsPerPage: 16, stepsPerBar: 16, stepsPerBeat: 4 });
    expect(rows.map(({ start, steps }) => [start, steps])).toEqual([[0, 32], [32, 16]]);
  });
});

describe('shortLabels', () => {
  it('shortens names without repeating a label', () => {
    expect(shortLabels(['Kick', 'Snare', 'Hi-hat', 'High Hat', 'Conga Hi', 'Conga High', '', '  ']))
      .toEqual(['Kick', 'Sna', 'HH', 'HH2', 'CH', 'CH2', '?', '?2']);
    const many = shortLabels(Array.from({ length: 16 }, () => 'Snare'));
    expect(new Set(many).size).toBe(16);
    expect(Math.max(...many.map(label => label.length))).toBeLessThanOrEqual(4);
  });
});
