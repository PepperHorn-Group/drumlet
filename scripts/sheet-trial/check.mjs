import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'

const require = createRequire(import.meta.url)
const [, , dir, state, mode] = process.argv
const chromium = require(process.env.PLAYWRIGHT_CORE_PATH).chromium
const webkit = require(homedir() + '/ph-vexflow-view/node_modules/playwright-core').webkit
const origin = 'https://127.0.0.1:5531'
const fixtures = JSON.parse(readFileSync(dir + '/fixtures.json'))

async function launch(engine) {
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROMIUM_PATH } : {})
  const page = await browser.newPage({
    ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2,
  })
  const errors = [], requests = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => requests.push([r.method(), r.url()]))
  page.setDefaultTimeout(120000)
  await page.goto(origin)
  return { page, browser, errors, requests }
}

async function scan(page, file) {
  await page.locator('.photo-file').setInputFiles(dir + '/' + file)
  await page.waitForFunction(() => !document.querySelector('.choose').disabled)
  return page.evaluate(() => {
    const text = document.querySelector('.progress').textContent
    if (document.querySelector('.result').hidden) throw new Error(text)
    const marks = document.querySelector('.review').hidden ? [] :
      [...document.querySelectorAll('.box')].map(b => (b.ariaPressed === 'true' ? 1 : 0) + (b.classList.contains('check') ? 2 : 0))
    return { text, marks }
  })
}

async function scanBatch(cases) {
  const { page, browser, errors, requests } = await launch(chromium)
  try {
    const results = []
    for (const row of cases) {
      const { marks, text } = await scan(page, mode + '/' + row.path)
      if (marks.length) assert.equal(marks.length, row.key.length)
      const wrong = [], silent = []
      marks.forEach((mark, i) => {
        if (Boolean(mark & 1) === !['erased', 'rest'].includes(row.key[i])) return
        wrong.push(i)
        if (mark < 2) silent.push(i)
      })
      if (!marks.length || wrong.length) console.log(row.path, row.name, row.damage, text, wrong.length, silent.length)
      results.push({ ...row, text, marks, wrong, silent })
      if (results.length % 20 === 0) console.log('Scanned', results.length, 'of', cases.length)
    }
    assert.equal(requests.filter(([method]) => method !== 'GET').length, 0)
    assert.deepEqual(errors, [])
    return results
  } finally {
    await browser.close()
  }
}

async function evaluate() {
  const cases = JSON.parse(readFileSync(dir + '/' + mode + '/cases.json'))
  const workers = process.env.TRIAL_WORKERS === '1' ? 1 : 2
  const batches = Array.from({ length: workers }, (_, i) =>
    scanBatch(cases.filter((_, index) => index % workers === i)))
  const results = (await Promise.all(batches)).flat().sort((a, b) => a.path.localeCompare(b.path))
  writeFileSync(dir + '/' + mode + '/results.json', JSON.stringify(results))
  for (const design of ['ruled', 'rounded']) {
    const subset = results.filter(r => r.design === design)
    for (const group of ['all', 'children', ...new Set(subset.flatMap(r => [r.material, r.damage]))]) {
      const rows = subset.filter(r => group === 'all' || (group === 'children' && r.children) ||
        [r.material, r.damage].includes(group))
      const good = rows.filter(r => r.marks.length)
      const total = good.reduce((s, r) => s + r.marks.length, 0)
      const wrong = good.reduce((s, r) => s + r.wrong.length, 0)
      const flagged = good.reduce((s, r) => s + r.marks.filter(m => m >= 2).length, 0)
      const silent = good.reduce((s, r) => s + r.silent.length, 0)
      console.log(design, group, good.length + '/' + rows.length, total - wrong, total, wrong, silent,
        flagged, (flagged / good.length).toFixed(2))
    }
    const children = subset.filter(r => r.children && r.marks.length)
    for (const kind of ['all', 'cross', 'tick', 'dot', 'ring', 'stroke']) {
      let hits = 0, total = 0, silent = 0
      for (const r of children) r.key.forEach((shape, i) => {
        if (shape === 'rest' || (kind !== 'all' && shape !== kind)) return
        total++
        if (r.marks[i] & 1) hits++
        else if (r.marks[i] < 2) silent++
      })
      console.log(design, 'children', kind, hits, total, 'unflagged misses', silent)
      if (design === 'rounded' && mode === 'score' && kind === 'all') {
        assert.ok(total > 0 && hits / total >= .99, 'Children’s marks')
        assert.equal(silent, 0, 'Unflagged misses on children’s marks')
      }
    }
  }
  if (mode === 'score') {
    const blanks = results.filter(r => r.blank)
    assert.ok(blanks.length && blanks.every(r => r.marks.length && !r.wrong.length), 'Blank sheets')
    const rated = results.filter(r => r.design === 'rounded' && r.marks.length)
    const total = rated.reduce((sum, r) => sum + r.marks.length, 0)
    assert.ok(rated.reduce((sum, r) => sum + r.wrong.length, 0) / total <= .0068, 'Wrong boxes')
    assert.ok(rated.reduce((sum, r) => sum + r.silent.length, 0) / total <= .00114, 'Unflagged errors')
  }
}

