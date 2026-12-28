// SPDX-License-Identifier: MIT
/// <reference types="vite/client" />
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { align, classify, type Box } from './marks'
import { unpack } from './code'
import { layout, type Layout, type Setup } from './layout'
import { grayscale, orderCorners, rings, straighten, warp } from './locate'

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
  boxes: Box[]
  marks: Mark[]
  photo: ImageData
}

export const unsure = (mark: Mark) => mark.confidence < .8

export async function readSheet(image: ImageData): Promise<Reading | keyof typeof failures> {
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
    const pixels = grayscale(warp(image, corners, 120, 120, .74, -.05, .25 / 120, .32 / 120))
    let contrast = 0
    for (let k = 0; k < pixels.length - 5; k += 7)
      contrast += Math.abs(pixels[k]! - pixels[k + 5]!)
    return { corners, contrast }
  }).sort((a, b) => b.contrast - a.contrast)
  for (const { corners } of crops) {
    const crop = warp(image, corners, 640, 640, .74, -.05, .25 / 640, .32 / 640)
    const [result] = await readBarcodes(crop, { formats: ['QRCode'], maxNumberOfSymbols: 1, textMode: 'Hex' })
    if (!result) continue
    const decoded = await unpack(result.bytes)
    if (decoded === 'newer') return 'newer'
    if (!decoded) continue
    const { setup, version } = decoded
    const grid = layout(setup.paper, setup.groove.t.length, setup.groove.sp, version)
    const photo = straighten(image, corners, grid.width, grid.height)
    const pixels = grayscale(photo)
    const boxes = align(pixels, photo.width, grid)
    const marks = classify(photo, pixels, boxes, grid)
    return { setup, grid, boxes, marks, photo }
  }
  return crops[0]!.contrast < 26000 ? 'quality' : 'code'
}
