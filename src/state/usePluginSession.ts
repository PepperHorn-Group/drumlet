import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { normalizeSequencerState } from './normalizeSequencerState.js';
import { buildShareUrl } from './shareCodec.js';
import { getModePlugin, PRACTICE_PLUGIN_ID, TELEPHONE_PLUGIN_ID } from '../plugins/modePlugins.js';
import type { CountIn } from '../plugins/countIn.js';
import { DEFAULT_SCORE_POLICY, planPages, type ExpectedHit } from '../plugins/timeline.js';
import type { AudioEngineApi } from '../audio/useAudioEngine.js';
import type { SequencerState, Track } from './sequencerReducer.js';
import type { RunningCountIn } from './useCount.js';
import type { ActivePreset } from './useLibraryActions.js';
import type { RunControls } from './useRunTransport.js';

// Plugin runtime + audio engine types stay loose until phase 2 / phase 4.
type ModePlugin = {
  manifest: { id: string };
  defaults?: {
    inputMode?: string;
    loops?: number;
    targetScore?: number;
    performerName?: string;
    turnLengthSteps?: number;
  };
};
const getModePluginFn = getModePlugin as (id: string) => ModePlugin | null;
const PRACTICE_ID = PRACTICE_PLUGIN_ID as string;

type AudioEngine = Pick<AudioEngineApi, 'ensureRunning' | 'getContext' | 'instrumentsRef'>;

interface SessionHandle {
  expectedHits: ExpectedHit[];
  startCountIn: () => Promise<CountIn & { startsAt: number }>;
  startAudioCapture: () => Promise<{ stop?: () => void }>;
  recordEvent: (event: { source: string; trackId: string; timeSec: number; confidence: number }) => void;
  setReferenceTime: (time: number) => void;
  getDurationSeconds: () => number;
  getEndSeconds: () => number;
  score: () => unknown;
}

interface AudioFollowCore {
  createSession: (opts: {
    state: SequencerState;
    mode: string;
    pages: number[];
    scorePolicy: typeof DEFAULT_SCORE_POLICY;
    audioEngine: Pick<AudioEngine, 'ensureRunning' | 'getContext'>;
  }) => SessionHandle;
}

/** Time to submit a run's first notes before they sound, in seconds. */
const RHYTHM_LEAD = 0.1;
/** How early a tap on the first beat still counts, in seconds. */
const EARLY_TAP = 0.1;
/** In seconds. */
const FADE = 0.03;
/** How long a run waits for its sounds, in milliseconds. */
const SOUNDS_TIMEOUT = 20_000;
/** How long the person waits before being told, in milliseconds. */
const PREPARING_DELAY = 300;

/** How long sound takes to come out, in seconds. Zero if the browser doesn't say, or says something no speaker does. */
function getOutputDelay({ outputLatency }: AudioContext): number {
  return outputLatency > 0 && outputLatency <= 1 ? outputLatency : 0;
}

const START_ERROR = 'The sound didn’t start. Start again, or reload the page if that doesn’t help.';

/** What went wrong with the microphone, and what to do. */
function describeMicrophoneError(error: unknown): string {
  const { name } = error as Error;
  if (name === 'NotAllowedError') {
    return 'Drumlet isn’t allowed to use the microphone. Allow it in your browser’s settings for this site, then start again. Or set Input to Pads / Keyboard.';
  }
  if (name === 'NotFoundError') {
    return 'There’s no microphone. Connect one, then start again. Or set Input to Pads / Keyboard.';
  }
  return 'The microphone didn’t start. Close other apps that use it, then start again. Or set Input to Pads / Keyboard.';
}

/** A sound that no amount of waiting will load. The message says what to do. */
export class MissingSoundError extends Error {}

/**
 * Loads the sounds and waits for them all. `load` gives null for one that was already loading, so it's asked again.
 * Once `signal` aborts it settles and never calls `load` again.
 */
