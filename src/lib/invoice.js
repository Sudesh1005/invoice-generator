import { r2, today, uid } from './utils'
import { emptyCustomer } from './customers'

export const GST_RATES = [0, 3, 5, 12, 18, 28, 40]

export function newItem(template) {
  return {
    id: uid(),
    name: '',
    hsn: '',
    qty: '1',
    price: '',
    gstRate: String(template?.defaultGstRate ?? 18),
  }
}

export const formatNumber = (settings, n) =>
  `${settings.prefix ?? ''}${String(n ?? settings.nextNumber).padStart(4, '0')}`

export function newInvoice(data) {
  const { settings, templates } = data
  const template =
    templates.find((t) => t.id === settings.defaultTemplateId) || templates[0] || null
  return {
    id: uid(),
    number: formatNumber(settings),
    date: today(),
    dueDate: '',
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
  let tax = 0
  const rates = new Set()
  if (gstOn) {
    for (const i of items) {
      const rate = Number(i.gstRate) || 0
      if (i.amount > 0) rates.add(rate)
      tax += (i.amount * factor * rate) / 100
    }
  }
  tax = r2(tax)
  const cgst = gstOn && intra ? r2(tax / 2) : 0
  const sgst = gstOn && intra ? r2(tax - cgst) : 0
  const igst = gstOn && !intra ? tax : 0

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
