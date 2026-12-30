// SPDX-License-Identifier: MIT
/**
 * Verovio drum notation renderer.
 *
 * The rest of the app consumes the small RenderDrumStaffResult contract below:
 * SVG in the supplied container plus per-step x/y positions for overlays.
 */
import { getNotation, toMeiPitch } from './drumMap.js';
import { getVelocityOpacity } from '../audio/velocityConfig.js';
import { engrave } from './engineClient.js';
import {
  FIRST_SYSTEM_LEFT_MARGIN, MAX_PAGE_WIDTH, MIN_PAGE_WIDTH, PAGE_MARGIN_WIDTH, PAGE_TOP_MARGIN, STEP_WIDTH, getStepValues,
  type BarRange, type EngravedRange, type MergedTrack, type RenderDrumStaffOptions, type SectionHeadingForRender,
} from './engine.js';

export type { MergedTrack, RenderDrumStaffOptions };

const MAX_ENDLESS_CHUNK_BARS = 64;
const TASK_LENGTH = 6; // ms. A slow phone takes a few times longer to finish the step that goes past this.
const HEADING_BAND_HEIGHT = 23;
const SVG_NS = 'http://www.w3.org/2000/svg';
const DRUM_KEY_STAVE_GAP = 20; // Verovio units; about 2 rendered px at the current scale.

