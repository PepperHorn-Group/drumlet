// SPDX-License-Identifier: MIT
/**
 * Runs the score engine in one web worker for the whole page. If the worker can't start, fails or goes
 * quiet, every waiting job moves to the same engine in the page, which then does the rest until a reload.
 */
import { loadPetaluma } from '../components/notationPrefetch.js';
import { encodeFont, engraveRange, type BarRange, type EngravedRange, type RenderDrumStaffOptions } from './engine.js';
import type { WorkerAnswer, WorkerRequest } from './notationWorker.js';

interface Job {
  options: RenderDrumStaffOptions;
  ranges: BarRange[];
  signal?: AbortSignal;
  settle(scores: EngravedRange[] | Promise<EngravedRange[]>): void;
}

/** Long enough to download Verovio on a slow connection. A download that fails is reported at once. */
const LOAD_LIMIT = 60_000;
/** Covers starting the engine, loading the font and drawing. */
const ANSWER_LIMIT = 15_000;

let worker: Worker | undefined;
let broken = false;
let hasFont = false;
let deadline: ReturnType<typeof setTimeout> | undefined;
let lastId = 0;
/** Jobs without a score yet, oldest first. The worker gets one at a time, so an aborted job never runs. */
const jobs = new Map<number, Job>();

let toolkit: ReturnType<typeof import('./toolkit.js').startToolkit> | undefined;
let encodedFont: string | undefined;

async function engraveHere({ options, ranges, signal }: Omit<Job, 'settle'>) {
  toolkit ??= import('./toolkit.js').then(module => module.startToolkit()).catch(error => {
    toolkit = undefined;
    throw error;
  });
  const [engine, font] = await Promise.all([toolkit, loadPetaluma()]);
  // Notes wait while the engine starts, and again while it engraves. Leave them a gap between the two.
  await new Promise(resolve => setTimeout(resolve, 4));
  signal?.throwIfAborted();
  const text = encodedFont ??= encodeFont(font);
  return ranges.map(range => engraveRange(engine, text, options, range));
}

function giveUp() {
  clearTimeout(deadline);
  worker?.terminate();
  worker = undefined;
  broken = true;
  for (const job of [...jobs.values()]) job.settle(engraveHere(job));
}

function send(request: WorkerRequest) {
  worker?.postMessage(request);
}

/** The worker always owes an answer while this runs. */
function waitForAnswer(limit: number) {
  deadline = setTimeout(giveUp, limit);
}

function sendNext() {
  if (deadline !== undefined) return;
  for (const [id, { options, ranges }] of jobs) {
    send({ id, options, ranges });
    waitForAnswer(ANSWER_LIMIT);
    return;
  }
}

function hear({ data }: MessageEvent<WorkerAnswer>) {
  if (!worker) return;
  if (typeof data === 'object' && 'failure' in data) {
    giveUp();
    return;
  }
  clearTimeout(deadline);
  deadline = undefined;
  if (data !== 'loaded') jobs.get(data.id)?.settle(data.scores);
  sendNext();
}

/** Starts the worker, once for each page. Only call this in a browser. */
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
  waitForAnswer(LOAD_LIMIT);
}

export async function engrave(options: RenderDrumStaffOptions, ranges: BarRange[], signal?: AbortSignal): Promise<EngravedRange[]> {
  startEngine();
  const font = await loadPetaluma();
  signal?.throwIfAborted();
  if (!worker) return engraveHere({ options, ranges, signal });
  if (!hasFont) send({ font });
  hasFont = true;

  return new Promise((resolve, reject) => {
    const id = ++lastId;
    const leave = () => {
      jobs.delete(id);
      signal?.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      leave();
      reject(signal?.reason);
    };
    signal?.addEventListener('abort', cancel);
    jobs.set(id, { options, ranges, signal, settle(scores) {
      leave();
      resolve(scores);
    } });
    sendNext();
  });
}
