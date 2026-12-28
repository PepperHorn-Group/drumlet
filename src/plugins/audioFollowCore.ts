import {
  buildExpectedHits,
  scorePerformance,
  DEFAULT_SCORE_POLICY,
  getSequenceDurationSeconds,
} from './timeline.js';
import type { ExpectedHit, PerformanceEvent, ScorePolicy, ScoreResult } from './timeline.js';
import { planCountIn, type CountIn } from './countIn.js';
import type { SequencerState } from '../state/sequencerReducer.js';
import type { CapabilityPlugin } from './runtime.js';

/** Time to schedule the first click before it sounds, in seconds. */
const CLICK_LEAD = 0.1;

interface AudioEngine {
  ensureRunning: () => Promise<AudioContext>;
  getContext: () => AudioContext;
}

function createMetronomeClick(ctx: AudioContext, when: number, accent: boolean): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = accent ? 1320 : 880;
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.2 : 0.12, when + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.1);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(when);
  oscillator.stop(when + 0.12);
}

interface AudioInputHandle {
  stop: () => void;
}

async function createBasicAudioInput(
  audioEngine: AudioEngine,
  onEvent: (event: PerformanceEvent) => void,
  getReferenceTimeSec: () => number | null,
): Promise<AudioInputHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = await audioEngine.ensureRunning();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const samples = new Float32Array(analyser.fftSize);
  let rafId: number | null = null;
  let lastOnsetAt = -1;

  const tick = (): void => {
    analyser.getFloatTimeDomainData(samples);
    let energy = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const sample = samples[i] ?? 0;
      energy += sample * sample;
    }
    const rms = Math.sqrt(energy / samples.length);
    const now = ctx.currentTime;
    const referenceTimeSec = getReferenceTimeSec();
    if (referenceTimeSec !== null && rms > 0.12 && (lastOnsetAt < 0 || now - lastOnsetAt > 0.09)) {
      lastOnsetAt = now;
      onEvent({
        source: 'audio',
        trackId: null,
        timeSec: now - referenceTimeSec,
        confidence: Math.min(1, rms * 4),
      });
    }
    rafId = requestAnimationFrame(tick);
  };

  tick();

  return {
    stop(): void {
      if (rafId) cancelAnimationFrame(rafId);
      source.disconnect();
      analyser.disconnect();
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}

export interface CreateSessionOptions {
  state: SequencerState;
  mode: string;
  /** The pages to play, in order. See `planPages`. */
  pages: number[];
  scorePolicy?: ScorePolicy;
  audioEngine: AudioEngine;
}

export interface AudioFollowSession {
  expectedHits: ExpectedHit[];
  getDurationSeconds: () => number;
  /** When it's too late for any more hits to count. */
  getEndSeconds: () => number;
  /** Schedules the clicks. `startsAt` is when the first one plays, on the audio clock. */
  startCountIn: () => Promise<CountIn & { startsAt: number }>;
  recordEvent: (event: PerformanceEvent) => void;
  /** Sets when the first step is heard. The microphone isn't listened to until then. */
  setReferenceTime: (referenceTime: number) => void;
  startAudioCapture: () => Promise<AudioInputHandle | null>;
  score: () => ScoreResult;
  getPerformanceEvents: () => PerformanceEvent[];
}

export const audioFollowCorePlugin: CapabilityPlugin & {
  createSession: (opts: CreateSessionOptions) => AudioFollowSession;
} = {
  manifest: {
    id: 'audio-follow-core',
    name: 'Audio Follow Core',
    version: '0.1.0',
    kind: 'capability',
    capabilities: ['input.pads', 'input.audio', 'results.scoring'],
    commercial: false,
    licenseTier: 'core',
  },
  createSession({
    state,
    mode,
    pages,
    scorePolicy = DEFAULT_SCORE_POLICY,
    audioEngine,
  }: CreateSessionOptions): AudioFollowSession {
    const expectedHits = buildExpectedHits(state, pages);
    const performanceEvents: PerformanceEvent[] = [];
    let referenceTimeSec: number | null = null;
    // A track can have another id on each page, but it keeps its row, and so its pad.
    const firstPageIds = new Map(state.pages.flatMap((page) => (
      page.tracks.map((track, row) => [track.id, state.pages[0]?.tracks[row]?.id ?? track.id] as const)
    )));
    const byRow = <T extends { trackId: string | null }>(hit: T): T => (
      { ...hit, trackId: hit.trackId && (firstPageIds.get(hit.trackId) ?? hit.trackId) }
    );

    return {
      expectedHits,
      getDurationSeconds(): number {
        return getSequenceDurationSeconds(state, pages.length);
      },
      getEndSeconds(): number {
        const lastHit = expectedHits.at(-1)?.timeSec ?? 0;
        return Math.max(getSequenceDurationSeconds(state, pages.length), lastHit + scorePolicy.missMs / 1000);
      },
      async startCountIn() {
        const ctx = await audioEngine.ensureRunning();
        const startsAt = ctx.currentTime + CLICK_LEAD;
        const countIn = planCountIn(state);
        for (const { time, accent } of countIn.counts) createMetronomeClick(ctx, startsAt + time, accent);
        return { ...countIn, startsAt };
      },
      recordEvent(event: PerformanceEvent): void {
        performanceEvents.push(event);
      },
      setReferenceTime(referenceTime: number): void {
        referenceTimeSec = referenceTime;
      },
      async startAudioCapture(): Promise<AudioInputHandle | null> {
        if (mode !== 'audio') return null;
        return createBasicAudioInput(audioEngine, (event) => {
          performanceEvents.push(event);
        }, () => referenceTimeSec);
      },
      score(): ScoreResult {
        return scorePerformance({
          expectedHits: expectedHits.map(byRow),
          performanceEvents: performanceEvents.map(byRow),
          scorePolicy,
          allowAnyTrack: mode === 'audio',
        });
      },
      getPerformanceEvents(): PerformanceEvent[] {
        return performanceEvents.slice();
      },
    };
  },
};
