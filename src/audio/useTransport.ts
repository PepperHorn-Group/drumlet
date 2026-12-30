// SPDX-License-Identifier: MIT
import { useRef, useState, useCallback, useEffect, type MutableRefObject } from 'react';
import { NOTE_VALUES } from '../state/sequencerReducer.js';
import type { Page, SequencerState } from '../state/sequencerReducer.js';
import { effectiveStep } from '../util/stepHelpers.js';
import type { AudioEngineApi } from './useAudioEngine.js';
import { advancePosition, fromGlobalStep, toGlobalStep, type PlayMode } from './playPosition.js';

const LOOKAHEAD = 0.1; // seconds
const SCHEDULE_INTERVAL = 25; // ms

export interface TransportApi {
  isPlaying: boolean;
  currentStep: number;
  currentGlobalStep: number;
  currentPlayPage: number;
  /** The id that page had when its step was scheduled. Pages can move before the step is heard. */
  currentPageId?: string;
  seek: (globalStep: number) => void;
  play: () => Promise<void>;
  stop: () => void;
  toggle: () => void;
}

type Position = ReturnType<typeof fromGlobalStep>;
type VisualPosition = Position & { globalStep: number; id?: string };

function toVisualPosition(pos: Position, { stepsPerPage, pages }: SequencerState): VisualPosition {
  return { ...pos, globalStep: toGlobalStep(pos.page, pos.step, stepsPerPage), id: pages[pos.page]?.id };
}

/** Where the page with this id is now. If it's gone, `index` stands, and the page that took its place plays. */
export function findPage(pages: Page[], index: number, id: string | undefined): number {
  const found = pages.findIndex((page) => page.id === id);
  return found < 0 || pages[index]?.id === id ? index : found;
}

