import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH)
const dir = process.argv[2]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const samples = [[], []]

async function open(site) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true })
  page.setDefaultTimeout(120000)
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    assert.equal(url.origin, 'https://trial.local')
    assert.equal(route.request().method(), 'GET')
    assert.match(url.pathname, /^\/(assets\/[\w.-]+)?$/)
    return route.fulfill({ path: site + (url.pathname === '/' ? '/sheet-trial.html' : url.pathname) })
  })
  await page.goto('https://trial.local/')
  return page
}

try {
  // Use the same round 1 input for both builds. The old reader cannot
  // read a version 2 sheet. Discard the first scan in each tab.
  const pages = [await open(resolve(process.env.R1_SITE)), await open(resolve(dir, 'site'))]
  console.log('Chromium', browser.version())
  for (let round = 0; round <= 12; round++) {
    for (const [index, page] of pages.entries()) {
      await page.bringToFront()
      await page.locator('.photo-file').setInputFiles(dir + '/tune/legacy.jpg')
      await page.waitForFunction(() => !document.querySelector('.choose').disabled)
      assert.equal(await page.locator('.box').count(), 512)
      const message = await page.locator('.progress').textContent()
      const elapsed = Number(message.match(/(\d+) ms$/)[1])
      if (round) samples[index].push(elapsed)
      console.log(round, index + 1, elapsed)
    }
  }
  for (const times of samples) {
    const sorted = times.toSorted((a, b) => a - b)
    console.log('mean', times.reduce((a, b) => a + b) / times.length, 'median', (sorted[5] + sorted[6]) / 2)
  }
} finally {
  await browser.close()
}
