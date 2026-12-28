import { useEffect, useRef, useState } from 'react';

interface ChallengeBarProps {
  modeName: string;
  countdown: number;
  /** How long the run lasts, or null while its rhythm isn't playing. */
  runSeconds: number | null;
  /** With pads as input, Space would press a focused Stop, so focus stays on the bar, where the keys play pads. */
  focusStop: boolean;
  onStop: () => void;
}

/** Stands in for the plugin window during a count-in and a run, so the pads and the grid can be pressed. */
export default function ChallengeBar({ modeName, countdown, runSeconds, focusStop, onStop }: ChallengeBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  // The clock starts with the rhythm. A later tempo change or a press on the app's own Stop doesn't restart it.
  const [total, setTotal] = useState(runSeconds);
  if (total === null && runSeconds !== null) setTotal(runSeconds);

  useEffect(() => {
    (focusStop ? stopRef : barRef).current?.focus({ preventScroll: true });
  }, [focusStop]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // An open dialog, such as the full view, takes Escape for itself.
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onStop();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStop]);

  return (
    <div
      ref={barRef}
      className="challenge-bar fixed inset-x-0 top-0 z-40 border-b border-(--face-border) [background:var(--face-bg)] shadow-md outline-none
        pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      role="group"
      aria-label={modeName}
      tabIndex={-1}
    >
      <div className="challenge-bar-row mx-auto flex h-13 max-w-[1280px] items-center gap-3 px-3 md:px-6">
        <span className="challenge-bar-name min-w-0 flex-1 truncate font-display text-base font-semibold text-text md:text-lg">{modeName}</span>
        {total === null ? countdown > 0 && (
          <span className="challenge-bar-count flex shrink-0 items-baseline gap-2">
            <span className="challenge-bar-count-label legend-strong text-sm max-[359px]:sr-only">Count in</span>
            <span
              key={countdown}
              className="challenge-bar-count-value min-w-[1ch] font-mono text-[28px] leading-none font-bold text-text
                motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-80"
            >
              {countdown}
            </span>
          </span>
        ) : <RunProgress seconds={total} />}
        <button
          ref={stopRef}
          type="button"
          className="challenge-bar-stop-btn hw-btn flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 md:px-4"
          onClick={onStop}
          onKeyDown={(e) => {
            // The app's own Space shortcut would play or stop the groove instead of pressing the button.
            if (e.key === ' ') e.stopPropagation();
            // Start may still be held down when focus lands here.
            if (e.repeat) e.preventDefault();
          }}
        >
          <svg className="challenge-bar-stop-icon text-stop" width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <rect className="challenge-bar-stop-square" x="2" y="2" width="12" height="12" rx="2" />
          </svg>
          <span className="challenge-bar-stop-label legend-strong text-sm">Stop</span>
        </button>
      </div>
    </div>
  );
}

function RunProgress({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(() => Math.ceil(seconds));

  useEffect(() => {
    const endsAt = performance.now() + seconds * 1000;
    const timer = window.setInterval(() => setLeft(Math.max(0, Math.ceil((endsAt - performance.now()) / 1000))), 200);
    return () => window.clearInterval(timer);
  }, [seconds]);

  return (
    <>
      <span className="challenge-bar-time shrink-0 font-mono text-base font-semibold text-text">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        <span className="challenge-bar-time-label sr-only"> left</span>
      </span>
      <span
        className="challenge-bar-progress absolute inset-x-0 bottom-0 h-1 origin-left bg-play transition-transform ease-linear starting:scale-x-0 motion-reduce:hidden"
        style={{ transitionDuration: `${seconds}s` }}
        aria-hidden="true"
      />
    </>
  );
}
