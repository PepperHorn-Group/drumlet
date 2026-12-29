// SPDX-License-Identifier: MIT
import {
  forwardRef, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState,
  type ComponentProps, type Ref,
} from 'react';
import type { AudioHost } from '../audio/sharedAudioContext.js';
import EndlessGrid from '../components/EndlessGrid.js';
import { Knob } from '../components/Knob.js';
import type { GrooveError } from '../player/resolveGroove.js';
import { record, travel, type HistoryAction, type HistoryState } from '../state/history.js';
import { barCount } from '../state/barCount.js';
import { barMeter, barNumbers, labelPages } from '../state/bars.js';
import { TIME_SIGNATURES, type TimeSigLabel } from '../state/sequencerReducer.js';
import type { V4Payload } from '../state/shareCodec.js';
import type { Sticking } from '../state/typesSticking.js';
import { edit, openGroove, type Edit, type Snapshot } from './model.js';
import { kits, selection, source } from './sounds.js';
import { useEditorPlayback } from './useEditorPlayback.js';

export interface DrumletEditorProps {
  /** Loaded once. Change the component key to open a different groove. */
  groove: V4Payload;
  original?: V4Payload;
  onChange?(payload: V4Payload, info: { dirty: boolean }): void;
  onPlay?(): void;
  onStop?(): void;
  onError?(error: GrooveError | Error): void;
  theme?: 'light' | 'dark';
  assetBaseUrl?: string;
  audioHost?: AudioHost;
  className?: string;
}

export interface DrumletEditorHandle {
  getPayload(): V4Payload;
  isDirty(): boolean;
  stop(): void;
}

export const DrumletEditor = forwardRef<DrumletEditorHandle, DrumletEditorProps>(function DrumletEditor(
  { groove, className = '', theme = 'light', ...options }, ref,
) {
  const [initial] = useState(() => {
    try { return openGroove(groove); }
    catch (error) { return error instanceof Error ? error : new Error('Invalid groove.'); }
  });
  const report = useEffectEvent((error: Error) => options.onError?.(error));
  useEffect(() => { if (initial instanceof Error) report(initial); }, [initial]);
  return (
    <div className={`drumlet-editor drumlet-player grid min-w-0 gap-2 text-text ${className}`} data-theme={theme}>
      {initial instanceof Error ? (
        <p className="drumlet-editor-error drumlet-player-empty rounded-2xl border border-border bg-card p-4 text-sm" role="alert">
          {initial.message}
        </p>
      ) : <Editor initial={initial} editorRef={ref} {...options} />}
    </div>
  );
});

function Button({ className = '', ...props }: ComponentProps<'button'>) {
  return <button className={`drumlet-editor-button hw-btn ${className}`} type="button" {...props} />;
}

function Dial({ label, onChange, ...props }: Omit<ComponentProps<typeof Knob>, 'onChange'> & {
  onChange(value: number, gesture?: symbol): void;
}) {
  const gesture = useRef<symbol | undefined>(undefined);
  function begin() { gesture.current = Symbol(); }
  function end() { gesture.current = undefined; }
  return (
    <div className="drumlet-editor-dial" onPointerDownCapture={begin} onPointerUpCapture={end}
      onPointerCancelCapture={end} onKeyDownCapture={event => { if (!event.repeat) begin(); }}
      onKeyUpCapture={end} onBlur={end}>
      <Knob {...props} label={label} alwaysShowValue onChange={value => onChange(value, gesture.current)} />
      <span className="drumlet-editor-caption">{label}</span>
    </div>
  );
}

const nextHand: Record<string, Sticking> = { '-': 'R', R: 'L', L: 'B', B: '-' };

