// What the invoice shows, worked out once and used by both the screen preview and the PDF.
import { fmtDate } from './utils'
import { businessState, customerState, stateLabel } from './gst'
import { customerDetails } from './customers'

/** upi://pay link that opens GPay / PhonePe / Paytm with the amount filled in. */
export function upiLink({ upiId, name, amount, note }) {
  const p = [`pa=${encodeURIComponent(upiId.trim())}`]
  if (name) p.push(`pn=${encodeURIComponent(name)}`)
  if (amount > 0) p.push(`am=${amount.toFixed(2)}`)
  p.push('cu=INR')
  if (note) p.push(`tn=${encodeURIComponent(note)}`)
  return `upi://pay?${p.join('&')}`
}

/** Drop blank lines and stray spaces so typed addresses don't leave gaps. */
export const tidy = (s) =>
  (s || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')

export function buildView(invoice, template, totals) {
  const t = template || {}
  const bank = t.bank || {}
  const c = customerDetails(invoice.customer)
  const gst = totals.gstOn
  // A quotation is not a bill: no payment QR, no reverse charge, "Valid Until" instead of due date.
  const quote = invoice.kind === 'quotation'

  const qr = quote
    ? null
    : t.qrMode === 'upi' && t.upiId?.trim()
      ? {
          kind: 'upi',
          text: upiLink({ upiId: t.upiId, name: t.businessName, amount: totals.grandTotal, note: invoice.number }),
        }
      : t.qrMode === 'image' && t.qrImage
        ? { kind: 'image', src: t.qrImage }
        : null

  const bankRows = [
    ['Account Name', bank.accountName],
    ['Account No', bank.accountNumber],
    ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')],
  ].filter(([, v]) => v?.trim())
  const hasBank = bankRows.length > 0
  if (t.upiId?.trim()) bankRows.push(['UPI ID', t.upiId.trim()])

  const lines = [['Sub Total', totals.subTotal]]
  if (totals.discount) {
    const pct = invoice.discount?.type === 'percent' ? ` (${Number(invoice.discount.value)}%)` : ''
    lines.push([`Discount${pct}`, -totals.discount])
  }
  if (gst) {
    if (totals.discount) lines.push(['Taxable Value', totals.taxable])
    // One line per GST rate (and per tax), e.g. "CGST @2.5%". Rates with no tax (0%) are left out.
    const pct = (r) => `${Number(r.toFixed(3))}%`
    const taxed = (totals.byRate || []).filter((b) => b.tax)
    for (const b of taxed) {
      if (totals.intra) {
        lines.push([`CGST @${pct(b.rate / 2)}`, b.cgst])
        lines.push([`SGST @${pct(b.rate / 2)}`, b.sgst])
      } else {
        lines.push([`IGST @${pct(b.rate)}`, b.igst])
      }
    }
    if (!taxed.length) lines.push([totals.intra ? 'CGST + SGST' : 'IGST', 0])
  }
  if (totals.roundOff) lines.push(['Round Off', totals.roundOff])

  const homeState = stateLabel(businessState(t))
  const meta = [
    [quote ? 'Quotation No' : 'Invoice No', invoice.number],
    ['Date', fmtDate(invoice.date)],
  ]
  if (invoice.dueDate) meta.push([quote ? 'Valid Until' : 'Due Date', fmtDate(invoice.dueDate)])
  if (!quote && invoice.fromQuote?.number) meta.push(['Quotation Ref', invoice.fromQuote.number])
  if (gst && stateLabel(invoice.placeOfSupply)) meta.push(['Place of Supply', stateLabel(invoice.placeOfSupply)])
  // Tax invoices must say whether the buyer pays the tax under reverse charge; here they never do.
  if (gst && !quote) meta.push(['Reverse Charge', 'No'])

  return {
    t,
    color: t.color || '#4f46e5',
    gst,
    title: quote ? 'QUOTATION' : gst ? 'TAX INVOICE' : 'INVOICE',
    quoteNote: quote ? 'This is a quotation, not a tax invoice.' : '',
    // A cancelled invoice is kept (its number stays used) and is stamped CANCELLED.
    cancelled: invoice.status === 'cancelled',
    businessName: t.businessName || 'Your Business',
    address: tidy(t.address),
    contact: [t.phone && `Ph: ${t.phone}`, t.email].filter(Boolean).join('   |   '),
    website: t.website?.trim() || '',
    gstin: t.gstin?.trim() || '',
    // Only tax invoices show the business's GSTIN and state.
    taxLine: [gst && t.gstin?.trim() && `GSTIN: ${t.gstin.trim()}`, gst && homeState && `State: ${homeState}`]
      .filter(Boolean)
      .join('   |   '),
    meta,
    // CUSTOMER block: who the invoice is for.
    customer: {
      name: c.name.trim() || '—',
      phone: c.phone.trim(),
      email: c.email.trim(),
      gstin: gst ? c.gstin.trim() : '',
      state: gst ? stateLabel(customerState(c)) : '',
    },
    // DELIVERY ADDRESS block, always shown.
    delivery: tidy(c.address) || '—',
    items: totals.items.filter((i) => i.name?.trim() || i.amount),
    lines,
    grandTotal: totals.grandTotal,
    notes: invoice.notes?.trim() || '',
    qr,
    bankRows,
    hasBank,
    // The footer's left side: one heading over the QR and the bank details.
    // Without bank details the heading says "Scan to Pay", so the QR needs no label of its own.
    paymentHeading: hasBank ? 'Bank Details' : qr ? 'Scan to Pay' : bankRows.length ? 'Payment Details' : null,
    qrLabel: !!qr && hasBank,
    showFooter: bankRows.length > 0 || !!qr || !!t.signature,
    terms: t.terms?.trim() || '',
    footerNote: t.footerNote?.trim() || '',
  }
}

/** Blend a hex color with white; the same look as a transparent tint on a white page. */
export function tint(hex, alpha) {
  const h = (hex || '#4f46e5').replace('#', '')
  const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h
  const n = parseInt(full, 16)
  const mix = (v) => Math.round(v * alpha + 255 * (1 - alpha))
  const out = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix)
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('')
}
