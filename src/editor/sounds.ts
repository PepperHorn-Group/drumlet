// SPDX-License-Identifier: MIT
import acoustic from '../../public/samples/acoustic1/kit.json';
import { getKitSampleNames } from '../audio/customKits.js';
import { MACHINE_GROUPS, resolveGroup } from '../audio/drumGroups.js';
import { SOUNDFONT_NAMES } from '../codec/soundfontNames.js';
import type { Track } from '../state/sequencerReducer.js';

const title = (key: string) => key.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const choices = (keys: Iterable<string>) => Array.from(keys, key => ({ key, label: title(key) }));

export const kits = [
  { id: acoustic.id, label: acoustic.name, sounds: getKitSampleNames({ ...acoustic, formats: undefined }) },
  ...Object.entries(MACHINE_GROUPS).map(([id, groups]) => ({ id, label: id, sounds: choices(groups) })),
  { id: 'sf', label: 'General MIDI', sounds: choices(SOUNDFONT_NAMES) },
];

export function selection(track: Track) {
  let id = track.instrument;
  let key = track.group;
  if (track.sourceType === 'kit') {
    id = track.kitId ?? null;
    key = track.kitSample ?? null;
  } else if (track.sourceType === 'soundfont') {
    id = 'sf';
    key = track.soundfontName;
  } else if (id && key && Object.hasOwn(MACHINE_GROUPS, id) && !Object.hasOwn(Object.prototype, key)) {
    key = resolveGroup(id, key);
  }
  const kit = kits.find(k => k.id === id);
  return { kit, key: kit?.sounds.some(s => s.key === key) ? key : '' };
}

export function source(id: string, key?: string) {
  const kit = kits.find(k => k.id === id)!;
  const sound = kit.sounds.find(s => s.key === key) ?? kit.sounds[0]!;
  const name = sound.label;
  if (id === 'sf') return { name, sourceType: 'soundfont', soundfontName: sound.key };
  if (id === acoustic.id) return { name, sourceType: 'kit', kitId: id, kitSample: sound.key };
  return { name, sourceType: 'drumMachine', instrument: id, group: sound.key };
}
