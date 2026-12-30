// SPDX-License-Identifier: MIT
/** Turns a groove into SVG text with Verovio. It has no DOM access, so it also runs in a web worker. */
import type { VerovioToolkit } from 'verovio/esm';

import { getNotation, toMeiPitch } from './drumMap.js';
import { beatToEvents } from './beatToEvents.js';
import type { Track, Step, NoteValueKey } from '../state/sequencerReducer.js';

export const FIRST_SYSTEM_LEFT_MARGIN = 125;
export const PAGE_TOP_MARGIN = 30;
export const STEP_WIDTH = 28;
export const PAGE_MARGIN_WIDTH = FIRST_SYSTEM_LEFT_MARGIN + 130;
export const MIN_PAGE_WIDTH = 900;
export const MAX_PAGE_WIDTH = 100000; // Verovio's pageWidth option limit.

const DURATION_MAP: Record<string, string> = {
  '1/32': '32',
  '1/16': '16',
  '1/8': '8',
  '1/4': '4',
  'd1/4': '4',
  '1/2': '2',
};

const BEAT_VALUE_MAP: Record<string, number> = {
  '32': 32,
  '16': 16,
  '8': 8,
  '4': 4,
  '2': 2,
};

const DURATION_DENOMINATOR: Record<string, number> = {
  '32': 32,
  '16': 16,
  '8': 8,
  '4': 4,
  '2': 2,
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * MergedTrack is a Track with `steps` flattened across all pages and
 * (where needed) effective-form arrays substituted in for split cells.
 */
export interface MergedTrack extends Omit<Track, 'steps'> {
  steps: (number | number[] | Step)[];
}

export interface RenderDrumStaffOptions {
  layout?: 'wrapped' | 'endless';
  mergedTracks: MergedTrack[];
  totalSteps: number;
  sectionHeadings?: SectionHeadingForRender[];
  noteValueKey: NoteValueKey;
  beatNoteValue: string;
  stepsPerBeat: number;
  beatsPerBar?: number;
  barsPerLine?: number;
  useColor?: boolean;
  numStaffLines?: number;
  scale?: number;
  /** The number on the first bar, or 0 for no numbers. Ids and positions always count from the start of the score. */
  firstBarNumber?: number;
}

export interface SectionHeadingForRender {
  id: string;
  step: number;
  label: string;
  pageStart?: boolean;
}

/** Bars to engrave as one SVG, from `firstBar` up to but not including `endBar`. */
export interface BarRange {
  firstBar: number;
  endBar: number;
  barsPerLine: number;
}

export interface EngravedRange {
  /** The whole SVG, with an empty `<g id="bar-N">` in place of each bar. */
  frame: string;
  bars: string[];
  pageWidth: number;
  pageHeight: number;
}

export function getStepValues(raw: number | number[] | Step | undefined): number[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'number') return [raw];
  return [0];
}

function getSplitCountAtStep(mergedTracks: MergedTrack[], step: number): number {
  return Math.max(1, ...mergedTracks.map((track) => {
    const raw = track.steps[step];
    return Array.isArray(raw) ? raw.length : 1;
  }));
}

function splitDuration(duration: string, splitCount: number): string {
  const denominator = DURATION_DENOMINATOR[duration] ?? 4;
  if (splitCount === 3) return String(denominator * 2);
  return String(denominator * splitCount);
}

function buildStepEvent(mergedTracks: MergedTrack[], step: number, duration: string, dotted: boolean, useColor: boolean, subIndex = 0, splitCount = 1): string {
  const active: { track: MergedTrack; trackIdx: number; vel: number }[] = [];
  for (let trackIdx = 0; trackIdx < mergedTracks.length; trackIdx++) {
    const mt = mergedTracks[trackIdx]!;
    const values = getStepValues(mt.steps[step]);
    const vel = values.length > 1 ? (values[subIndex] ?? 0) : (subIndex === 0 ? (values[0] ?? 0) : 0);
    if (vel > 0) active.push({ track: mt, trackIdx, vel });
  }

  const eventDuration = splitCount > 1 ? splitDuration(duration, splitCount) : duration;
  const dotAttr = dotted && splitCount === 1 ? ' dots="1"' : '';
  const eventId = subIndex === 0 ? `step-${step}` : `step-${step}-sub-${subIndex}`;
  if (active.length === 0) {
    return `<rest xml:id="${eventId}" dur="${eventDuration}"${dotAttr}/>`;
  }

  const entries = active.map(({ track, trackIdx, vel }) => ({ track, trackIdx, vel, notation: getNotation(track) }));
  entries.sort((a, b) => a.notation.pos - b.notation.pos);

  const notes = entries.map((entry) => {
    const pitch = toMeiPitch(entry.notation);
    const color = useColor ? ` color="${escapeXml(entry.track.color)}"` : '';
    const head = entry.notation.head === 'filled' ? '' : ` head.shape="${entry.notation.head}"`;
    return `<note xml:id="${eventId}-note-${entry.trackIdx}" pname="${pitch.pname}" oct="${pitch.oct}"${head}${color}/>`;
  }).join('');

  if (entries.length === 1) {
    const entry = entries[0]!;
    const pitch = toMeiPitch(entry.notation);
    const color = useColor ? ` color="${escapeXml(entry.track.color)}"` : '';
    const head = entry.notation.head === 'filled' ? '' : ` head.shape="${entry.notation.head}"`;
    return `<note xml:id="${eventId}" dur="${eventDuration}" pname="${pitch.pname}" oct="${pitch.oct}" stem.dir="up"${head}${color}${dotAttr}/>`;
  }

  return `<chord xml:id="${eventId}" dur="${eventDuration}" stem.dir="up"${dotAttr}>${notes}</chord>`;
}

