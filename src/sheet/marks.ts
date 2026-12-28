// SPDX-License-Identifier: MIT
import type { Layout } from './layout'
import { ppm } from './locate'
import type { Mark } from './read'

// The same measured boundaries drive both sampling and the tap overlay.
export interface Box { left: number, right: number, top: number, bottom: number }

// Trace one row (or column) of boundaries. At each expected division look
// for a dark rule, or for the two outlines on opposite sides of a gap.
// Neighbouring offsets change gradually even where ink hides one outline.
function trace(pixels: Uint8Array, stride: number, along: number, start: number, pitch: number,
               count: number, centre: number, span: number, gap: number) {
  const radius = Math.min(34, Math.floor(pitch * .46))
  const size = 2 * radius + 1
  const back = new Int16Array(size * (count + 1))
  let scores = new Float32Array(size)
  let next = new Float32Array(size)
  const jump = Math.ceil(pitch * .1)
  const half = gap ? Math.round(gap / 2 + .1 * ppm) : 0
  const range = half && half < 6 ? 3 : 5
  const first = Math.round(centre - .29 * span), last = Math.round(centre + .29 * span)
  const margin = half + range + 1
  const profile = new Float32Array(size + 2 * margin)
  for (let n = 0; n <= count; n++) {
    const base = Math.floor(start + n * pitch) - radius - margin
    for (let i = 0; i < profile.length; i++) {
      let sum = 0
      for (let j = first; j <= last; j += 2) sum += pixels[(base + i) * stride + j * along]!
      profile[i] = sum * 2 / (last - first + 2)
    }
    const contrast = (i: number) => (profile[i - range]! + profile[i + range]! -
      profile[i]! - .5 * (profile[i - 1]! + profile[i + 1]!)) / 2
    for (let i = 0; i < size; i++) {
      const k = i + margin
      const strength = !half ? contrast(k) : n === 0 ? contrast(k + half) : n === count ?
        contrast(k - half) : (contrast(k - half) + contrast(k + half)) / 2
      let best = -Infinity
      for (let j = Math.max(0, i - jump); j <= Math.min(size - 1, i + jump); j++) {
        const score = scores[j]! - Math.abs(i - j) * 5
        if (score > best) {
          best = score
          back[n * size + i] = j
        }
      }
      next[i] = best + strength - .12 * Math.abs(i - radius)
    }
    const tmp = next
    next = scores
    scores = tmp
  }
  const edges: number[] = []
  let i = scores.indexOf(Math.max(...scores))
  for (let n = count; n >= 0; n--) {
    edges[n] = Math.floor(start + n * pitch) + i - radius
    i = back[n * size + i]!
  }
  return edges
}

export function align(pixels: Uint8Array, width: number, grid: Layout): Box[] {
  const { rows, cols } = grid
  const x = grid.left * ppm, y = grid.top * ppm, gap = grid.gap * ppm
  const dx = grid.dx * ppm, dy = grid.dy * ppm
  const vertical = Array.from({ length: rows }, (_, r) =>
    trace(pixels, 1, width, x, dx, cols, y + (r + .5) * dy, dy, gap))
  const horizontal = Array.from({ length: cols }, (_, c) =>
    trace(pixels, width, 1, y, dy, rows, x + (c + .5) * dx, dx, gap))
  return vertical.flatMap((v, r) => horizontal.map((h, c) => ({
    left: v[c]!, right: v[c + 1]!, top: h[r]!, bottom: h[r + 1]!,
  })))
}

