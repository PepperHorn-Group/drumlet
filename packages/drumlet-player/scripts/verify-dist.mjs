import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { isPseudoElement, isRootScope, SCOPE_GUARD } from './build-css.mjs';
import { kitBaseUrl } from './copy-kits.mjs';

const dist = resolve(import.meta.dirname, '../dist');
const sourceKit = resolve(import.meta.dirname, '../../../public/samples/acoustic1');
const manifest = JSON.parse(readFileSync(resolve(dist, '../package.json'), 'utf8'));

function read(file) {
  const data = readFileSync(resolve(dist, file), 'utf8');
  assert(data.length, `Empty dist/${file}`);
  return data;
}

const graph = JSON.parse(read('modules.json'));
function walk(entry, dynamic = false) {
  const seen = new Set();
  function visit(file) {
    if (seen.has(file)) return;
    seen.add(file);
    const chunk = graph[file];
    assert(chunk, `Missing build metadata for ${file}`);
    for (const dep of [...chunk.imports, ...(dynamic ? chunk.dynamicImports : [])]) {
      if (Object.hasOwn(graph, dep)) visit(dep);
      else {
        assert(!dep.startsWith('.') && !dep.endsWith('.js'), `Missing local chunk ${dep}`);
        if (entry === 'codec.js') assert.fail(`Unexpected dependency in codec chunk ${file}: ${dep}`);
        if (!dynamic) assert(!/verovio|^smplr(?:\/|$)/i.test(dep), `Eager dependency in ${file}: ${dep}`);
      }
    }
  }
  visit(entry);
  return [...seen];
}

for (const name of ['.', './codec', './editor']) {
  read(resolve(dist, '..', manifest.exports[name].types));
  const entry = basename(manifest.exports[name].import);
  const files = walk(entry);
  const size = files.reduce((sum, file) => sum + gzipSync(read(file)).length, 0);
  console.log(`${entry}: ${files.join(', ')} = ${size} gzip bytes`);
  if (name === '.') {
    for (const file of walk(entry, true)) {
      for (const source of graph[file].sources) {
        assert(!source.startsWith('editor/'), `Player reaches editor source ${source} in ${file}`);
      }
    }
    assert(files.some(file => read(file).includes(kitBaseUrl)), 'Player lacks the versioned kit URL');
    assert(size <= 29692 + 1024, 'Static player graph grew by more than 1 KiB since 0.2.0');
  }
}
assert(walk('editor.js').some(file => graph[file].sources.includes('editor/DrumletEditor.tsx')));

