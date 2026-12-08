import { forwardRef } from 'react'
import { QRImage } from './ui'
import { amountInWords, fmtDate, hexA, num } from '../lib/utils'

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
const tidy = (s) =>
  (s || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')

const A4_WIDTH = 794
const A4_HEIGHT = 1123

/** The printable invoice, laid out at A4 size. Used for the preview and for the PDF. */
const InvoiceDocument = forwardRef(function InvoiceDocument({ invoice, template, totals }, ref) {
  const t = template || {}
  const color = t.color || '#4f46e5'
  const gst = totals.gstOn
  const bank = t.bank || {}
  const items = totals.items.filter((i) => i.name?.trim() || i.amount)
  const c = invoice.customer || {}

  const qr =
    t.qrMode === 'upi' && t.upiId?.trim()
      ? { kind: 'upi', text: upiLink({ upiId: t.upiId, name: t.businessName, amount: totals.grandTotal, note: invoice.number }) }
      : t.qrMode === 'image' && t.qrImage
        ? { kind: 'image', src: t.qrImage }
        : null

  const bankRows = [
    ['Account Name', bank.accountName],
    ['Account No', bank.accountNumber],
    ['IFSC', bank.ifsc],
    ['Bank', [bank.bankName, bank.branch].filter(Boolean).join(', ')],
  ].filter(([, v]) => v?.trim())
  if (t.upiId?.trim()) bankRows.push(['UPI ID', t.upiId])

  const rateLabel = (r) => (totals.singleRate != null ? ` (${r}%)` : '')
  const lines = [['Sub Total', totals.subTotal]]
  if (totals.discount) {
    const pct = invoice.discount?.type === 'percent' ? ` (${Number(invoice.discount.value)}%)` : ''
    lines.push([`Discount${pct}`, -totals.discount])
  }
  if (gst) {
    if (totals.discount) lines.push(['Taxable Value', totals.taxable])
    if (totals.intra) {
      lines.push([`CGST${rateLabel(totals.singleRate / 2)}`, totals.cgst])
      lines.push([`SGST${rateLabel(totals.singleRate / 2)}`, totals.sgst])
    } else {
      lines.push([`IGST${rateLabel(totals.singleRate)}`, totals.igst])
    }
  }
  if (totals.roundOff) lines.push(['Round Off', totals.roundOff])

  const th = 'px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider'
  const td = 'px-3 py-2.5 align-top'

  return (
    <div
      ref={ref}
      className="flex flex-col bg-white text-slate-800"
      style={{
        width: A4_WIDTH,
        minHeight: A4_HEIGHT,
        fontFamily: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        fontSize: 13,
        lineHeight: 1.45,
      }}
    >
      <div style={{ height: 8, background: color }} />
      <div className="flex flex-1 flex-col px-10 pt-8 pb-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-6">
          <div className="flex min-w-0 items-start gap-4">
            {t.logo && (
              <img src={t.logo} alt="" style={{ maxHeight: 80, maxWidth: 150, objectFit: 'contain' }} />
            )}
            <div className="min-w-0">
              <div className="text-[22px] leading-tight font-bold" style={{ color }}>
                {t.businessName || 'Your Business'}
              </div>
              {tidy(t.address) && <div className="mt-1 whitespace-pre-line text-slate-600">{tidy(t.address)}</div>}
              {(t.phone || t.email) && (
                <div className="text-slate-600">
                  {[t.phone && `Ph: ${t.phone}`, t.email].filter(Boolean).join('   |   ')}
                </div>
              )}
              {t.website && <div className="text-slate-600">{t.website}</div>}
              {t.gstin && <div className="mt-1 font-semibold">GSTIN: {t.gstin}</div>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[26px] leading-none font-extrabold tracking-wide" style={{ color }}>
              {gst ? 'TAX INVOICE' : 'INVOICE'}
            </div>
            <table className="mt-3 ml-auto text-[12.5px]">
              <tbody>
                <tr>
                  <td className="pr-3 text-slate-500">Invoice No</td>
                  <td className="text-right font-semibold">{invoice.number}</td>
                </tr>
                <tr>
                  <td className="pr-3 text-slate-500">Date</td>
                  <td className="text-right font-semibold">{fmtDate(invoice.date)}</td>
                </tr>
                {invoice.dueDate && (
                  <tr>
                    <td className="pr-3 text-slate-500">Due Date</td>
                    <td className="text-right font-semibold">{fmtDate(invoice.dueDate)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bill to */}
        <div className="mt-6 rounded-lg px-4 py-3" style={{ background: hexA(color, 0.07) }}>
          <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
            Bill To
          </div>
          <div className="mt-0.5 text-[15px] font-semibold">{c.name || '—'}</div>
          {tidy(c.address) && <div className="whitespace-pre-line text-slate-600">{tidy(c.address)}</div>}
          {c.phone && <div className="text-slate-600">Ph: {c.phone}</div>}
          {gst && c.gstin && <div className="font-medium">GSTIN: {c.gstin}</div>}
        </div>

        {/* Items */}
        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr style={{ background: color, color: '#fff' }}>
              <th className={th} style={{ width: 36 }}>#</th>
              <th className={th}>Item</th>
              {gst && <th className={th} style={{ width: 80 }}>HSN/SAC</th>}
              <th className={`${th} text-right`} style={{ width: 60 }}>Qty</th>
              <th className={`${th} text-right`} style={{ width: 105 }}>Rate</th>
              {gst && <th className={`${th} text-right`} style={{ width: 62 }}>GST</th>}
              <th className={`${th} text-right`} style={{ width: 120 }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, idx) => (
              <tr
                key={i.id}
                style={{ background: idx % 2 ? hexA(color, 0.035) : '#fff' }}
                className="border-b border-slate-200"
              >
                <td className={`${td} text-slate-500`}>{idx + 1}</td>
                <td className={`${td} font-medium`}>{i.name}</td>
                {gst && <td className={`${td} text-slate-600`}>{i.hsn}</td>}
                <td className={`${td} text-right`}>{Number(i.qty) || 0}</td>
                <td className={`${td} text-right`}>{num(i.price)}</td>
                {gst && <td className={`${td} text-right`}>{Number(i.gstRate) || 0}%</td>}
                <td className={`${td} text-right font-medium`}>{num(i.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-5 flex items-start justify-between gap-8">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Amount in words
            </div>
            <div className="mt-0.5 font-medium">{amountInWords(totals.grandTotal)}</div>
            {invoice.notes?.trim() && (
              <div className="mt-4">
                <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Notes</div>
                <div className="mt-0.5 whitespace-pre-line text-slate-600">{invoice.notes.trim()}</div>
              </div>
            )}
          </div>
          <div style={{ width: 290 }}>
            {lines.map(([label, value]) => (
              <div key={label} className="flex justify-between py-1 text-slate-600">
                <span>{label}</span>
                <span className="font-medium text-slate-800">
                  {value < 0 ? '- ' : ''}
                  {num(Math.abs(value))}
                </span>
              </div>
            ))}
            <div
              className="mt-2 flex items-center justify-between rounded-lg px-3 py-2.5 text-white"
              style={{ background: color }}
            >
              <span className="font-semibold">Grand Total</span>
              <span className="text-[17px] font-bold">₹ {num(totals.grandTotal)}</span>
            </div>
          </div>
        </div>

        <div className="flex-1" />

        {/* Bank details, QR, signature */}
        {(bankRows.length > 0 || qr || t.signature) && (
          <div className="mt-8 flex items-end justify-between gap-6 border-t border-slate-200 pt-5">
            <div className="min-w-0 flex-1">
              {bankRows.length > 0 && (
                <>
                  <div className="mb-1 text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
                    Bank Details
                  </div>
                  <table className="text-[12.5px]">
                    <tbody>
                      {bankRows.map(([k, v]) => (
                        <tr key={k}>
                          <td className="pr-4 text-slate-500">{k}</td>
                          <td className="font-medium">{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
            {qr && (
              <div className="flex flex-col items-center">
                {qr.kind === 'upi' ? (
                  <QRImage text={qr.text} size={104} />
                ) : (
                  <img src={qr.src} alt="QR" style={{ width: 104, height: 104, objectFit: 'contain' }} />
                )}
                <div className="mt-1 text-[11px] font-semibold text-slate-600">Scan to Pay</div>
              </div>
            )}
            <div className="flex min-w-[170px] flex-col items-center text-center">
              {t.signature ? (
                <img src={t.signature} alt="" style={{ maxHeight: 56, maxWidth: 160, objectFit: 'contain' }} />
              ) : (
                <div style={{ height: 56 }} />
              )}
              <div className="mt-1 w-full border-t border-slate-300 pt-1 text-[11.5px] text-slate-600">
                For {t.businessName || 'Business'}
                <br />
                Authorised Signatory
              </div>
            </div>
          </div>
        )}

        {t.terms?.trim() && (
          <div className="mt-5 text-[11.5px] text-slate-500">
            <div className="font-semibold text-slate-600">Terms &amp; Conditions</div>
            <div className="whitespace-pre-line">{t.terms.trim()}</div>
          </div>
        )}
        {t.footerNote?.trim() && (
          <div className="mt-5 text-center text-[12px] font-medium" style={{ color }}>
            {t.footerNote}
          </div>
        )}
      </div>
    </div>
  )
})

export default InvoiceDocument
