// SPDX-License-Identifier: MIT
import { Component, memo, useMemo, useRef, type ReactNode } from 'react';
import { useBarMarks, type MarksProps } from './useBarMarks.js';

/** One mark per bar, or per group of bars. */
function Marks(props: MarksProps) {
  const row = useRef<HTMLDivElement>(null);
  const layout = useBarMarks(row, props);
  // `useBarMarks` lights the marks and shows which one is playing.
  const list = useMemo(() => layout && (
    <div className="bar-marks-list" style={{ width: layout.width }}>
      {layout.marks.map(({ bar, x }) => (
        <span key={bar} className="bar-mark" style={{ left: x, width: layout.pitch }}>
          <span className="bar-mark-lit" />
        </span>
      ))}
    </div>
  ), [layout]);
  return list && (
    <div
      ref={row}
      className="bar-marks"
      role="slider"
      tabIndex={0}
      aria-label="Bars in view"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
    >
      {list}
    </div>
  );
}

// A component of its own, because effect events keep old props inside a memo component.
const MemoMarks = memo(function MemoMarks(props: MarksProps) {
  return <Marks {...props} />;
});

/** A fault in the marks removes them, and the grid gets its scroll bar back. */
class MarksBoundary extends Component<{ scrollEl: HTMLElement; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.scrollEl.removeAttribute('data-bar-marks');
    this.props.scrollEl.removeAttribute('data-overflow');
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export type BarMarksProps = Omit<MarksProps, 'playing'> & { playhead: { page: number; step: number } };

/** Marks for the bars, in place of the strip's scroll bar. Renders for each step, and the marks only for each bar. */
export default function BarMarks({ playhead, ...props }: BarMarksProps) {
  const { scrollEl, stepsPerPage, stepsPerBar } = props;
  return (
    <MarksBoundary scrollEl={scrollEl}>
      <MemoMarks {...props} playing={playhead.page * Math.ceil(stepsPerPage / stepsPerBar) + Math.floor(playhead.step / stepsPerBar)} />
    </MarksBoundary>
  );
}
