// SPDX-License-Identifier: MIT
import { afterFrame } from './afterFrame.js';

/** Each strip of pads, in Endless and in the app's paged grid. */
const PAGE = '.endless-track-page, .track-row';

function padPages(surface: HTMLElement) {
  return Array.from(surface.querySelectorAll<HTMLElement>('.endless-track-row, .grid-system'), row =>
    Array.from(row.querySelectorAll<HTMLElement>(PAGE)));
}

/**
 * Opening or closing a modal restyles every element behind it, and drawing many pads at once takes
 * as long. Keep the message's pads at their size, but skip them while the modal is open, so a long
 * groove doesn't hold up the notes.
 */
export function parkPads(surface: HTMLElement) {
  const pages = padPages(surface).flat();
  const loose = pages.filter(({ style }) => !style.contentVisibility);
  const sizes = loose.map(page => page.getBoundingClientRect());
  loose.forEach(({ style }, index) => {
    const { width, height } = sizes[index]!;
    Object.assign(style, { width: `${width}px`, height: `${height}px` });
  });
  for (const { style } of pages) style.contentVisibility = 'hidden';
}

function onScreen(surface: HTMLElement, pages: HTMLElement[]) {
  const area = surface.getBoundingClientRect();
  return pages.filter(page => {
    const { top, bottom, left, right } = page.getBoundingClientRect();
    return bottom > 0 && top < innerHeight && right > area.left && left < area.right;
  });
}

/** Runs one step per frame, then `done`. Returns a function that stops it. */
function inFrames(steps: (() => void)[], done: () => void) {
  let index = 0;
  let stop = () => {};
  const next = () => {
    const step = steps[index++];
    if (!step) return done();
    step();
    stop = afterFrame(next);
  };
  stop = afterFrame(next);
  return () => stop();
}

/** The browser draws the pads on screen, wherever the playhead takes them, and skips the rest. */
function showPads(pages: HTMLElement[]) {
  for (const { style } of pages) if (style.contentVisibility) style.contentVisibility = 'auto';
}

/** After a jump, Chromium can still skip the new column for two frames with content-visibility: auto. */
export function showPlayingPads(surface: HTMLElement) {
  let changed = false;
  for (const pad of surface.querySelectorAll('.step-cell.playhead-active')) {
    const page = pad.closest<HTMLElement>(PAGE);
    if (page?.style.contentVisibility) {
      page.style.contentVisibility = '';
      changed = true;
    }
  }
  // Apply the whole column together. Chromium can keep the old skipped state until layout.
  if (changed) surface.getBoundingClientRect();
}

/** Shows every pad at once, when the modal has gone without waiting. The ones on screen show in full. */
export function showAllPads(surface: HTMLElement) {
  const pages = padPages(surface).flat();
  for (const page of onScreen(surface, pages)) page.style.contentVisibility = '';
  showPads(pages);
}

/** Shows the pads behind the modal, about 32 on screen per frame. Returns a function that stops it. */
export function showPadsInFrames(surface: HTMLElement, done: () => void) {
  const pages = padPages(surface).flat();
  const seen = onScreen(surface, pages);
  const size = Math.max(1, Math.floor(32 / (pages[0]?.querySelectorAll('.step-cell').length || 32)));
  const steps = [];
  for (let from = 0; from < seen.length; from += size) {
    steps.push(() => showPads(seen.slice(from, from + size)));
  }
  return inFrames(steps, () => {
    showPads(pages);
    done();
  });
}

/** Draws the rest of the pads, a page per frame. Returns a function that stops it. */
export function releasePads(surface: HTMLElement, done: () => void) {
  const rows = padPages(surface).filter(row => row.some(({ style }) => style.width));
  showPads(rows.flat());
  const steps = Array.from({ length: Math.max(0, ...rows.map(row => row.length)) }, (_, index) => () => {
    for (const row of rows) {
      const page = row[index];
      if (page) Object.assign(page.style, { width: '', height: '', contentVisibility: '' });
    }
  });
  return inFrames(steps, done);
}

/** Keeps the surface at its height, so a shorter drawing doesn't move the page. */
export function holdHeight({ style, offsetHeight }: HTMLElement) {
  style.minHeight = `${offsetHeight}px`;
}