function Editor({ initial, editorRef, original, onChange, ...options }: Omit<DrumletEditorProps, 'groove'> & {
  initial: Snapshot;
  editorRef: Ref<DrumletEditorHandle>;
}) {
  const [history, setHistory] = useState<HistoryState<Snapshot>>({ past: [], present: initial, future: [] });
  const current = useRef(history);
  const gestureStart = useRef(history);
  const [message, setMessage] = useState('');
  const [hands, setHands] = useState(false);
  const [selectedId, select] = useState('');
  const { state, payload } = history.present;
  const playback = useEditorPlayback(state, options);
  const active = playback.isStarting || playback.isPlaying;
  useImperativeHandle(editorRef, () => ({
    getPayload: () => structuredClone(current.current.present.payload),
    isDirty: () => current.current.present.bytes !== initial.bytes,
    stop: playback.stop,
  }), [initial, playback.stop]);

  function apply(action: Edit | HistoryAction, gesture?: symbol) {
    const before = current.current;
    let after: HistoryState<Snapshot>;
    try {
      if (action.type === 'UNDO' || action.type === 'REDO') {
        after = travel(before, action);
      } else {
        // A dial reports absolute values. Returning to the start also restores Redo.
        if (gesture && gesture !== before.group) gestureStart.current = before;
        const start = gesture ? gestureStart.current : before;
        const next = edit(start.present, action);
        after = next.bytes === start.present.bytes ? start : record(start, next, gesture);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Cannot make this change.');
      return;
    }
    setMessage('');
    current.current = after;
    setHistory(after);
    if (after.present.bytes === before.present.bytes) return;
    if (action.type === 'ADD_TRACK') select(after.present.state.pages[0]!.tracks.at(-1)!.id);
    onChange?.(structuredClone(after.present.payload), { dirty: after.present.bytes !== initial.bytes });
  }

  const tracks = state.pages[0]!.tracks;
  const index = Math.max(0, tracks.findIndex(track => track.id === selectedId));
  const track = tracks[index]!;
  const { kit, key } = selection(track);
  const { barsPerPage } = barMeter(state);
  const length = barCount(barsPerPage);
  const pages = useMemo(() => labelPages(state.pages, barsPerPage), [state.pages, barsPerPage]);
  const signature = TIME_SIGNATURES.find(sig => sig.num === payload.bb && sig.noteValue === payload.nv);
  function setHand(pageIndex: number, trackIndex: number, stepIndex: number, sticking: Sticking) {
    apply({ type: 'SET_STICKING', pageIndex, trackIndex, stepIndex, sticking });
  }
  return (
    <>
      <div className="drumlet-editor-transport drumlet-editor-panel">
        <Button className="drumlet-editor-play hw-btn-accent"
          onClick={() => active ? playback.stop() : void playback.play().catch(() => {})}>
          <span className={`drumlet-editor-led hw-led ${active ? 'hw-led-on text-play' : ''}`} aria-hidden="true" />
          {active ? 'Stop' : 'Play'}
        </Button>
        <Dial label="Tempo" min={20} max={300} value={state.bpm} defaultValue={120}
          onChange={(bpm, group) => apply({ type: 'SET_BPM', bpm }, group)} />
        <Dial label="Swing" unit="%" min={0} max={100} value={state.swing} defaultValue={0} color="var(--color-amber)"
          onChange={(swing, group) => apply({ type: 'SET_SWING', swing }, group)} />
        <label className="drumlet-editor-field">Time signature
          <select className="drumlet-editor-signature" value={signature?.label ?? ''}
            onChange={e => apply({ type: 'SIGNATURE', label: e.target.value as TimeSigLabel })}>
            {!signature && <option className="drumlet-editor-option" disabled value="">{payload.bb} × {payload.nv}</option>}
            {TIME_SIGNATURES.map(s => <option className="drumlet-editor-option" key={s.label}>{s.label}</option>)}
          </select>
        </label>
      </div>
      <div className="drumlet-editor-history drumlet-editor-panel">
        <Button disabled={!history.past.length} onClick={() => apply({ type: 'UNDO' })}>Undo</Button>
        <Button disabled={!history.future.length} onClick={() => apply({ type: 'REDO' })}>Redo</Button>
        <Button onClick={() => apply({ type: 'RESET', original: original ?? initial.payload })}>Back to the original</Button>
      </div>
      <div className="drumlet-editor-modes" role="group" aria-label="Pad mode">
        <Button aria-pressed={!hands} onClick={() => setHands(false)}>Hits</Button>
        <Button aria-pressed={hands} onClick={() => setHands(true)}>Sticking</Button>
        <span className="drumlet-editor-help">{hands ? 'Tap for R, L, B or rest' : 'Tap to add a hit. Tap again to change its volume.'}</span>
      </div>
      {message && <p className="drumlet-editor-message" role="alert">{message}</p>}
      {playback.failedTracks.map(t => (
        <p key={t.id} className="drumlet-editor-message" role="alert">Could not load {t.name}. Press Play to retry.</p>
      ))}
      <EndlessGrid {...state} pages={pages} editable currentGlobalStep={playback.step} isPlaying={playback.isPlaying}
        onToggleStep={(pageIndex, trackIndex, stepIndex) => {
          const target = state.pages[pageIndex]!.tracks[trackIndex]!;
          select(target.id);
          if (hands) setHand(pageIndex, trackIndex, stepIndex, nextHand[target.sticking?.[stepIndex] ?? '-']!);
          else apply({ type: 'TOGGLE_CELL', pageIndex, trackIndex, stepIndex });
        }}
        onSetSticking={setHand} />
      <div className="drumlet-editor-pages drumlet-editor-panel">
        <Button disabled={state.pages.length >= 32} onClick={() => apply({ type: 'ADD_PAGE' })}>Add {length}</Button>
        {state.pages.map((page, pageIndex) => (
          <Button key={page.id} disabled={state.pages.length === 1}
            onClick={event => {
              const buttons = event.currentTarget.parentElement!.querySelectorAll('button');
              // Add is first. With one bar left, it is the only enabled button.
              buttons[state.pages.length === 2 ? 0 : pageIndex]!.focus();
              apply({ type: 'REMOVE_PAGE', pageIndex });
            }}>
            Remove {length} · {barNumbers(pageIndex, barsPerPage)}
          </Button>
        ))}
      </div>
      <div className="drumlet-editor-tracks drumlet-editor-panel" style={{ borderLeftColor: track.color }}>
        <label className="drumlet-editor-field drumlet-editor-track">Track
          <select className="drumlet-editor-track-choice" value={track.id} onChange={e => select(e.target.value)}>
            {tracks.map((t, i) => <option className="drumlet-editor-option" key={t.id} value={t.id}>{i + 1}. {t.name}</option>)}
          </select>
        </label>
        <Button disabled={tracks.length >= 16} onClick={() => apply({ type: 'ADD_TRACK' })}>Add track</Button>
        <div className="drumlet-editor-sounds">
          <label className="drumlet-editor-field">Kit
            <select className="drumlet-editor-kit" value={kit?.id ?? ''}
              onChange={e => apply({ type: 'SET_TRACK_SOURCE', trackIndex: index, ...source(e.target.value) })}>
              {!kit && <option className="drumlet-editor-option" disabled value="">Choose kit</option>}
              {kits.map(k => <option className="drumlet-editor-option" key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          <label className="drumlet-editor-field">Sound
            <select className="drumlet-editor-sound" value={key ?? ''} disabled={!kit}
              onChange={e => apply({ type: 'SET_TRACK_SOURCE', trackIndex: index, ...source(kit!.id, e.target.value) })}>
              {!key && <option className="drumlet-editor-option" disabled value="">Choose sound</option>}
              {kit?.sounds.map(s => <option className="drumlet-editor-option" key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          <Dial label="Volume" value={track.volume} min={0} max={100} defaultValue={80} color={track.color}
            onChange={(value, group) => apply({ type: 'VOLUME', trackIndex: index, value }, group)} />
        </div>
        <Button disabled={!index} onClick={() => {
          select(track.id);
          apply({ type: 'REORDER_TRACK', fromIndex: index, toIndex: index - 1 });
        }}>Move up</Button>
        <Button disabled={index === tracks.length - 1} onClick={() => {
          select(track.id);
          apply({ type: 'REORDER_TRACK', fromIndex: index, toIndex: index + 1 });
        }}>Move down</Button>
        <Button disabled={tracks.length === 1} onClick={() => apply({ type: 'REMOVE_TRACK', trackIndex: index })}>Remove track</Button>
      </div>
    </>
  );
}
