import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RenderDrumStaffOptions } from './engine.js';

vi.mock('../components/notationPrefetch.js', () => ({ loadPetaluma: () => Promise.resolve(new ArrayBuffer(4)) }));
const { startToolkit } = vi.hoisted(() => ({ startToolkit: vi.fn(() => Promise.resolve('page toolkit')) }));
vi.mock('./toolkit.js', () => ({ startToolkit }));
vi.mock('./engine.js', () => ({
  engraveRange: (toolkit: string, options: { name: string }) => ({ frame: `${options.name} from ${toolkit}` }),
}));

class FakeWorker extends EventTarget {
  static made: FakeWorker[] = [];
  jobs: { id: number; options: { name: string } }[] = [];
  fonts = 0;
  terminate = vi.fn();
  constructor() {
    super();
    FakeWorker.made.push(this);
  }
  postMessage(message: { font: ArrayBuffer } | FakeWorker['jobs'][number]) {
    if ('font' in message) this.fonts++;
    else this.jobs.push(message);
  }
  say(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
  draw(index = this.jobs.length - 1) {
    const { id, options } = this.jobs[index]!;
    this.say({ id, scores: [{ frame: `${options.name} from worker` }] });
  }
}

let engrave: typeof import('./engineClient.js').engrave;
const RANGE = [{ firstBar: 0, endBar: 1, barsPerLine: 1 }];
const ask = (name: string, signal?: AbortSignal) =>
  engrave({ name } as unknown as RenderDrumStaffOptions, RANGE, signal).then(([score]) => score!.frame);
const settle = () => vi.advanceTimersByTimeAsync(10);
const worker = () => FakeWorker.made[0]!;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  FakeWorker.made = [];
  startToolkit.mockClear();
  vi.stubGlobal('Worker', FakeWorker);
  ({ engrave } = await import('./engineClient.js'));
});
afterEach(() => { vi.useRealTimers(); });

it('gives two players their own score from one worker, one job at a time', async () => {
  const scores = Promise.all([ask('a'), ask('b')]);
  await settle();
  expect(worker().jobs).toHaveLength(0);
  worker().say('loaded');
  expect(worker().jobs.map(job => job.options.name)).toEqual(['a']);
  worker().draw();
  expect(worker().jobs.map(job => job.options.name)).toEqual(['a', 'b']);
  worker().draw();
  expect(await scores).toEqual(['a from worker', 'b from worker']);
  expect(FakeWorker.made).toHaveLength(1);
  expect(worker().fonts).toBe(1);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(worker().terminate).not.toHaveBeenCalled();
  expect(startToolkit).not.toHaveBeenCalled();
});

it('never runs a queued job that was aborted, and drops the answer to a running one', async () => {
  const [first, second] = [new AbortController(), new AbortController()];
  const a = expect(ask('a', first.signal)).rejects.toHaveProperty('name', 'AbortError');
  const b = expect(ask('b', second.signal)).rejects.toHaveProperty('name', 'AbortError');
  const c = ask('c');
  await settle();
  worker().say('loaded');
  first.abort();
  second.abort();
  await Promise.all([a, b]);
  worker().draw(0);
  expect(worker().jobs.map(job => job.options.name)).toEqual(['a', 'c']);
  worker().draw(1);
  expect(await c).toBe('c from worker');
});

it.each<[string, (worker: FakeWorker) => unknown]>([
  ['fails to load', worker => worker.dispatchEvent(new Event('error'))],
  ['reports a failure', worker => { worker.say('loaded'); worker.say({ failure: 'crash' }); }],
  ['never loads', () => vi.advanceTimersByTimeAsync(60_000)],
  ['never answers', async worker => { worker.say('loaded'); await vi.advanceTimersByTimeAsync(15_000); }],
])('moves every waiting job to the page when the worker %s', async (_name, fail) => {
  const scores = Promise.all([ask('a'), ask('b')]);
  await settle();
  await fail(worker());
  await settle();
  expect(await scores).toEqual(['a from page toolkit', 'b from page toolkit']);
  expect(worker().terminate).toHaveBeenCalledOnce();

  // A late message changes nothing, and the page doesn't try the worker again.
  worker().say('loaded');
  worker().say({ id: 1, scores: [] });
  const later = ask('later');
  await settle();
  expect(await later).toBe('later from page toolkit');
  expect(FakeWorker.made).toHaveLength(1);
  expect(startToolkit).toHaveBeenCalledOnce();
});

it('draws in the page when the browser refuses to make a worker', async () => {
  vi.stubGlobal('Worker', class { constructor() { throw new Error('refused'); } });
  const score = ask('a');
  await settle();
  expect(await score).toBe('a from page toolkit');
});

it('counts the time limit for a job that was aborted, because the worker still owes the answer', async () => {
  const controller = new AbortController();
  const aborted = expect(ask('a', controller.signal)).rejects.toHaveProperty('name', 'AbortError');
  await settle();
  worker().say('loaded');
  await vi.advanceTimersByTimeAsync(10_000);
  controller.abort();
  await aborted;
  const next = ask('b');
  await vi.advanceTimersByTimeAsync(5_010);
  expect(await next).toBe('b from page toolkit');
});
