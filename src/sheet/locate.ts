// SPDX-License-Identifier: MIT
import { inset, type Point } from './layout'

function gray(data: Uint8ClampedArray, index: number) {
  const i = index * 4
  return (data[i]! + 2 * data[i + 1]! + data[i + 2]!) >> 2
}

// Find isolated dark components with a white centre. A tile's brightest
// pixels estimate paper white even when two corners are in shade.
export function rings(image: ImageData) {
  const stride = Math.ceil(Math.max(image.width, image.height) / 1400)
  const w = Math.floor(image.width / stride), h = Math.floor(image.height / stride)
  const mask = new Uint8Array(w * h)
  const span = Math.max(w, h)
  const tile = Math.ceil(span / 14)
  let brightest = 0
  for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) {
    let white = 0
    const bottom = Math.min(y + tile, h), right = Math.min(x + tile, w)
    for (let j = y; j < bottom; j++) for (let i = x; i < right; i++) {
      const v = gray(image.data, (j * image.width + i) * stride)
      if (v > white) white = v
      mask[j * w + i] = v
    }
    brightest = Math.max(brightest, white)
    for (let j = y; j < bottom; j++) for (let i = x; i < right; i++)
      mask[j * w + i] = +(mask[j * w + i]! < white * .54)
  }
  if (brightest < 70) return null
  const points: (Point & { area: number })[] = []
  const queue = new Int32Array(mask.length)
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue
    let minX = w, minY = h, maxX = 0, maxY = 0, sx = 0, sy = 0
    let count = 1
    queue[0] = k
    mask[k] = 0
    for (let i = 0; i < count; i++) {
      const p = queue[i]!, x = p % w, y = Math.floor(p / w)
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
      sx += x
      sy += y
      for (const next of [p - 1, p + 1, p - w, p + w]) {
        if (mask[next]) {
          mask[next] = 0
          queue[count++] = next
        }
      }
    }
    const dx = maxX - minX + 1, dy = maxY - minY + 1
    const area = dx * dy
    if (Math.min(dx, dy) < span / 85 || Math.max(dx, dy) > span / 14 ||
        dx / dy < .52 || dx / dy > 1.9 || count / area < .39 || count / area > .72) continue
    const x = sx / count * stride, y = sy / count * stride
    // A cross or a filled dot may have a similar bounding rectangle.
    let light = 0, dark = 0
    for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8
      const at = (r: number) => gray(image.data, Math.round(y + dy * stride * r * Math.sin(a)) * image.width +
        Math.round(x + dx * stride * r * Math.cos(a)))
      light += at(.13)
      dark += at(.38)
    }
    if (dark < light * .38) points.push({ x, y, area })
  }
  return points.sort((a, b) => b.area - a.area)
}

export function orderCorners(points: Point[]) {
  const four = points.slice(0, 4)
  const x = four.reduce((sum, p) => sum + p.x, 0) / 4
  const y = four.reduce((sum, p) => sum + p.y, 0) / 4
  const angle = (p: Point) => Math.atan2(p.y - y, p.x - x)
  return four.sort((a, b) => angle(a) - angle(b))
}

// Project the unit square between the ring centres into the photograph.
// Sample at pixel centres, including outside the square for the page edges.
export function warp(image: ImageData, corners: Point[], width: number, height: number,
                     x0: number, y0: number, dx: number, dy: number) {
  const a = corners[0]!, b = corners[1]!, c = corners[2]!, d = corners[3]!
  const rx = a.x - b.x + c.x - d.x, ry = a.y - b.y + c.y - d.y
  const det = (b.x - c.x) * (d.y - c.y) - (d.x - c.x) * (b.y - c.y)
  const g = (rx * (d.y - c.y) - (d.x - c.x) * ry) / det
  const h = ((b.x - c.x) * ry - rx * (b.y - c.y)) / det
  const bx = b.x * (1 + g) - a.x, by = b.y * (1 + g) - a.y
  const cx = d.x * (1 + h) - a.x, cy = d.y * (1 + h) - a.y
  const result = new ImageData(width, height)
  const pixels = new Uint32Array(result.data.buffer)
  const src = new Uint32Array(image.data.buffer, image.data.byteOffset, image.width * image.height)
  const { width: w, height: rows } = image
  for (let j = 0; j < height; j++) {
    const v = y0 + (j + .5) * dy
    for (let i = 0; i < width; i++) {
      const u = x0 + (i + .5) * dx
      const scale = 1 / (1 + g * u + h * v)
      const x = Math.round((a.x + bx * u + cx * v) * scale)
      const y = Math.round((a.y + by * u + cy * v) * scale)
      pixels[j * width + i] = x < 0 || x >= w || y < 0 || y >= rows ? 0xffffffff : src[y * w + x]!
    }
  }
  return result
}

export const ppm = 8
export function straighten(image: ImageData, corners: Point[], width: number, height: number) {
  const w = width - inset * 2, h = height - inset * 2
  return warp(image, corners, Math.round(width * ppm), Math.round(height * ppm),
    -inset / w, -inset / h, 1 / (ppm * w), 1 / (ppm * h))
}

export function grayscale({ width, height, data }: ImageData) {
  const pixels = new Uint8Array(width * height)
  for (let i = 0; i < pixels.length; i++) pixels[i] = gray(data, i)
  return pixels
}
