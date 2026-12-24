// SPDX-License-Identifier: MIT
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { addPetaluma } from './engine.js';

export async function startToolkit(font: Promise<ArrayBuffer>): Promise<VerovioToolkit> {
  const toolkit = new VerovioToolkit(await createVerovioModule());
  addPetaluma(toolkit, await font);
  return toolkit;
}