export function useTransport(
  stateRef: MutableRefObject<SequencerState>,
  audioEngine: AudioEngineApi,
  { onEnded }: { onEnded?: () => void } = {},
): TransportApi {
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState<VisualPosition | null>(null);

  const playRequestRef = useRef<symbol | null>(null);
  const nextPositionRef = useRef<Position | null>(null);
  const activeModeRef = useRef<PlayMode>('page');
  const selectedPageRef = useRef(0);
  /** The pages that the two refs above go by. */
  const pagesRef = useRef<Page[]>([]);
  const nextStepTimeRef = useRef(0);
  const endTimeRef = useRef<number | null>(null);
  const visualQueueRef = useRef<(VisualPosition & { time: number })[]>([]);
  const visualPositionRef = useRef<VisualPosition | null>(null);
  const schedulerIdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const onEndedRef = useRef(onEnded);

  const { getContext, ensureRunning, triggerNote } = audioEngine;

  const stop = useCallback((): void => {
    playRequestRef.current = null;
    nextPositionRef.current = null;
    endTimeRef.current = null;
    visualQueueRef.current = [];
    visualPositionRef.current = null;

    if (schedulerIdRef.current !== null) {
      clearInterval(schedulerIdRef.current);
      schedulerIdRef.current = null;
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    setIsPlaying(false);
    setPosition(null);
  }, []);

  const endPlayback = useCallback(() => {
    stop();
    onEndedRef.current?.();
  }, [stop]);

  const scheduleNotes = useCallback(() => {
    const state = stateRef.current;
    const lastPage = state.pages.length - 1;
    if (lastPage < 0) {
      endPlayback();
      return;
    }

    const cursor = nextPositionRef.current;
    if (!cursor) return;
    // Pages can move while the groove plays. The next step stays with its page, and so does the selection.
    const pageNow = (index: number) => findPage(state.pages, index, pagesRef.current[index]?.id);
    const cursorPage = pageNow(cursor.page);
    const mode = state.playMode ?? 'page';
    const modeChanged = activeModeRef.current !== mode;
    const cursorPageRemoved = cursorPage > lastPage;
    const ctx = getContext();
    const endTime = endTimeRef.current;
    if (endTime !== null && !modeChanged && !cursorPageRemoved) {
      if (ctx.currentTime >= endTime) endPlayback();
      return;
    }

    const selected = state.currentPageIndex;
    const followSelection = modeChanged
      ? mode === 'groove'
      : mode === 'page' && pageNow(selectedPageRef.current) !== selected;
    const pageIndex = Math.min(followSelection ? selected : cursorPage, lastPage);
    activeModeRef.current = mode;
    pagesRef.current = state.pages;
    // If the final step was already submitted, continue at the next page boundary.
    const start = { page: pageIndex, step: endTime === null ? cursor.step : 0 };
    nextPositionRef.current = start;
    endTimeRef.current = null;
    if (mode === 'page' && (modeChanged || (cursorPageRemoved && pageIndex !== selected))) {
      state._onPageAdvance?.(pageIndex);
    }

    const settings = {
      mode,
      pages: state.pages.length,
      stepsPerPage: state.stepsPerPage,
      chain: state.chainMode,
      loop: state.loopGroove ?? true,
    };

    /** False after the groove's last step. */
    const advance = (from: Position): boolean => {
      const next = advancePosition(from, settings);
      if (!next) {
        // The scheduler submits notes ahead of time. Let the final step play out.
        endTimeRef.current = nextStepTimeRef.current;
        return false;
      }
      nextPositionRef.current = next;
      if (mode === 'page' && next.page !== from.page) state._onPageAdvance?.(next.page);
      return true;
    };

    // A resize can strand the next unscheduled step past the new end.
    if (start.step >= state.stepsPerPage && !advance(start)) return;

    const bpm = state.bpm || 120;
    const beatNv = NOTE_VALUES.find((n) => n.key === state.noteValue) ?? NOTE_VALUES[3];
    const stepNv = NOTE_VALUES.find((n) => n.key === state.stepValue) ?? beatNv;
    const stepsPerBeat = beatNv.beatsPerStep / stepNv.beatsPerStep;
    const stepDuration = 60 / (bpm * stepsPerBeat);

    // Keep only the latest elapsed step if animation frames are paused in a background tab.
    const queue = visualQueueRef.current;
    while (queue[1] && queue[1].time <= ctx.currentTime) queue.shift();

    while (nextPositionRef.current && nextStepTimeRef.current < ctx.currentTime + LOOKAHEAD) {
      const pos = nextPositionRef.current;
      const page = state.pages[pos.page];
      if (!page) break;
      const { step } = pos;

      const swings = state.swingTarget === '16th'
        ? stepsPerBeat >= 4 && (step % stepsPerBeat) % 2 === 1
        : step % 2 === 1;
      const swingOffset = swings && state.swing > 0 ? stepDuration * ((state.swing / 100) * 0.5) : 0;

      const hasSolo = page.tracks.some((t) => t.solo);

      for (const track of page.tracks) {
        if (track.mute || (hasSolo && !track.solo)) continue;

        const rawStep = track.steps[step];
        if (rawStep === undefined) continue;
        const parts = [effectiveStep(rawStep)].flat();
        const partDuration = stepDuration / parts.length;
        for (const [index, velocity] of parts.entries()) {
          if (velocity > 0) {
            let noteTime = nextStepTimeRef.current + swingOffset + (index * partDuration);
            if (state.humanize > 0) {
              const maxMs = (state.humanize / 100) * 30;
              const jitter = (Math.random() * 2 - 1) * maxMs / 1000;
              noteTime = Math.max(ctx.currentTime, noteTime + jitter);
            }
            triggerNote(track, velocity, noteTime, track.velMode || 3);
          }
        }
      }

      queue.push({ ...toVisualPosition(pos, state), time: nextStepTimeRef.current });

      nextStepTimeRef.current += stepDuration;
      if (!advance(pos)) break;
    }
    // Read again, because it can have advanced. A tab pressed from here on is a change, even back to the page just left.
    selectedPageRef.current = state.currentPageIndex;
  }, [endPlayback, getContext, stateRef, triggerNote]);

  const updateVisual = useCallback(function tick(): void {
    const now = getContext().currentTime;
    const queue = visualQueueRef.current;
    while (queue[0] && queue[0].time <= now) {
      visualPositionRef.current = queue.shift()!;
    }
    setPosition(visualPositionRef.current);
    rafIdRef.current = requestAnimationFrame(tick);
  }, [getContext]);

  const play = useCallback(async (): Promise<void> => {
    if (playRequestRef.current !== null) return;
    const request = Symbol();
    playRequestRef.current = request;

    let ctx: AudioContext;
    try {
      ctx = await ensureRunning();
    } catch (error) {
      if (playRequestRef.current === request) playRequestRef.current = null;
      throw error;
    }
    if (playRequestRef.current !== request) return;

    const state = stateRef.current;
    const mode = state.playMode ?? 'page';
    activeModeRef.current = mode;
    selectedPageRef.current = state.currentPageIndex;
    pagesRef.current = state.pages;
    nextPositionRef.current ??= { page: mode === 'groove' ? 0 : state.currentPageIndex, step: 0 };
    nextStepTimeRef.current = ctx.currentTime + LOOKAHEAD;

    setIsPlaying(true);
    schedulerIdRef.current = setInterval(scheduleNotes, SCHEDULE_INTERVAL);
    rafIdRef.current = requestAnimationFrame(updateVisual);
  }, [ensureRunning, scheduleNotes, stateRef, updateVisual]);

  const seek = useCallback((globalStep: number): void => {
    const state = stateRef.current;
    const totalSteps = state.pages.length * state.stepsPerPage;
    if (!Number.isFinite(globalStep) || totalSteps <= 0) return;
    const boundedStep = Math.max(0, Math.min(Math.trunc(globalStep), totalSteps - 1));
    const target = fromGlobalStep(boundedStep, state.stepsPerPage);

    nextPositionRef.current = target;
    selectedPageRef.current = state.currentPageIndex;
    pagesRef.current = state.pages;
    endTimeRef.current = null;
    visualQueueRef.current = [];
    const visual = toVisualPosition(target, state);
    visualPositionRef.current = visual;
    setPosition(visual);
    if (schedulerIdRef.current !== null) {
      nextStepTimeRef.current = Math.max(nextStepTimeRef.current, getContext().currentTime);
    }
    if ((state.playMode ?? 'page') === 'page' && target.page !== state.currentPageIndex) {
      state._onPageAdvance?.(target.page);
    }
  }, [getContext, stateRef]);

  const toggle = useCallback((): void => {
    if (playRequestRef.current !== null) stop();
    else void play();
  }, [play, stop]);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => stop, [stop]);

  return {
    isPlaying,
    currentStep: position?.step ?? -1,
    currentPlayPage: position?.page ?? -1,
    currentPageId: position?.id,
    currentGlobalStep: position?.globalStep ?? -1,
    play,
    stop,
    toggle,
    seek,
  };
}
