import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'
import { createServer } from 'vite'
import { encode } from 'uqr'

const dir = process.argv[2]
mkdirSync(dir, { recursive: true })
// Render the original PDFs with the actual round 1 printer, including
// its QR header and layout. Keep that code out of the browser bundle.
const ruled = process.argv[3] === 'ruled'
const original = {
  name: 'round-one', enforce: 'pre',
  load(id) {
    const path = relative(process.cwd(), id)
    if (/^src\/sheet\/\w+\.ts$/.test(path))
      return execFileSync('git', ['show', '03f566209b3b6b2928c377ad73be8e49beff9d4e:' + path], { encoding: 'utf8' })
  },
}
const vite = await createServer({
  plugins: ruled ? [original] : [], configFile: false,
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true },
})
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
    assert.deepEqual(await unpack(Uint8Array.from(data)), ruled ? setup : { version: 2, setup })
    assert.equal(await unpack(new Uint8Array([68,76,3])), 'newer')
    const code = encode(data, { ecc: 'M', border: 0 })
    assert.ok(grid.dx >= 6 && grid.dy >= 6)
    if (!ruled) {
      assert.equal(grid.dx, grid.dy)
      assert.ok(grid.gap >= .5 && grid.dx - grid.gap >= 6.5)
      for (const [rows, cols] of [[17, paper === 'A4' ? 34 : 32], [1, 16]]) {
        const limit = layout(paper, rows, cols)
        assert.ok(limit.dx === limit.dy && limit.dx - limit.gap >= 6.5)
      }
      assert.throws(() => layout(paper, 18, 16))
      assert.throws(() => layout(paper, 4, paper === 'A4' ? 35 : 33))
    }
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
      const freshId = (paper === 'A4' ? '45c7a591-2ca' : '17f3bec8-310') + i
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
