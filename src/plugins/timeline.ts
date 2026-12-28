import { NOTE_VALUES } from '../state/sequencerReducer.js';
import { effectiveStep } from '../util/stepHelpers.js';
import type { SequencerState, Step } from '../state/sequencerReducer.js';

const effectiveStepFn = effectiveStep as (s: Step) => number | number[];

export interface ScorePolicy {
  perfectMs: number;
  greatMs: number;
  okMs: number;
  missMs: number;
  extraPenalty: number;
}

export const DEFAULT_SCORE_POLICY: ScorePolicy = {
  perfectMs: 25,
  greatMs: 50,
  okMs: 100,
  missMs: 150,
  extraPenalty: 10,
};

/** How far Humanize at 100% moves a note, in seconds. The same as in `useTransport`. */
const MAX_HUMANIZE = 0.03;

interface TimingValues {
  beatNv: (typeof NOTE_VALUES)[number];
  stepNv: (typeof NOTE_VALUES)[number];
  stepsPerBeat: number;
  stepDuration: number;
}

function getTimingValues(state: SequencerState): TimingValues {
  const beatNv = NOTE_VALUES.find((n) => n.key === state.noteValue) ?? NOTE_VALUES[3];
  const stepNv = NOTE_VALUES.find((n) => n.key === state.stepValue) ?? beatNv;
  const stepsPerBeat = beatNv.beatsPerStep / stepNv.beatsPerStep;
  const stepDuration = 60 / ((state.bpm || 120) * stepsPerBeat);
  return { beatNv, stepNv, stepsPerBeat, stepDuration };
}

function getSwingOffsetMs(state: SequencerState, stepIndex: number, stepsPerBeat: number, stepDuration: number): number {
  if ((state.swing || 0) <= 0) return 0;

  const swingTarget = state.swingTarget || '8th';
  let applySwing = false;
  if (swingTarget === '8th') {
    applySwing = stepIndex % 2 === 1;
  } else if (stepsPerBeat >= 4) {
    const posInBeat = stepIndex % stepsPerBeat;
    applySwing = posInBeat % 2 === 1;
  }

  if (!applySwing) return 0;
  return stepDuration * ((state.swing / 100) * 0.5);
}

export function getSequenceDurationSeconds(state: SequencerState, turns = state.pages.length): number {
  const { stepDuration } = getTimingValues(state);
  return turns * state.stepsPerPage * stepDuration;
}

/** The pages a run plays, in order. It plays them, and scores them, from this one list. */
export function planPages(
  { pages, currentPageIndex, chainMode }: Pick<SequencerState, 'pages' | 'currentPageIndex' | 'chainMode'>,
  { everyPage, loops }: { everyPage: boolean; loops: number },
): number[] {
  const all = pages.map((_, index) => index);
  const start = all.includes(currentPageIndex) ? currentPageIndex : 0;
  let loop = [start];
  if (everyPage) loop = all;
  else if (chainMode) loop = [...all.slice(start), ...all.slice(0, start)];
  return Array.from({ length: loops }, () => loop).flat();
}

export interface ExpectedHit {
  id: string;
  trackId: string;
  pageIndex: number;
  stepIndex: number;
  subStepIndex: number | null;
  velocity: number;
  timeSec: number;
}

/** Every note the pages play, in the order it's heard. Humanize moves the notes here, so what plays is what counts. */
export function buildExpectedHits(state: SequencerState, pages: number[]): ExpectedHit[] {
  const { stepsPerBeat, stepDuration } = getTimingValues(state);
  const pageDuration = getSequenceDurationSeconds(state, 1);
  const maxJitter = ((state.humanize || 0) / 100) * MAX_HUMANIZE;
  const expectedHits: ExpectedHit[] = [];

  pages.forEach((pageIndex, turn) => {
    const tracks = state.pages[pageIndex]?.tracks ?? [];
    const hasSolo = tracks.some((track) => track.solo);

    for (const track of tracks) {
      if (track.mute || (hasSolo && !track.solo)) continue;

      track.steps.slice(0, state.stepsPerPage).forEach((rawStep, stepIndex) => {
        const stepData = effectiveStepFn(rawStep);
        const stepOffset = turn * pageDuration + stepIndex * stepDuration
          + getSwingOffsetMs(state, stepIndex, stepsPerBeat, stepDuration);
        const add = (velocity: number, subStepIndex: number | null, offset: number) => {
          if (velocity <= 0) return;
          const jitter = (Math.random() * 2 - 1) * maxJitter;
          expectedHits.push({
            id: [turn, pageIndex, track.id, stepIndex, ...(subStepIndex === null ? [] : [subStepIndex])].join('-'),
            trackId: track.id,
            pageIndex,
            stepIndex,
            subStepIndex,
            velocity,
            timeSec: Math.max(0, stepOffset + offset + jitter),
          });
        };

        if (Array.isArray(stepData)) {
          stepData.forEach((velocity, index) => add(velocity, index, index * (stepDuration / stepData.length)));
        } else {
          add(stepData, null, 0);
        }
      });
    }
  });

  return expectedHits.sort((a, b) => a.timeSec - b.timeSec);
}

