// SPDX-License-Identifier: MIT
import { MACHINE_GROUPS } from '../audio/drumGroups'
import type { V4Payload } from '../state/shareCodec'

export function example(rows: number): V4Payload {
  const names = ['Kick', 'Snare', 'Clap', 'Closed hi-hat', 'Open hi-hat', 'High tom', 'Mid tom',
    'Low tom', 'Cowbell', 'High conga', 'Mid conga', 'Low conga', 'Cymbal', 'Clave', 'Maraca', 'Rimshot']
  const t = MACHINE_GROUPS['TR-808']!.slice(0, rows).map((g, i) => ({
    n: names[i]!, st: 'dm' as const, i: 'TR-808', g,
  }))
  return {
    v: 4, t, b: 100, sw: 0, hu: 0, st: '8th', sp: rows === 16 ? 32 : 16,
    nv: '1/4', bb: 4, sv: '1/16', pm: null, pg: [{ n: 'Page 1', s: t.map(() => 0) }],
  }
}
