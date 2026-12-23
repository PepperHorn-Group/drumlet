// SPDX-License-Identifier: MIT
/**
 * Runs the score engine in one web worker for the whole page. If the worker can't start, fails or goes
 * quiet, the same engine runs in the page until it's reloaded.
 */
import { loadPetaluma } from '../components/notationPrefetch.js';
import { engraveRange, type BarRange, type EngravedRange, type RenderDrumStaffOptions } from './engine.js';
import type { WorkerAnswer, WorkerRequest } from './notationWorker.js';

interface Job {
  options: RenderDrumStaffOptions;
  ranges: BarRange[];
  signal?: AbortSignal;
  resolve(scores: EngravedRange[]): void;
  reject(error: unknown): void;
}

/** The worker owes an answer within this time. */
const ANSWER_LIMIT = 15_000;

let worker: Worker | undefined;
let broken = false;
let hasFont = false;
let queue: Job[] = [];
let current: Job | undefined;
let deadline: ReturnType<typeof setTimeout> | undefined;

let toolkit: ReturnType<typeof import('./toolkit.js').startToolkit> | undefined;

function startToolkit() {
  return toolkit ??= import('./toolkit.js').then(module => module.startToolkit()).catch(error => {
    toolkit = undefined;
    throw error;
  });
}

async function engraveHere(options: RenderDrumStaffOptions, ranges: BarRange[], signal?: AbortSignal) {
  const [engine, font] = await Promise.all([startToolkit(), loadPetaluma()]);
  // Notes wait while the engine starts, and again while it engraves. Leave them a gap between the two.
  await new Promise(resolve => setTimeout(resolve, 4));
  signal?.throwIfAborted();
  return ranges.map(range => engraveRange(engine, font, options, range));
}

function send(request: WorkerRequest) {
  worker?.postMessage(request);
}

function expectAnswer() {
  deadline = setTimeout(giveUp, ANSWER_LIMIT);
}

function giveUp() {
  clearTimeout(deadline);
  deadline = undefined;
  worker?.terminate();
  worker = undefined;
  broken = true;
  const jobs = current ? [current, ...queue] : queue;
  current = undefined;
  queue = [];
  for (const { options, ranges, signal, resolve, reject } of jobs) {
    engraveHere(options, ranges, signal).then(resolve, reject);
  }
}

function next() {
  if (deadline !== undefined) return;
  queue = queue.filter(job => !job.signal?.aborted);
  current = queue.shift();
  if (!current) return;
  send({ options: current.options, ranges: current.ranges });
  expectAnswer();
}

function hear({ data }: MessageEvent<WorkerAnswer>) {
  if (typeof data === 'object' && 'failure' in data) {
    giveUp();
    return;
  }
  clearTimeout(deadline);
  deadline = undefined;
  if (data !== 'ready') current?.resolve(data);
  current = undefined;
  next();
}

/** Starts the worker, once. Only call this in a browser. */
export function startEngine() {
  if (worker || broken) return;
  try {
    worker = new Worker(new URL('./notationWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    broken = true;
    return;
  }
  worker.addEventListener('message', hear);
  worker.addEventListener('messageerror', giveUp);
  worker.addEventListener('error', giveUp);
  expectAnswer();
}

export async function engrave(options: RenderDrumStaffOptions, ranges: BarRange[], signal?: AbortSignal): Promise<EngravedRange[]> {
  startEngine();
  const font = await loadPetaluma();
  signal?.throwIfAborted();
  if (!worker) return engraveHere(options, ranges, signal);
  if (!hasFont) send({ font });
  hasFont = true;
  return new Promise((resolve, reject) => {
    queue.push({ options, ranges, signal, resolve, reject });
    next();
  });
}