function hexToRGBA(hex: string, opacity: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${opacity.toFixed(2)})`;
}

export interface StepPosition {
  x: number;
  y: number;
  line: number;
}

export interface RenderDrumStaffResult {
  stepPositions: StepPosition[];
  svgWidth: number;
  svgHeight: number;
  stepWidth: number;
  numLines: number;
  lineHeight: number;
  lineGap: number;
  topPadding: number;
}

function numberFromSvgLength(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getPrimaryStepColor(mergedTracks: MergedTrack[], step: number, sub: number): string | null {
  const active: { track: MergedTrack; vel: number; pos: number }[] = [];
  for (const track of mergedTracks) {
    const vel = getStepValues(track.steps[step])[sub] ?? 0;
    if (vel > 0) active.push({ track, vel, pos: getNotation(track).pos });
  }
  if (active.length === 0) return null;
  active.sort((a, b) => a.pos - b.pos);
  const top = active[active.length - 1]!;
  return hexToRGBA(top.track.color, getVelocityOpacity(top.vel, top.track.velMode || 3));
}

function applyScoreTitleFont(svg: SVGElement): void {
  svg.querySelectorAll<SVGTitleElement>('title.labelAttr').forEach((label) => {
    if (label.textContent !== 'title') return;
    const titleText = label.parentElement;
    if (!titleText) return;
    titleText.setAttribute('font-family', 'var(--font-display)');
    titleText.setAttribute('font-weight', '700');
  });
}

function parseTranslateY(transform: string | null): number {
  const match = transform?.match(/translate\(([-\d.]+)[ ,]([-\d.]+)\)/);
  return match ? Number.parseFloat(match[2]!) : 0;
}

function pitchStep(pname: string, oct: number): number {
  const steps: Record<string, number> = { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, b: 6 };
  return oct * 7 + (steps[pname] ?? 0);
}

function pitchToStaffY(pitch: ReturnType<typeof toMeiPitch>, topLineY: number, staffSpace: number): number {
  const topLinePitch = pitchStep('g', 4);
  return topLineY + (topLinePitch - pitchStep(pitch.pname, pitch.oct)) * staffSpace * 0.5;
}

function labelForTrack(track: MergedTrack): string {
  if (track.group?.startsWith('hihat') || track.group?.startsWith('hh')) return 'Hi-hat';
  if (track.group?.startsWith('snare')) return 'Snare';
  if (track.group?.startsWith('kick')) return 'Kick';
  return track.name;
}

function applyFirstSystemDrumKey(svg: SVGElement, mergedTracks: MergedTrack[], useColor: boolean): void {
  const firstSystem = svg.querySelector<SVGGElement>('g.system');
  const staff = firstSystem?.querySelector<SVGGElement>('g.staff');
  if (!firstSystem || !staff) return;

  const staffLineYs = Array.from(staff.querySelectorAll<SVGPathElement>(':scope > path'))
    .map((path) => path.getAttribute('d')?.match(/^M[-\d.]+ ([-\d.]+) L/))
    .map((match) => match ? Number.parseFloat(match[1]!) : Number.NaN)
    .filter((value) => Number.isFinite(value))
    .slice(0, 5);
  if (staffLineYs.length < 2) return;

  const topLineY = Math.min(...staffLineYs);
  const sortedLineYs = [...staffLineYs].sort((a, b) => a - b);
  const staffSpace = Math.abs(sortedLineYs[1]! - sortedLineYs[0]!);
  const fontSize = Math.max(90, staffSpace * 0.78);
  const keyGroups = new Map<string, { label: string; color: string; y: number; pos: number }>();

  for (const track of mergedTracks) {
    const notation = getNotation(track);
    const pitch = toMeiPitch(notation);
    const y = pitchToStaffY(pitch, topLineY, staffSpace);
    const key = y.toFixed(1);
    const label = labelForTrack(track);
    const existing = keyGroups.get(key);
    keyGroups.set(key, {
      label: existing ? `${existing.label} / ${label}` : label,
      color: existing?.color ?? track.color,
      y,
      pos: notation.pos,
    });
  }

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('class', 'drumlet-notation-key');
  firstSystem.insertBefore(group, firstSystem.firstChild);

  Array.from(keyGroups.values())
    .sort((a, b) => b.pos - a.pos)
    .forEach((entry) => {
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', String(-DRUM_KEY_STAVE_GAP));
      text.setAttribute('y', String(entry.y + fontSize * 0.32));
      text.setAttribute('text-anchor', 'end');
      text.setAttribute('font-family', 'var(--font-display)');
      text.setAttribute('font-size', String(fontSize));
      text.setAttribute('font-weight', '700');
      if (useColor) text.setAttribute('fill', entry.color);
      text.textContent = entry.label;
      group.appendChild(text);
    });
}

function getSystemStaffTopByLine(svg: SVGElement): number[] {
  return Array.from(svg.querySelectorAll<SVGGElement>('g.system')).map((system) => {
    const staff = system.querySelector<SVGGElement>('g.staff');
    const staffLineYs = staff ? Array.from(staff.querySelectorAll<SVGPathElement>(':scope > path'))
      .map((path) => path.getAttribute('d')?.match(/^M[-\d.]+ ([-\d.]+) L/))
      .map((match) => match ? Number.parseFloat(match[1]!) : Number.NaN)
      .filter((value) => Number.isFinite(value))
      .slice(0, 5) : [];
    return staffLineYs.length > 0 ? Math.min(...staffLineYs) : parseTranslateY(system.getAttribute('transform'));
  });
}

async function getStepPositions(svg: SVGElement, startStep: number, endStep: number, stepsPerBar: number, breathe: Breathe): Promise<StepPosition[]> {
  const positions: StepPosition[] = [];
  const systems = Array.from(svg.querySelectorAll<SVGGElement>('g.system'));
  const staffTops = getSystemStaffTopByLine(svg);
  const measures = Array.from(svg.querySelectorAll<SVGGElement>('g.measure[id^="bar-"]'));

  for (const [index, measure] of measures.entries()) {
    await breathe();
    const start = (Number(measure.id.slice(4)) - 1) * stepsPerBar;
    const end = Math.min(start + stepsPerBar, endStep);
    const system = measure.closest<SVGGElement>('g.system');
    const line = system ? systems.indexOf(system) : 0;
    const y = staffTops[line] ?? 0;
    const staffLine = measure.querySelector<SVGPathElement>('g.staff > path')?.getBBox();
    const bounds = staffLine ?? measure.getBBox();
    const next = measures[index + 1];
    const nextEvent = next?.closest('g.system') === system
      ? next?.querySelector<SVGGraphicsElement>(`#step-${end}`)
      : null;

    let lastStep = start;
    let lastX = bounds.x;
    for (let step = start; step <= end; step++) {
      const event = step === end ? nextEvent : measure.querySelector<SVGGraphicsElement>(`#step-${step}`);
      if (!event && step !== end) continue;
      const box = event?.getBBox();
      const x = box ? box.x + box.width / 2 : bounds.x + bounds.width;
      for (let gapStep = lastStep + 1; gapStep < step; gapStep++) {
        positions[gapStep - startStep] = { x: lastX + (x - lastX) * (gapStep - lastStep) / (step - lastStep), y, line };
      }
      if (step < end) positions[step - startStep] = { x, y, line };
      lastStep = step;
      lastX = x;
    }
  }

  return positions;
}

