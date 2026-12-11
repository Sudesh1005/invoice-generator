// The downloadable PDF, drawn as real text (selectable, searchable, sharp at any zoom).
// It mirrors components/InvoiceDocument.jsx: change both together.
// Sizes are the screen layout's pixels × 0.75 (794px A4 width → 595pt).
import { Document, Font, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import regular from '../assets/fonts/NotoSans-Regular.ttf'
import medium from '../assets/fonts/NotoSans-Medium.ttf'
import semibold from '../assets/fonts/NotoSans-SemiBold.ttf'
import bold from '../assets/fonts/NotoSans-Bold.ttf'
import tamil from '../assets/fonts/NotoSansTamil-Regular.ttf'
import tamilBold from '../assets/fonts/NotoSansTamil-Bold.ttf'
import { amountInWords, num } from './utils'
import { tint } from './invoiceView'
import { FOOTER } from './footerLayout'

Font.register({
  family: 'Noto Sans',
  fonts: [
    { src: regular, fontWeight: 400 },
    { src: medium, fontWeight: 500 },
    { src: semibold, fontWeight: 600 },
    { src: bold, fontWeight: 700 },
  ],
})
// Tamil names and products: letters missing from Noto Sans are taken from here.
Font.register({
  family: 'Noto Sans Tamil',
  fonts: [
    { src: tamil, fontWeight: 400 },
    { src: tamil, fontWeight: 500 },
    { src: tamilBold, fontWeight: 600 },
    { src: tamilBold, fontWeight: 700 },
  ],
})
// Never break words with hyphens.
Font.registerHyphenationCallback((word) => [word])

const px = (n) => n * 0.75
const C = { text: '#1e293b', muted: '#475569', faint: '#64748b', line: '#e2e8f0', line2: '#cbd5e1', cancel: '#dc2626' }

const s = StyleSheet.create({
  page: {
    fontFamily: ['Noto Sans', 'Noto Sans Tamil'],
    // Every page gets the same margins, so page 2 onward doesn't start at the edge.
    paddingTop: px(24),
    paddingBottom: px(20),
    fontSize: px(13),
    color: C.text,
    lineHeight: 1.45,
    flexDirection: 'column',
  },
  body: { flexGrow: 1, paddingHorizontal: px(40), flexDirection: 'column' },
  row: { flexDirection: 'row' },
  muted: { color: C.muted },
  label: { fontSize: px(11), fontWeight: 600, letterSpacing: px(0.6), textTransform: 'uppercase' },
  th: { fontSize: px(11), fontWeight: 600, color: '#ffffff', letterSpacing: px(0.6), textTransform: 'uppercase' },
  cell: { paddingHorizontal: px(12), paddingVertical: px(10) },
})

const COLS = { idx: px(36), hsn: px(80), qty: px(90), rate: px(105), gst: px(62), amount: px(120) }

export function InvoicePdf({ v, images, qrSize }) {
  const { color, gst } = v
  const cell = (width, extra = {}) => [s.cell, width ? { width } : { flexGrow: 1, flexBasis: 0 }, extra]
  const right = { textAlign: 'right' }
  // Columns left to right; every one but the last has a line on its right.
  const cols = [COLS.idx, null, gst && COLS.hsn, COLS.qty, COLS.rate, gst && COLS.gst, COLS.amount].filter((w) => w !== false)
  const sep = (idx, lineColor = C.line2) =>
    idx < cols.length - 1 ? { borderRightWidth: px(1), borderRightColor: lineColor } : {}
  const heads = [['#'], ['Item'], gst && ['HSN/SAC'], ['Qty', right], ['Rate', right], gst && ['GST', right], ['Amount', right]].filter(Boolean)

  return (
    <Document title={`Invoice ${v.meta[0][1]}`} author={v.businessName} creator="Invoice Generator" producer="Invoice Generator">
      <Page size="A4" style={s.page}>
        <View style={s.body}>
          {/* Header */}
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <View style={[s.row, { flexShrink: 1, alignItems: 'flex-start' }]}>
              {images.logo && (
                <Image src={images.logo.src} style={{ width: images.logo.w, height: images.logo.h, marginRight: px(16) }} />
              )}
              <View style={{ flexShrink: 1 }}>
                <Text style={{ fontSize: px(22), fontWeight: 700, color, lineHeight: 1.2 }}>{v.businessName}</Text>
                {v.address && <Text style={[s.muted, { marginTop: px(4) }]}>{v.address}</Text>}
                {v.contact && <Text style={s.muted}>{v.contact}</Text>}
                {v.website && <Text style={s.muted}>{v.website}</Text>}
                {v.taxLine && <Text style={{ marginTop: px(4), fontWeight: 600 }}>{v.taxLine}</Text>}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', marginLeft: px(24) }}>
              <Text style={{ fontSize: px(26), fontWeight: 700, color, letterSpacing: px(0.6), lineHeight: 1 }}>{v.title}</Text>
              {v.cancelled && (
                <View
                  style={{
                    marginTop: px(8),
                    borderWidth: px(2),
                    borderColor: C.cancel,
                    borderRadius: px(4),
                    paddingHorizontal: px(10),
                    paddingVertical: px(2),
                  }}
                >
                  <Text style={{ color: C.cancel, fontSize: px(15), fontWeight: 700, letterSpacing: px(2) }}>CANCELLED</Text>
                </View>
              )}
              <View style={{ marginTop: px(12) }}>
                {v.meta.map(([k, val]) => (
                  <View key={k} style={[s.row, { justifyContent: 'flex-end', fontSize: px(12.5) }]}>
                    <Text style={{ color: C.faint, marginRight: px(12) }}>{k}</Text>
                    <Text style={{ fontWeight: 600 }}>{val}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Thin line in the business colour between the header and the customer */}
          <View style={{ marginTop: px(16), height: px(2), backgroundColor: color }} />

          {/* Customer, and where to deliver */}
          <View
            style={{
              marginTop: px(16),
              flexDirection: 'row',
              backgroundColor: tint(color, 0.07),
              borderRadius: px(8),
              paddingHorizontal: px(16),
              paddingVertical: px(12),
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={[s.label, { color }]}>Customer</Text>
              <Text style={{ marginTop: px(2), marginBottom: px(2), fontSize: px(15), fontWeight: 600 }}>{v.customer.name}</Text>
              {v.customer.phone && <Text style={s.muted}>Ph: {v.customer.phone}</Text>}
              {v.customer.email && <Text style={s.muted}>Email: {v.customer.email}</Text>}
              {v.customer.gstin && <Text style={{ fontWeight: 500 }}>GSTIN: {v.customer.gstin}</Text>}
              {v.customer.state && <Text style={s.muted}>State: {v.customer.state}</Text>}
            </View>
            <View
              style={{
                flex: 1,
                marginLeft: px(24),
                paddingLeft: px(24),
                borderLeftWidth: px(1),
                borderLeftColor: tint(color, 0.25),
              }}
            >
              <Text style={[s.label, { color }]}>Delivery Address</Text>
              <Text style={{ marginTop: px(2), color: '#334155' }}>{v.delivery}</Text>
            </View>
          </View>

          {/* Items. The table stretches down the page, its column lines running to the totals. */}
          <View
            style={{
              marginTop: px(24),
              flexGrow: 1,
              borderWidth: px(1),
              borderColor: C.line2,
            }}
          >
            <View style={[s.row, { backgroundColor: color }]} fixed>
              {heads.map(([label, align], idx) => (
                <Text key={label} style={[cell(cols[idx]), s.th, align || {}, sep(idx, tint(color, 0.6))]}>
                  {label}
                </Text>
              ))}
            </View>
            {v.items.map((i, idx) => {
              const cells = [
                [idx + 1, { color: C.faint }],
                [i.name, { fontWeight: 500 }],
                gst && [i.hsn, s.muted],
                [i.qtyText, right],
                [num(i.price), right],
                gst && [`${Number(i.gstRate) || 0}%`, right],
                [num(i.amount), [right, { fontWeight: 500 }]],
              ].filter(Boolean)
              return (
                <View key={i.id} wrap={false} style={[s.row, { borderBottomWidth: px(1), borderBottomColor: C.line }]}>
                  {cells.map(([text, style], c) => (
                    <Text key={c} style={[cell(cols[c]), ...[style].flat(), sep(c)]}>
                      {text}
                    </Text>
                  ))}
                </View>
              )
            })}
            {/* Empty space under the last item, with the column lines carried down */}
            <View style={[s.row, { flexGrow: 1 }]}>
              {cols.map((w, c) => (
                <View key={c} style={[w ? { width: w } : { flexGrow: 1, flexBasis: 0 }, sep(c)]} />
              ))}
            </View>
          </View>

          {/* Totals: tax summary, amount in words and notes on the left; totals on the right */}
          <View style={{ marginTop: px(20) }} wrap={false}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <View style={{ flexGrow: 1, flexBasis: 0, marginRight: px(32) }}>
              {v.taxTable && (
                <View>
                  <Text style={[s.label, { color: C.faint }]}>Tax summary</Text>
                  <View style={{ marginTop: px(4), borderWidth: px(1), borderColor: C.line2, borderRadius: px(4) }}>
                    {[v.taxTable.heads, ...v.taxTable.rows].map((r, ri) => (
                      <View
                        key={ri}
                        style={[s.row, ri > 0 && { borderTopWidth: px(1), borderTopColor: C.line }, ri === 0 && { backgroundColor: '#f8fafc' }]}
                      >
                        {r.map((x, c) => (
                          <Text
                            key={c}
                            style={[
                              { paddingHorizontal: px(8), paddingVertical: px(3), fontSize: px(12) },
                              c === 0 ? { width: px(60) } : { flexGrow: 1, flexBasis: 0, textAlign: 'right' },
                              ri === 0 ? { fontWeight: 600, color: C.faint, fontSize: px(11) } : c === 0 ? s.muted : {},
                            ]}
                          >
                            {typeof x === 'number' ? num(x) : x}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                </View>
              )}
              <View style={{ marginTop: v.taxTable ? px(14) : 0 }}>
                <Text style={[s.label, { color: C.faint }]}>Amount in words</Text>
                <Text style={{ marginTop: px(2), fontWeight: 500 }}>{amountInWords(v.grandTotal)}</Text>
              </View>
              {v.notes && (
                <View style={{ marginTop: px(16) }}>
                  <Text style={[s.label, { color: C.faint }]}>Notes</Text>
                  <Text style={[s.muted, { marginTop: px(2) }]}>{v.notes}</Text>
                </View>
              )}
            </View>
            <View style={{ width: px(290) }}>
              {v.lines.map(([label, value]) => (
                <View key={label} style={[s.row, { justifyContent: 'space-between', paddingVertical: px(4) }]}>
                  <Text style={s.muted}>{label}</Text>
                  <Text style={{ fontWeight: 500 }}>
                    {value < 0 ? '- ' : ''}
                    {num(Math.abs(value))}
                  </Text>
                </View>
              ))}
              <View
                style={[
                  s.row,
                  {
                    marginTop: px(8),
                    backgroundColor: color,
                    borderRadius: px(8),
                    paddingHorizontal: px(12),
                    paddingVertical: px(10),
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  },
                ]}
              >
                <Text style={{ color: '#ffffff', fontWeight: 600 }}>Grand Total</Text>
                <Text style={{ color: '#ffffff', fontWeight: 700, fontSize: px(17) }}>₹ {num(v.grandTotal)}</Text>
              </View>
              {v.payLines.map(([label, value]) => {
                const due = label === 'Balance Due'
                return (
                  <View key={label} style={[s.row, { justifyContent: 'space-between', paddingHorizontal: px(12), paddingTop: px(6) }]}>
                    <Text style={due ? { fontWeight: 600 } : s.muted}>{label}</Text>
                    <Text style={{ fontWeight: due ? 600 : 500 }}>₹ {num(value)}</Text>
                  </View>
                )
              })}
            </View>
          </View>
          </View>

          {/* Bank details, QR, signature */}
          <View wrap={false}>
            {v.showFooter && (
              // One box: bank details on the left, signature on the right.
              <View style={[s.row, { marginTop: px(24), borderWidth: px(1), borderColor: C.line2 }]}>
                {/* Left: one heading over the QR and the bank details */}
                <View style={{ flexGrow: 1, flexBasis: 0, padding: px(FOOTER.boxPad) }}>
                  {v.paymentHeading && (
                    <>
                      <Text style={[s.label, { color, marginBottom: px(8) }]}>{v.paymentHeading}</Text>
                      {/* QR is exactly as tall as the bank details; the label sits under it. */}
                      <View style={[s.row, { alignItems: 'center' }]}>
                        {images.qr && (
                          <Image
                            src={images.qr.src}
                            style={{ width: px(qrSize), height: px(qrSize), objectFit: 'contain', marginRight: px(FOOTER.qrGap) }}
                          />
                        )}
                        {v.bankRows.length > 0 && (
                          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
                            {v.bankRows.map(([k, val]) => (
                              <View key={k} style={[s.row, { fontSize: px(12.5) }]}>
                                <Text style={{ color: C.faint, width: px(FOOTER.labelW) }}>{k}</Text>
                                <Text style={{ fontWeight: 500, flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{val}</Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                      {images.qr && v.qrLabel && (
                        <Text
                          style={{
                            width: px(qrSize),
                            marginTop: px(4),
                            textAlign: 'center',
                            fontSize: px(11),
                            fontWeight: 600,
                            color: C.muted,
                          }}
                        >
                          Scan to Pay
                        </Text>
                      )}
                    </>
                  )}
                </View>
                {/* Right: signature */}
                <View
                  style={{
                    width: px(FOOTER.sigW),
                    padding: px(FOOTER.boxPad),
                    borderLeftWidth: px(1),
                    borderLeftColor: C.line2,
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                  }}
                >
                  {images.signature ? (
                    <Image src={images.signature.src} style={{ width: images.signature.w, height: images.signature.h }} />
                  ) : (
                    <View style={{ height: px(56) }} />
                  )}
                  <View
                    style={{
                      marginTop: px(4),
                      width: '100%',
                      borderTopWidth: px(1),
                      borderTopColor: C.line2,
                      paddingTop: px(4),
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: px(11.5), color: C.muted, textAlign: 'center' }}>For {v.businessName}</Text>
                    <Text style={{ fontSize: px(11.5), color: C.muted }}>Authorised Signatory</Text>
                  </View>
                </View>
              </View>
            )}

            {v.terms && (
              <View style={{ marginTop: px(20), fontSize: px(11.5) }}>
                <Text style={{ fontWeight: 600, color: C.muted }}>Terms &amp; Conditions</Text>
                <Text style={{ color: C.faint }}>{v.terms}</Text>
              </View>
            )}
            {v.quoteNote && (
              <Text style={{ marginTop: px(16), textAlign: 'center', fontSize: px(11.5), fontStyle: 'normal', color: C.faint }}>
                {v.quoteNote}
              </Text>
            )}
            {v.footerNote && (
              <Text style={{ marginTop: px(20), textAlign: 'center', fontSize: px(12), fontWeight: 500, color }}>
                {v.footerNote}
              </Text>
            )}
          </View>
        </View>
      </Page>
    </Document>
  )
}