export interface PerformanceEvent {
  source: 'pad' | 'audio';
  trackId: string | null;
  timeSec: number;
  confidence: number;
}

type Rating = 'perfect' | 'great' | 'ok' | 'late';

export interface MatchEntry {
  expectedHit: ExpectedHit;
  event: PerformanceEvent;
  rating: Rating;
  offsetMs: number;
}

interface TrackMetricBucket {
  matched: number;
  misses: number;
  extras: number;
  perfect: number;
  great: number;
  ok: number;
}

export interface ScoreResult {
  totalScore: number;
  maxScore: number;
  accuracy: number;
  matches: MatchEntry[];
  misses: ExpectedHit[];
  extras: PerformanceEvent[];
  perTrack: Record<string, TrackMetricBucket>;
}

interface ScorePerformanceOptions {
  expectedHits: ExpectedHit[];
  performanceEvents: PerformanceEvent[];
  scorePolicy?: ScorePolicy;
  allowAnyTrack?: boolean;
}

export function scorePerformance({
  expectedHits,
  performanceEvents,
  scorePolicy = DEFAULT_SCORE_POLICY,
  allowAnyTrack = false,
}: ScorePerformanceOptions): ScoreResult {
  const unmatchedEvents: PerformanceEvent[] = performanceEvents.map((event) => ({ ...event }));
  const matches: MatchEntry[] = [];
  const misses: ExpectedHit[] = [];
  const perTrack = new Map<string, TrackMetricBucket>();
  let totalScore = 0;

  function addTrackMetric(trackId: string, key: keyof TrackMetricBucket): void {
    const bucket = perTrack.get(trackId) ?? {
      matched: 0,
      misses: 0,
      extras: 0,
      perfect: 0,
      great: 0,
      ok: 0,
    };
    bucket[key] += 1;
    perTrack.set(trackId, bucket);
  }

  expectedHits.forEach((expectedHit) => {
    let bestIndex = -1;
    let bestOffsetMs = Number.POSITIVE_INFINITY;

    unmatchedEvents.forEach((event, index) => {
      if (!allowAnyTrack && event.trackId !== expectedHit.trackId) return;
      const offsetMs = Math.abs((event.timeSec - expectedHit.timeSec) * 1000);
      if (offsetMs < bestOffsetMs) {
        bestOffsetMs = offsetMs;
        bestIndex = index;
      }
    });

    if (bestIndex === -1 || bestOffsetMs > scorePolicy.missMs) {
      misses.push(expectedHit);
      addTrackMetric(expectedHit.trackId, 'misses');
      return;
    }

    const event = unmatchedEvents.splice(bestIndex, 1)[0]!;
    const signedOffsetMs = (event.timeSec - expectedHit.timeSec) * 1000;
    let rating: Rating = 'ok';
    let score = 50;

    if (bestOffsetMs <= scorePolicy.perfectMs) {
      rating = 'perfect';
      score = 100;
    } else if (bestOffsetMs <= scorePolicy.greatMs) {
      rating = 'great';
      score = 75;
    } else if (bestOffsetMs <= scorePolicy.okMs) {
      rating = 'ok';
      score = 50;
    } else {
      rating = 'late';
      score = 25;
    }

    matches.push({ expectedHit, event, rating, offsetMs: signedOffsetMs });
    totalScore += score;
    addTrackMetric(expectedHit.trackId, 'matched');
    addTrackMetric(expectedHit.trackId, rating === 'late' ? 'ok' : rating);
  });

  const extras = unmatchedEvents;
  extras.forEach((event) => {
    totalScore -= scorePolicy.extraPenalty;
    addTrackMetric(event.trackId ?? 'any', 'extras');
  });

  const maxScore = expectedHits.length * 100;
  const accuracy = maxScore > 0 ? Math.max(0, Math.round((totalScore / maxScore) * 100)) : 0;

  return {
    totalScore,
    maxScore,
    accuracy,
    matches,
    misses,
    extras,
    perTrack: Object.fromEntries(perTrack.entries()),
  };
}
