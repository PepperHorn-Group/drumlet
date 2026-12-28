import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { AudioEngineApi } from '../audio/useAudioEngine.js';
import { useTransport, type TransportApi } from '../audio/useTransport.js';
import type { ExpectedHit } from '../plugins/timeline.js';
import type { SequencerState } from './sequencerReducer.js';

/** How far ahead notes are submitted, in seconds, and how often, in ms. The same as in `useTransport`. */
const LOOKAHEAD = 0.1;
const SCHEDULE_INTERVAL = 25;
/** smplr keeps notes further ahead than 0.2 s in a queue of its own, which nothing can clear. They wait here instead. */
const SUBMIT_AHEAD = 0.15;

export interface Rhythm {
  state: SequencerState;
  /** The pages it plays, in order. */
  pages: number[];
  /** Every note it plays, in the order they're heard. */
  hits: ExpectedHit[];
  duration: number;
  /** When its first step plays, on the audio clock. */
  startsAt: number;
  /** How long after that the person hears it. */
  outputDelay: number;
}

export interface RunControls {
  /** Stops the groove and keeps Play, Space and seeking away from it. `onStop` is what Stop does from now on. */
  claim: (onStop: () => void) => void;
  isClaimed: () => boolean;
  play: (rhythm: Rhythm) => void;
  /** Stops the rhythm and gives the transport back. */
  release: () => void;
}

/** The app's transport, which a challenge can take over for its count-in and its run. */
export function useRunTransport(
  stateRef: MutableRefObject<SequencerState>,
  audioEngine: AudioEngineApi,
  /** Called when a challenge takes the transport, and when it gives it back. */
  onClaimChange: (claimed: boolean) => void,
): TransportApi & { run: RunControls } {
  const { getContext, triggerNote } = audioEngine;

  const waitingRef = useRef(new Set<number>());
  const submitNote = useCallback<AudioEngineApi['triggerNote']>((track, velocity, time, velMode) => {
    const early = time - getContext().currentTime - SUBMIT_AHEAD;
    if (early <= 0) {
      triggerNote(track, velocity, time, velMode);
      return;
    }
    const timer = window.setTimeout(() => {
      waitingRef.current.delete(timer);
      submitNote(track, velocity, time, velMode);
    }, early * 1000);
    waitingRef.current.add(timer);
  }, [getContext, triggerNote]);
  const engine = useMemo(() => ({ ...audioEngine, triggerNote: submitNote }), [audioEngine, submitNote]);

  const transport = useTransport(stateRef, engine);
  const { play, seek, stop, toggle } = transport;

  const onStopRef = useRef<(() => void) | null>(null);
  const endsAtRef = useRef(Infinity);
  const endRhythmRef = useRef<(() => void) | null>(null);
  const [rhythm, setRhythm] = useState<Rhythm | null>(null);
  const [runStep, setRunStep] = useState(-1);

  const dropWaitingNotes = useCallback(() => {
    waitingRef.current.forEach((timer) => window.clearTimeout(timer));
    waitingRef.current.clear();
  }, []);

  const run = useMemo<RunControls>(() => ({
    claim(onStop) {
      onStopRef.current = onStop;
      stop();
      dropWaitingNotes();
      onClaimChange(true);
    },
    isClaimed: () => onStopRef.current !== null,
    play(next) {
      const { state, pages, hits, duration, startsAt, outputDelay } = next;
      const steps = pages.length * state.stepsPerPage;
      let submitted = 0;
      const submit = () => {
        const until = getContext().currentTime + LOOKAHEAD;
        for (; submitted < hits.length && startsAt + hits[submitted]!.timeSec < until; submitted += 1) {
          const hit = hits[submitted]!;
          const track = state.pages[hit.pageIndex]!.tracks.find(({ id }) => id === hit.trackId)!;
          // Muting a track silences it. It's still scored.
          if (stateRef.current.pages[hit.pageIndex]?.tracks.find(({ id }) => id === hit.trackId)?.mute) continue;
          triggerNote(track, hit.velocity, startsAt + hit.timeSec, track.velMode);
        }
      };

      const firstPage = stateRef.current.currentPageIndex;
      const showPage = (page: number) => stateRef.current._onPageAdvance?.(page);
      let frame = 0;
      const draw = () => {
        const heard = getContext().currentTime - startsAt - outputDelay;
        const step = Math.min(Math.floor((heard / duration) * steps), steps - 1);
        setRunStep(Math.max(-1, step));
        const page = pages[Math.floor(Math.max(0, step) / state.stepsPerPage)]!;
        // Endless shows every page at once.
        if (stateRef.current.playMode !== 'groove' && page !== stateRef.current.currentPageIndex) showPage(page);
        frame = requestAnimationFrame(draw);
      };

      endsAtRef.current = startsAt + duration;
      setRhythm(next);
      submit();
      const timer = window.setInterval(submit, SCHEDULE_INTERVAL);
      frame = requestAnimationFrame(draw);
      endRhythmRef.current = () => {
        window.clearInterval(timer);
        cancelAnimationFrame(frame);
        setRhythm(null);
        setRunStep(-1);
        // Retry starts from the same page.
        showPage(firstPage);
      };
    },
    release() {
      endRhythmRef.current?.();
      endRhythmRef.current = null;
      endsAtRef.current = Infinity;
      onStopRef.current = null;
      onClaimChange(false);
    },
  }), [dropWaitingNotes, getContext, onClaimChange, stateRef, stop, triggerNote]);

  useEffect(() => () => {
    dropWaitingNotes();
    endRhythmRef.current?.();
  }, [dropWaitingNotes]);

  const controls = useMemo(() => ({
    play: async () => { if (!run.isClaimed()) await play(); },
    seek: (step: number) => { if (!run.isClaimed()) seek(step); },
    stop: () => (onStopRef.current ?? stop)(),
    toggle: () => {
      if (!run.isClaimed()) toggle();
      // In the count-in there's nothing to stop yet, and after the last step the score is on its way.
      else if (endRhythmRef.current && getContext().currentTime < endsAtRef.current) onStopRef.current?.();
    },
  }), [getContext, play, run, seek, stop, toggle]);

  if (!rhythm) return { ...transport, ...controls, run };
  const { state, pages } = rhythm;
  const currentPlayPage = runStep < 0 ? -1 : pages[Math.floor(runStep / state.stepsPerPage)]!;
  const currentStep = runStep < 0 ? -1 : runStep % state.stepsPerPage;
  return {
    ...controls,
    run,
    isPlaying: true,
    currentPlayPage,
    currentStep,
    currentGlobalStep: runStep < 0 ? -1 : currentPlayPage * state.stepsPerPage + currentStep,
  };
}
