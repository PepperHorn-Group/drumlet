// SPDX-License-Identifier: MIT
import { PDFDocument, StandardFonts, type Color, grayscale, rgb } from 'pdf-lib'
import { encode } from 'uqr'
import { type V4Payload, hydratePayload } from '../state/shareCodec'
import { counts, layout, qrSize, ringRadius, type Paper } from './layout'
import { pack } from './code'

const mm = 72 / 25.4

export async function printSheets(groove: V4Payload, paper: Paper, title: string, id = crypto.randomUUID().slice(0, 13)) {
  const grid = layout(paper, groove.t.length, groove.sp)
  const { width, height, left, top, dx, dy, gap, qr } = grid
  const doc = await PDFDocument.create()
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const total = groove.pg.length
  const steps = counts(groove)

  for (const [index, source] of groove.pg.entries()) {
    const page = doc.addPage([width * mm, height * mm])
    const n = source.n || `Page ${index + 1}`
    const setup = { ...groove, pg: [{ n, s: groove.t.map(() => 0 as const) }], pm: null }
    const state = hydratePayload(setup)!.state
    const data = await pack({ paper, id, page: index + 1, total, groove: setup })
    if (data.length > 997) throw new Error('Too much setup for a readable QR code. Try fewer tracks or shorter names.')
    const code = encode(data, { ecc: 'M', border: 0 })
    function rect(x: number, y: number, w: number, h: number, color: Color = grayscale(0)) {
      page.drawRectangle({ x: x * mm, y: (height - y - h) * mm, width: w * mm, height: h * mm, color })
    }
    async function label(text: string, x: number, y: number, pt: number, max: number, heavy = false, center = false) {
      const font = heavy ? bold : regular
      text = text.replace(/\s/g, ' ')
      if (!text) return
      if (!/^[ -~]+$/.test(text)) {
        // Standard PDF fonts lack many characters in user-supplied names.
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(max * 12)
        canvas.height = Math.ceil(pt * 6)
        const ctx = canvas.getContext('2d')!
        ctx.font = `${heavy ? 'bold' : ''} ${pt * 4}px sans-serif`
        ctx.fillText(text, 0, pt * 4, canvas.width)
        const image = await doc.embedPng(canvas.toDataURL())
        page.drawImage(image, { x: x * mm, y: (height - y) * mm - pt / 2, width: canvas.width / 4, height: pt * 1.5 })
        return
      }
      const size = Math.min(pt, max * mm / font.widthOfTextAtSize(text, 1))
      const offset = center ? font.widthOfTextAtSize(text, size) / 2 : 0
      page.drawText(text, { x: x * mm - offset, y: (height - y) * mm, font, size })
    }
    for (const corner of grid.corners) {
      for (const tone of [0, 1]) page.drawCircle({
        x: corner.x * mm, y: (height - corner.y) * mm, size: ringRadius * mm * (tone ? .53 : 1), color: grayscale(tone),
      })
    }
    const unit = qrSize / code.size
    code.data.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        if (!line[col]) continue
        const start = col
        while (line[col + 1]) col++
        rect(qr.x + start * unit, qr.y + row * unit, (col + 1 - start) * unit, unit)
      }
    })

    await label('DRUMLET   /   GROOVE SHEET', 27, 18, 11, 80, true)
    await label(`${paper}    /    ${index + 1} of ${total}`, qr.x - 46, 18, 11, 40)
    await label(title, 27, 32, 28, qr.x - 35, true)
    await label(`${n}     /     ${groove.bb}/${groove.nv.split('/')[1]}     /     ${groove.b} BPM     /     ${groove.sp} steps`, 27, 41, 14, qr.x - 35, true)
    await label('Mark a box for a hit. Then open drumlet.app and choose Scan sheet.', 27, 52, 12, qr.x - 35)
    await label('TRACK', 16, top - 3, 10, 30, true)
    for (const [i, step] of steps.entries()) {
      await label(step.label, left + dx * (i + .5), top - 3, 11, dx - 1, step.beat, true)
    }
    // SVG coordinates run down from the top left. Stroke inside the
    // prescribed outer square so beat accents never close the gap.
    const outlines = steps.map(step => {
      const weight = step.bar ? .25 : step.beat ? .22 : .16
      const side = dx - gap - weight
      const r = Math.min(1.6, side * .16), end = side - r
      const path = `M ${r} 0 H ${end} Q ${side} 0 ${side} ${r} V ${end} Q ${side} ${side} ${end} ${side}
        H ${r} Q 0 ${side} 0 ${end} V ${r} Q 0 0 ${r} 0 Z`
      return { path, weight, color: grayscale(step.bar ? 0 : step.beat ? .16 : .48) }
    })
    for (const [i, track] of state.pages[0]!.tracks.entries()) {
      const y = top + (i + .5) * dy
      const color = parseInt(track.color.slice(1), 16)
      rect(15, y - 1.6, 2, 3.2, rgb((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255))
      await label(track.name, 19, y + 1.25, 11, left - 21, true)
      outlines.forEach(({ path, weight, color }, col) => {
        const margin = (gap + weight) / 2
        page.drawSvgPath(path, {
          x: (left + col * dx + margin) * mm, y: (height - top - i * dy - margin) * mm,
          scale: mm, borderWidth: weight, borderColor: color,
        })
      })
    }
    await label('Use a dark pen or pencil. Keep all four rings and the code in the photo.', 27, height - 14, 10, width - 60)
  }
  return doc.save()
}