function applySectionHeadings(svg: SVGElement, sectionHeadings: SectionHeadingForRender[], stepPositions: StepPosition[]): void {
  if (sectionHeadings.length === 0) return;
  const staffTops = getSystemStaffTopByLine(svg);
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('class', 'drumlet-section-headings');
  svg.querySelector('g.page-margin')?.appendChild(group);

  for (const heading of sectionHeadings) {
    const pos = stepPositions[heading.step];
    if (!pos) continue;
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', String(pos.x));
    text.setAttribute('y', String((staffTops[pos.line] ?? pos.y) - 52));
    text.setAttribute('font-family', 'var(--font-display)');
    text.setAttribute('font-size', '92');
    text.setAttribute('font-weight', '700');
    text.setAttribute('text-anchor', 'middle');
    text.textContent = heading.label;
    group.appendChild(text);
  }
}

function colourBar(bar: SVGGElement, mergedTracks: MergedTrack[], startStep: number, endStep: number): void {
  for (let step = startStep; step < endStep; step++) {
    for (let trackIdx = 0; trackIdx < mergedTracks.length; trackIdx++) {
      const track = mergedTracks[trackIdx]!;
      const raw = track.steps[step];
      const vel = Array.isArray(raw) ? Math.max(...raw) : (typeof raw === 'number' ? raw : 0);
      if (vel <= 0) continue;
      const opacity = getVelocityOpacity(vel, track.velMode || 3);
      const color = hexToRGBA(track.color, opacity);
      const noteNodes = [
        ...Array.from(bar.querySelectorAll<SVGElement>(`#step-${step}-note-${trackIdx}`)),
        ...Array.from(bar.querySelectorAll<SVGElement>(`[id^="step-${step}-sub-"][id$="-note-${trackIdx}"]`)),
      ];
      const nodes = noteNodes.length > 0 ? noteNodes : Array.from(bar.querySelectorAll<SVGElement>(`#step-${step}`));
      nodes.forEach((node) => {
        node.querySelectorAll<SVGElement>('path, use, line, polygon, polyline').forEach((child) => {
          child.setAttribute('fill', color);
          child.setAttribute('stroke', color);
        });
      });
    }
  }

  bar.querySelectorAll<SVGGElement>('g.beam').forEach((beam) => {
    const counts = new Map<string, number>();
    beam.querySelectorAll<SVGGElement>('g.note, g.chord').forEach((event) => {
      const match = /^step-(\d+)(?:-sub-(\d+))?$/.exec(event.id);
      if (!match) return;
      const color = getPrimaryStepColor(mergedTracks, Number(match[1]), Number(match[2] ?? 0));
      if (color) counts.set(color, (counts.get(color) ?? 0) + 1);
    });
    const dominant = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!dominant) return;
    beam.querySelectorAll<SVGElement>(':scope > polygon, :scope > path, :scope > line, g.stem path, g.stem line').forEach((child) => {
      child.setAttribute('fill', dominant);
      child.setAttribute('stroke', dominant);
    });
  });
}

export function pickBarsPerLine(containerWidth: number, barWidthPx: number, leftMarginPx: number): { bars: 1 | 2 | 3 | 4; scale: number } {
  for (const bars of [4, 3, 2, 1] as const) {
    if (leftMarginPx + bars * barWidthPx <= containerWidth) return { bars, scale: 1 };
  }
  return { bars: 1, scale: Math.max(0.6, containerWidth / (leftMarginPx + barWidthPx)) };
}

