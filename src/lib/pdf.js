// Builds the invoice PDF as real text. The PDF library is big, so it loads only when needed.
import { createElement } from 'react'
import QRCode from 'qrcode'
import { buildView } from './invoiceView'
import { fontReady, qrSize } from './footerLayout'
import { trimToSquare } from './utils'

/**
 * PDFs accept only PNG/JPEG, and saved images are WebP.
 * Re-encode as PNG and size the image to fit a box (in points), keeping its shape.
 */
function toPng(dataUrl, boxW, boxH) {
  if (!dataUrl) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d').drawImage(img, 0, 0)
      const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight, 1)
      resolve({
        src: c.toDataURL('image/png'),
        w: img.naturalWidth * scale,
        h: img.naturalHeight * scale,
      })
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

const pt = (n) => n * 0.75

export async function invoicePdfBlob(invoice, template, totals, paid = 0) {
  const [{ pdf }, { InvoicePdf }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./InvoicePdf.jsx'),
  ])
  const v = buildView(invoice, template, totals, paid)
  const qrSrc =
    v.qr?.kind === 'upi'
      ? await QRCode.toDataURL(v.qr.text, { margin: 0, width: 400, errorCorrectionLevel: 'M' })
      : await trimToSquare(v.qr?.src) // uploaded QR: border trimmed, like on screen
  const [logo, signature, qr] = await Promise.all([
    // Same limits as the screen: logo up to 150×80px, signature 150×56px.
    toPng(v.t.logo, pt(150), pt(80)),
    toPng(v.t.signature, pt(150), pt(56)),
    toPng(qrSrc, 1e6, 1e6),
  ])
  await fontReady() // the QR size is measured with the invoice font
  return pdf(createElement(InvoicePdf, { v, qrSize: qrSize(v), images: { logo, signature, qr } })).toBlob()
}
