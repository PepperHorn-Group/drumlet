// SPDX-License-Identifier: MIT
import { decodeShareJson, encodeStatePayload, hydratePayload, readShareCode, type V4Payload } from '../state/shareCodec'
import { example } from './examples'
import type { Paper } from './layout'
import type { Reading, failures } from './read'

const get = <T extends HTMLElement = HTMLElement>(name: string) => document.querySelector<T>('.' + name)!
const button = (name: string) => get<HTMLButtonElement>(name)
const input = (name: string) => get<HTMLInputElement>(name)

function sharedGroove() {
  const code = readShareCode(input('link').value)
  if (!code || code.length > 200000) return null
  try {
    const json = decodeShareJson(code) as V4Payload
    if (!Array.isArray(json.t) || json.t.length > 100 || json.pg?.length > 64) return null
    const decoded = hydratePayload(json)
    if (decoded) return encodeStatePayload(decoded.state)
  } catch {
    return null
  }
}

for (const pdf of document.querySelectorAll<HTMLButtonElement>('.pdf')) {
  pdf.onclick = async () => {
    get('print-status').textContent = ''
    pdf.disabled = true
    try {
      const rows = Number(pdf.dataset.rows)
      const groove = rows ? example(rows) : sharedGroove()
      if (!groove) throw new Error('Paste a Drumlet share link with a groove first.')
      const title = rows ? 'Paper grooves' : input('name').value.trim() || 'Shared groove'
      const paper = pdf.textContent as Paper
      const { printSheets } = await import('./print')
      const bytes = await printSheets(groove, paper, title)
      const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'application/pdf' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `Drumlet-${groove.t.length}x${groove.sp}-${paper}.pdf`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (error) {
      get('print-status').textContent = error instanceof Error ? error.message : 'Could not print this groove.'
    } finally {
      pdf.disabled = false
    }
  }
}

const corrections = new Set<number>()
let reading: Reading | undefined
let failure: keyof typeof failures | undefined
let timeMs = 0
const original = document.createElement('canvas')
const send = button('send')
const play = button('play')
const zoom = button('zoom')
let audio: AudioContext | undefined

function stop() {
  void audio?.close()
  audio = undefined
  play.textContent = 'Play once'
}

play.onclick = () => {
  if (audio) return stop()
  if (!reading) return
  const { marks, setup: { groove }, grid: { cols } } = reading
  const ctx = audio = new AudioContext()
  void ctx.resume()
  const interval = 60 / Math.max(20, groove.b) * Number(groove.nv.split('/')[1]) / Number(groove.sv.split('/')[1])
  const start = ctx.currentTime + .06
  play.textContent = 'Stop'
  marks.forEach(({ hit }, i) => {
    if (hit === corrections.has(i)) return
    const tone = ctx.createOscillator()
    const gain = ctx.createGain()
    const row = Math.floor(i / cols)
    const when = start + (i % cols) * interval
    tone.frequency.value = 100 + 55 * row
    gain.gain.setValueAtTime(.055, when)
    gain.gain.exponentialRampToValueAtTime(.0001, when + .15)
    tone.connect(gain).connect(ctx.destination)
    tone.start(when)
    tone.stop(when + .16)
  })
  setTimeout(() => { if (audio === ctx) stop() }, 200 + interval * cols * 1000)
}

function review({ photo, marks, setup, grid, boxes: bounds }: Reading, unsure: (mark: Reading['marks'][number]) => boolean) {
  const canvas = get<HTMLCanvasElement>('straight')
  canvas.width = photo.width
  canvas.height = photo.height
  canvas.getContext('2d')!.putImageData(photo, 0, 0)
  const boxes = get('boxes')
  const { cols } = grid
  const page = get('page')
  const viewport = get('viewport')
  const feedback = get('selection')
  const smallest = Math.min(...bounds.map(b => Math.min(b.right - b.left, b.bottom - b.top)))
  feedback.textContent = ''
  function resize(target?: HTMLElement) {
    page.style.width = target ? Math.ceil(photo.width * 48 / smallest) + 'px' : ''
    zoom.textContent = target ? 'Fit sheet' : 'Enlarge'
    if (target) {
      viewport.scrollLeft = target.offsetLeft + (target.offsetWidth - viewport.clientWidth) / 2
      viewport.scrollTop = target.offsetTop + (target.offsetHeight - viewport.clientHeight) / 2
    } else {
      viewport.scrollTo(0, 0)
    }
  }
  resize()
  zoom.onclick = () => resize(page.style.width ? undefined : boxes.querySelector<HTMLButtonElement>('.check') ?? button('box'))
  const flagged = marks.filter(unsure).length
  function score() {
    const missed = [...corrections].filter(i => !unsure(marks[i]!)).length
    const left = flagged - corrections.size + missed
    get('score').textContent = `${marks.length - corrections.size} right · ${corrections.size} wrong · ${missed} wrong without a highlight · ${left} to check`
  }
  boxes.replaceChildren()
  marks.forEach((mark, i) => {
    const box = document.createElement('button')
    const { left, top, right, bottom } = bounds[i]!
    Object.assign(box.style, {
      left: left / photo.width * 100 + '%', top: top / photo.height * 100 + '%',
      width: (right - left) / photo.width * 100 + '%', height: (bottom - top) / photo.height * 100 + '%',
    })
    const label = `${setup.groove.t[Math.floor(i / cols)]!.n}, step ${i % cols + 1}`
    function update() {
      const changed = corrections.has(i)
      const check = !changed && unsure(mark)
      box.className = 'box' + (changed ? ' changed' : check ? ' check' : '')
      box.setAttribute('aria-pressed', String(mark.hit !== changed))
      box.setAttribute('aria-label', label + (check ? ', check this step' : changed ? ', corrected' : ''))
    }
    box.onclick = event => {
      boxes.querySelector('.selected')?.classList.remove('selected')
      if (event.detail && !page.style.width && Math.min(box.offsetWidth, box.offsetHeight) < 44) {
        resize(box)
        box.classList.add('selected')
        feedback.textContent = `${label} · Enlarged. Tap a box to correct it.`
        return
      }
      if (corrections.has(i)) corrections.delete(i)
      else corrections.add(i)
      stop()
      update()
      score()
      box.classList.add('selected')
      feedback.textContent = `${label} · ${box.ariaPressed === 'true' ? 'Hit' : 'Rest'} · ${corrections.has(i) ? 'Corrected' : 'Undone'}`
      get('sent').textContent = ''
      send.disabled = false
    }
    update()
    boxes.append(box)
  })
  score()
}

const pickers = ['camera', 'choose']
const disable = (busy: boolean) => {
  for (const name of pickers) button(name).disabled = busy
  get('boxes').inert = busy
}

async function scan(file: File) {
  stop()
  disable(true)
  get('result').hidden = true
  get('sent').textContent = ''
  get('progress').textContent = 'Reading photo…'
  get<HTMLDetailsElement>('print-panel').open = false
  corrections.clear()
  reading = failure = undefined
  const start = performance.now()
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    const [{ readSheet, failures, unsure }] = await Promise.all([import('./read'), image.decode()])
    // HTMLImageElement applies EXIF orientation. Limit the working bitmap for phone cameras.
    const scale = Math.min(1, 4096 / Math.max(image.naturalWidth, image.naturalHeight))
    original.width = Math.round(image.naturalWidth * scale)
    original.height = Math.round(image.naturalHeight * scale)
    const ctx = original.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image, 0, 0, original.width, original.height)
    const result = await readSheet(ctx.getImageData(0, 0, original.width, original.height))
    get('review').hidden = typeof result === 'string'
    let message: string
    if (typeof result === 'string') {
      failure = result
      message = failures[result] + '. Try another photo.'
    } else {
      reading = result
      review(result, unsure)
      message = `${result.setup.groove.pg[0]!.n} · ${result.grid.rows} tracks × ${result.grid.cols} steps`
    }
    get('result').hidden = false
    send.disabled = false
    timeMs = Math.round(performance.now() - start)
    get('progress').textContent = `${message} · ${timeMs} ms`
  } catch {
    get('progress').textContent = 'Could not open this image. Try a JPEG or PNG.'
  } finally {
    URL.revokeObjectURL(image.src)
    disable(false)
  }
}

for (const [i, name] of pickers.entries()) {
  const file = input(i ? 'photo-file' : 'camera-file')
  button(name).onclick = () => file.click()
  file.onchange = () => {
    if (file.files?.[0]) void scan(file.files[0])
    file.value = ''
  }
}

send.onclick = async () => {
  disable(true)
  send.disabled = true
  get('sent').textContent = 'Sending…'
  try {
    const response = await fetch('/trial', {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        photo: original.toDataURL('image/jpeg', .94), timeMs,
        reading: reading ? { setup: reading.setup, marks: reading.marks } : failure,
        corrections: [...corrections],
      }),
    })
    if (!response.ok) throw new Error()
    get('sent').textContent = 'Saved to the trial computer.'
  } catch {
    send.disabled = false
    get('sent').textContent = 'Could not confirm the save. Check the trial connection.'
  } finally {
    disable(false)
  }
}
