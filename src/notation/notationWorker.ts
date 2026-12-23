// SPDX-License-Identifier: MIT
import { engraveRange, type BarRange, type EngravedRange, type RenderDrumStaffOptions } from './engine.js';
import { startToolkit } from './toolkit.js';

export type WorkerRequest = { font: string } | { options: RenderDrumStaffOptions; ranges: BarRange[] };
/** One answer when the engine has started, then one for each score. After a failure the page stops asking. */
export type WorkerAnswer = 'ready' | EngravedRange[] | { failure: string };

let font = '';
const starting = startToolkit();
const answer = (message: WorkerAnswer) => postMessage(message);
// The page isn't told when a promise rejects in here.
const fail = (error: unknown) => answer({ failure: String(error) });

starting.then(() => answer('ready'), fail);

addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  if ('font' in data) font = data.font;
  else starting.then(toolkit => answer(data.ranges.map(range => engraveRange(toolkit, font, data.options, range)))).catch(fail);
});
