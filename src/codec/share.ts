// SPDX-License-Identifier: MIT
import { decodeShareJson, encodeShareJson, type V4Payload } from '../state/shareCodec.js';
import { isRecord, validateV4 } from './validateV4.js';

function sortMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortMetadata);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortMetadata(value[key])]));
}

function orderedFields<T extends object>(object: T, keys: (keyof T)[]): T {
  return Object.fromEntries(keys.filter(key => object[key] !== undefined).map(key => [key, object[key]])) as T;
}

export function canonicalV4(payload: V4Payload): V4Payload {
  const { v, b, sw, st, hu, sp, nv, bb, sv, pm, t, pg } = payload;
  return {
    v, b, sw, st, hu, sp, nv, bb, sv,
    pm: pm === null ? null : sortMetadata(pm) as V4Payload['pm'],
    t: t.map(track => orderedFields(track, ['n', 'vm', 'vo', 'rv', 'st', 'i', 'g', 'sf', 'ki', 'ks'])),
    pg: pg.map(page => orderedFields(page, ['n', 'h', 's', 'k'])),
  };
}

export function encodeV4(payload: V4Payload): string {
  return encodeShareJson(canonicalV4(payload));
}

function upgradeV1(payload: Record<string, unknown>): Record<string, unknown> {
  return { ...payload, v: 2, nv: payload.nv || '1/4', bb: payload.bb || 4, sv: payload.sv || '1/16' };
}

function upgradeV2(payload: Record<string, unknown>): Record<string, unknown> {
  return { ...payload, v: 3, st: payload.st || '8th' };
}

function upgradeV3(payload: Record<string, unknown>): unknown {
  if (!Array.isArray(payload.t)) return null;
  const tracks: Record<string, unknown>[] = [];
  const rows: (string | 0)[] = [];
  for (const track of payload.t) {
    if (!isRecord(track) || typeof track.s !== 'string') return null;
    const { s, ...meta } = track;
    rows.push(s.length === (payload.sp || 16) && !/[^0]/.test(s) ? 0 : s);
    if (meta.st === undefined || meta.st === 'dm') {
      meta.st = 'dm';
      meta.i ||= 'TR-808';
      meta.g ||= 'kick';
    }
    tracks.push(meta);
  }

  return {
    v: 4,
    b: payload.b || 120,
    sw: payload.sw || 0,
    st: payload.st || '8th',
    hu: payload.hu || 0,
    sp: payload.sp || 16,
    nv: payload.nv || '1/4',
    bb: payload.bb || 4,
    sv: payload.sv || '1/16',
    pm: payload.pm ?? null,
    t: tracks,
    pg: [{ s: rows }],
  };
}

function upgradeLegacy(payload: Record<string, unknown>): unknown {
  if ((payload.v === 1 || payload.v === 2) && (
    !Array.isArray(payload.t) || !payload.t.every(track =>
      isRecord(track) && typeof track.s === 'string' && !/[^0-9]/.test(track.s))
  )) return null;
  if (payload.v === 1) payload = upgradeV1(payload);
  if (payload.v === 2) payload = upgradeV2(payload);
  return payload.v === 3 ? upgradeV3(payload) : payload;
}

export function decodeShare(codeOrUrl: string): V4Payload | null {
  try {
    const input = codeOrUrl.trim();
    const hashIndex = input.indexOf('#');
    const code = hashIndex < 0 ? input : new URLSearchParams(input.slice(hashIndex + 1)).get('s');
    if (!code || !/^[A-Za-z0-9_-]+={0,2}$/.test(code)) return null;
    const raw = decodeShareJson(code);
    if (!isRecord(raw)) return null;
    const result = validateV4(raw.v === 4 ? raw : upgradeLegacy(raw));
    return result.ok ? canonicalV4(result.payload) : null;
  } catch {
    return null;
  }
}
