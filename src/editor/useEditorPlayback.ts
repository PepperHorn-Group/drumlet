// SPDX-License-Identifier: MIT
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { useAudioEngine } from '../audio/useAudioEngine.js';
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
}

export function useEditorPlayback(state: SequencerState, options: Options) {
  const playing = useMemo(() => ({ ...state, playMode: 'groove' as const, loopGroove: true }), [state]);
  const channels = useRef(new Map<string, Channel>());
  const previousVoices = useRef<Map<string, string> | undefined>(undefined);
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });
  useLayoutEffect(() => {
    const current = channels.current;
    return () => { current.clear(); previousVoices.current = undefined; };
  }, [options.audioHost]);

  async function syncTracks(audio: ReturnType<typeof useAudioEngine>, next: SequencerState, active: () => boolean) {
    const current = channels.current;
    const tracks = next.pages[0]!.tracks;
    const last = previousVoices.current;
    const voices = new Map(tracks.map(track => [track.id, voice(track)]));
    previousVoices.current = voices;
    for (const id of current.keys()) {
      if (!voices.has(id)) {
        audio.discardTrack(id);
        current.delete(id);
      }
    }
    await Promise.all(tracks.map((track, index) => {
      const { id, volume } = track;
      const previous = current.get(id);
      const key = voices.get(id)!;
      if (previous?.voice === key) {
        if (previous.volume !== volume) audio.updateTrackVolume(id, volume);
        previous.volume = volume;
        return previous.loading;
      }
      if (previous) {
        audio.discardTrack(id);
        current.delete(id);
      }
      const newSound = last && last.get(id) !== key && selection(track).key;
      if (!newSound && !next.pages.some(page => hasHits(page.tracks[index]!))) return;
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