function waitForSounds(load: () => Promise<unknown[]>, signal: AbortSignal): Promise<void> {
  let timeout = 0;
  let pause = 0;
  return new Promise<void>((resolve, reject) => {
    const ask = async () => {
      if (signal.aborted) return;
      const sounds = await load();
      if (signal.aborted) return;
      if (sounds.every(Boolean)) resolve();
      else pause = window.setTimeout(() => void ask().catch(reject), 100);
    };
    signal.addEventListener('abort', () => {
      window.clearTimeout(pause);
      resolve();
    }, { once: true });
    timeout = window.setTimeout(() => reject(new Error('The sounds took too long to load.')), SOUNDS_TIMEOUT);
    ask().catch(reject);
  }).finally(() => window.clearTimeout(timeout));
}

/**
 * Fades what's sounding and drops it, with any notes smplr has that aren't yet due. smplr can't fade a kit's
 * samples itself: its `stop` cuts them off, which clicks.
 */
async function silence(engine: AudioEngine) {
  const ctx = engine.getContext();
  const instruments = [...engine.instrumentsRef.current.values()].map((entry) => entry.instrument);
  for (const { output } of instruments) {
    output.input.gain.setValueAtTime(1, ctx.currentTime);
    output.input.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE);
  }
  await new Promise((resolve) => window.setTimeout(resolve, FADE * 1000 + 10));
  for (const instrument of instruments) {
    instrument.stop({ time: 0 });
    instrument.output.input.gain.setValueAtTime(1, ctx.currentTime + 0.01);
  }
}

/**
 * An audio engine for one session, whose sound can be cut off. The count-in is scheduled in full when it
 * starts, and its clicks can't be cancelled one by one.
 */
