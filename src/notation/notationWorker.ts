// SPDX-License-Identifier: MIT
import { encodeFont, engraveRange, type BarRange, type EngravedRange, type RenderDrumStaffOptions } from './engine.js';
import { startToolkit } from './toolkit.js';

export type WorkerRequest = { font: ArrayBuffer } | { id: number; options: RenderDrumStaffOptions; ranges: BarRange[] };
/** The code has loaded, a job is done, or the engine failed. */
export type WorkerAnswer = 'loaded' | { id: number; scores: EngravedRange[] } | { failure: string };

const answer = (message: WorkerAnswer) => postMessage(message);
answer('loaded');

const starting = startToolkit();
let font = '';

addEventListener('message', async ({ data }: MessageEvent<WorkerRequest>) => {
  if ('font' in data) {
    font = encodeFont(data.font);
    return;
  }
  // The page isn't told when a promise rejects in here.
  try {
    const toolkit = await starting;
    answer({ id: data.id, scores: data.ranges.map(range => engraveRange(toolkit, font, data.options, range)) });
  } catch (error) {
    answer({ failure: String(error) });
  }
});