export function fitStaffToWidth(containerWidth: number, stepsPerBar: number, scale: number) {
  const px = scale / 100;
  const minWidth = MIN_PAGE_WIDTH * px;
  const fit = pickBarsPerLine(containerWidth, stepsPerBar * STEP_WIDTH * px, PAGE_MARGIN_WIDTH * px);
  return {
    bars: containerWidth < minWidth ? 1 : fit.bars,
    scale: Math.max(Math.ceil(scale * 0.6), Math.floor(scale * Math.min(fit.scale, containerWidth / minWidth))),
  };
}

type Breathe = () => Promise<void>;

/** Splits the work into short tasks, with a gap for the note scheduler's timer between them. */
function shortTasks(signal?: AbortSignal): Breathe {
  let start = performance.now();
  return async () => {
    if (performance.now() - start < TASK_LENGTH) return;
    // The delay makes an overdue timer go first. A browser may run a zero delay ahead of it.
    await new Promise(resolve => setTimeout(resolve, 4));
    signal?.throwIfAborted();
    start = performance.now();
  };
}

function parseSvg(markup: string): SVGElement {
  const box = document.createElementNS(SVG_NS, 'svg');
  box.innerHTML = markup;
  return box.firstElementChild as SVGElement;
}

/** Out of sight, but laid out so that it can be measured. A fixed position adds nothing to scroll to. */
function hide(svg: SVGElement) {
  Object.assign(svg.style, { display: 'block', position: 'fixed', top: '0', left: '0', visibility: 'hidden', opacity: '0' });
}

/** Restyles the score while it's still transparent, because that and painting it together hold up the notes. */
async function prepareToShow(svg: SVGElement, breathe: Breathe) {
  await breathe();
  svg.style.removeProperty('visibility');
  svg.getBoundingClientRect();
  await breathe();
}

function show(svg: SVGElement) {
  // None of these is inherited, so the notes keep their style.
  for (const name of ['position', 'top', 'left', 'opacity']) svg.style.removeProperty(name);
}

/** Lays the bar out at once. Left to the end, one call would lay out the whole score. */
function addBar(gap: Element, bar: SVGGElement) {
  gap.replaceWith(bar);
  bar.getBBox();
}

/** Puts a copy of a finished score in the container. */
export async function copyScore(container: HTMLElement, score: SVGSVGElement, signal: AbortSignal): Promise<void> {
  const breathe = shortTasks(signal);
  const svg = document.importNode(score, true);
  const bars = Array.from(svg.querySelectorAll<SVGGElement>('g.measure'), bar => {
    const gap = document.createElementNS(SVG_NS, 'g');
    bar.replaceWith(gap);
    return { gap, bar };
  });
  hide(svg);
  container.replaceChildren(svg);
  try {
    for (const { gap, bar } of bars) {
      await breathe();
      addBar(gap, bar);
    }
    await prepareToShow(svg, breathe);
    show(svg);
  } catch (error) {
    svg.remove();
    throw error;
  }
}

