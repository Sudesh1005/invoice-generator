// Size of the payment QR in the invoice footer: as tall as the bank details beside it.
// Used by both the screen preview and the PDF, so they match. All sizes are screen px
// on the 794px-wide A4 layout (the PDF uses px × 0.75).
import { useEffect, useState } from 'react'

export const FOOTER = {
  contentW: 794 - 2 * 40, // page width minus side padding
  sigW: 190, // signature cell of the footer box, fixed (padding included)
  boxPad: 16, // padding inside each cell of the footer box
  qrGap: 20, // between the QR and the bank details
  labelW: 100, // "Account Name" column
  lineH: 12.5 * 1.45, // one line of bank details
  minQr: 72, // never smaller than 4 lines (~1.9 cm printed), so it still scans
  qrOnly: 104, // QR with no bank details beside it
  font: '500 12.5px "Noto Sans"',
}

let ctx
const measure = (text) => {
  ctx ||= document.createElement('canvas').getContext('2d')
  ctx.font = FOOTER.font
  return ctx.measureText(text).width
}

/** How many lines a value takes when wrapped to `width` px (word wrap, long words broken). */
function linesFor(text, width) {
  const space = measure(' ')
  let lines = 1
  let cur = 0
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    let w = measure(word)
    if (cur && cur + space + w <= width) {
      cur += space + w
      continue
    }
    if (cur) lines++
    while (w > width) {
      w -= width
      lines++
    }
    cur = w
  }
  return lines
}

/** QR side in px for the footer described by buildView(). */
export function qrSize(v) {
  if (!v.qr) return 0
  // QR with only a UPI ID (no bank account): keep the full-size QR.
  if (!v.hasBank) return FOOTER.qrOnly
  // Bank cell's text width: the box minus its two borders, the signature cell and the padding.
  const leftW = FOOTER.contentW - 2 - FOOTER.sigW - 2 * FOOTER.boxPad
  // The QR's width narrows the text, which can add wrapped lines, which grows the QR: settle it.
  let size = Math.max(v.bankRows.length * FOOTER.lineH, FOOTER.minQr)
  for (let i = 0; i < 5; i++) {
    const valueW = leftW - size - FOOTER.qrGap - FOOTER.labelW
    const lines = v.bankRows.reduce((n, [, val]) => n + linesFor(val, valueW), 0)
    const next = Math.max(lines * FOOTER.lineH, FOOTER.minQr)
    if (Math.abs(next - size) < 0.5) break
    size = next
  }
  return Math.round(size * 100) / 100
}

/** Load the footer font before measuring with it. */
export const fontReady = () =>
  document.fonts?.load ? document.fonts.load(FOOTER.font).catch(() => {}) : Promise.resolve()

/** QR size for the screen; measured again once the font has loaded. */
export function useQrSize(v) {
  const [, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    fontReady().then(() => alive && setReady(true))
    return () => {
      alive = false
    }
  }, [])
  return qrSize(v)
}
