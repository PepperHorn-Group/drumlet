// SPDX-License-Identifier: MIT
/// <reference types="vite/client" />
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { unpack } from './code'
import { layout, type Layout, type Setup } from './layout'
import { grayscale, orderCorners, ppm, rings, straighten, toImage, warp, type Gray } from './locate'

prepareZXingModule({ overrides: { locateFile: () => wasm } })

export const failures = {
  missing: 'No sheet found',
  corner: 'A corner is out of the picture',
  code: 'The code can’t be read',
  quality: 'The picture is too blurred or dark',
  newer: 'The sheet is from a newer version of Drumlet',
}

export interface Mark {
  hit: boolean
  confidence: number
}

export interface Reading {
  setup: Setup
  grid: Layout
  marks: Mark[]
  photo: ImageData
}

export const unsure = (mark: Mark) => mark.confidence < .8

// A curled page can bow by more than the sampling inset. At each column,
// align to the strongest shared dark line across the expected row boundaries.
// The short search window cannot reach the next row.
function alignRows({ pixels, width }: Gray, grid: Layout) {
  const { left, top, dx, dy, cols, rows, bottom } = grid
  const first = Math.round((top - 2.5) * ppm)
  const last = Math.round((bottom + 2.5) * ppm)
  for (let col = 0; col < cols; col++) {
    const x0 = Math.round((left + col * dx) * ppm)
    const x1 = Math.round((left + (col + 1) * dx) * ppm)
    let offset = 0, best = -Infinity
    for (let shift = -18; shift <= 18; shift++) {
      let contrast = 0
      for (let row = 0; row <= rows; row++) {
        const line = (Math.floor((top + row * dy) * ppm) + shift) * width
        for (let x = x0 + 6; x < x1 - 6; x += 3) {
          const k = line + x
          contrast += pixels[k - 5 * width]! + pixels[k + 5 * width]! - 2 * pixels[k]!
        }
      }
      if (contrast > best) {
        best = contrast
        offset = shift
      }
    }
    if (!offset) continue
    for (let j = first; j <= last; j++) {
      const line = (offset > 0 ? j : first + last - j) * width
      pixels.copyWithin(line + x0, line + x0 + offset * width, line + x1 + offset * width)
    }
  }
}

// Compare a smoothed sample with paper on *both* sides of it. A broad
// change in lighting darkens one side as well, unlike a pencil stroke.
function measure({ pixels: p, width: w }: Gray, grid: Layout, index: number): Mark {
  const { left, top, dx, dy, cols } = grid
  const x = left + index % cols * dx, y = top + Math.floor(index / cols) * dy
  const x1 = Math.round((x + 1.15) * ppm), x2 = Math.round((x + dx - 1.15) * ppm)
  const y1 = Math.round((y + 1.3) * ppm), y2 = Math.round((y + dy - 1.3) * ppm)
  let strong = 0, faint = 0, trace = 0, centre = 0, paper = 0, level = 0
  for (let j = y1; j < y2; j++) for (let i = x1; i < x2; i++) {
    const k = j * w + i
    const sample = (p[k]! * 2 + p[k - 1]! + p[k + 1]! + p[k - w]! + p[k + w]!) / 6
    const ref = Math.max(Math.min(p[k - 7]!, p[k + 7]!), Math.min(p[k - w * 7]!, p[k + w * 7]!))
    const diff = (ref - sample) / Math.max(80, ref)
    paper = Math.max(paper, sample)
    level += sample
    if (diff > .1) trace++
    if (diff > .16) faint++
    if (diff > .33) {
      strong++
      if (Math.abs(i / ppm - x - dx / 2) < dx * .21 && Math.abs(j / ppm - y - dy / 2) < dy * .31)
        centre++
    }
  }
  const average = level / ((x2 - x1) * (y2 - y1))
  const filled = average < 45 || average < paper * .62
  if (filled || centre >= 12) return { hit: true, confidence: .99 }
  if (strong >= 10) return { hit: centre >= 3, confidence: .7 }
  if (faint >= 24) return { hit: true, confidence: .6 }
  return { hit: false, confidence: faint >= 9 || trace >= 22 ? .55 : .99 }
}

export async function readSheet(input: ImageData): Promise<Reading | keyof typeof failures> {
  const image = grayscale(input)
  const points = rings(image)
  if (!points) return 'quality'
  if (points.length < 4) return points.length >= 2 ? 'corner' : 'missing'
  const ordered = orderCorners(points)
  // When a ring is cropped, a letter in the title can pass the shape test.
  // Four adjacent corners must still span a plausible page.
  const minSide = Math.max(image.width, image.height) * .25
  if (ordered.some((p, i) => {
    const next = ordered[(i + 1) % 4]!
    return Math.hypot(next.x - p.x, next.y - p.y) < minSide
  })) return 'corner'
  // One crop covers the QR positions on both paper sizes. Try the corner
  // with the most fine detail first. The QR tells us the exact layout.
  const crops = ordered.map((_, i) => {
    const corners = [...ordered.slice(i), ...ordered.slice(0, i)]
    const crop = warp(image, corners, 120, 120, .74, -.05, .25 / 120, .32 / 120)
    let contrast = 0
    for (let k = 0; k < crop.pixels.length - 5; k += 7)
      contrast += Math.abs(crop.pixels[k]! - crop.pixels[k + 5]!)
    return { corners, contrast }
  }).sort((a, b) => b.contrast - a.contrast)
  for (const { corners } of crops) {
    const crop = warp(image, corners, 640, 640, .74, -.05, .25 / 640, .32 / 640)
    const [result] = await readBarcodes(toImage(crop), { formats: ['QRCode'], maxNumberOfSymbols: 1, textMode: 'Hex' })
    if (!result) continue
    const setup = await unpack(result.bytes)
    if (setup === 'newer') return 'newer'
    if (!setup) continue
    const grid = layout(setup.paper, setup.groove.t.length, setup.groove.sp)
    const flat = straighten(image, corners, grid.width, grid.height)
    alignRows(flat, grid)
    const marks = Array.from({ length: grid.rows * grid.cols }, (_, i) => measure(flat, grid, i))
    return { setup, grid, marks, photo: toImage(flat) }
  }
  return crops[0]!.contrast < 26000 ? 'quality' : 'code'
}