// Verovio is LGPL, so the package imports it by name and never holds a copy, in any folder.
const scripts = readdirSync(dist, { recursive: true }).filter(name => /\.[cm]?js$/.test(name));
for (const name of scripts) assert(!/vrvToolkit|asm\.js|WebAssembly/.test(read(name)), `dist/${name} holds a copy of Verovio`);
const engines = scripts.filter(name => read(name).includes('"verovio/wasm"'));
assert.equal(engines.length, 1, 'Expected one chunk importing Verovio');
const importsEngine = (file, kind) => graph[file][kind].includes(engines[0]);
assert(scripts.includes('notationWorker.js') && importsEngine('notationWorker.js', 'imports'), 'The worker file must exist and import the engine');
const notation = Object.keys(graph).filter(file => graph[file].sources.includes('components/NotationView.tsx'));
assert.equal(notation.length, 1, 'Expected one notation chunk');
// Walking static imports also rejects Verovio among them.
const eager = walk(notation[0]);
assert(eager.some(file => importsEngine(file, 'dynamicImports')), 'Notation must import the fallback engine on demand');
assert.match(eager.map(read).join('\n'), /new Worker\(new URL\("\.\/notationWorker\.js",import\.meta\.url\),\{type:[`"']module[`"']\}\)/,
  'Hosts look for this pattern to bundle the worker');
assert(walk('index.js', true).includes(notation[0]) && !walk('index.js').includes(notation[0]), 'Notation chunk must be a dynamic import');
assert(readdirSync(dist).some(name => /^Petaluma.*\.zip$/.test(name) && statSync(resolve(dist, name)).size > 0));
read('licenses/Petaluma-OFL.txt');
read('licenses/bundled.md');

const css = postcss.parse(read('style.css'));
const viewportUnit = /(?:\d|\.)[dsl]?(?:vw|vh|vi|vb|vmin|vmax)\b/i;
css.walkDecls(decl => {
  assert(!viewportUnit.test(decl.value), `Viewport unit in ${decl}`);
  assert(!/^position$/i.test(decl.prop) || !/^fixed$/i.test(decl.value), `Fixed position in ${decl}`);
  assert(!/\drem\b/.test(decl.value), `Host-relative rem in ${decl}`);
  assert(!decl.prop.startsWith('--tw-') && !/var\(\s*--tw-/.test(decl.value), `Unprefixed Tailwind variable in ${decl}`);
});
css.walkAtRules(at => {
  assert(at.name.toLowerCase() !== 'layer', 'Cascade layers are not allowed in the player stylesheet');
  assert(!viewportUnit.test(at.params), `Viewport unit in ${at.name} ${at.params}`);
  if (at.name === 'media') {
    assert(!/\b(?:width|height|orientation|aspect-ratio)\b/i.test(at.params), `Viewport media query: ${at.params}`);
  } else if (at.name === 'property') {
    assert(at.params.startsWith('--dp-tw-'), `Unprefixed property: ${at.params}`);
  } else if (at.name === 'keyframes') {
    assert(at.params.startsWith('dp-'), `Unprefixed keyframes: ${at.params}`);
  } else {
    assert(['container', 'supports'].includes(at.name), `Unexpected global at-rule: @${at.name}`);
  }
});

// Tailwind doesn't see a class with `${` straight after it, so each one must reach the stylesheet some other way.
const classes = new Set();
css.walkRules(rule => selectorParser(selectors => selectors.walkClasses(node => { classes.add(node.value); }))
  .processSync(rule.selector));
const styles = resolve(import.meta.dirname, '../../../src/player/styles');
for (const [, path] of readFileSync(resolve(styles, 'tailwind.css'), 'utf8').matchAll(/^@source "(.+)";/gm)) {
  for (const [, name] of readFileSync(resolve(styles, path), 'utf8').matchAll(/([^\s'"`{}]*[\w\])%!])\$\{/g)) {
    assert(classes.has(name), `${path}: "${name}" is missing from style.css; put a space before \${`);
  }
}

const guard = selectorParser().astSync(SCOPE_GUARD).first.first.toString();
css.walkRules(rule => {
  if (rule.parent.name === 'keyframes') return;
  const resetsAll = rule.nodes.some(node => node.type === 'decl' && node.prop === 'all');
  selectorParser(selectors => selectors.each(selector => {
    const subject = selector.nodes.slice(selector.nodes.findLastIndex(node => node.type === 'combinator') + 1);
    const targetsRoot = subject.some(isRootScope);
    assert(targetsRoot || subject.some(node => node.type === 'pseudo' && node.toString().trim() === guard),
      `Selector can escape the player: ${selector}`);
    assert(!resetsAll || !targetsRoot, `Root reset can override host className styles: ${selector}`);
    const pseudoElement = subject.findIndex(isPseudoElement);
    if (pseudoElement !== -1) assert(pseudoElement === subject.length - 1, `Invalid pseudo-element: ${selector}`);
  })).processSync(rule.selector);
});

const kit = resolve(dist, 'kits/acoustic1');
const kitManifest = JSON.parse(read('kits/acoustic1/kit.json'));
assert.deepEqual(kitManifest.formats, ['ogg', 'm4a']);
const expected = Object.values(kitManifest.samples).flatMap(({ file }) =>
  kitManifest.formats.map(format => file.replace(/\.[^.]+$/, '.' + format)));
assert.equal(new Set(expected).size, 28);
assert.deepEqual(readdirSync(kit).sort(), [...expected, 'kit.json'].sort());
for (const name of [...expected, 'kit.json']) {
  const bytes = readFileSync(resolve(kit, name));
  assert(bytes.length && bytes.equals(readFileSync(resolve(sourceKit, name))), `Kit file does not match source: ${name}`);
}

console.log('dist OK: scoped CSS, lazy audio and notation, declarations and 28 matching acoustic1 samples.');
