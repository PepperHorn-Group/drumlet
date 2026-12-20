// SPDX-License-Identifier: MIT
import { afterFrame } from './afterFrame.js';

function padPages(surface: HTMLElement) {
  return Array.from(surface.querySelectorAll<HTMLElement>('.endless-track-row'), row =>
    Array.from(row.querySelectorAll<HTMLElement>('.endless-track-page')));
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

/** The browser draws the pads on screen, wherever the playhead takes them, and skips the rest. */
export function showPads(surface: HTMLElement) {
  for (const { style } of padPages(surface).flat()) {
    if (style.contentVisibility) style.contentVisibility = 'auto';
  }
}

/** Draws the rest of the pads, a page per frame. Returns a function that stops it. */
export function releasePads(surface: HTMLElement, done: () => void) {
  const rows = padPages(surface).filter(row => row.some(({ style }) => style.contentVisibility));
  let page = 0;
  let stop = () => {};
  const next = () => {
    if (!rows.some(row => page < row.length)) return done();
    for (const row of rows) {
      const pads = row[page];
      if (pads) Object.assign(pads.style, { width: '', height: '', contentVisibility: '' });
    }
    page++;
    stop = afterFrame(next);
  };
  stop = afterFrame(next);
  return () => stop();
}

/** Keeps the surface at its height, so a shorter drawing doesn't move the page. */
export function holdHeight({ style, offsetHeight }: HTMLElement) {
  style.minHeight = `${offsetHeight}px`;
}
