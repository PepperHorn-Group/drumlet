import { useLayoutEffect, useRef, useState } from 'react';
import type { Count } from '../plugins/countIn.js';

/** The middle of the part of the grid that's on screen, or of the screen if little of it is. */
function getMiddle(inFullView: boolean) {
  const screen = { x: innerWidth / 2, y: innerHeight / 2 };
  const grid = document.querySelector('.groove-surface')?.getBoundingClientRect();
  if (inFullView || !grid) return screen;
  const top = Math.max(grid.top, document.querySelector('.challenge-bar')?.getBoundingClientRect().bottom ?? 0);
  const bottom = Math.min(grid.bottom, document.querySelector('.mpc-pads')?.getBoundingClientRect().top ?? innerHeight);
  return bottom - top < innerHeight / 4 ? screen : { x: grid.left + grid.width / 2, y: (top + bottom) / 2 };
}

/** The count-in, large enough to read from a drum kit. It lies over everything and takes no taps. */
export default function CountInNumber({ count, inFullView }: { count: Count; inFullView: boolean }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [middle, setMiddle] = useState({ x: innerWidth / 2, y: innerHeight / 2 });

  // The full view is a modal dialog, and only what's shown after it can lie over it.
  useLayoutEffect(() => {
    const layer = layerRef.current!;
    layer.showPopover?.();
    return () => layer.hidePopover?.();
  }, [inFullView]);

  useLayoutEffect(() => {
    const place = () => setMiddle(getMiddle(inFullView));
    place();
    addEventListener('scroll', place, { passive: true });
    addEventListener('resize', place);
    return () => {
      removeEventListener('scroll', place);
      removeEventListener('resize', place);
    };
  }, [count.index, inFullView]);

  return (
    <div
      ref={layerRef}
      popover="manual"
      className="count-in pointer-events-none fixed inset-0 z-30 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0"
      aria-hidden="true"
    >
      <span
        key={count.index}
        className={`count-in-number absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[min(60vw,45dvh)] leading-none font-bold text-text
          [text-shadow:0_0_0.04em_var(--color-card),0_0_0.12em_var(--color-card),0_0_0.24em_var(--color-card)]
          motion-safe:transition-[scale,opacity] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-80
          ${count.resting ? 'opacity-35' : ''}`}
        style={{ left: middle.x, top: middle.y }}
      >
        {count.number}
      </span>
    </div>
  );
}
