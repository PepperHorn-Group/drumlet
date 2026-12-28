import { memo, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import ChallengeBar from './ChallengeBar.js';
import CountInNumber from './CountInNumber.js';
import { TELEPHONE_PLUGIN_ID } from '../plugins/modePlugins.js';
import type { ModePlugin } from '../plugins/runtime.js';
import { useCount, type RunningCountIn } from '../state/useCount.js';

interface PluginResult {
  accuracy: number;
  totalScore: number;
  maxScore: number;
  matches: unknown[];
  misses: unknown[];
  extras: unknown[];
}

/** When the score appears, a finger still on its way to a pad must not close the window or press what's in it. */
const TAP_GUARD_MS = 700;

interface PluginModalProps {
  isOpen: boolean;
  onClose: () => void;
  modePlugins: ModePlugin[];
  selectedModeId: string;
  onSelectMode: (id: string) => void;
  inputMode: string;
  onSetInputMode: (mode: string) => void;
  loops: number;
  onSetLoops: (loops: number) => void;
  targetScore: number;
  onSetTargetScore: (score: number) => void;
  performerName: string;
  onSetPerformerName: (name: string) => void;
  turnLengthSteps: number;
  onSetTurnLengthSteps: (steps: number) => void;
  status: string;
  /** Whether the run is still waiting for the microphone or the sounds. */
  isPreparing: boolean;
  countIn: RunningCountIn | null;
  /** Whether the full view covers the app. */
  inFullView: boolean;
  result: PluginResult | null;
  sourceLabel?: string;
  onStart: () => void;
  onRetry: () => void;
  onStop: () => void;
  /** How long the run lasts, or null while its rhythm isn't playing. */
  runSeconds: number | null;
  /** Why the last run couldn't start, and what to do. */
  error?: string;
  shareUrl?: string;
  audioDisclaimer?: string;
}

function PluginModal(props: PluginModalProps) {
  return props.isOpen ? <PluginSession {...props} /> : null;
}

function PluginSession({
  onClose,
  modePlugins,
  selectedModeId,
  onSelectMode,
  inputMode,
  onSetInputMode,
  loops,
  onSetLoops,
  targetScore,
  onSetTargetScore,
  performerName,
  onSetPerformerName,
  turnLengthSteps,
  onSetTurnLengthSteps,
  status,
  isPreparing,
  countIn,
  inFullView,
  result,
  sourceLabel,
  onStart,
  onRetry,
  onStop,
  runSeconds,
  error,
  shareUrl,
  audioDisclaimer,
}: PluginModalProps) {
  const selectedMode = modePlugins.find((plugin) => plugin.manifest.id === selectedModeId) ?? modePlugins[0];
  const isTelephone = selectedMode?.manifest.id === TELEPHONE_PLUGIN_ID;
  const isRunning = status === 'countdown' || status === 'running';
  const modeName = selectedMode?.manifest.name ?? '';

  // Space and the transport's own Stop end a run too.
  const [wasRunning, setWasRunning] = useState(isRunning);
  const [hasStopped, setHasStopped] = useState(false);
  if (wasRunning !== isRunning) {
    setWasRunning(isRunning);
    setHasStopped(status === 'setup');
  }
  const count = useCount(countIn);
  let announcement = error || (hasStopped ? `${modeName} stopped.` : '');
  if (isRunning) {
    if (count) announcement = count.last ? 'Last beat.' : `${modeName} is starting. Count-in.`;
    else if (status === 'running') announcement = 'Last beat.';
    else announcement = isPreparing ? 'Getting ready…' : '';
  } else if (status === 'results' && result) announcement = `${modeName} finished. ${result.accuracy}%.`;

  const windowRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const wasRunningRef = useRef(false);
  const scoredAtRef = useRef(-Infinity);
  useLayoutEffect(() => {
    if (wasRunningRef.current && !isRunning) {
      if (status === 'results') scoredAtRef.current = performance.now();
      (resultsRef.current ?? windowRef.current)?.focus();
    }
    wasRunningRef.current = isRunning;
  }, [isRunning, status]);
  const guardTap = (e: MouseEvent) => {
    // Keys and screen readers click with a detail of 0.
    if (e.detail > 0 && performance.now() - scoredAtRef.current < TAP_GUARD_MS) e.stopPropagation();
  };

  return (
    <>
      <div className="plugin-announcer sr-only" role="status">{announcement}</div>
      {count && <CountInNumber count={count} inFullView={inFullView} />}
      {isRunning ? (
        <ChallengeBar
          modeName={modeName}
          isPreparing={isPreparing}
          runSeconds={runSeconds}
          focusStop={inputMode !== 'pads'}
          onStop={onStop}
        />
      ) : (
        <div className="plugin-modal-layer contents" onClickCapture={guardTap}>
          <div className="plugin-modal-backdrop fixed inset-0 z-40 bg-black/25" onClick={onClose} />
          <div
            ref={windowRef}
            className="plugin-modal fixed top-1/2 left-1/2 z-50 w-[560px] max-w-[92vw] max-h-[calc(100dvh-1.5rem)] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-card p-6 shadow-2xl outline-none"
            role="dialog"
            aria-labelledby="plugin-modal-title"
            tabIndex={-1}
          >
            <div className="plugin-modal-header flex items-center justify-between mb-5">
              <div className="plugin-modal-heading">
                <h3 id="plugin-modal-title" className="plugin-modal-title text-xl font-display font-bold text-text">Plugins</h3>
                <p className="plugin-modal-subtitle text-sm text-muted">
                  {sourceLabel ? `Source: ${sourceLabel}` : 'Use the current pattern or a library item as the source.'}
                </p>
              </div>
              <button
                className="plugin-modal-close flex shrink-0 items-center justify-center w-9 h-9 rounded-xl bg-gray-100 text-muted hover:bg-gray-200 hover:text-text cursor-pointer transition-colors"
                onClick={onClose}
                aria-label="Close"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <line x1="2" y1="2" x2="12" y2="12" />
                  <line x1="12" y1="2" x2="2" y2="12" />
                </svg>
              </button>
            </div>

            <div className="plugin-mode-grid grid gap-2 md:grid-cols-3 mb-5">
              {modePlugins.map((plugin) => (
                <button
                  key={plugin.manifest.id}
                  className={`plugin-mode-card rounded-2xl border px-4 py-3 text-left cursor-pointer transition-colors
                    ${selectedModeId === plugin.manifest.id
                      ? 'border-sky bg-sky/10 text-text'
                      : 'border-border bg-card hover:bg-gray-50 text-text'}`}
                  onClick={() => onSelectMode(plugin.manifest.id)}
                >
                  <div className="plugin-mode-name text-sm font-display font-bold">{plugin.manifest.name}</div>
                  <div className="plugin-mode-description text-xs text-muted mt-1">{plugin.description}</div>
                </button>
              ))}
            </div>

            <div className="plugin-modal-config space-y-4">
              <div className="plugin-config-row">
                <label className="plugin-config-label block text-xs font-semibold uppercase tracking-wide text-muted mb-1.5">Input</label>
                <div className="plugin-input-toggle flex gap-2">
                  {['pads', 'audio'].map((mode) => (
                    <button
                      key={mode}
                      className={`plugin-input-btn px-3 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors
                        ${inputMode === mode ? 'bg-sky text-white' : 'bg-gray-100 text-muted hover:bg-gray-200 hover:text-text'}`}
                      onClick={() => onSetInputMode(mode)}
                    >
                      {mode === 'pads' ? 'Pads / Keyboard' : 'Audio'}
                    </button>
                  ))}
                </div>
                {error && <p className="plugin-error mt-2 text-sm font-medium text-text">{error}</p>}
                {inputMode === 'audio' && (
                  <p className="plugin-audio-hint text-xs text-muted mt-2">{audioDisclaimer}</p>
                )}
              </div>

              <div className="plugin-config-row grid grid-cols-2 gap-3">
                <label className="plugin-number-field flex flex-col gap-1">
                  <span className="plugin-config-label text-xs font-semibold uppercase tracking-wide text-muted">Loops</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={loops}
                    onChange={(e) => onSetLoops(Number(e.target.value))}
                    className="plugin-config-input h-10 rounded-xl border border-border bg-bg px-3 text-sm outline-none focus:border-sky"
                  />
                </label>

                {selectedModeId !== 'practice-follow' && !isTelephone && (
                  <label className="plugin-number-field flex flex-col gap-1">
                    <span className="plugin-config-label text-xs font-semibold uppercase tracking-wide text-muted">Target Score</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={targetScore}
                      onChange={(e) => onSetTargetScore(Number(e.target.value))}
                      className="plugin-config-input h-10 rounded-xl border border-border bg-bg px-3 text-sm outline-none focus:border-sky"
                    />
                  </label>
                )}

                {isTelephone && (
                  <>
                    <label className="plugin-number-field flex flex-col gap-1">
                      <span className="plugin-config-label text-xs font-semibold uppercase tracking-wide text-muted">Performer</span>
                      <input
                        type="text"
                        value={performerName}
                        onChange={(e) => onSetPerformerName(e.target.value)}
                        className="plugin-config-input h-10 rounded-xl border border-border bg-bg px-3 text-sm outline-none focus:border-sky"
                        placeholder="Player A"
                      />
                    </label>
                    <label className="plugin-number-field flex flex-col gap-1">
                      <span className="plugin-config-label text-xs font-semibold uppercase tracking-wide text-muted">Turn Steps</span>
                      <input
                        type="number"
                        min={16}
                        step={16}
                        value={turnLengthSteps}
                        onChange={(e) => onSetTurnLengthSteps(Number(e.target.value))}
                        className="plugin-config-input h-10 rounded-xl border border-border bg-bg px-3 text-sm outline-none focus:border-sky"
                      />
                    </label>
                  </>
                )}
              </div>

              <p className="plugin-mute-hint text-sm text-text md:text-xs">A track you mute during a run still counts towards the score.</p>

              <div className="plugin-modal-actions flex items-center gap-3 pt-1">
                <button
                  className="plugin-start-btn h-11 rounded-xl bg-sky px-5 text-sm font-semibold text-white cursor-pointer hover:bg-sky/90 transition-colors"
                  onClick={onStart}
                >
                  Start {selectedMode?.manifest.name}
                </button>
                <button
                  className="plugin-cancel-btn h-11 rounded-xl bg-gray-100 px-5 text-sm font-semibold text-muted cursor-pointer hover:bg-gray-200 transition-colors"
                  onClick={onClose}
                >
                  Close
                </button>
              </div>
            </div>

            {status === 'results' && result && (
              <div ref={resultsRef} className="plugin-results py-2 outline-none" tabIndex={-1}>
                <div className="plugin-results-header flex items-end justify-between mb-4">
                  <div>
                    <div className="plugin-results-label text-xs uppercase tracking-wide text-muted">Results</div>
                    <div className="plugin-results-score text-4xl font-mono font-bold text-text">{result.accuracy}%</div>
                  </div>
                  <div className="plugin-results-meta text-right text-xs text-muted">
                    <div>Score {result.totalScore} / {result.maxScore}</div>
                    <div>{result.matches.length} matched · {result.misses.length} misses · {result.extras.length} extras</div>
                  </div>
                </div>

                {shareUrl && (
                  <div className="plugin-share-box rounded-2xl border border-border bg-bg px-4 py-3 mb-4">
                    <div className="plugin-share-label text-xs uppercase tracking-wide text-muted mb-1">Share Link</div>
                    <div
                      className="plugin-share-url max-h-24 overflow-y-auto text-xs font-mono text-text break-all"
                      role="group"
                      aria-label="Share link"
                      tabIndex={0}
                    >
                      {shareUrl}
                    </div>
                  </div>
                )}

                <div className="plugin-modal-actions flex items-center gap-3">
                  <button
                    className="plugin-retry-btn h-11 rounded-xl bg-sky px-5 text-sm font-semibold text-white cursor-pointer hover:bg-sky/90 transition-colors"
                    onClick={onRetry}
                  >
                    Retry
                  </button>
                  <button
                    className="plugin-cancel-btn h-11 rounded-xl bg-gray-100 px-5 text-sm font-semibold text-muted cursor-pointer hover:bg-gray-200 transition-colors"
                    onClick={onClose}
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default memo(PluginModal);