async function place(
  svg: SVGElement, { bars, pageWidth, pageHeight }: EngravedRange,
  options: RenderDrumStaffOptions, stepsPerBar: number, { firstBar, endBar }: BarRange, breathe: Breathe,
) {
  const startStep = firstBar * stepsPerBar;
  const endStep = Math.min(endBar * stepsPerBar, options.totalSteps);
  const { mergedTracks, useColor = true } = options;

  svg.setAttribute('fill', 'currentColor');
  const scaledScore = svg.querySelector('svg.definition-scale');
  // Verovio's inner SVG pins the colour to black, including currentColor strokes.
  scaledScore?.removeAttribute('color');
  applyScoreTitleFont(svg);

  for (const [index, markup] of bars.entries()) {
    await breathe();
    const bar = parseSvg(markup) as SVGGElement;
    const barStart = startStep + index * stepsPerBar;
    if (useColor) colourBar(bar, mergedTracks, barStart, Math.min(barStart + stepsPerBar, endStep));
    await breathe();
    addBar(svg.querySelector(`#${bar.id}`)!, bar);
  }
  await breathe();
  applyFirstSystemDrumKey(svg, mergedTracks, useColor);

  const rawPositions = await getStepPositions(svg, startStep, endStep, stepsPerBar, breathe);
  if (options.layout !== 'endless') applySectionHeadings(svg, options.sectionHeadings ?? [], rawPositions);
  const svgWidth = numberFromSvgLength(svg.getAttribute('width'), pageWidth);
  const svgHeight = numberFromSvgLength(svg.getAttribute('height'), pageHeight);
  // Verovio puts the staff inside a nested viewBox. App overlays use CSS pixels.
  const viewBox = scaledScore?.getAttribute('viewBox')?.split(/\s+/);
  const unit = svgWidth / Number(viewBox?.[2] ?? pageWidth * 10);
  const stepPositions = rawPositions.map(({ x, y, line }) => ({
    x: (x + FIRST_SYSTEM_LEFT_MARGIN * 10) * unit,
    y: (y + PAGE_TOP_MARGIN * 10) * unit,
    line,
  }));
  const staffTops = getSystemStaffTopByLine(svg);
  const lineHeight = ((options.numStaffLines ?? 5) * 180 + 180) * unit;
  const lineGap = staffTops.length > 1 ? (staffTops[1]! - staffTops[0]!) * unit - lineHeight : 0;
  const topPadding = ((staffTops[0] ?? 0) + PAGE_TOP_MARGIN * 10) * unit;

  return {
    svg, unit, result: {
      stepPositions, svgWidth, svgHeight, stepWidth: STEP_WIDTH * unit * 10,
      numLines: staffTops.length, lineHeight, lineGap, topPadding,
    },
  };
}

function addEndlessHeadings(
  strip: SVGElement, headings: SectionHeadingForRender[], positions: StepPosition[],
  barStarts: Map<number, number>, svgWidth: number, staffHeight: number,
) {
  const labels = headings.flatMap((heading) => {
    const pos = positions[heading.step];
    if (!pos) return [];
    const prev = positions[heading.step - 1];
    const join = heading.pageStart && prev
      ? barStarts.get(heading.step) ?? (prev.x + pos.x) / 2
      : null;
    return [{ heading, pos, join, x: join ?? pos.x }];
  }).sort((a, b) => a.x - b.x);

  labels.forEach(({ heading, pos, join, x }, index) => {
    if (join !== null) {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('class', 'drumlet-notation-page-join');
      line.setAttribute('x1', String(join));
      line.setAttribute('x2', String(join));
      line.setAttribute('y1', '2');
      const bottom = barStarts.has(heading.step) ? pos.y : pos.y + staffHeight;
      line.setAttribute('y2', String(bottom));
      line.setAttribute('stroke', 'var(--color-muted, #737384)');
      line.setAttribute('stroke-width', '1.5');
      strip.append(line);
    }

    if (!heading.label) return;
    const box = document.createElementNS(SVG_NS, 'svg');
    box.setAttribute('x', String(x + 4));
    box.setAttribute('width', String(Math.max(0, (labels[index + 1]?.x ?? svgWidth) - x - 5)));
    box.setAttribute('height', String(HEADING_BAND_HEIGHT));
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = heading.label;
    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('class', 'drumlet-notation-page-name');
    label.setAttribute('y', '17');
    label.setAttribute('font-family', 'var(--font-legend, sans-serif)');
    label.setAttribute('font-size', '14');
    label.setAttribute('font-weight', '600');
    label.setAttribute('fill', 'currentColor');
    label.textContent = heading.label;
    box.append(title, label);
    strip.append(box);
  });
}

