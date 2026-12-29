import type { SequencerState } from '../state/sequencerReducer.js';

export interface CountIn {
  /** Each number that's said and clicked, in seconds from the first one. `accent` marks the first of a bar. */
  counts: { number: number; time: number; accent: boolean }[];
  /** The length of a felt beat, in seconds. */
  beat: number;
  /** Exactly two bars, in seconds. */
  duration: number;
}

export interface Count {
  /** Its place among the counts. */
  index: number;
  number: number;
  /** Its beat is over and nothing has been counted since. */
  resting: boolean;
  last: boolean;
}

/**
 * Two bars. The last one counts every beat people feel. The first goes at half that speed if there are four, and
 * otherwise only says 1. 6/8 and 12/8 are felt in dotted beats, the other meters in their own.
 */
export function planCountIn({ bpm, beatsPerBar, noteValue }: Pick<SequencerState, 'bpm' | 'beatsPerBar' | 'noteValue'>): CountIn {
  const isDotted = noteValue === '1/8' && beatsPerBar > 3 && beatsPerBar % 3 === 0;
  const beats = isDotted ? beatsPerBar / 3 : beatsPerBar;
  const beat = (60 / bpm) * (isDotted ? 3 : 1);
  const firstBar = beats === 4 ? [0, 2] : [0];
  const lastBar = Array.from({ length: beats }, (_, index) => index);
  const say = (atBeat: number, index: number, bar: number) => (
    { number: index + 1, time: (bar * beats + atBeat) * beat, accent: index === 0 }
  );
  return {
    counts: [
      ...firstBar.map((atBeat, index) => say(atBeat, index, 0)),
      ...lastBar.map((atBeat, index) => say(atBeat, index, 1)),
    ],
    beat,
    duration: 2 * beats * beat,
  };
}

/** What the count is at, `time` seconds after its first click, or null before and after it. */
export function countAt({ counts, beat, duration }: CountIn, time: number): Count | null {
  const index = counts.filter((count) => count.time <= time).length - 1;
  const count = counts[index];
  if (!count || time >= duration) return null;
  return { index, number: count.number, resting: time >= count.time + beat, last: index === counts.length - 1 };
}
