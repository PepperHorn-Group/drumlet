// SPDX-License-Identifier: MIT
import type { V4Payload } from '../state/shareCodec'

export type Paper = 'A4' | 'Letter'
export interface Setup {
  paper: Paper
  id: string
  page: number
  total: number
  groove: V4Payload
}

export type Point = { x: number, y: number }

// Millimetres from the top left. The fiducials lie outside the writing area.
export const inset = 15
export const ringRadius = 5
export const qrSize = 44

export function layout(paper: Paper, rows: number, cols: number) {
  const [width, height] = paper === 'A4' ? [297, 210] : [279.4, 215.9]
  const corners = [
    { x: inset, y: inset }, { x: width - inset, y: inset },
    { x: width - inset, y: height - inset }, { x: inset, y: height - inset },
  ]
  const left = 50, top = 70
  const right = width - inset, bottom = height - 25
  const dx = (right - left) / cols, dy = (bottom - top) / rows
  const maxRows = Math.floor((bottom - top) / 6)
  if (!Number.isInteger(rows) || rows < 1 || rows > maxRows)
    throw new Error(`Choose a page with 1 to ${maxRows} tracks for ${paper}.`)
  if (!Number.isInteger(cols) || cols < 1 || dx < 6)
    throw new Error(`Choose 1 to ${Math.floor((right - left) / 6)} steps for ${paper}.`)
  return { width, height, corners, qr: { x: width - 73, y: 13 }, left, top, right, bottom, rows, cols, dx, dy }
}

export type Layout = ReturnType<typeof layout>

export function counts({ nv, sv, sp, bb }: V4Payload) {
  const length = (value: string) => value === 'd1/4' ? 1.5 / 4 : 1 / Number(value.split('/')[1])
  const perBeat = Math.max(1, Math.round(length(nv) / length(sv)))
  const subdivisions = perBeat === 4 ? ['', 'e', '&', 'a'] : ['', '&']
  return Array.from({ length: sp }, (_, i) => ({
    label: i % perBeat ? subdivisions[i % perBeat] ?? '+' : String(1 + Math.floor(i / perBeat) % bb),
    beat: i % perBeat === 0, bar: i % (perBeat * bb) === 0,
  }))
}