function restEvent(step: number, duration: string, dotted = false): string {
  const dotAttr = dotted ? ' dots="1"' : '';
  return `<rest xml:id="step-${step}" dur="${duration}"${dotAttr}/>`;
}

function hasOnset(tracks: MergedTrack[], step: number): boolean {
  return tracks.some((track) => getStepValues(track.steps[step]).some((value) => value > 0));
}

function buildMeasure(
  tracks: MergedTrack[], measureNo: number, barNumber: number, startStep: number, stepsThisMeasure: number,
  stepsPerNotationBeat: number, stepValue: NoteValueKey, useColor: boolean,
): string {
  const markup: string[] = [];
  for (let offset = 0; offset < stepsThisMeasure; offset += stepsPerNotationBeat) {
    const start = startStep + offset;
    const count = Math.min(stepsPerNotationBeat, stepsThisMeasure - offset);
    const onsets = Array.from({ length: count }, (_, i) => hasOnset(tracks, start + i));
    let beam: string[] = [];

    function flushBeam() {
      markup.push(beam.length > 1 ? `<beam>${beam.join('')}</beam>` : beam.join(''));
      beam = [];
    }

    // An active split uses its existing subdivision for that cell. Resume
    // beat-relative duration calculation after the split, without tying over it.
    let segmentStart = 0;
    for (let i = 0; i <= count; i++) {
      const step = start + i;
      const split = i < count && onsets[i] ? getSplitCountAtStep(tracks, step) : 1;
      if (i < count && split === 1) continue;

      const events = beatToEvents(onsets.slice(segmentStart, i), i - segmentStart, stepValue);
      for (const event of events) {
        const eventStep = start + segmentStart + event.startStep;
        const dotted = event.dots === 1;
        if (event.kind === 'note' && Number(event.dur) >= 8) {
          beam.push(buildStepEvent(tracks, eventStep, event.dur, dotted, useColor));
        } else {
          flushBeam();
          markup.push(event.kind === 'rest'
            ? restEvent(eventStep, event.dur, dotted)
            : buildStepEvent(tracks, eventStep, event.dur, dotted, useColor));
        }
      }
      flushBeam();

      if (split > 1) {
        const duration = DURATION_MAP[stepValue] ?? '4';
        const body = Array.from({ length: split }, (_, sub) => (
          buildStepEvent(tracks, step, duration, false, useColor, sub, split)
        )).join('');
        const splitBeam = `<beam>${body}</beam>`;
        markup.push(split === 3 ? `<tuplet num="3" numbase="2">${splitBeam}</tuplet>` : splitBeam);
      }
      segmentStart = i + 1;
    }
  }
  return `<measure xml:id="bar-${measureNo}"${barNumber ? ` n="${barNumber}"` : ''}><staff n="1"><layer n="1">${markup.join('')}</layer></staff></measure>`;
}

