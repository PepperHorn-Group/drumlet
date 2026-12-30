import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { afterFrame } from '../player/afterFrame.js';
import type { GridLayout } from './gridLayout.js';

/** Strips drawn in each row. A row that isn't here is empty. */
type Drawn = ReadonlyMap<number, number>;
const FIRST: Drawn = new Map([[0, 1]]);

/** How far a row is from the screen. */
function away(row: Element) {
  const { top, bottom } = row.getBoundingClientRect();
  return Math.max(0, top - innerHeight, -bottom);
}

/**
 * Draws the rows within a screen of the window, a bar per frame, and empties the rest. Drawing a long groove at once
 * would hold up the note scheduler. Returns how many strips of a row are drawn, and a ref for each row.
 */
export function useDrawnRows({ rows, shape }: GridLayout, all: boolean) {
  const everything = all || typeof IntersectionObserver === 'undefined';
  const [drawn, setDrawn] = useState(FIRST);
  const [near, setNear] = useState<ReadonlySet<number>>(new Set([0]));
  const [drawnShape, setDrawnShape] = useState(shape);
  if (drawnShape !== shape) {
    setDrawnShape(shape);
    setDrawn(FIRST);
  }

  const elements = useRef(new Map<number, HTMLElement>());
  const observer = useRef<IntersectionObserver>(null);
  useLayoutEffect(() => {
    if (everything) return;
    const watch = new IntersectionObserver(entries => setNear(previous => {
      const next = new Set(previous);
      for (const { target, isIntersecting } of entries) {
        const row = Number((target as HTMLElement).dataset.row);
        if (isIntersecting) next.add(row);
        // The first row has the controls. The one with the focus must not lose it.
        else if (row > 0 && !target.contains(document.activeElement)) next.delete(row);
      }
      return next;
    }), { rootMargin: '100% 0px' });
    observer.current = watch;
    for (const element of elements.current.values()) watch.observe(element);
    return () => watch.disconnect();
  }, [everything]);

  const rowRef = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const row = Number(element.dataset.row);
    elements.current.set(row, element);
    observer.current?.observe(element);
    return () => {
      elements.current.delete(row);
      observer.current?.unobserve(element);
    };
  }, []);

  const missing = useMemo(
    () => [...near].filter(row => (drawn.get(row) ?? 0) < (rows[row]?.length ?? 0)),
    [near, drawn, rows],
  );
  const spare = useMemo(() => [...drawn.keys()].find(row => !near.has(row) || row >= rows.length), [near, drawn, rows]);
  useEffect(() => {
    if (everything || (!missing.length && spare === undefined)) return;
    return afterFrame(() => {
      const distances = missing.map(row => ({ row, distance: elements.current.has(row) ? away(elements.current.get(row)!) : Infinity }));
      const next = distances.sort((a, b) => a.distance - b.distance || a.row - b.row)[0]?.row;
      setDrawn(previous => {
        const changed = new Map(previous);
        if (next !== undefined) changed.set(next, (changed.get(next) ?? 0) + 1);
        else if (spare !== undefined) changed.delete(spare);
        return changed;
      });
    });
  }, [everything, missing, spare]);

  return { drawnIn: (row: number) => everything ? Infinity : drawn.get(row) ?? 0, rowRef };
}
