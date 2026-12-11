import { forwardRef } from 'react'
import { QRImage, TrimmedQR } from './ui'
import { amountInWords, num } from '../lib/utils'
import { buildView, tint } from '../lib/invoiceView'
import { FOOTER, useQrSize } from '../lib/footerLayout'

const A4_WIDTH = 794
const A4_HEIGHT = 1123

/**
 * The invoice as shown on screen, laid out at A4 size.
 * The downloaded PDF is drawn by lib/InvoicePdf.jsx with the same layout: change both together.
 */
const InvoiceDocument = forwardRef(function InvoiceDocument({ invoice, template, totals, paid = 0 }, ref) {
  const v = buildView(invoice, template, totals, paid)
  const { t, color, gst } = v
  const qr = useQrSize(v)

  const th = 'px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider'
  const td = 'px-3 py-2.5 align-top'
  // Columns left to right (null = Item, which takes the rest); every one but the last has a line on its right.
  const cols = [36, null, gst && 80, 90, 105, gst && 62, 120].filter((w) => w !== false)
  const sep = (c, lineColor = '#cbd5e1') =>
    c < cols.length - 1 ? { borderRight: `1px solid ${lineColor}` } : {}
  const heads = [['#'], ['Item'], gst && ['HSN/SAC'], ['Qty', 'text-right'], ['Rate', 'text-right'], gst && ['GST', 'text-right'], ['Amount', 'text-right']].filter(Boolean)

  return (
    <div
      ref={ref}
      className="flex flex-col bg-white text-slate-800"
      style={{
        width: A4_WIDTH,
        minHeight: A4_HEIGHT,
        fontFamily: '"Noto Sans", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        fontSize: 13,
        lineHeight: 1.45,
      }}
    >
      <div className="flex flex-1 flex-col px-10 pt-6 pb-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-6">
          <div className="flex min-w-0 items-start gap-4">
            {t.logo && (
              <img src={t.logo} alt="" style={{ maxHeight: 80, maxWidth: 150, objectFit: 'contain' }} />
            )}
            <div className="min-w-0">
              <div className="text-[22px] leading-tight font-bold" style={{ color }}>
                {v.businessName}
              </div>
              {v.address && <div className="mt-1 whitespace-pre-line text-slate-600">{v.address}</div>}
              {v.contact && <div className="text-slate-600">{v.contact}</div>}
              {v.website && <div className="text-slate-600">{v.website}</div>}
              {v.taxLine && <div className="mt-1 font-semibold">{v.taxLine}</div>}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[26px] leading-none font-extrabold tracking-wide" style={{ color }}>
              {v.title}
            </div>
            {v.cancelled && (
              <div
                className="mt-2 ml-auto w-fit rounded px-2.5 py-0.5 text-[15px] font-bold tracking-[2px] text-red-600"
                style={{ border: '2px solid #dc2626' }}
              >
                CANCELLED
              </div>
            )}
            <table className="mt-3 ml-auto text-[12.5px]">
              <tbody>
                {v.meta.map(([k, val]) => (
                  <tr key={k}>
                    <td className="pr-3 text-slate-500">{k}</td>
                    <td className="text-right font-semibold">{val}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Thin line in the business colour between the header and the customer */}
        <div className="mt-4" style={{ height: 2, background: color }} />

        {/* Customer, and where to deliver */}
        <div className="mt-4 flex rounded-lg px-4 py-3" style={{ background: tint(color, 0.07) }}>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
              Customer
            </div>
            <div className="mt-0.5 mb-0.5 text-[15px] font-semibold">{v.customer.name}</div>
            {v.customer.phone && <div className="text-slate-600">Ph: {v.customer.phone}</div>}
            {v.customer.email && <div className="break-all text-slate-600">Email: {v.customer.email}</div>}
            {v.customer.gstin && <div className="font-medium">GSTIN: {v.customer.gstin}</div>}
            {v.customer.state && <div className="text-slate-600">State: {v.customer.state}</div>}
          </div>
          <div className="ml-6 min-w-0 flex-1 border-l pl-6" style={{ borderColor: tint(color, 0.25) }}>
            <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
              Delivery Address
            </div>
            <div className="mt-0.5 whitespace-pre-line text-slate-700">{v.delivery}</div>
          </div>
        </div>

        {/* Items. The table stretches down the page, its column lines running to the totals. */}
        <div className="mt-6 flex flex-1 flex-col border border-slate-300">
          <table className="w-full border-separate" style={{ tableLayout: 'fixed', borderSpacing: 0 }}>
            <thead>
              <tr style={{ background: color, color: '#fff' }}>
                {heads.map(([label, align], c) => (
                  <th
                    key={label}
                    className={`${th} ${align || ''}`}
                    style={{ width: cols[c] || undefined, ...sep(c, tint(color, 0.6)) }}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {v.items.map((i, idx) => {
                const cells = [
                  [idx + 1, 'text-slate-500'],
                  [i.name, 'font-medium'],
                  gst && [i.hsn, 'text-slate-600'],
                  [i.qtyText, 'text-right'],
                  [num(i.price), 'text-right'],
                  gst && [`${Number(i.gstRate) || 0}%`, 'text-right'],
                  [num(i.amount), 'text-right font-medium'],
                ].filter(Boolean)
                return (
                  <tr key={i.id}>
                    {cells.map(([text, cls], c) => (
                      <td key={c} className={`${td} ${cls} border-b border-slate-200`} style={sep(c)}>
                        {text}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {/* Empty space under the last item, with the column lines carried down */}
          <div className="flex flex-1">
            {cols.map((w, c) => (
              <div key={c} className={w ? 'shrink-0' : 'min-w-0 flex-1'} style={{ width: w || undefined, ...sep(c) }} />
            ))}
          </div>
        </div>

        {/* Totals: tax summary, amount in words and notes on the left; totals on the right */}
        <div className="mt-5 flex items-start justify-between gap-8">
          <div className="min-w-0 flex-1">
            {v.taxTable && (
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Tax summary</div>
                <table className="mt-1 w-full border-separate rounded border border-slate-300 text-[12px]" style={{ borderSpacing: 0 }}>
                  <thead>
                    <tr className="bg-slate-50">
                      {v.taxTable.heads.map((h, c) => (
                        <th
                          key={h}
                          className={`px-2 py-[3px] text-[11px] font-semibold text-slate-500 ${c ? 'text-right' : 'text-left'}`}
                          style={c ? {} : { width: 60 }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {v.taxTable.rows.map((r) => (
                      <tr key={r[0]}>
                        {r.map((x, c) => (
                          <td
                            key={c}
                            className={`border-t border-slate-200 px-2 py-[3px] ${c ? 'text-right' : 'text-slate-600'}`}
                          >
                            {typeof x === 'number' ? num(x) : x}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className={v.taxTable ? 'mt-3.5' : ''}>
              <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Amount in words</div>
              <div className="mt-0.5 font-medium">{amountInWords(v.grandTotal)}</div>
            </div>
            {v.notes && (
              <div className="mt-4">
                <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Notes</div>
                <div className="mt-0.5 whitespace-pre-line text-slate-600">{v.notes}</div>
              </div>
            )}
          </div>
          <div style={{ width: 290 }}>
            {v.lines.map(([label, value]) => (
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
              <span className="text-[17px] font-bold">₹ {num(v.grandTotal)}</span>
            </div>
            {v.payLines.map(([label, value]) => (
              <div
                key={label}
                className={`flex justify-between px-3 pt-1.5 ${label === 'Balance Due' ? 'font-semibold text-slate-900' : 'text-slate-600'}`}
              >
                <span>{label}</span>
                <span className={label === 'Balance Due' ? '' : 'font-medium text-slate-800'}>₹ {num(value)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bank details, QR, signature */}
        {v.showFooter && (
          // One box: bank details on the left, signature on the right.
          <div className="mt-6 flex border border-slate-300">
            {/* Left: one heading over the QR and the bank details */}
            <div className="min-w-0 flex-1" style={{ padding: FOOTER.boxPad }}>
              {v.paymentHeading && (
                <>
                  <div className="mb-2 text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
                    {v.paymentHeading}
                  </div>
                  {/* QR is exactly as tall as the bank details; the label sits under it. */}
                  <div className="flex items-center" style={{ gap: FOOTER.qrGap }}>
                    {v.qr && (
                      <div className="shrink-0">
                        {v.qr.kind === 'upi' ? (
                          <QRImage text={v.qr.text} size={qr} />
                        ) : (
                          <TrimmedQR src={v.qr.src} size={qr} />
                        )}
                      </div>
                    )}
                    {v.bankRows.length > 0 && (
                      <div className="min-w-0 flex-1 text-[12.5px]">
                        {v.bankRows.map(([k, val]) => (
                          <div key={k} className="flex">
                            <div className="shrink-0 whitespace-nowrap text-slate-500" style={{ width: FOOTER.labelW }}>
                              {k}
                            </div>
                            <div className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{val}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {v.qrLabel && (
                    <div className="mt-1 text-center text-[11px] font-semibold text-slate-600" style={{ width: qr }}>
                      Scan to Pay
                    </div>
                  )}
                </>
              )}
            </div>
            {/* Right: signature */}
            <div
              className="flex shrink-0 flex-col items-center justify-end border-l border-slate-300 text-center"
              style={{ width: FOOTER.sigW, padding: FOOTER.boxPad }}
            >
              {t.signature ? (
                <img src={t.signature} alt="" style={{ maxHeight: 56, maxWidth: 150, objectFit: 'contain' }} />
              ) : (
                <div style={{ height: 56 }} />
              )}
              <div className="mt-1 w-full border-t border-slate-300 pt-1 text-[11.5px] text-slate-600">
                For {v.businessName}
                <br />
                Authorised Signatory
              </div>
            </div>
          </div>
        )}

        {v.terms && (
          <div className="mt-5 text-[11.5px] text-slate-500">
            <div className="font-semibold text-slate-600">Terms &amp; Conditions</div>
            <div className="whitespace-pre-line">{v.terms}</div>
          </div>
        )}
        {v.quoteNote && <div className="mt-4 text-center text-[11.5px] text-slate-500">{v.quoteNote}</div>}
        {v.footerNote && (
          <div className="mt-5 text-center text-[12px] font-medium" style={{ color }}>
            {v.footerNote}
          </div>
        )}
      </div>
    </div>
  )
})

export default InvoiceDocument
