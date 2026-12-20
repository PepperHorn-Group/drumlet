// SPDX-License-Identifier: MIT
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { AudioEngineApi } from '../audio/useAudioEngine.js';
import { hasHits, loadTracks, usePlayerPlayback } from '../player/usePlayerPlayback.js';
import type { SequencerState, Track } from '../state/sequencerReducer.js';

type Options = Parameters<typeof usePlayerPlayback>[1];

function voice(track: Track) {
  return JSON.stringify([track.sourceType, track.instrument, track.group, track.kitSample, track.soundfontName]);
}

interface Channel {
  voice: string;
  volume: number;
  loading?: Promise<void>;
}

export function useEditorPlayback(state: SequencerState, options: Options) {
  const playing = useMemo(() => ({ ...state, playMode: 'groove' as const, loopGroove: true }), [state]);
  const channels = useRef(new Map<string, Channel>());
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });
  useLayoutEffect(() => {
    const current = channels.current;
    return () => current.clear();
  }, [options.audioHost]);

  async function syncTracks(audio: AudioEngineApi, next: SequencerState, active: () => boolean) {
    const current = channels.current;
    const tracks = next.pages[0]!.tracks;
    const ids = new Set(tracks.map(track => track.id));
    for (const id of current.keys()) {
      if (!ids.has(id)) {
        audio.discardTrack!(id);
        current.delete(id);
      }
    }
    await Promise.all(tracks.map((track, index) => {
      const { id, volume } = track;
      const previous = current.get(id);
      const key = voice(track);
      if (previous?.voice === key) {
        if (previous.volume !== volume) audio.updateTrackVolume(id, volume);
        previous.volume = volume;
        return previous.loading;
      }
      if (previous) {
        audio.discardTrack!(id);
        current.delete(id);
      }
      if (!next.pages.some(page => hasHits(page.tracks[index]!))) return;
      const channel: Channel = { voice: key, volume };
      current.set(id, channel);
      const selected = () => current.get(id) === channel;
      channel.loading = loadTracks(audio, [track], selected, options.assetBaseUrl).then(() => {
        if (selected()) audio.updateTrackVolume(id, channel.volume);
      }, error => {
        if (selected() && active()) latest.current.onError?.(error instanceof Error ? error : new Error(String(error)));
      });
      return channel.loading;
    }));
  }

  const playback = usePlayerPlayback(playing, { ...options, syncTracks });
  const total = state.stepsPerPage * state.pages.length;
  return { ...playback, step: playback.step >= total ? 0 : playback.step };
}