// Compare each sample with paper on both sides of a stroke. A light or
// shadow gradient alone should not create a hit. Measure colour relative
// to the local paper, allowing for differences in illumination.
function measure(photo: ImageData, p: Uint8Array, box: Box, gap: number) {
  const { width: w, data } = photo
  const inset = Math.round(gap / 2) + (gap ? 6 : 8)
  const x1 = box.left + inset, x2 = box.right - inset
  const y1 = box.top + inset, y2 = box.bottom - inset
  let white = 0, red = 0, blue = 0, light = 0
  for (let j = y1; j < y2; j += 3) for (let i = x1; i < x2; i += 3) {
    const k = j * w + i
    white = Math.max(white, p[k]!)
    if (p[k]! >= white * .88) {
      red += data[4 * k]! - data[4 * k + 1]!
      blue += data[4 * k + 2]! - data[4 * k + 1]!
      light += p[k]!
    }
  }
  red /= Math.max(1, light)
  blue /= Math.max(1, light)
  let strong = 0, faint = 0, dark = 0, trace = 0, level = 0, samples = 0
  let left = x2, right = x1, top = y2, bottom = y1
  // The curved outline enters a rectangular sample at the corners,
  // especially on a dark beat under curl. Keep the straight edges for dots.
  for (let j = y1; j < y2; j++) {
    const trim = gap ? Math.max(0, 6 - Math.min(j - y1, y2 - 1 - j)) : 0
    samples += x2 - x1 - 2 * trim
    for (let i = x1 + trim; i < x2 - trim; i++) {
      const k = j * w + i
      const sample = (p[k]! * 2 + p[k - 1]! + p[k + 1]! + p[k - w]! + p[k + w]!) / 6
      const ref = Math.max(Math.min(p[k - 7]!, p[k + 7]!), Math.min(p[k - w * 7]!, p[k + w * 7]!))
      const diff = (ref - sample) / Math.max(80, ref)
      const dr = data[k * 4]! - data[k * 4 + 1]! - red * p[k]!
      const db = data[k * 4 + 2]! - data[k * 4 + 1]! - blue * p[k]!
      const chroma = Math.max(Math.abs(dr), Math.abs(db), Math.abs(dr - db)) / Math.max(90, white)
      level += sample
      if (diff > .09 || chroma > .08) trace++
      if (diff > .16 || chroma > .12) faint++
      if (diff > .16) dark++
      if (diff > .27 || chroma > .17) {
        strong++
        left = Math.min(left, i)
        right = Math.max(right, i)
        top = Math.min(top, j)
        bottom = Math.max(bottom, j)
      }
    }
  }
  const average = level / samples
  const filled = average < 45 || average < white * .62
  return { strong, faint, dark, trace, filled, left, right, top, bottom }
}

export function classify(photo: ImageData, pixels: Uint8Array, boxes: Box[], grid: Layout): Mark[] {
  const gap = grid.gap * ppm
  const evidence = boxes.map(box => measure(photo, pixels, box, gap))
  return evidence.map((ink, i) => {
    const { strong, faint, trace, filled } = ink
    if (filled) return { hit: true, confidence: .99 }

    // An independent X or dot can sit anywhere. Only discount shallow ink
    // against a shared edge when a stronger stroke meets it from across
    // that edge. Always flag an ambiguous continuation for review.
    const box = boxes[i]!
    const reach = gap / 2 + 11
    const depth = 3 * ppm - gap / 2
    let edge = false
    function continues(j: number, distance: number, penetration: number,
                       side: keyof Box, low: keyof Box, high: keyof Box) {
      if (!strong || distance > reach || penetration > depth) return false
      edge = true
      const other = evidence[j]
      if (!other || other.strong < Math.max(40, strong * 2.4)) return false
      return Math.abs(other[side] - boxes[j]![side]) <= reach &&
        other[low] <= ink[high] + 12 && ink[low] <= other[high] + 12
    }
    const col = i % grid.cols
    const spill =
      (col > 0 && continues(i - 1, ink.left - box.left, ink.right - box.left, 'right', 'top', 'bottom')) ||
      (col + 1 < grid.cols && continues(i + 1, box.right - ink.right, box.right - ink.left, 'left', 'top', 'bottom')) ||
      continues(i - grid.cols, ink.top - box.top, ink.bottom - box.top, 'bottom', 'left', 'right') ||
      continues(i + grid.cols, box.bottom - ink.bottom, box.bottom - ink.top, 'top', 'left', 'right')
    // In deep shade JPEG colour fringes alone can look like faint pencil.
    // Keep the highlight, but look for ink or a dark stroke before playing.
    const pencil = faint >= 20 && (strong > 0 || ink.dark >= 4)
    const hit = !spill && (strong >= 4 || pencil)
    // A clipped dot can leave only a couple of dark pixels.
    const weak = strong < 28 && (strong >= 2 || faint >= 8 || trace >= 24)
    const unsure = weak || (edge && faint >= 4)
    return { hit, confidence: unsure ? .65 : .99 }
  })
}