function createMutableEngine(engine: AudioEngine) {
  const ctx = engine.getContext();
  const output = ctx.createGain();
  output.connect(ctx.destination);
  const sessionCtx = new Proxy(ctx, {
    get(target, key) {
      if (key === 'destination') return output;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return {
    getContext: () => sessionCtx,
    ensureRunning: async () => {
      await engine.ensureRunning();
      return sessionCtx;
    },
    mute: () => output.disconnect(),
  };
}

export interface PluginMeta {
  modeId: string;
  inputMode: string;
  loops: number;
  targetScore: number;
  performerName: string;
  turnLengthSteps: number;
  sourceTitle: string;
  result: unknown;
}

interface UsePluginSessionParams {
  audioEngine: AudioEngine;
  audioFollowCore: AudioFollowCore | null;
  state: SequencerState;
  /** Endless plays every page, from the first. */
  endless: boolean;
  isPlaying: boolean;
  stop: () => void;
  run: RunControls;
  /** Gives each track's instrument, or null for one that was already loading. */
  loadInstruments: (tracks: Track[]) => Promise<unknown[]>;
  activePreset: ActivePreset | null;
  playMode: boolean;
  setPlayMode: (mode: boolean) => void;
}

type PluginStatus = 'setup' | 'countdown' | 'running' | 'results';

export function usePluginSession({
  audioEngine,
  audioFollowCore,
  state,
  endless,
  isPlaying,
  stop,
  run,
  loadInstruments,
  activePreset,
  playMode,
  setPlayMode,
}: UsePluginSessionParams) {
  const [pluginOpen, setPluginOpen] = useState(false);
  const [selectedModeId, setSelectedModeId] = useState<string>(PRACTICE_ID);
  const [pluginSourceItem, setPluginSourceItem] = useState<{ title?: string } | null>(null);
  const [pluginStatus, setPluginStatus] = useState<PluginStatus>('setup');
  /** Whether the run has kept the person waiting for the microphone or the sounds. */
  const [pluginPreparing, setPluginPreparing] = useState(false);
  /** The count-in, once its clicks are scheduled. */
  const [pluginCountIn, setPluginCountIn] = useState<RunningCountIn | null>(null);
  const [pluginResult, setPluginResult] = useState<unknown>(null);
  const [pluginError, setPluginError] = useState('');
  /** How long the rhythm of the run lasts, once it plays. */
  const [pluginRunSeconds, setPluginRunSeconds] = useState<number | null>(null);
  const [pluginShareUrl, setPluginShareUrl] = useState('');
  const [pluginInputMode, setPluginInputMode] = useState<string>('pads');
  const [pluginLoops, setPluginLoops] = useState(1);
  const [pluginTargetScore, setPluginTargetScore] = useState(85);
  const [pluginPerformerName, setPluginPerformerName] = useState('');
  const [pluginTurnLengthSteps, setPluginTurnLengthSteps] = useState(32);

  const pluginSessionRef = useRef<SessionHandle | null>(null);
  const pluginCaptureRef = useRef<{ stop?: () => void } | null>(null);
  const pluginTimerRefs = useRef<number[]>([]);
  /** When the person hears the first step, on the audio clock. */
  const pluginReferenceTimeRef = useRef<number | null>(null);
  const muteCountInRef = useRef<(() => void) | null>(null);
  /** Pads tapped before the rhythm starts, on the audio clock. Until then it can still start late. */
  const earlyTapsRef = useRef<{ trackId: string; time: number }[]>([]);
  /** Aborts when the session ends, so whatever it was still waiting for can tell. */
  const abortRef = useRef<AbortController | null>(null);
  const restoreEditRef = useRef(false);

  // If the player leaves Pads during the run, later mode choices belong to them.
  useLayoutEffect(() => {
    if (!playMode) restoreEditRef.current = false;
  }, [playMode]);

  const selectedModePlugin = useMemo<ModePlugin | null>(
    () => getModePluginFn(selectedModeId),
    [selectedModeId]
  );

  const applyModeDefaults = useCallback((defaults: ModePlugin['defaults']) => {
    setPluginInputMode(defaults?.inputMode ?? 'pads');
    setPluginLoops(defaults?.loops ?? 1);
    setPluginTargetScore(defaults?.targetScore ?? 85);
    setPluginPerformerName(defaults?.performerName ?? '');
    setPluginTurnLengthSteps(defaults?.turnLengthSteps ?? 32);
  }, []);

  // Another mode brings its own defaults. Coming back from Stop keeps the person's settings.
  const selectMode = useCallback((modeId: string) => {
    if (modeId === selectedModeId) return;
    setSelectedModeId(modeId);
    if (pluginStatus === 'setup') applyModeDefaults(getModePluginFn(modeId)?.defaults);
  }, [applyModeDefaults, pluginStatus, selectedModeId]);

  const selectInputMode = useCallback((inputMode: string) => {
    setPluginInputMode(inputMode);
    setPluginError('');
  }, []);

  const clearPluginTimers = useCallback(() => {
    pluginTimerRefs.current.forEach((timerId) => window.clearTimeout(timerId));
    pluginTimerRefs.current = [];
  }, []);

  const silenceRef = useRef<Promise<void> | null>(null);
  const cutOff = useCallback(() => {
    silenceRef.current ??= silence(audioEngine).finally(() => { silenceRef.current = null; });
  }, [audioEngine]);

  const endSession = useCallback(() => {
    abortRef.current?.abort();
    run.release();
    setPluginRunSeconds(null);
    setPluginPreparing(false);
    setPluginCountIn(null);
    clearPluginTimers();
    muteCountInRef.current?.();
    muteCountInRef.current = null;
    pluginCaptureRef.current?.stop?.();
    pluginCaptureRef.current = null;
    pluginSessionRef.current = null;
    pluginReferenceTimeRef.current = null;
    earlyTapsRef.current = [];
    if (restoreEditRef.current) {
      restoreEditRef.current = false;
      setPlayMode(false);
    }
  }, [clearPluginTimers, run, setPlayMode]);

  const stopPluginSession = useCallback(() => {
    endSession();
    cutOff();
    setPluginStatus('setup');
  }, [cutOff, endSession]);

  const openPluginModal = useCallback((modeId: string = PRACTICE_ID, sourceItem: { title?: string } | null = null) => {
    const modePlugin = getModePluginFn(modeId) ?? getModePluginFn(PRACTICE_ID);
    if (!modePlugin) return;

    // The app hides every way here during a session. One left running would score behind the window.
    if (pluginSessionRef.current) stopPluginSession();
    setSelectedModeId(modePlugin.manifest.id);
    applyModeDefaults(modePlugin.defaults);
    setPluginResult(null);
    setPluginError('');
    setPluginShareUrl('');
    setPluginStatus('setup');
    setPluginSourceItem(sourceItem);
    setPluginOpen(true);
  }, [applyModeDefaults, stopPluginSession]);

  const closePluginModal = useCallback(() => {
    endSession();
    setPluginStatus('setup');
    setPluginOpen(false);
    if (isPlaying) stop();
  }, [endSession, isPlaying, stop]);

  const finalizePluginRun = useCallback((modeId: string) => {
    const session = pluginSessionRef.current;
    if (!session) return;

    const result = session.score();
    endSession();
    const pluginMeta: PluginMeta = {
      modeId,
      inputMode: pluginInputMode,
      loops: pluginLoops,
      targetScore: pluginTargetScore,
      performerName: pluginPerformerName,
      turnLengthSteps: pluginTurnLengthSteps,
      sourceTitle: pluginSourceItem?.title ?? activePreset?.name ?? 'Current pattern',
      result,
    };

    setPluginResult(result);
    setPluginStatus('results');
    setPluginShareUrl(
      buildShareUrl(state, window.location.origin, pluginMeta as unknown as Record<string, unknown>) ?? ''
    );
  }, [
    activePreset?.name,
    endSession,
    pluginInputMode,
    pluginLoops,
    pluginPerformerName,
    pluginSourceItem?.title,
    pluginTargetScore,
    pluginTurnLengthSteps,
    state,
  ]);

  /** Scores a pad tapped at `time` on the audio clock. */
  const scoreTap = useCallback((trackId: string, time: number) => {
    const timeSec = time - pluginReferenceTimeRef.current!;
    if (timeSec < -EARLY_TAP) return;
    pluginSessionRef.current!.recordEvent({ source: 'pad', trackId, timeSec, confidence: 1 });
  }, []);

  const handleStartPlugin = useCallback(async () => {
    if (!audioFollowCore || !selectedModePlugin) return;

    endSession();
    const abort = new AbortController();
    abortRef.current = abort;
    const ended = () => abort.signal.aborted;
    const fail = (error: unknown, message: string) => {
      if (ended()) return;
      console.error('[plugin] The run failed to start:', error);
      stopPluginSession();
      setPluginError(message);
    };
    setPluginShareUrl('');
    setPluginResult(null);
    setPluginError('');

    const sessionState = normalizeSequencerState(state);
    if (!sessionState) return;

    // Until the result shows, nothing else can play.
    run.claim(stopPluginSession);
    cutOff();

    try {
      const pages = planPages(sessionState, {
        everyPage: endless || selectedModePlugin.manifest.id === TELEPHONE_PLUGIN_ID,
        loops: Math.max(1, pluginLoops),
      });
      const sessionEngine = createMutableEngine(audioEngine);
      muteCountInRef.current = sessionEngine.mute;
      const session = audioFollowCore.createSession({
        state: sessionState,
        mode: pluginInputMode,
        pages,
        scorePolicy: DEFAULT_SCORE_POLICY,
        audioEngine: sessionEngine,
      });
      pluginSessionRef.current = session;

      setPluginStatus('countdown');
      if (pluginInputMode === 'pads' && !playMode) {
        restoreEditRef.current = true;
        setPlayMode(true);
      }

      pluginTimerRefs.current.push(window.setTimeout(() => setPluginPreparing(true), PREPARING_DELAY));
      // Get everything ready first, so that nothing comes between the count-in and the rhythm.
      if (pluginInputMode === 'audio') {
        try {
          const capture = await session.startAudioCapture();
          if (ended()) {
            capture?.stop?.();
            return;
          }
          pluginCaptureRef.current = capture;
        } catch (error) {
          fail(error, describeMicrophoneError(error));
          return;
        }
      }
      try {
        const needed = new Map(session.expectedHits.map(({ trackId, pageIndex }) => (
          [trackId, sessionState.pages[pageIndex]!.tracks.find(({ id }) => id === trackId)!]
        )));
        await waitForSounds(() => loadInstruments([...needed.values()]), abort.signal);
      } catch (error) {
        fail(error, error instanceof MissingSoundError
          ? error.message
          : 'The sounds didn’t load. Check your connection, then start again.');
        return;
      }
      if (ended()) return;

      const countIn = await session.startCountIn();
      if (ended()) return;
      clearPluginTimers();
      setPluginPreparing(false);
      const ctx = audioEngine.getContext();
      setPluginCountIn({ ...countIn, getTime: () => ctx.currentTime - getOutputDelay(ctx) - countIn.startsAt });

      // Timers can run ahead of the sound on a busy device, so ask the audio clock.
      const waitUntil = (time: number, action: () => void) => {
        const left = time - ctx.currentTime;
        if (left <= 0) action();
        else pluginTimerRefs.current.push(window.setTimeout(() => waitUntil(time, action), left * 1000));
      };
      const plannedStart = countIn.startsAt + countIn.duration;
      const startRun = () => {
        // A timer that's too late for the first step moves the whole rhythm, and the scoring with it.
        const startsAt = Math.max(plannedStart, ctx.currentTime);
        const outputDelay = getOutputDelay(ctx);
        const duration = session.getDurationSeconds();
        run.play({ state: sessionState, pages, hits: session.expectedHits, duration, startsAt, outputDelay });
        pluginReferenceTimeRef.current = startsAt + outputDelay;
        session.setReferenceTime(startsAt + outputDelay);
        earlyTapsRef.current.splice(0).forEach(({ trackId, time }) => scoreTap(trackId, time));
        setPluginStatus('running');
        setPluginRunSeconds(duration);
        waitUntil(startsAt + outputDelay + session.getEndSeconds(), () => finalizePluginRun(selectedModePlugin.manifest.id));
      };
      waitUntil(plannedStart - RHYTHM_LEAD, () => {
        try {
          startRun();
        } catch (error) {
          fail(error, START_ERROR);
        }
      });
    } catch (error) {
      fail(error, START_ERROR);
    }
  }, [
    audioEngine,
    audioFollowCore,
    clearPluginTimers,
    cutOff,
    endSession,
    endless,
    finalizePluginRun,
    loadInstruments,
    playMode,
    pluginInputMode,
    pluginLoops,
    run,
    scoreTap,
    selectedModePlugin,
    setPlayMode,
    state,
    stopPluginSession,
  ]);

  const handleRetryPlugin = useCallback(() => {
    setPluginStatus('setup');
    setPluginResult(null);
    setPluginShareUrl('');
    handleStartPlugin();
  }, [handleStartPlugin]);

  const recordPadEvent = useCallback((trackId: string) => {
    if (pluginInputMode !== 'pads' || !pluginSessionRef.current) return;
    const time = audioEngine.getContext().currentTime;
    // The refs know when the rhythm starts. The status can still say count-in on the first beat if the screen lags.
    if (pluginReferenceTimeRef.current === null) earlyTapsRef.current.push({ trackId, time });
    else scoreTap(trackId, time);
  }, [audioEngine, pluginInputMode, scoreTap]);

  const initFromSharedPayload = useCallback((pluginMeta: PluginMeta) => {
    const sharedMode = getModePluginFn(pluginMeta.modeId);
    if (!sharedMode) return;
    setSelectedModeId(sharedMode.manifest.id);
    setPluginInputMode(pluginMeta.inputMode || sharedMode.defaults?.inputMode || 'pads');
    setPluginLoops(pluginMeta.loops || sharedMode.defaults?.loops || 1);
    setPluginTargetScore(pluginMeta.targetScore || sharedMode.defaults?.targetScore || 85);
    setPluginPerformerName(pluginMeta.performerName || '');
    setPluginTurnLengthSteps(pluginMeta.turnLengthSteps || sharedMode.defaults?.turnLengthSteps || 32);
    setPluginResult(pluginMeta.result ?? null);
    setPluginStatus(pluginMeta.result ? 'results' : 'setup');
    setPluginSourceItem(null);
    setPluginOpen(true);
  }, []);

  // Cleanup on unmount
  useEffect(() => endSession, [endSession]);

  return {
    pluginOpen,
    selectedModeId,
    pluginSourceItem,
    pluginStatus,
    pluginPreparing,
    pluginCountIn,
    pluginResult,
    pluginError,
    pluginRunSeconds,
    pluginShareUrl,
    pluginInputMode,
    pluginLoops,
    pluginTargetScore,
    pluginPerformerName,
    pluginTurnLengthSteps,
    selectedModePlugin,
    setSelectedModeId: selectMode,
    setPluginInputMode: selectInputMode,
    setPluginLoops,
    setPluginTargetScore,
    setPluginPerformerName,
    setPluginTurnLengthSteps,
    openPluginModal,
    closePluginModal,
    stopPluginSession,
    handleStartPlugin,
    handleRetryPlugin,
    recordPadEvent,
    initFromSharedPayload,
  };
}
