// SPDX-License-Identifier: MIT
import { layout, type Setup } from './layout'
import type { V4Payload } from '../state/shareCodec'

// Binary QR. Only page setup crosses the paper boundary. No steps, hands,
// headings, account information, share URL, or arbitrary plugin metadata.
const version = 2
const maxSize = 16384
const fields = ['n', 'st', 'i', 'g', 'sf', 'ki', 'ks', 'vm', 'vo', 'rv'] as const

export async function pack({ paper, id, page, total, groove: g }: Setup) {
  const tracks = g.t.map(track => {
    const row = fields.map(key => track[key])
    while (row.length > 1 && row.at(-1) == null) row.pop()
    return row
  })
  const raw = new TextEncoder().encode(JSON.stringify([
    paper, id, page, total, g.pg[0]!.n, g.b, g.sw, g.st, g.hu, g.sp, g.nv, g.bb, g.sv, tracks,
  ]))
  if (raw.length > maxSize) throw new Error('Shorten the names to fit the QR code.')
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))
  return [68, 76, version, ...new Uint8Array(await new Response(stream).arrayBuffer())]
}

const validName = (name: unknown) => typeof name === 'string' && name.length <= 512
const noteValues = ['1/32', '1/16', '1/8', '1/4', 'd1/4', '1/2']

export async function unpack(bytes: Uint8Array): Promise<{ setup: Setup, version: 1 | 2 } | 'newer' | null> {
  if (bytes[0] !== 68 || bytes[1] !== 76) return null
  if (bytes[2]! > version) return 'newer'
  const format = bytes[2]
  if (format !== 1 && format !== version) return null
  try {
    const reader = new Blob([bytes.slice(3)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
    const raw = new Uint8Array(maxSize)
    let size = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (size + value.length > maxSize) {
        await reader.cancel()
        return null
      }
      raw.set(value, size)
      size += value.length
    }
    const [paper, id, page, total, n, b, sw, st, hu, sp, nv, bb, sv, tracks] =
      JSON.parse(new TextDecoder().decode(raw.subarray(0, size)))
    if (!['A4', 'Letter'].includes(paper) || !validName(id) || !validName(n) ||
        ![page, total, bb].every(Number.isSafeInteger) || page < 1 || page > total || bb < 1 ||
        ![sw, hu, b].every(Number.isFinite) || b <= 0 || !['8th', '16th'].includes(st) ||
        !noteValues.includes(nv) || !noteValues.includes(sv) || !Array.isArray(tracks)) return null
    layout(paper, tracks.length, sp, format)
    const t = tracks.map(row => {
      if (!Array.isArray(row) || !validName(row[0]) || row.length > fields.length ||
          (row[1] != null && !['dm', 'k', 'sf'].includes(row[1])) ||
          row.slice(2, 7).some(x => x != null && !validName(x)) ||
          (row[7] != null && ![1, 3, 7].includes(row[7])) ||
          row.slice(8).some(x => x != null && !Number.isFinite(x))) throw new Error('Bad track')
      return Object.fromEntries(row.flatMap((x, i) => x == null ? [] : [[fields[i], x]])) as V4Payload['t'][number]
    })
    const setup: Setup = { paper, id, page, total, groove: {
      v: 4, b, sw, st, hu, sp, nv, bb, sv, pm: null, t, pg: [{ n, s: t.map(() => 0) }],
    } }
    return { version: format, setup }
  } catch {
    return null
  }
}
