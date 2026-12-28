import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeSequencerState } from './normalizeSequencerState.js';
import { buildShareUrl } from './shareCodec.js';
import { getModePlugin, PRACTICE_PLUGIN_ID } from '../plugins/modePlugins.js';
import { DEFAULT_SCORE_POLICY } from '../plugins/timeline.js';
import type { AudioEngineApi } from '../audio/useAudioEngine.js';
import type { SequencerState, Page } from './sequencerReducer.js';
import type { ActivePreset } from './useLibraryActions.js';

// Plugin runtime + audio engine types stay loose until phase 2 / phase 4.
type ModePlugin = {
  manifest: { id: string };
  defaults?: {
    inputMode?: string;
    loops?: number;
    targetScore?: number;
    performerName?: string;
    turnLengthSteps?: number;
    countInBars?: number;
  };
};
const getModePluginFn = getModePlugin as (id: string) => ModePlugin | null;
const PRACTICE_ID = PRACTICE_PLUGIN_ID as string;

type AudioEngine = Pick<AudioEngineApi, 'ensureRunning' | 'getContext' | 'instrumentsRef'>;

interface SessionHandle {
  startCountIn: (bars: number) => Promise<number>;
  startAudioCapture: () => Promise<{ stop?: () => void }>;
  recordEvent: (event: { source: string; trackId: string; timeSec: number; confidence: number }) => void;
  setReferenceTime?: (time: number) => void;
  getDurationSeconds: () => number;
  score: () => unknown;
}

interface AudioFollowCore {
  createSession: (opts: {
    state: SequencerState;
    mode: string;
    trackIds: string[] | null;
    loops: number;
    scorePolicy: typeof DEFAULT_SCORE_POLICY;
    audioEngine: Pick<AudioEngine, 'ensureRunning' | 'getContext'>;
  }) => SessionHandle;
}

/** `useTransport` submits each step this long before it sounds, in seconds, the first one included. */
const RHYTHM_LEAD = 0.1;
/** `useTransport` looks for steps to submit this often, in seconds. */
const RHYTHM_TICK = 0.025;
/** In seconds. */
const FADE = 0.03;

