import { addDays, r2, today, uid } from './utils'
import { emptyCustomer } from './customers'

export const GST_RATES = [0, 3, 5, 12, 18, 28, 40]

// Units offered in the pick list; any other unit can be typed.
export const UNITS = ['Pcs', 'Nos', 'Kg', 'g', 'Litre', 'ml', 'Box', 'Pack', 'Bag', 'Dozen', 'Metre', 'Hour', 'Day']
export const DEFAULT_UNIT = 'Pcs'
export const MAX_UNIT_LENGTH = 10
/** The unit of an item or product; older ones without a unit count as "Pcs". */
export const unitOf = (x) => String(x?.unit ?? '').trim() || DEFAULT_UNIT

export function newItem(template) {
  return {
    id: uid(),
    name: '',
    hsn: '',
    qty: '1',
    unit: DEFAULT_UNIT,
    price: '',
    gstRate: String(template?.defaultGstRate ?? 18),
  }
}

/** Indian financial year (April to March) of a yyyy-mm-dd date, as "26-27". */
export function fyOf(date) {
  const y = Number(String(date).slice(0, 4))
  const m = Number(String(date).slice(5, 7))
  const start = m >= 4 ? y : y - 1
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`
}

/** Numbering restarts every financial year unless turned off in Settings. */
export const fyReset = (settings) => settings.fyReset !== false

// Invoices and quotations each have their own number series, kept in these settings fields.
const SERIES = {
  invoice: { list: 'invoices', prefix: (s) => s.prefix ?? '', next: 'nextNumber', fy: 'fy' },
  quotation: { list: 'quotations', prefix: (s) => s.quotePrefix ?? 'QT-', next: 'quoteNext', fy: 'quoteFy' },
}

/** "INV-0005/26-27", or "INV-0005" when numbering does not restart each year. */
const formatNumber = (prefix, reset, n, fy) => `${prefix}${String(n).padStart(4, '0')}${reset ? `/${fy}` : ''}`

// GST rules: at most 16 characters, only letters, digits, "-" and "/".
export const MAX_NUMBER_LENGTH = 16
export const cleanPrefix = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9/-]/g, '')

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The running number inside a number made by formatNumber, or 0 if it isn't one. */
function seqOf(prefix, reset, number, fy) {
  const re = new RegExp(`^${escapeRe(prefix)}(\\d+)${reset ? escapeRe(`/${fy}`) : ''}$`)
  const m = re.exec(String(number || '').trim())
  return m ? parseInt(m[1], 10) : 0
}

/**
 * The number a new invoice (or quotation) dated `date` gets: one more than the highest already
 * used in its financial year (cancelled invoices count, so a number is never given out twice),
 * and never below the starting number set in Settings for the current year.
 */
export function nextNumberFor(data, date, kind = 'invoice') {
  const { settings } = data
  const sr = SERIES[kind]
  const prefix = sr.prefix(settings)
  const reset = fyReset(settings)
  const fy = fyOf(date || today())
  const counterFy = settings[sr.fy] || fyOf(today())
  const start = Number(settings[sr.next]) || 1
  const base = !reset || counterFy === fy ? start : 1
  const highest = (data[sr.list] || []).reduce((h, i) => Math.max(h, seqOf(prefix, reset, i.number, fy)), 0)
  const n = Math.max(base, highest + 1)
  return { n, fy, number: formatNumber(prefix, reset, n, fy) }
}

/** Settings after saving a new invoice (or quotation) numbered n in financial year fy. */
export function afterNumberUsed(s, n, fy, kind = 'invoice') {
  const sr = SERIES[kind]
  const cur = Number(s[sr.next]) || 1
  if (!fyReset(s)) return { ...s, [sr.next]: Math.max(cur, n + 1) }
  const counterFy = s[sr.fy] || fyOf(today())
  if (fy === counterFy) return { ...s, [sr.fy]: fy, [sr.next]: Math.max(cur, n + 1) }
  if (fy > counterFy) return { ...s, [sr.fy]: fy, [sr.next]: n + 1 } // first one of a new year
  return s // a back-dated one in an earlier year leaves this year's counter alone
}

export const isCancelled = (inv) => inv?.status === 'cancelled'

// ----- Quotations -----
// A quotation is saved like an invoice (same fields) with kind 'quotation'. Its dueDate is the
// "Valid until" date. status: undefined (open) | 'accepted' | 'rejected' | 'converted'.
export const QUOTE_VALID_DAYS = 15
export const isQuote = (doc) => doc?.kind === 'quotation'
export const kindOf = (doc) => (isQuote(doc) ? 'quotation' : 'invoice')
export const listOf = (doc) => (isQuote(doc) ? 'quotations' : 'invoices')

/** open | accepted | rejected | converted | expired (open or accepted past its Valid until date). */
export function quoteStatus(q, on = today()) {
  if (q.status === 'converted' || q.status === 'rejected') return q.status
  if (q.dueDate && q.dueDate < on) return 'expired'
  return q.status === 'accepted' ? 'accepted' : 'open'
}

export const QUOTE_STATUS = {
  open: ['Open', 'bg-sky-50 text-sky-700 ring-sky-200'],
  accepted: ['Accepted', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  rejected: ['Rejected', 'bg-slate-100 text-slate-600 ring-slate-200'],
  expired: ['Expired', 'bg-amber-50 text-amber-700 ring-amber-200'],
  converted: ['Converted', 'bg-violet-50 text-violet-700 ring-violet-200'],
}

/** The form's draft switched between invoice and quotation: new number series and due date. */
export function switchKind(draft, kind, data) {
  const { kind: _old, ...rest } = draft // eslint-disable-line no-unused-vars
  return {
    ...rest,
    ...(kind === 'quotation' ? { kind } : {}),
    number: nextNumberFor(data, draft.date, kind).number,
    dueDate: kind === 'quotation' ? addDays(draft.date || today(), QUOTE_VALID_DAYS) : '',
  }
}

/** A new invoice draft filled from a quotation; saving it marks the quotation converted. */
export function invoiceFromQuote(q, data) {
  // eslint-disable-next-line no-unused-vars
  const { kind, status, invoiceId, invoiceNumber, createdAt, updatedAt, total, ...rest } = q
  return {
    ...rest,
    id: uid(),
    templateVersionId: null, // the invoice uses the business details as they are now
    number: nextNumberFor(data, today()).number,
    date: today(),
    dueDate: '',
    items: q.items.map((i) => ({ ...i, id: uid() })),
    fromQuote: { id: q.id, number: q.number },
  }
}

export function newInvoice(data, kind = 'invoice') {
  const { settings, templates } = data
  const template =
    templates.find((t) => t.id === settings.defaultTemplateId) || templates[0] || null
  return {
    id: uid(),
    ...(kind === 'quotation' ? { kind } : {}),
    number: nextNumberFor(data, today(), kind).number,
    date: today(),
    dueDate: kind === 'quotation' ? addDays(today(), QUOTE_VALID_DAYS) : '',
    templateId: template?.id ?? null,
    customer: emptyCustomer(),
    items: [newItem(template)],
    gst: { enabled: !!template?.gstByDefault, type: 'intra' },
    placeOfSupply: '',
    discount: { type: 'percent', value: '' },
    roundOff: true,
    notes: '',
  }
}

/** Every figure the invoice shows. GST is charged on each line after its share of the discount. */
export function calcTotals(inv) {
  const items = (inv.items || []).map((i) => {
    const qty = Number(i.qty) || 0
    const price = Number(i.price) || 0
    return { ...i, amount: r2(qty * price) }
  })
  const subTotal = r2(items.reduce((s, i) => s + i.amount, 0))

  const dv = Number(inv.discount?.value) || 0
  let discount = inv.discount?.type === 'amount' ? dv : (subTotal * dv) / 100
  discount = r2(Math.min(Math.max(discount, 0), subTotal))
  const taxable = r2(subTotal - discount)
  const factor = subTotal ? taxable / subTotal : 0

  const gstOn = !!inv.gst?.enabled
  const intra = inv.gst?.type !== 'inter'
  // Tax worked out per GST rate, so the invoice can show CGST/SGST (or IGST) for each rate.
  const taxableByRate = new Map()
  if (gstOn) {
    for (const i of items) {
      if (!(i.amount > 0)) continue
      const rate = Number(i.gstRate) || 0
      taxableByRate.set(rate, (taxableByRate.get(rate) || 0) + i.amount * factor)
    }
  }
  const byRate = [...taxableByRate]
    .sort(([a], [b]) => a - b)
    .map(([rate, base]) => {
      const t = r2((base * rate) / 100)
      const c = intra ? r2(t / 2) : 0
      return { rate, taxable: r2(base), tax: t, cgst: c, sgst: intra ? r2(t - c) : 0, igst: intra ? 0 : t }
    })
  const sum = (k) => r2(byRate.reduce((s, b) => s + b[k], 0))
  const tax = sum('tax')
  const cgst = sum('cgst')
  const sgst = sum('sgst')
  const igst = sum('igst')
  const rates = new Set(byRate.map((b) => b.rate))

  const raw = r2(taxable + tax)
  const grandTotal = inv.roundOff ? Math.round(raw) : raw
  const roundOff = r2(grandTotal - raw)

  return {
    items,
    subTotal,
    discount,
    taxable,
    tax,
    cgst,
    sgst,
    igst,
    roundOff,
    grandTotal,
    gstOn,
    intra,
    byRate,
    singleRate: rates.size === 1 ? [...rates][0] : null,
  }
}

/** Example data for the template preview. */
export const SAMPLE_INVOICE = {
  id: 'sample',
  number: 'INV-0001',
  date: today(),
  dueDate: '',
  customer: {
    name: 'Customer Name',
    phone: '98765 43210',
    address: '12, Gandhi Street\nChennai - 600001',
    gstin: '',
  },
  items: [
    { id: 'a', name: 'Sample product', hsn: '8471', qty: '2', price: '1500', gstRate: '18' },
    { id: 'b', name: 'Service charge', hsn: '9987', qty: '1', price: '500', gstRate: '18' },
  ],
  gst: { enabled: true, type: 'intra' },
  discount: { type: 'percent', value: '' },
  roundOff: true,
  notes: '',
}
