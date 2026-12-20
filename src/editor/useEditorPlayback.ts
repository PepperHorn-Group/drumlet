// SPDX-License-Identifier: MIT
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { hasHits, loadTracks, usePlayerPlayback } from '../player/usePlayerPlayback.js';
import { selection } from './sounds.js';
import type { SequencerState, Track } from '../state/sequencerReducer.js';

type Options = Parameters<typeof usePlayerPlayback>[1];

function voice(track: Track) {
  return JSON.stringify([track.sourceType, track.instrument, track.group, track.kitId, track.kitSample, track.soundfontName]);
}

interface Channel {
  voice: string;
  volume: number;
  loading?: Promise<void>;
  failed?: boolean;
}

export function useEditorPlayback(state: SequencerState, options: Options) {
  const playing = useMemo(() => ({ ...state, playMode: 'groove' as const, loopGroove: true }), [state]);
  const channels = useRef(new Map<string, Channel>());
  const previousVoices = useRef<Map<string, string> | undefined>(undefined);
  const [failures, setFailures] = useState<string[]>([]);
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });
  useLayoutEffect(() => {
    const current = channels.current;
    return () => {
      current.clear();
      previousVoices.current = undefined;
      setFailures([]);
    };
  }, [options.audioHost]);

  function clearFailure(id: string) {
    setFailures(ids => ids.includes(id) ? ids.filter(key => key !== id) : ids);
  }

  const syncTracks: NonNullable<Options['syncTracks']> = async (audio, next, phase) => {
    const current = channels.current;
    const tracks = next.pages[0]!.tracks;
    const last = previousVoices.current;
    const voices = new Map(tracks.map(track => [track.id, voice(track)]));
    // A load can settle after Stop. Retire replaced sounds even while stopped.
    for (const [id, channel] of current) {
      if (voices.get(id) !== channel.voice) {
        audio.discardTrack(id);
        current.delete(id);
        clearFailure(id);
      }
    }
    if (phase === 'stopped') return;
    previousVoices.current = voices;
    await Promise.all(tracks.map((track, index) => {
      const { id, volume } = track;
      const previous = current.get(id);
      const key = voices.get(id)!;
      const retry = phase === 'start' && previous?.failed;
      if (previous && !retry) {
        if (previous.volume !== volume) audio.updateTrackVolume(id, volume);
        previous.volume = volume;
        return previous.loading;
      }
      const newSound = last && last.get(id) !== key && selection(track).key;
      if (!previous && !newSound && !next.pages.some(page => hasHits(page.tracks[index]!))) return;
      const channel: Channel = { voice: key, volume };
      current.set(id, channel);
      const selected = () => current.get(id) === channel;
      channel.loading = loadTracks(audio, [track], selected, options.assetBaseUrl).then(() => {
        if (!selected()) return;
        audio.updateTrackVolume(id, channel.volume);
        clearFailure(id);
      }, error => {
        if (!selected()) return;
        channel.failed = true;
        setFailures(ids => ids.includes(id) ? ids : [...ids, id]);
        latest.current.onError?.(error instanceof Error ? error : new Error(String(error)));
      });
      return channel.loading;
    }));
  };

  const playback = usePlayerPlayback(playing, { ...options, syncTracks });
  const total = state.stepsPerPage * state.pages.length;
  const failedTracks = state.pages[0]!.tracks.filter(track => failures.includes(track.id));
  return { ...playback, failedTracks, step: playback.step >= total ? 0 : playback.step };
}