/**
 * Fades what's sounding and drops it, with any notes submitted but not yet due. smplr can't fade a kit's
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
  currentPage: Page | undefined;
  isPlaying: boolean;
  stop: () => void;
  handlePlay: () => Promise<void> | void;
  activePreset: ActivePreset | null;
  setPlayMode: (mode: boolean) => void;
}

type PluginStatus = 'setup' | 'countdown' | 'running' | 'results';

export function usePluginSession({
  audioEngine,
  audioFollowCore,
  state,
  currentPage,
  isPlaying,
  stop,
  handlePlay,
  activePreset,
  setPlayMode,
}: UsePluginSessionParams) {
  const [pluginOpen, setPluginOpen] = useState(false);
  const [selectedModeId, setSelectedModeId] = useState<string>(PRACTICE_ID);
  const [pluginSourceItem, setPluginSourceItem] = useState<{ title?: string } | null>(null);
  const [pluginStatus, setPluginStatus] = useState<PluginStatus>('setup');
  const [pluginCountdown, setPluginCountdown] = useState(0);
  const [pluginResult, setPluginResult] = useState<unknown>(null);
  const [pluginShareUrl, setPluginShareUrl] = useState('');
  const [pluginInputMode, setPluginInputMode] = useState<string>('pads');
  const [pluginLoops, setPluginLoops] = useState(1);
  const [pluginTargetScore, setPluginTargetScore] = useState(85);
  const [pluginPerformerName, setPluginPerformerName] = useState('');
  const [pluginTurnLengthSteps, setPluginTurnLengthSteps] = useState(32);

  const pluginSessionRef = useRef<SessionHandle | null>(null);
  const pluginCaptureRef = useRef<{ stop?: () => void } | null>(null);
  const pluginTimerRefs = useRef<number[]>([]);
  const pluginReferenceTimeRef = useRef(0);
  const muteCountInRef = useRef<(() => void) | null>(null);
  /** Goes up when a session ends early, so whatever it was still waiting for can tell. */
  const sessionIdRef = useRef(0);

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

  const clearPluginTimers = useCallback(() => {
    pluginTimerRefs.current.forEach((timerId) => window.clearTimeout(timerId));
    pluginTimerRefs.current = [];
  }, []);

  const isPlayingRef = useRef(isPlaying);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  const silenceRef = useRef<Promise<void> | null>(null);
  const stopRhythm = useCallback(() => {
    stop();
    silenceRef.current ??= silence(audioEngine).finally(() => { silenceRef.current = null; });
    return silenceRef.current;
  }, [audioEngine, stop]);

  const endSession = useCallback(() => {
    sessionIdRef.current += 1;
    clearPluginTimers();
    muteCountInRef.current?.();
    muteCountInRef.current = null;
    pluginCaptureRef.current?.stop?.();
    pluginCaptureRef.current = null;
    pluginSessionRef.current = null;
    pluginReferenceTimeRef.current = 0;
  }, [clearPluginTimers]);

  const stopPluginSession = useCallback(() => {
    endSession();
    void stopRhythm();
    setPluginStatus('setup');
    setPluginCountdown(0);
  }, [endSession, stopRhythm]);

  const openPluginModal = useCallback((modeId: string = PRACTICE_ID, sourceItem: { title?: string } | null = null) => {
    const modePlugin = getModePluginFn(modeId) ?? getModePluginFn(PRACTICE_ID);
    if (!modePlugin) return;

    // The Plugins button and the library can be reached during a session.
    if (pluginSessionRef.current) stopPluginSession();
    setSelectedModeId(modePlugin.manifest.id);
    applyModeDefaults(modePlugin.defaults);
    setPluginResult(null);
    setPluginShareUrl('');
    setPluginCountdown(0);
    setPluginStatus('setup');
    setPluginSourceItem(sourceItem);
    setPluginOpen(true);
  }, [applyModeDefaults, stopPluginSession]);

  const closePluginModal = useCallback(() => {
    endSession();
    setPluginStatus('setup');
    setPluginCountdown(0);
    setPluginOpen(false);
    if (isPlaying) stop();
  }, [endSession, isPlaying, stop]);

  const finalizePluginRun = useCallback((modeId: string) => {
    const session = pluginSessionRef.current;
    if (!session) return;

    pluginCaptureRef.current?.stop?.();
    pluginCaptureRef.current = null;

    const result = session.score();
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
    setPluginCountdown(0);
    setPluginShareUrl(
      buildShareUrl(state, window.location.origin, pluginMeta as unknown as Record<string, unknown>) ?? ''
    );
    pluginSessionRef.current = null;
    pluginReferenceTimeRef.current = 0;
  }, [
    activePreset?.name,
    pluginInputMode,
    pluginLoops,
    pluginPerformerName,
    pluginSourceItem?.title,
    pluginTargetScore,
    pluginTurnLengthSteps,
    state,
  ]);

  const handleStartPlugin = useCallback(async () => {
    if (!audioFollowCore || !selectedModePlugin) return;

    endSession();
    const sessionId = sessionIdRef.current;
    const ended = () => sessionIdRef.current !== sessionId;
    setPluginShareUrl('');
    setPluginResult(null);

    const sessionState = normalizeSequencerState(state);
    if (!sessionState) return;

    void stopRhythm();

    const sessionEngine = createMutableEngine(audioEngine);
    muteCountInRef.current = sessionEngine.mute;
    const session = audioFollowCore.createSession({
      state: sessionState,
      mode: pluginInputMode,
      trackIds: currentPage?.tracks?.filter((track) => !track.mute).map((track) => track.id) ?? null,
      loops: pluginLoops,
      scorePolicy: DEFAULT_SCORE_POLICY,
      audioEngine: sessionEngine,
    });
    pluginSessionRef.current = session;

    const countInBeats = (selectedModePlugin.defaults?.countInBars ?? 1) * (state.beatsPerBar || 4);
    setPluginCountdown(countInBeats);
    setPluginStatus('countdown');
    if (pluginInputMode === 'pads') {
      setPlayMode(true);
    }

    for (let beat = countInBeats - 1; beat >= 1; beat -= 1) {
      const timerId = window.setTimeout(() => {
        setPluginCountdown(beat);
      }, (countInBeats - beat) * (60 / state.bpm) * 1000);
      pluginTimerRefs.current.push(timerId);
    }

    const countInDuration = await session.startCountIn(selectedModePlugin.defaults?.countInBars ?? 1);
    if (ended()) return;
    const startTimerId = window.setTimeout(async () => {
      setPluginStatus('running');
      const ctx = await audioEngine.ensureRunning();
      if (ended()) return;
      const setReferenceTime = (time: number) => {
        pluginReferenceTimeRef.current = time;
        session.setReferenceTime?.(time);
      };
      setReferenceTime(ctx.currentTime);

      if (pluginInputMode === 'audio') {
        const capture = await session.startAudioCapture();
        if (ended()) {
          capture?.stop?.();
          return;
        }
        pluginCaptureRef.current = capture;
      }

      // Play and Space work during the count-in, so the groove may be playing. Either way, start from the top.
      if (isPlayingRef.current) await stopRhythm();
      else stop();
      if (ended()) return;
      await handlePlay();
      if (ended()) {
        void stopRhythm();
        return;
      }
      const startsAt = ctx.currentTime + RHYTHM_LEAD;
      setReferenceTime(startsAt);

      const duration = session.getDurationSeconds();
      const endsAt = startsAt + duration;
      const stepDuration = duration / (sessionState.pages.length * sessionState.stepsPerPage * pluginLoops);
      const nextLoopSubmittedAt = endsAt - RHYTHM_LEAD;
      // Halfway between submitting the last step and the next loop's first. 75 ms is enough for a late timer.
      const margin = Math.min(0.075, Math.max(0, stepDuration - RHYTHM_TICK) / 2);
      // Timers can run ahead of the sound on a busy device, so ask the audio clock.
      const whenSoundReaches = (time: number, action: () => void) => {
        const left = time - ctx.currentTime;
        if (left <= 0) action();
        else pluginTimerRefs.current.push(window.setTimeout(() => whenSoundReaches(time, action), left * 1000));
      };
      whenSoundReaches(nextLoopSubmittedAt - margin, () => {
        // In time, the last notes can ring out. A timer that's later still has to take the next loop back.
        if (ctx.currentTime < nextLoopSubmittedAt) stop();
        else void stopRhythm();
      });
      whenSoundReaches(endsAt + 0.02, () => finalizePluginRun(selectedModePlugin.manifest.id));
    }, countInDuration * 1000);

    pluginTimerRefs.current.push(startTimerId);
  }, [
    audioEngine,
    audioFollowCore,
    currentPage?.tracks,
    endSession,
    finalizePluginRun,
    handlePlay,
    pluginInputMode,
    pluginLoops,
    selectedModePlugin,
    setPlayMode,
    state,
    stop,
    stopRhythm,
  ]);

  const handleRetryPlugin = useCallback(() => {
    setPluginStatus('setup');
    setPluginResult(null);
    setPluginShareUrl('');
    handleStartPlugin();
  }, [handleStartPlugin]);

  const recordPadEvent = useCallback((trackId: string) => {
    if (pluginStatus !== 'running' || pluginInputMode !== 'pads' || !pluginSessionRef.current) return;
    const ctx = audioEngine.getContext();
    pluginSessionRef.current.recordEvent({
      source: 'pad',
      trackId,
      timeSec: ctx.currentTime - pluginReferenceTimeRef.current,
      confidence: 1,
    });
  }, [audioEngine, pluginInputMode, pluginStatus]);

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
    pluginCountdown,
    pluginResult,
    pluginShareUrl,
    pluginInputMode,
    pluginLoops,
    pluginTargetScore,
    pluginPerformerName,
    pluginTurnLengthSteps,
    selectedModePlugin,
    setSelectedModeId: selectMode,
    setPluginInputMode,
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
