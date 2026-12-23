// SPDX-License-Identifier: MIT
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';

export async function startToolkit(): Promise<VerovioToolkit> {
  return new VerovioToolkit(await createVerovioModule());
}