export async function renderDrumStaff(container: HTMLElement, options: RenderDrumStaffOptions, signal?: AbortSignal): Promise<RenderDrumStaffResult> {
  const stepsPerBar = (options.beatsPerBar ?? 4) * options.stepsPerBeat;
  const totalBars = Math.ceil(options.totalSteps / stepsPerBar);
  const endless = options.layout === 'endless';
  const maxSteps = Math.floor((MAX_PAGE_WIDTH - PAGE_MARGIN_WIDTH) / STEP_WIDTH);
  const chunkBars = !endless || options.totalSteps <= maxSteps
    ? totalBars
    : Math.max(1, Math.min(MAX_ENDLESS_CHUNK_BARS, Math.floor(maxSteps / stepsPerBar)));
  const ranges = Array.from({ length: Math.ceil(totalBars / chunkBars) }, (_, index): BarRange => {
    const firstBar = index * chunkBars;
    const endBar = Math.min(totalBars, firstBar + chunkBars);
    return { firstBar, endBar, barsPerLine: endless ? endBar - firstBar : (options.barsPerLine ?? 4) || totalBars };
  });
  const scores = await engrave(options, ranges, signal);

  signal?.throwIfAborted();
  const svgs = scores.map(({ frame }) => parseSvg(frame));
  const root = endless ? document.createElementNS(SVG_NS, 'svg') : svgs[0]!;
  if (endless) root.setAttribute('class', 'drumlet-notation-strip');
  hide(root);
  container.append(root);
  try {
    const breathe = shortTasks(signal);
    const chunks = [];
    for (const [index, svg] of svgs.entries()) {
      if (endless) {
        svg.style.display = 'block';
        root.append(svg);
      }
      chunks.push(await place(svg, scores[index]!, options, stepsPerBar, ranges[index]!, breathe));
    }
    const result = endless ? joinChunks(root, chunks, options, stepsPerBar) : chunks[0]!.result;
    await prepareToShow(root, breathe);
    for (const child of [...container.children]) if (child !== root) child.remove();
    show(root);
    return result;
  } catch (error) {
    root.remove();
    throw error;
  }
}

/** Puts the parts of an endless score side by side. */
function joinChunks(
  strip: SVGElement, chunks: Awaited<ReturnType<typeof place>>[], options: RenderDrumStaffOptions, stepsPerBar: number,
): RenderDrumStaffResult {
  const headings = options.sectionHeadings ?? [];
  const barStarts = new Map<number, number>();
  const topPadding = Math.max(...chunks.map(({ result }) => result.topPadding)) + (headings.length ? HEADING_BAND_HEIGHT : 0);
  const stepPositions: StepPosition[] = [];
  let svgWidth = 0;
  let svgHeight = 0;
  let startStep = 0;

  // Align each chunk's top staff line before mapping overlays into strip coordinates.
  for (const { svg, unit, result } of chunks) {
    const y = topPadding - result.topPadding;
    svg.setAttribute('x', String(svgWidth));
    svg.setAttribute('y', String(y));
    for (const pos of result.stepPositions) stepPositions.push({ x: pos.x + svgWidth, y: topPadding, line: 0 });

    const endStep = startStep + result.stepPositions.length;
    for (const { step, pageStart } of headings) {
      if (!pageStart || step < startStep || step >= endStep || step % stepsPerBar !== 0) continue;
      const staff = svg.querySelector<SVGPathElement>(`#bar-${step / stepsPerBar + 1} g.staff > path`);
      if (staff) barStarts.set(step, svgWidth + (staff.getBBox().x + FIRST_SYSTEM_LEFT_MARGIN * 10) * unit);
    }
    startStep = endStep;
    svgWidth += result.svgWidth;
    svgHeight = Math.max(svgHeight, y + result.svgHeight);
  }

  strip.setAttribute('width', String(svgWidth));
  strip.setAttribute('height', String(Math.ceil(svgHeight)));

  const { result, unit } = chunks[0]!;
  addEndlessHeadings(strip, headings, stepPositions, barStarts, svgWidth, ((options.numStaffLines ?? 5) - 1) * 180 * unit);
  strip.querySelectorAll('.pgHead').forEach(header => header.replaceChildren());
  return { ...result, stepPositions, svgWidth, svgHeight: Math.ceil(svgHeight), topPadding };
}