if (mode === 'tune') await evaluate()

function bytes(requests) {
  let total = 0
  for (const [method, url] of requests) {
    assert.equal(method, 'GET')
    if (url.startsWith('blob:' + origin + '/')) continue
    assert.match(url, /^https:\/\/127\.0\.0\.1:5531\/assets\/[\w-]+\.(js|wasm)$/)
    total += gzipSync(readFileSync(state + '/site' + new URL(url).pathname)).length
  }
  return total
}

async function journey(engine) {
  const { page, browser, requests, errors } = await launch(engine)
  const photos = state + '/photos'
  const folders = () => existsSync(photos) ? readdirSync(photos) : []
  const prior = folders()
  try {
    const engineName = engine.name()
    console.log(engineName, browser.version())
    const initial = requests.length
    const download = async (n, pages) => {
      const waiting = page.waitForEvent('download', { timeout: 60000 })
      await page.locator('.pdf').nth(n).tap()
      const pdf = await waiting
      const path = await pdf.path()
      assert.match(readFileSync(path, { encoding: 'latin1' }).slice(0, 8), /^%PDF/)
      const { execFileSync } = await import('node:child_process')
      assert.match(execFileSync('pdfinfo', [path], { encoding: 'utf8' }), new RegExp('Pages: +'+pages+'\\n'))
      console.log('download', pdf.suggestedFilename(), pages)
    }
    await page.screenshot({ path: dir + '/' + engineName + '-start.png' })
    for (let n = 0; n < 6; n++) await download(n, 1)
    await page.locator('.link').fill(readFileSync(dir + '/share.txt', 'utf8'))
    await page.locator('.name').fill('Pápér 🥁')
    await download(7, 3)
    const printAssets = requests.slice(initial)
    const before = requests.length
    const input = page.waitForEvent('filechooser')
    await page.locator('.choose').tap()
    await (await input).setFiles(dir + '/tune/turn90.png')
    await page.locator('.score').waitFor({ state: 'visible' })
    assert.equal(await page.locator('.box').count(), 512)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    assert.deepEqual(prior, folders())
    assert.equal(await page.locator('.straight').evaluate(c => c.width), 2376)
    const scanAssets = requests.slice(before)
    console.log('print gzip', bytes(printAssets), 'scan gzip', bytes([...scanAssets, ...printAssets.filter(([,url]) => url.includes('/code-'))]))
    await page.locator('.review').scrollIntoViewIfNeeded()
    await page.screenshot({ path: dir + '/' + engineName + '-review.png' })
    const box = page.locator('.box:not(.check)').first()
    const hit = await box.getAttribute('aria-pressed')
    const adjacent = page.locator('.box').nth(1)
    const beforeTap = await adjacent.getAttribute('aria-pressed')
    assert.ok((await box.boundingBox()).width < 44)
    await box.tap()
    assert.equal(hit, await box.getAttribute('aria-pressed'))
    assert.match(await page.locator('.selection').textContent(), /Enlarged/)
    assert.ok((await box.boundingBox()).width >= 47)
    await box.tap()
    assert.notEqual(hit, await box.getAttribute('aria-pressed'))
    assert.equal(beforeTap, await adjacent.getAttribute('aria-pressed'))
    assert.match(await page.locator('.selection').textContent(), /step 1 .*Corrected/)
    assert.match(await page.locator('.score').textContent(), /511 right · 1 wrong · 1 wrong without a highlight/)
    await box.tap()
    assert.match(await page.locator('.score').textContent(), /512 right · 0 wrong/)
    await box.tap()
    await page.locator('.play').tap()
    assert.equal(await page.locator('.play').textContent(), 'Stop')
    await page.locator('.play').tap()
    assert.equal(requests.filter(([method]) => method !== 'GET').length, 0)
    assert.deepEqual(prior, folders())
    await page.locator('.send').tap()
    await page.getByText('Saved to the trial computer.').waitFor()
    assert.deepEqual(requests.filter(([method]) => method !== 'GET'), [['POST', origin + '/trial']])
    const saved = folders().filter(name => !prior.includes(name))
    assert.equal(saved.length, 1)
    const folder = photos + '/' + saved[0]
    const submission = JSON.parse(readFileSync(folder + '/reading.json'))
    assert.deepEqual(submission.reading.setup, fixtures.A416.setup)
    assert.equal(submission.reading.marks.length, 512)
    assert.deepEqual(submission.corrections, [0])
    assert.ok(readFileSync(folder + '/photo.jpg').length > 100000)
    assert.equal((await page.request.get(origin + '/photos/' + saved[0] + '/photo.jpg')).status(), 404)
    const bad = await page.request.post(origin + '/trial', { headers: { Origin: origin }, data: { ...submission, photo: 'data:text/plain;base64,QQ==' } })
    assert.equal(bad.status(), 400)
    assert.equal((await page.request.post(origin + '/trial', { data: submission })).status(), 403)
    assert.equal((await page.request.post(origin + '/trial', { headers: { Origin: origin }, data: 'text' })).status(), 415)
    assert.equal(folders().length, prior.length + 1)
    console.log('390px journey passed', submission.timeMs, 'ms', errors)
    assert.deepEqual(errors, [])
  } catch (error) {
    console.error(await page.locator('body').innerText(), errors)
    throw error
  } finally {
    await browser.close()
  }
}

