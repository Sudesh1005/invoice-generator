// Money received against invoices.
//
// Each payment is its own record in data.payments: { id, invoiceId, date, amount, mode, note,
// createdAt }. Keeping them apart from the invoice means two phones can each add a payment to the
// same invoice and Drive sync keeps both (it merges record by record).
import { calcTotals, isCancelled } from './invoice'
import { r2, today, uid } from './utils'

export const PAY_MODES = ['Cash', 'UPI', 'Bank', 'Cheque']

/** How the invoice is paid when it is made: in full, partly, or on credit (nothing yet). */
export const PAY_CHOICES = [
  ['full', 'Full'],
  ['part', 'Part'],
  ['none', 'Credit'],
]

export const newPayment = (invoiceId, { amount, date, mode = '', note = '' }) => ({
  id: uid(),
  invoiceId,
  date: date || today(),
  amount: r2(Number(amount) || 0),
  mode,
  note: note.trim(),
  createdAt: Date.now(),
})

/** The invoice's payments, oldest first. */
export const paymentsOf = (data, invoiceId) =>
  (data.payments || [])
    .filter((p) => p.invoiceId === invoiceId)
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0))

/** Sum of payments per invoice id. */
export function paidByInvoice(payments) {
  const m = new Map()
  for (const p of payments || []) m.set(p.invoiceId, r2((m.get(p.invoiceId) || 0) + (Number(p.amount) || 0)))
  return m
}

const totalOf = (inv) => inv.total ?? calcTotals(inv).grandTotal

/**
 * Where an invoice stands: { total, paid, balance, status }.
 * status: paid | part | unpaid | overdue (balance left after the due date) | cancelled.
 */
export function payState(inv, paid = 0, on = today()) {
  const total = totalOf(inv)
  const balance = Math.max(0, r2(total - paid))
  let status
  if (isCancelled(inv)) status = 'cancelled'
  else if (balance <= 0) status = 'paid'
  else if (inv.dueDate && inv.dueDate < on) status = 'overdue'
  else status = paid > 0 ? 'part' : 'unpaid'
  return { total, paid, balance, status }
}

export const PAY_STATUS = {
  paid: ['Paid', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  part: ['Part paid', 'bg-amber-50 text-amber-700 ring-amber-200'],
  unpaid: ['Unpaid', 'bg-slate-100 text-slate-600 ring-slate-200'],
  overdue: ['Overdue', 'bg-rose-50 text-rose-700 ring-rose-200'],
  cancelled: ['Cancelled', 'bg-rose-50 text-rose-600 ring-rose-200'],
}

export const isDue = (s) => s === 'part' || s === 'unpaid' || s === 'overdue'

/**
 * Invoices with money still to come, grouped by customer. Customers to remind come first
 * (never reminded, then reminded longer ago than the "remind again" days), then the rest;
 * each group by largest balance.
 */
export function duesByCustomer(data, on = today(), now = Date.now()) {
  const paid = paidByInvoice(data.payments)
  const groups = new Map()
  for (const inv of data.invoices) {
    const st = payState(inv, paid.get(inv.id) || 0, on)
    if (!isDue(st.status)) continue
    const name = inv.customer?.name?.trim() || 'No customer'
    const key = name.toLowerCase()
    const g = groups.get(key) || { key, name, balance: 0, invoices: [], overdue: 0 }
    g.balance = r2(g.balance + st.balance)
    g.invoices.push({ inv, ...st })
    if (st.status === 'overdue') g.overdue++
    groups.set(key, g)
  }
  const days = remindDays(data.settings)
  const rank = { never: 0, stale: 1, recent: 2 }
  return [...groups.values()]
    .map((g) => ({ ...g, remind: reminderState(data.settings.reminded?.[g.key], days, now) }))
    .sort((a, b) => rank[a.remind.level] - rank[b.remind.level] || b.balance - a.balance)
}

/**
 * Invoices from before payments were tracked: never given a payment choice, nothing recorded.
 * "Mark all old invoices as paid" settles these once.
 */
export function oldUnpaid(data) {
  const paid = paidByInvoice(data.payments)
  return data.invoices.filter((i) => !i.payTracked && !isCancelled(i) && !paid.get(i.id))
}

// ---------- WhatsApp reminders ----------

/** ₹2,000 or ₹2,000.50: no ".00" in a chat message. */
const rupees = (n) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })
/** "05 Dec" */
const shortDate = (iso) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : ''

/**
 * "Hi, Ravi Stores, INV-0001 (05 Dec) balance ₹2,000 pending."
 * More bills: "Hi, Ravi Stores, INV-0001 (05 Dec) balance ₹2,000, INV-0003 (11 Dec) balance ₹800 pending."
 * rows: [{ inv, balance }], oldest first.
 */
export function reminderText(name, rows) {
  const bills = [...rows]
    .sort((a, b) => (a.inv.date || '').localeCompare(b.inv.date || ''))
    .map(({ inv, balance }) => `${inv.number}${inv.date ? ` (${shortDate(inv.date)})` : ''} balance ${rupees(balance)}`)
  return `Hi, ${name}, ${bills.join(', ')} pending.`
}

/** wa.me link with the message; Indian 10-digit numbers get 91 in front. No number: WhatsApp asks whom to send to. */
export function whatsappLink(phone, text) {
  let d = String(phone || '').replace(/\D/g, '')
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  if (d.length === 10) d = '91' + d
  return `https://wa.me/${d.length >= 11 ? d : ''}?text=${encodeURIComponent(text)}`
}

/** The customer's phone: from their latest invoice, else from the saved customer. */
export function phoneOf(data, name) {
  const key = (name || '').trim().toLowerCase()
  const inv = [...data.invoices]
    .filter((i) => (i.customer?.name || '').trim().toLowerCase() === key && i.customer?.phone?.trim())
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]
  return inv?.customer.phone || data.customers.find((c) => c.name.trim().toLowerCase() === key)?.phone || ''
}

const dayNo = (x) => Math.floor((x - new Date(x).getTimezoneOffset() * 6e4) / 864e5)

/** "Reminded today" / "Reminded 3 days ago", from the time a reminder was last opened. */
export function remindedText(t, now = Date.now()) {
  if (!t) return ''
  const n = dayNo(now) - dayNo(t)
  return n <= 0 ? 'Reminded today' : n === 1 ? 'Reminded yesterday' : `Reminded ${n} days ago`
}

// Remind again once this many days have passed since the last reminder (Settings).
export const REMIND_DAY_OPTIONS = [3, 7, 15, 30]
export const remindDays = (settings) => Number(settings?.remindDays) || 7

/**
 * Whether a customer with money due should be reminded:
 * never (no reminder yet), stale (last one `days` or more days ago) or recent.
 */
export function reminderState(t, days = 7, now = Date.now()) {
  if (!t) return { level: 'never', text: 'Not reminded yet' }
  const n = dayNo(now) - dayNo(t)
  return { level: n >= days ? 'stale' : 'recent', text: remindedText(t, now), days: n }
}
