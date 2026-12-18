// SPDX-License-Identifier: MIT
import { createInitialState } from '../state/sequencerReducer.js';
import { encodeStatePayload, type V4Payload } from '../state/shareCodec.js';
import { STOCK_RHYTHMS, stockRhythmToState } from '../state/stockRhythms.js';
import { canonicalV4 } from './share.js';

export { decodeShare, encodeV4 } from './share.js';
export { validateV4 } from './validateV4.js';
export type { V4Payload } from '../state/shareCodec.js';

export function stickingLine(payload: V4Payload): string | null {
  const index = payload.t.findIndex((_, track) => payload.pg.some(page => {
    const line = page.k?.[track];
    return typeof line === 'string' && /[RLB]/.test(line);
  }));
  if (index < 0) return null;
  const rests = '-'.repeat(payload.sp);
  return payload.pg.map(page => [...(page.k?.[index] || rests)].join(' ')).join(' ');
}

export function stockRhythmsAsV4() {
  return STOCK_RHYTHMS.rhythms.map(rhythm => {
    const { id, name, genre, level, timeSignature, bpm, description, tip } = rhythm;
    const payload = encodeStatePayload({ ...createInitialState(), ...stockRhythmToState(rhythm) });
    if (!payload) throw new Error(`Stock rhythm ${id} has no pages.`);
    return { id, name, genre, level, timeSignature, bpm, description, tip, payload: canonicalV4(payload) };
  });
}
