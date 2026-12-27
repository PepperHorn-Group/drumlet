import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createServer } from 'vite'
import { encode } from 'uqr'

const dir = process.argv[2]
mkdirSync(dir, { recursive: true })
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true } })
try {
  const { example } = await vite.ssrLoadModule('/src/sheet/examples.ts')
  const { printSheets } = await vite.ssrLoadModule('/src/sheet/print.ts')
  const { layout, counts } = await vite.ssrLoadModule('/src/sheet/layout.ts')
  const { pack, unpack } = await vite.ssrLoadModule('/src/sheet/code.ts')
  const { encodeShareJson } = await vite.ssrLoadModule('/src/state/shareCodec.ts')
  const stock = JSON.parse(readFileSync('src/data/stockRhythms.json')).rhythms.find(r => r.timeSignature === '12/8')
  const setups = [example(4), example(8), example(16), {
    ...example(4), bb: stock.beatsPerBar, nv: stock.noteValue, sv: stock.stepValue, sp: stock.stepsPerBar, b: stock.bpm,
  }, {
    ...example(8), pg: ['Start', 'Middle', 'End'].map(n => ({ n, s: Array(8).fill(0) })),
  }]
  writeFileSync(dir + '/share.txt', 'https://drumlet.app/#s=' + encodeShareJson(setups[4]))
  const fixtures = {}
  for (const paper of ['A4', 'Letter']) for (const [i, groove] of setups.entries()) {
    const name = paper + ['4', '8', '16', 'compound', 'three'][i]
    const path = dir + '/' + name
    const grid = layout(paper, groove.t.length, groove.sp)
    const id = '64dea85c-c108'
    const setup = { paper, id, page: 1, total: groove.pg.length, groove: { ...groove, pg: [groove.pg[0]] } }
    const data = await pack(setup)
    assert.deepEqual(await unpack(Uint8Array.from(data)), setup)
    assert.equal(await unpack(new Uint8Array([68,76,2])), 'newer')
    const code = encode(data, { ecc: 'M', border: 0 })
    assert.ok(grid.dx >= 6 && grid.dy >= 6)
    assert.equal(counts(groove).length, grid.cols)
    const title = i === 3 ? stock.name : 'Paper grooves'
    writeFileSync(path + '.pdf', await printSheets(groove, paper, title, id))
    const pages = execFileSync('pdftotext', ['-layout', path + '.pdf', '-'], { encoding: 'utf8' }).split('\f').filter(Boolean)
    assert.equal(pages.length, groove.pg.length)
    for (const [index, text] of pages.entries()) {
      for (const label of [title, groove.pg[index].n, ...groove.t.map(t => t.n)]) assert.ok(text.includes(label), label)
      const line = text.split('\n').find(l => l.includes('TRACK'))
      assert.deepEqual(line.trim().split(/\s+/).slice(1), counts(groove).map(c => c.label))
    }
    execFileSync('pdftoppm', ['-scale-to', '3000', '-gray', path + '.pdf', path])
    if (i < 3) {
      const scored = path + '-score'
      const freshId = (paper === 'A4' ? 'f518b348-5cd' : 'baf885e1-f21') + i
      writeFileSync(scored + '.pdf', await printSheets(groove, paper, title, freshId))
      execFileSync('pdftoppm', ['-scale-to', '3000', '-gray', scored + '.pdf', scored])
    }
    console.log(name, pages.length, grid.dx.toFixed(2), grid.dy.toFixed(2), data.length, code.size)
    fixtures[name] = { grid, setup, modules: code.size }
  }
  writeFileSync(dir + '/fixtures.json', JSON.stringify(fixtures))
} finally {
  await vite.close()
}
