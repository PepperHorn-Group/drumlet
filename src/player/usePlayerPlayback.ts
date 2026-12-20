// SPDX-License-Identifier: MIT
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { getKitBaseUrl, setKitBaseUrl } from '../audio/customKits.js';
import { useAudioEngine, type AudioEngineApi } from '../audio/useAudioEngine.js';
import { useTransport } from '../audio/useTransport.js';
import type { SequencerState, Track } from '../state/sequencerReducer.js';
import { effectiveStep } from '../util/stepHelpers.js';
import type { PlaybackOwner } from '../audio/sharedAudioContext.js';
import { claimPlayback } from './claimPlayback.js';
import type { DrumletPlayerProps } from './DrumletPlayer.js';

type PlaybackOptions = Pick<DrumletPlayerProps, 'assetBaseUrl' | 'audioHost' | 'onPlay' | 'onStop' | 'onError' | 'onStep'> & {
  syncTracks?: (audio: ReturnType<typeof useAudioEngine>, state: SequencerState, active: () => boolean) => Promise<void>;
};

let kitQueue = Promise.resolve();

async function settled(jobs: Promise<unknown>[]): Promise<void> {
  for (const result of await Promise.allSettled(jobs)) {
    if (result.status === 'rejected') throw result.reason;
  }
}

export function hasHits(track: Track): boolean {
  return track.steps.some(raw => {
    const step = effectiveStep(raw);
    return Array.isArray(step) ? step.some(velocity => velocity > 0) : step > 0;
  });
}

function prepareInstruments(audio: AudioEngineApi, state: SequencerState, canLoad: () => boolean, assetBaseUrl?: string) {
  const tracks = new Map<string, Track>();
  for (const page of state.pages) {
    for (const track of page.tracks) {
      if (!tracks.has(track.id) && hasHits(track)) tracks.set(track.id, track);
    }
  }

  return loadTracks(audio, tracks.values(), canLoad, assetBaseUrl);
}

export function loadTracks(audio: AudioEngineApi, tracks: Iterable<Track>, canLoad: () => boolean, assetBaseUrl?: string) {
  const kitTracks: Track[] = [];
  const jobs: Promise<unknown>[] = [];
  const load = (track: Track) => audio.loadTrackInstrument(track);
  for (const track of tracks) {
    if (track.sourceType === 'kit') kitTracks.push(track);
    else jobs.push(load(track));
  }
  if (kitTracks.length > 0) {
    // The shared loader reads its module-wide base in both the manifest and sample calls.
    const kits = kitQueue.then(async () => {
      if (!canLoad()) return;
      const previousBase = getKitBaseUrl();
      if (assetBaseUrl !== undefined) setKitBaseUrl(`${assetBaseUrl.replace(/\/+$/, '')}/kits/`);
      try {
        await settled(kitTracks.map(load));
      } finally {
        if (assetBaseUrl !== undefined) setKitBaseUrl(previousBase);
      }
    });
    kitQueue = kits.catch(() => {});
    jobs.push(kits);
  }

  return settled(jobs);
}

export function usePlayerPlayback(state: SequencerState, options: PlaybackOptions) {
  const id = useId();
  const { audioHost } = options;
  const audio = useAudioEngine(audioHost);
  const stateRef = useRef(state);
  const optionsRef = useRef(options);
  const request = useRef<symbol | null>(null);
  const release = useRef<(() => void) | undefined>(undefined);
  const prepared = useRef<Promise<void> | null>(null);
  const owner = useRef<PlaybackOwner>({ stop() {} });
  const started = useRef(false);
  const [isStarting, setIsStarting] = useState(false);
  const { stopAudio } = audio;

  useLayoutEffect(() => {
    stateRef.current = state;
    optionsRef.current = options;
  });

  const finish = useCallback(() => {
    stopAudio();
    request.current = null;
    const releaseClaim = release.current;
    release.current = undefined;
    releaseClaim?.();
    setIsStarting(false);
    if (started.current) {
      started.current = false;
      optionsRef.current.onStop?.();
    }
  }, [stopAudio]);

  const transport = useTransport(stateRef, audio, { onEnded: finish });
  const { stop: stopTransport, play: startTransport, seek, isPlaying, currentGlobalStep, currentPlayPage } = transport;
  const stop = useCallback(() => {
    stopTransport();
    finish();
  }, [finish, stopTransport]);

  useLayoutEffect(() => {
    owner.current.stop = stop;
  }, [stop]);

  useLayoutEffect(() => {
    const token = request.current;
    if (token && isPlaying) void optionsRef.current.syncTracks?.(audio, state, () => request.current === token);
  }, [audio, state, isPlaying]);

  const play = useCallback(async () => {
    if (request.current !== null) return;
    const token = Symbol();
    request.current = token;
    try {
      if (audioHost) {
        const currentOwner = owner.current;
        release.current = () => audioHost.release(currentOwner);
        audioHost.claim(currentOwner);
        if (request.current !== token) return;
      } else {
        const releaseClaim = claimPlayback(id, stop);
        if (request.current !== token) {
          releaseClaim();
          return;
        }
        release.current = releaseClaim;
      }
      setIsStarting(true);

      // Queue resume in the user gesture even if a preceding suspend hasn't settled.
      await audio.ensureRunning();
      if (request.current !== token) return;
      if (optionsRef.current.syncTracks) {
        await optionsRef.current.syncTracks(audio, stateRef.current, () => request.current === token);
      } else {
        if (!prepared.current) {
          const loading: Promise<void> = prepareInstruments(
            audio, stateRef.current, () => prepared.current === loading, optionsRef.current.assetBaseUrl,
          ).catch(error => {
            if (prepared.current === loading) prepared.current = null;
            throw error;
          });
          prepared.current = loading;
        }
        await prepared.current;
      }
      if (request.current !== token) return;
      await startTransport();
    } catch (cause) {
      if (request.current !== token) return;
      stop();
      const error = cause instanceof Error ? cause : new Error(String(cause));
      optionsRef.current.onError?.(error);
      throw error;
    }

    if (request.current !== token) return;
    started.current = true;
    setIsStarting(false);
    optionsRef.current.onPlay?.();
  }, [audio, audioHost, id, startTransport, stop]);

  useLayoutEffect(() => () => {
    prepared.current = null;
    if (audioHost) stop();
    else {
      stopTransport();
      request.current = null;
      started.current = false;
      setIsStarting(false);
      release.current?.();
      release.current = undefined;
    }
  }, [audioHost, stop, stopTransport]);

  const step = isPlaying ? currentGlobalStep : -1;
  useEffect(() => {
    if (step >= 0) optionsRef.current.onStep?.(step);
  }, [step]);

  return { play, stop, seek, isPlaying, isStarting, step, page: isPlaying ? currentPlayPage : -1 };
}
