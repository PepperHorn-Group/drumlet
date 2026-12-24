import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import postcss from 'postcss';
import { defineConfig, normalizePath, type Plugin } from 'vite';
import { kitBaseUrl } from './scripts/copy-kits.mjs';

const src = normalizePath(resolve(import.meta.dirname, '../../src'));
const font = normalizePath(resolve(import.meta.dirname, '../../public/fonts/Petaluma.zip'));
const spdx = '// SPDX-License-Identifier: MIT';
const workerUrl = '__DRUMLET_NOTATION_WORKER_URL__';
const tailwind = resolve(src, 'player/styles/tailwind.css');

// The shared app sources keep their own asset URLs. Substitute only in the library build.
function playerAssets(): Plugin {
  const substitutions = new Map([
    [`${src}/audio/customKits.ts`, ["let kitBaseUrl = '/samples/';", `let kitBaseUrl = ${JSON.stringify(kitBaseUrl)};`]],
    [`${src}/components/notationPrefetch.ts`, [
      "fetch('/fonts/Petaluma.zip',",
      'fetch(petalumaUrl,',
    ]],
    // Vite would bundle Verovio into the worker here. Leave that to the host, which looks for this pattern.
    [`${src}/notation/engineClient.ts`, ["new URL('./notationWorker.ts', import.meta.url)", workerUrl]],
  ]);
  return {
    name: 'drumlet-player-assets',
    enforce: 'pre',
    transform(code, id) {
      const substitution = substitutions.get(id);
      if (!substitution) return;
      const [from, to] = substitution;
      if (!code.includes(from)) this.error(`Player asset substitution no longer matches ${id}`);
      const fontImport = id.endsWith('/notationPrefetch.ts')
        ? `import petalumaUrl from ${JSON.stringify(font + '?url&no-inline')};\n`
        : '';
      return fontImport + code.replace(from, to);
    },
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk') chunk.code = chunk.code.replace(workerUrl, 'new URL("./notationWorker.js",import.meta.url)');
      }
      const graph = Object.fromEntries(Object.values(bundle).flatMap(chunk => chunk.type === 'chunk' ? [
        [chunk.fileName, {
          imports: chunk.imports,
          dynamicImports: chunk.dynamicImports,
          sources: Object.keys(chunk.modules).filter(id => id.startsWith(src + '/')).map(id => id.slice(src.length + 1)),
        }],
      ] : []));
      this.emitFile({ type: 'asset', fileName: 'modules.json', source: JSON.stringify(graph) });
      const modules = new Set(Object.values(bundle).flatMap(chunk => chunk.type === 'chunk' ? Object.keys(chunk.modules) : []));
      const sources = [...modules].filter(id => id.startsWith(src + '/'));
      // The generated stock catalog is JSON and cannot carry an SPDX comment.
      const missing = sources
        .filter(id => /\.[jt]sx?$/.test(id))
        .filter(id => readFileSync(id, 'utf8').split('\n', 1)[0] !== spdx);
      if (missing.length) this.error(`Missing MIT headers in bundled sources:\n${missing.sort().join('\n')}`);
      const scanned = new Set<string>();
      postcss.parse(readFileSync(tailwind, 'utf8'), { from: tailwind }).walkAtRules('source', at => {
        const path = /^"([^"]+)"$/.exec(at.params)?.[1];
        if (path) scanned.add(normalizePath(resolve(dirname(tailwind), path)));
      });
      const unscanned = sources.filter(id => id.endsWith('.tsx') && !scanned.has(id));
      if (unscanned.length) this.error(`Missing Tailwind @source entries for bundled JSX:\n${unscanned.sort().join('\n')}`);
      this.emitFile({
        type: 'asset',
        fileName: 'licenses/Petaluma-OFL.txt',
        source: readFileSync(resolve(import.meta.dirname, 'licenses/Petaluma-OFL.txt')),
      });
    },
  };
}

export default defineConfig({
  plugins: [playerAssets(), react()],
  base: './',
  publicDir: false,
  build: {
    target: 'es2022',
    license: { fileName: 'licenses/bundled.md' },
    emptyOutDir: true,
    outDir: resolve(import.meta.dirname, 'dist'),
    lib: {
      entry: {
        index: resolve(src, 'player/index.ts'),
        editor: resolve(src, 'editor/index.ts'),
        codec: resolve(src, 'codec/index.ts'),
        notationWorker: resolve(src, 'notation/notationWorker.ts'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      output: { minify: true },
      external: [/^react(?:-dom)?(?:\/|$)/, /^smplr(?:\/|$)/, /^verovio(?:\/|$)/],
    },
  },
});
