// SPDX-License-Identifier: MIT
import acousticKit from '../../public/samples/acoustic1/kit.json';
import { MACHINE_GROUPS, resolveGroup } from '../audio/drumGroups.js';
import { NOTE_VALUES } from '../state/sequencerReducer.js';
import { isWithinV4GridLimit, type V4Payload } from '../state/shareCodec.js';
import { isStickingPattern } from '../state/typesSticking.js';
import { SOUNDFONT_NAMES } from './soundfontNames.js';

interface ValidationError {
  path: string;
  message: string;
}

type ReportError = (path: string, message: string) => void;
type ValidationResult = { ok: true; payload: V4Payload } | { ok: false; errors: ValidationError[] };

const ROOT_KEYS = ['v', 'b', 'sw', 'st', 'hu', 'sp', 'nv', 'bb', 'sv', 'pm', 't', 'pg'];
const TRACK_KEYS = ['n', 'vm', 'vo', 'rv', 'st'];
const PAGE_KEYS = ['n', 'h', 's', 'k'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkKeys(record: Record<string, unknown>, keys: string[], error: ReportError, path = '') {
  for (const key of Object.keys(record)) {
    if (!keys.includes(key)) error(path ? `${path}.${key}` : key, 'Unexpected field.');
  }
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function checkTrack(value: unknown, path: string, sounding: boolean, error: ReportError): void {
  if (!isRecord(value)) {
    error(path, 'Expected a track object.');
    return;
  }
  if (typeof value.n !== 'string') error(`${path}.n`, 'Expected a track name.');
  if (value.vm !== undefined && value.vm !== 1 && value.vm !== 3 && value.vm !== 7) {
    error(`${path}.vm`, 'Expected velocity mode 1, 3 or 7.');
  }
  for (const key of ['vo', 'rv']) {
    if (value[key] !== undefined && !finiteNumber(value[key])) error(`${path}.${key}`, 'Expected a finite number.');
  }

  let voiceKeys: string[] = [];
  let loadable = true;
  switch (value.st) {
    case 'dm': {
      voiceKeys = ['i', 'g'];
      const machine = typeof value.i === 'string' && value.i ? value.i : 'TR-808';
      const group = typeof value.g === 'string' && value.g ? value.g : 'kick';
      loadable = Object.hasOwn(MACHINE_GROUPS, machine) && !Object.hasOwn(Object.prototype, group) &&
        !!MACHINE_GROUPS[machine]?.includes(resolveGroup(machine, group));
      break;
    }
    case 'sf':
      voiceKeys = ['sf'];
      loadable = typeof value.sf === 'string' && SOUNDFONT_NAMES.has(value.sf);
      break;
    case 'k':
      voiceKeys = ['ki', 'ks'];
      loadable = value.ki === acousticKit.id && typeof value.ks === 'string' && Object.hasOwn(acousticKit.samples, value.ks);
      break;
    case undefined:
      break;
    default:
      error(`${path}.st`, 'Expected dm, sf or k.');
      loadable = false;
  }
  checkKeys(value, [...TRACK_KEYS, ...voiceKeys], error, path);
  for (const key of voiceKeys) {
    const field = value[key];
    if (field != null && typeof field !== 'string') error(`${path}.${key}`, 'Expected a string or null.');
  }
  if (sounding && !loadable) error(`${path}.voice`, 'The player cannot load this voice.');
}

function checkSteps(value: unknown, steps: number, path: string, error: ReportError): boolean {
  if (value === 0) return false;
  if (typeof value !== 'string') {
    error(path, 'Expected a step string or numeric 0.');
    return false;
  }

  const token = /[0-9]|\([0-9](?:,[0-9])*\)/y;
  let count = 0;
  let position = 0;
  while (position < value.length) {
    if (!token.test(value)) {
      error(path, `Malformed step token at character ${position + 1}.`);
      return false;
    }
    count++;
    position = token.lastIndex;
  }
  if (count !== steps) error(path, `Expected ${steps} step tokens, found ${count}.`);
  return /[1-9]/.test(value);
}

function checkPage(value: unknown, steps: number, sounding: boolean[], path: string, error: ReportError): void {
  if (!isRecord(value)) {
    error(path, 'Expected a page object.');
    return;
  }
  checkKeys(value, PAGE_KEYS, error, path);
  if (value.n !== undefined && typeof value.n !== 'string') error(`${path}.n`, 'Expected a page name.');
  if (Array.isArray(value.h)) {
    for (const [index, heading] of value.h.entries()) {
      if (!Array.isArray(heading) || heading.length !== 2 ||
        !Number.isInteger(heading[0]) || heading[0] < 0 || typeof heading[1] !== 'string') {
        error(`${path}.h[${index}]`, 'Expected a [step, label] tuple.');
      }
    }
  } else if (value.h !== undefined) error(`${path}.h`, 'Expected an array of headings.');
  if (!Array.isArray(value.s) || value.s.length !== sounding.length) {
    error(`${path}.s`, 'Expected one step row per track.');
  } else {
    for (const [index, pattern] of value.s.entries()) {
      if (checkSteps(pattern, steps, `${path}.s[${index}]`, error)) sounding[index] = true;
    }
  }
  if (value.k === undefined) return;
  if (!Array.isArray(value.k) || value.k.length !== sounding.length) {
    error(`${path}.k`, 'Expected one sticking row per track.');
  } else {
    for (const [index, pattern] of value.k.entries()) {
      if (pattern !== 0 && !isStickingPattern(pattern, steps)) {
        error(`${path}.k[${index}]`, `Expected ${steps} symbols from RLB- or numeric 0.`);
      }
    }
  }
}

export function validateV4(value: unknown): ValidationResult {
  if (!isRecord(value)) return { ok: false, errors: [{ path: '$', message: 'Expected a v4 payload object.' }] };

  const errors: ValidationError[] = [];
  const error: ReportError = (path, message) => { errors.push({ path, message }); };
  checkKeys(value, ROOT_KEYS, error);
  if (value.v !== 4) error('v', 'Expected version 4.');
  if (!finiteNumber(value.b) || value.b < 20 || value.b > 300) error('b', 'Expected BPM from 20 to 300.');
  for (const key of ['sw', 'hu']) {
    if (!finiteNumber(value[key])) error(key, 'Expected a finite number.');
  }
  if (value.st !== '8th' && value.st !== '16th') error('st', 'Expected 8th or 16th.');
  for (const key of ['nv', 'sv']) {
    if (!NOTE_VALUES.some(note => note.key === value[key])) error(key, 'Expected a supported note value.');
  }
  if (!positiveInteger(value.sp)) error('sp', 'Expected a positive number of steps.');
  if (!positiveInteger(value.bb)) error('bb', 'Expected a positive number of beats.');
  if (value.pm !== null && !isRecord(value.pm)) error('pm', 'Expected plugin metadata or null.');

  const { sp, t, pg } = value;
  if (!Array.isArray(t) || t.length === 0) error('t', 'Expected at least one track.');
  if (!Array.isArray(pg) || pg.length === 0) error('pg', 'Expected at least one page.');
  if (!positiveInteger(sp) || !Array.isArray(t) || !t.length || !Array.isArray(pg) || !pg.length) {
    return { ok: false, errors };
  }
  if (!isWithinV4GridLimit(sp, t.length, pg.length)) {
    error('sp', 'Steps multiplied by tracks and pages exceed the share grid limit.');
    return { ok: false, errors };
  }

  const sounding = Array<boolean>(t.length).fill(false);
  for (const [index, page] of pg.entries()) checkPage(page, sp, sounding, `pg[${index}]`, error);
  for (const [index, track] of t.entries()) checkTrack(track, `t[${index}]`, sounding[index]!, error);
  return errors.length ? { ok: false, errors } : { ok: true, payload: value as V4Payload };
}
