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
const InvoiceDocument = forwardRef(function InvoiceDocument({ invoice, template, totals }, ref) {
  const v = buildView(invoice, template, totals)
  const { t, color, gst } = v
  const qr = useQrSize(v)

  const th = 'px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider'
  const td = 'px-3 py-2.5 align-top'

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

        {/* Bill to, and ship to when the goods go elsewhere */}
        <div className="mt-6 flex rounded-lg px-4 py-3" style={{ background: tint(color, 0.07) }}>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
              Bill To
            </div>
            <div className="mt-0.5 text-[15px] font-semibold">{v.customer.name}</div>
            {v.customer.address && <div className="whitespace-pre-line text-slate-600">{v.customer.address}</div>}
            {v.customer.phone && <div className="text-slate-600">Ph: {v.customer.phone}</div>}
            {v.customer.gstin && <div className="font-medium">GSTIN: {v.customer.gstin}</div>}
            {v.customer.state && <div className="text-slate-600">State: {v.customer.state}</div>}
          </div>
          {v.ship && (
            <div className="ml-6 min-w-0 flex-1 border-l pl-6" style={{ borderColor: tint(color, 0.25) }}>
              <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color }}>
                Ship To
              </div>
              <div className="mt-0.5 text-[15px] font-semibold">{v.ship.name}</div>
              {v.ship.address && <div className="whitespace-pre-line text-slate-600">{v.ship.address}</div>}
              {v.ship.state && <div className="text-slate-600">State: {v.ship.state}</div>}
            </div>
          )}
        </div>

        {/* Items */}
        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr style={{ background: color, color: '#fff' }}>
              <th className={th} style={{ width: 36 }}>#</th>
              <th className={th}>Item</th>
              {gst && <th className={th} style={{ width: 80 }}>HSN/SAC</th>}
              <th className={`${th} text-right`} style={{ width: 60 }}>Pcs</th>
              <th className={`${th} text-right`} style={{ width: 105 }}>Rate</th>
              {gst && <th className={`${th} text-right`} style={{ width: 62 }}>GST</th>}
              <th className={`${th} text-right`} style={{ width: 120 }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {v.items.map((i, idx) => (
              <tr
                key={i.id}
                style={{ background: idx % 2 ? tint(color, 0.035) : '#fff' }}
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
            <div className="mt-0.5 font-medium">{amountInWords(v.grandTotal)}</div>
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
          </div>
        </div>

        <div className="flex-1" />

        {/* Bank details, QR, signature */}
        {v.showFooter && (
          <div className="mt-8 flex items-end justify-between border-t border-slate-200 pt-5">
            {/* Left: one heading over the QR and the bank details */}
            <div className="min-w-0 flex-1" style={{ marginRight: FOOTER.colGap }}>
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
            <div className="flex shrink-0 flex-col items-center text-center" style={{ width: FOOTER.sigW }}>
              {t.signature ? (
                <img src={t.signature} alt="" style={{ maxHeight: 56, maxWidth: 160, objectFit: 'contain' }} />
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