function buildMei({
  mergedTracks,
  totalSteps,
  noteValueKey,
  beatNoteValue,
  stepsPerBeat,
  beatsPerBar = 4,
  barsPerLine = 4,
  layout,
  useColor = true,
  numStaffLines = 5,
  firstBarNumber = 1,
}: RenderDrumStaffOptions, firstBar: number, endBar: number): string {
  const beatDuration = DURATION_MAP[beatNoteValue] ?? DURATION_MAP[noteValueKey] ?? '4';
  const timeSigDenom = BEAT_VALUE_MAP[beatDuration] ?? 4;
  const stepsPerBar = beatsPerBar * stepsPerBeat;
  const compound = beatNoteValue === '1/8' && (beatsPerBar === 6 || beatsPerBar === 12);
  const stepsPerNotationBeat = stepsPerBeat * (compound ? 3 : 1);
  const measures: string[] = [];

  for (let bar = firstBar; bar < endBar; bar++) {
    if (layout !== 'endless' && bar > firstBar && barsPerLine > 0 && (bar - firstBar) % barsPerLine === 0) {
      measures.push('<sb/>');
    }
    const startStep = bar * stepsPerBar;
    const stepsThisMeasure = Math.min(stepsPerBar, totalSteps - startStep);
    measures.push(buildMeasure(mergedTracks, bar + 1, firstBarNumber && firstBarNumber + bar, startStep, stepsThisMeasure, stepsPerNotationBeat, noteValueKey, useColor));
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0">
  <meiHead>
    <fileDesc>
      <titleStmt><title>Drumlet notation</title></titleStmt>
      <pubStmt/>
    </fileDesc>
  </meiHead>
  <music>
    <body>
      <mdiv>
        <score>
          <scoreDef meter.count="${beatsPerBar}" meter.unit="${timeSigDenom}">
            <staffGrp>
              <staffDef n="1" lines="${numStaffLines}" clef.shape="perc" clef.line="${numStaffLines <= 2 ? 1 : 3}"/>
            </staffGrp>
          </scoreDef>
          <section>${measures.join('')}</section>
        </score>
      </mdiv>
    </body>
  </music>
</mei>`;
}

/** The page adds the bars a few at a time, because a whole score holds up the notes. */
function takeOutBars(markup: string) {
  const bars: string[] = [];
  let frame = '';
  let from = 0;
  let depth = 0;
  let barStart = 0;
  for (const { 0: tag, index } of markup.matchAll(/<g\b[^>]*>|<\/g>/g)) {
    if (depth === 0) {
      const id = /^<g id="bar-\d+"/.exec(tag);
      if (!id) continue;
      frame += `${markup.slice(from, index)}${id[0]}/>`;
      barStart = index;
    }
    if (tag === '</g>') depth--;
    else if (!tag.endsWith('/>')) depth++;
    if (depth > 0) continue;
    from = index + tag.length;
    bars.push(markup.slice(barStart, from));
  }
  return { frame: frame + markup.slice(from), bars };
}

/** Adding the font takes longer than drawing most scores. Do it once for each toolkit. */
export function addPetaluma(toolkit: VerovioToolkit, font: ArrayBuffer): void {
  const bytes = new Uint8Array(font);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  toolkit.setOptions({ fontAddCustom: [btoa(binary)] });
}

export function engraveRange(
  toolkit: VerovioToolkit, options: RenderDrumStaffOptions, { firstBar, endBar, barsPerLine }: BarRange,
): EngravedRange {
  const stepsPerBar = (options.beatsPerBar ?? 4) * options.stepsPerBeat;
  const steps = Math.min(endBar * stepsPerBar, options.totalSteps) - firstBar * stepsPerBar;
  const maxStepsPerLine = Math.min(barsPerLine * stepsPerBar, steps);
  const width = PAGE_MARGIN_WIDTH + maxStepsPerLine * STEP_WIDTH;
  const pageWidth = options.layout === 'endless' ? Math.min(MAX_PAGE_WIDTH, width) : Math.max(MIN_PAGE_WIDTH, width);
  const estimatedLines = Math.ceil((endBar - firstBar) / barsPerLine);
  const singleLine = options.layout === 'endless' || estimatedLines === 1;
  const pageHeight = Math.min(60000, 280 + estimatedLines * 190);
  const mei = buildMei(options, firstBar, endBar);

  toolkit.setOptions({
    inputFrom: 'mei',
    breaks: singleLine ? 'none' : 'encoded',
    adjustPageHeight: true,
    adjustPageWidth: singleLine,
    pageWidth,
    pageHeight,
    pageMarginTop: PAGE_TOP_MARGIN,
    pageMarginBottom: 30,
    pageMarginLeft: FIRST_SYSTEM_LEFT_MARGIN,
    pageMarginRight: 30,
    scale: options.scale ?? 45,
    font: 'Petaluma',
    fontFallback: 'Bravura',
    smuflTextFont: 'embedded',
  });

  const loaded = toolkit.loadData(mei);
  if (!loaded) {
    throw new Error(`Verovio failed to load MEI data: ${toolkit.getLog()}`);
  }

  return { ...takeOutBars(toolkit.renderToSVG(1, false)), pageWidth, pageHeight };
}
