// SPDX-License-Identifier: MIT
import { useRef } from 'react';
import { useBarMarks, type BarMarksProps } from './useBarMarks.js';

/** One mark per bar, or per group of bars, in place of the strip's scroll bar. */
export default function BarMarks(props: BarMarksProps) {
  const row = useRef<HTMLDivElement>(null);
  const layout = useBarMarks(row, props);
  if (!layout) return null;

  const { pageCount, stepsPerPage, stepsPerBar, playhead } = props;
  const barsPerPage = Math.ceil(stepsPerPage / stepsPerBar);
  const playing = playhead.page * barsPerPage + Math.floor(playhead.step / stepsPerBar);
  return (
    <div
      ref={row}
      className="bar-marks"
      role="slider"
      tabIndex={0}
      aria-label="Bars in view"
      aria-valuemin={1}
      aria-valuemax={pageCount * barsPerPage}
      aria-valuenow={1}
    >
      <div className="bar-marks-list" style={{ width: layout.width }}>
        {layout.marks.map(({ bar, bars, x }) => (
          <span
            key={bar}
            className={`bar-mark ${playing >= bar && playing < bar + bars ? 'bar-mark-playing' : ''}`}
            style={{ left: x, width: layout.pitch }}
          >
            <span className="bar-mark-lit" />
          </span>
        ))}
      </div>
    </div>
  );
}
