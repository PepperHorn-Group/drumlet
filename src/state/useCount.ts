import { useEffect, useState } from 'react';
import { countAt, type Count, type CountIn } from '../plugins/countIn.js';

export interface RunningCountIn extends CountIn {
  /** Seconds since the person heard the first click. */
  getTime: () => number;
}

/** What the count is at. It changes when a click is heard, whatever the timers and the speaker do. */
export function useCount(countIn: RunningCountIn | null): Count | null {
  const [count, setCount] = useState<Count | null>(null);
  useEffect(() => {
    if (!countIn) return;
    let frame = 0;
    const draw = () => {
      const time = countIn.getTime();
      const next = countAt(countIn, time);
      setCount((previous) => (previous?.index === next?.index && previous?.resting === next?.resting ? previous : next));
      if (time < countIn.duration) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      setCount(null);
    };
  }, [countIn]);
  return count;
}