async function controls() {
  const { page, browser, errors, requests } = await launch(chromium)
  try {
    const cdp = await page.context().newCDPSession(page)
    const initial = requests.length
    for (const rate of [1, 4]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate })
      for (let i = 0; i < 3; i++) {
        const result = await scan(page, 'tune/large.jpg')
        assert.equal(result.marks.length, 512)
        console.log('12 MP', rate, result.text)
        if (rate === 1 && !i) console.log('scan alone gzip', bytes(requests.slice(initial)))
      }
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    for (const { path, hits, size } of JSON.parse(readFileSync(dir + '/compatibility.json'))) {
      const result = await scan(page, path)
      assert.equal(result.marks.length, size)
      assert.deepEqual(result.marks.flatMap((m, i) => m & 1 ? [i] : []), hits)
      console.log(path, size, 'correct')
    }
    const cases = JSON.parse(readFileSync(dir + '/tune/cases.json'))
    for (const test of cases.filter(c => c.blank && c.damage.startsWith('curl') && c.name === 'A416')) {
      const curl = await scan(page, 'tune/' + test.path)
      assert.equal(curl.marks.length, 512)
      assert.equal(curl.marks.filter(m => m & 1).length, 0)
    }
    const regressions = [
      ['50016-rounded', 64], ['50134-rounded', 64], ['50136-rounded', 64],
      ['70176-ruled', 128], ['70216-ruled', 512],
    ]
    for (const [name, size] of regressions) {
      const blank = await scan(page, 'tune/' + name + '.jpg')
      assert.equal(blank.marks.length, size)
      assert.ok(blank.marks.every(m => !(m & 1)), 'No hits on blank ' + name)
      console.log('Blank', name, '0 hits')
    }
    const base = await scan(page, 'tune/turn0.png')
    assert.equal(base.marks.length, 512)
    for (const turn of [90, 180, 270]) {
      const result = await scan(page, 'tune/turn' + turn + '.png')
      console.log('turn', turn, result.text, 'different marks', base.marks.filter((m,i) => (m&1) !== (result.marks[i]&1)).length)
      assert.deepEqual(result.marks.map(m=>m&1), base.marks.map(m=>m&1))
    }
    const exif = await scan(page, 'tune/exif.jpg')
    const plain = await scan(page, 'tune/plain.jpg')
    assert.equal(exif.marks.length, 512)
    assert.deepEqual(exif.marks.map(m => m & 1), plain.marks.map(m => m & 1))
    console.log('EXIF orientation 6 matches plain JPEG')
    const failures = { missing: 'No sheet', dark: 'The picture', corner: 'A corner', code: 'The code' }
    for (const [failure, expected] of Object.entries(failures)) {
      const result = await scan(page, 'tune/' + failure + '.jpg')
      console.log(failure, result.text)
      assert.equal(result.marks.length, 0)
      assert.ok(result.text.startsWith(expected))
    }
    for (let width = 250; width <= 2100; width += width < 600 ? 10 : 50) {
      const result = await scan(page, 'tune/width' + width + '.jpg')
      console.log(width, result.text)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}

if (mode === 'journey' || mode === 'score') {
  await journey(chromium)
  await journey(webkit)
}
if (mode === 'controls' || mode === 'score') await controls()
if (mode === 'score') await evaluate()
