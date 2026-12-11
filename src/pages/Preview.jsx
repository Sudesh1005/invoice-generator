import { useMemo, useState } from 'react'
import InvoiceDocument from '../components/InvoiceDocument'
import Icon from '../components/Icon'
import { Empty, Field, Scaled } from '../components/ui'
import { RemindedNote, WhatsAppButton } from './Dues'
import { useStore } from '../lib/store'
import {
  calcTotals,
  invoiceFromQuote,
  isCancelled,
  isQuote,
  kindOf,
  newInvoice,
  nextNumberFor,
  QUOTE_STATUS,
  QUOTE_VALID_DAYS,
  quoteStatus,
} from '../lib/invoice'
import { addDays, downloadBlob, fmtDate, money, safeFileName, today, uid } from '../lib/utils'
import { invoicePdfBlob } from '../lib/pdf'
import { pruneVersions, templateFor } from '../lib/templateVersions'
import { newPayment, PAY_MODES, PAY_STATUS, paymentsOf, payState } from '../lib/payments'

// eslint-disable-next-line no-unused-vars
const withoutCancel = ({ status, cancelledAt, cancelReason, ...rest }) => rest
// eslint-disable-next-line no-unused-vars
const withoutStatus = ({ status, invoiceId, invoiceNumber, ...rest }) => rest

/** One saved invoice or quotation: view, download, share, and what can be done with it. */
export default function Preview({ id, go }) {
  const { data, update, toast } = useStore()
  const doc = data.invoices.find((x) => x.id === id) || data.quotations.find((x) => x.id === id)
  const template = templateFor(data, doc)
  const totals = useMemo(() => (doc ? calcTotals(doc) : null), [doc])
  const [busy, setBusy] = useState('')
  const payments = useMemo(() => (doc ? paymentsOf(data, doc.id) : []), [data, doc])
  const paid = payments.reduce((s, p) => Math.round((s + p.amount) * 100) / 100, 0)

  if (!doc)
    return (
      <Empty
        icon="file"
        title="Not found"
        text="It may have been deleted."
        action={<button className="btn-primary" onClick={() => go('history')}>Go to history</button>}
      />
    )

  const quote = isQuote(doc)
  const word = quote ? 'Quotation' : 'Invoice'
  const listKey = quote ? 'quotations' : 'invoices'
  const back = quote ? 'history/quotations' : 'history'
  const cancelled = isCancelled(doc)
  const status = quote ? quoteStatus(doc) : null
  const converted = status === 'converted'
  const locked = cancelled || converted // cannot be edited any more
  const fileName = `${safeFileName(doc.number)}${doc.customer?.name ? '_' + safeFileName(doc.customer.name) : ''}${cancelled ? '_CANCELLED' : ''}.pdf`

  const makeBlob = () => invoicePdfBlob(doc, template, totals, quote ? 0 : paid)

  const download = async () => {
    setBusy('download')
    try {
      downloadBlob(await makeBlob(), fileName)
      toast('PDF downloaded')
    } catch (e) {
      console.error(e)
      toast('Could not create the PDF', 'error')
    } finally {
      setBusy('')
    }
  }

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    navigator.canShare?.({ files: [new File([''], 'x.pdf', { type: 'application/pdf' })] })

  const share = async () => {
    setBusy('share')
    try {
      const file = new File([await makeBlob()], fileName, { type: 'application/pdf' })
      await navigator.share({ files: [file], title: `${word} ${doc.number}` })
    } catch (e) {
      if (e?.name !== 'AbortError') toast('Sharing failed, use Download instead', 'error')
    } finally {
      setBusy('')
    }
  }

  // A copy is a new one of the same kind, with the next number and today's date.
  const duplicate = () => {
    // eslint-disable-next-line no-unused-vars
    const { createdAt, updatedAt, total, fromQuote, ...rest } = withoutStatus(withoutCancel(doc))
    update('draft', {
      ...rest,
      id: uid(),
      templateVersionId: null, // a copy uses the business details as they are now
      number: nextNumberFor(data, today(), kindOf(doc)).number,
      date: today(),
      dueDate: quote ? addDays(today(), QUOTE_VALID_DAYS) : '',
      items: doc.items.map((i) => ({ ...i, id: uid() })),
    })
    toast(`Copied into a new ${word.toLowerCase()}`)
    go('create')
  }

  const setDoc = (change) =>
    update(listKey, (list) => list.map((x) => (x.id === doc.id ? { ...change(x), updatedAt: Date.now() } : x)))

  // GST rules: an issued invoice is never deleted (that would leave a gap in the numbers).
  // It is cancelled instead: kept, marked CANCELLED, and its number is not used again.
  const cancel = () => {
    const reason = prompt(
      `Cancel invoice ${doc.number}?\n\nIt stays in History marked CANCELLED, and its number is not used again.${paid ? `\n\n${money(paid)} received for it stays recorded, but is left out of Dues.` : ''}\n\nReason (optional):`,
      '',
    )
    if (reason === null) return
    setDoc((x) => ({ ...x, status: 'cancelled', cancelledAt: Date.now(), cancelReason: reason.trim() }))
    toast('Invoice cancelled')
  }

  const undoCancel = () => {
    if (!confirm(`Make invoice ${doc.number} active again?`)) return
    setDoc(withoutCancel)
    toast('Invoice is active again')
  }

  // A quotation is only an offer, so it can be deleted (until it becomes an invoice).
  const removeQuote = () => {
    if (!confirm(`Delete quotation ${doc.number}? This cannot be undone.`)) return
    const rest = data.quotations.filter((x) => x.id !== doc.id)
    update('quotations', rest)
    update('templateVersions', (v) => pruneVersions(v, data.invoices, rest))
    toast('Quotation deleted')
    go(back)
  }

  const markQuote = (next, msg) => {
    setDoc((x) => (next ? { ...withoutStatus(x), status: next } : withoutStatus(x)))
    toast(msg)
  }

  const convert = () => {
    update('draft', invoiceFromQuote(doc, data))
    go('create')
  }

  // Buttons shown in the top bar (desktop) and under the document (phone).
  const actions = [
    !locked && ['edit', 'Edit', () => go(`edit/${doc.id}`)],
    ['copy', 'Copy', duplicate],
    !quote && (cancelled ? ['refresh', 'Undo cancel', undoCancel] : ['ban', 'Cancel', cancel, 'text-rose-600']),
    quote && !converted && ['trash', 'Delete', removeQuote, 'text-rose-600'],
  ].filter(Boolean)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button className="btn-ghost -ml-2 px-2" onClick={() => go(back)} aria-label="Back">
            <Icon name="back" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{doc.number}</h1>
            <p className="text-sm text-slate-500">
              {quote && 'Quotation · '}
              {doc.customer?.name || 'No customer'} · {money(totals.grandTotal)}
            </p>
          </div>
        </div>
        <div className="hidden gap-2 md:flex">
          {actions.map(([icon, label, fn, cls = '']) => (
            <button key={label} className={`btn-secondary ${cls}`} onClick={fn}>
              <Icon name={icon} className="h-4 w-4" /> {label === 'Cancel' ? 'Cancel invoice' : label}
            </button>
          ))}
        </div>
      </div>

      {cancelled && (
        <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
          <div className="font-semibold">Cancelled{doc.cancelledAt ? ` on ${fmtDate(new Date(doc.cancelledAt).toISOString().slice(0, 10))}` : ''}</div>
          {doc.cancelReason && <div>Reason: {doc.cancelReason}</div>}
          <div className="mt-1 text-rose-700">
            Kept for your records. Its number is not used again, and it is not counted in History totals.
          </div>
        </div>
      )}

      {/* Quotation: where it stands, and turning it into an invoice */}
      {quote && (
        <div className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-slate-600">
              Status <StatusTag status={status} />
            </div>
            {doc.dueDate && <div className="text-sm text-slate-500">Valid until {fmtDate(doc.dueDate)}</div>}
          </div>
          {converted ? (
            <button className="btn-secondary w-full" onClick={() => go(`preview/${doc.invoiceId}`)}>
              <Icon name="file" className="h-4 w-4" /> Converted to invoice {doc.invoiceNumber}
            </button>
          ) : (
            <>
              {status === 'expired' && (
                <p className="text-sm text-amber-700">
                  The Valid until date has passed. Edit it to give a new date, or convert it if the customer agreed.
                </p>
              )}
              <button className="btn-primary w-full py-3" onClick={convert}>
                <Icon name="file" /> Convert to Invoice
              </button>
              <div className="grid grid-cols-2 gap-2">
                {doc.status === 'accepted' || doc.status === 'rejected' ? (
                  <button className="btn-secondary col-span-2" onClick={() => markQuote(null, 'Quotation is open again')}>
                    <Icon name="refresh" className="h-4 w-4" /> Reopen
                  </button>
                ) : (
                  <>
                    <button className="btn-secondary text-emerald-700" onClick={() => markQuote('accepted', 'Marked as accepted')}>
                      <Icon name="check" className="h-4 w-4" /> Accepted
                    </button>
                    <button className="btn-secondary text-slate-600" onClick={() => markQuote('rejected', 'Marked as rejected')}>
                      <Icon name="x" className="h-4 w-4" /> Rejected
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {!quote && <PaymentsCard doc={doc} payments={payments} paid={paid} />}

      {!template && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
          The template for this {word.toLowerCase()} was deleted. Tap Edit and choose another template.
        </div>
      )}

      {/* Main actions */}
      <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
        <button className="btn-primary py-3" onClick={download} disabled={!!busy}>
          <Icon name="download" /> {busy === 'download' ? 'Creating PDF…' : 'Download PDF'}
        </button>
        {canShareFiles ? (
          <button className="btn-secondary py-3" onClick={share} disabled={!!busy}>
            <Icon name="share" /> {busy === 'share' ? 'Preparing…' : 'Share'}
          </button>
        ) : (
          !locked && (
            <button className="btn-secondary py-3 md:hidden" onClick={() => go(`edit/${doc.id}`)}>
              <Icon name="edit" /> Edit
            </button>
          )
        )}
      </div>

      <div className="mx-auto max-w-[794px] overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
        <Scaled>
          <InvoiceDocument invoice={doc} template={template} totals={totals} paid={quote ? 0 : paid} />
        </Scaled>
      </div>

      {/* Secondary actions on mobile */}
      <div className={`grid gap-2 md:hidden ${actions.length === 3 ? 'grid-cols-3' : actions.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {actions.map(([icon, label, fn, cls = '']) => (
          <button key={label} className={`btn-secondary ${cls}`} onClick={fn}>
            <Icon name={icon} className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      <button
        className="btn-ghost w-full"
        onClick={() => {
          if (quote) update('draft', newInvoice(data, 'quotation'))
          go('create')
        }}
      >
        <Icon name="plus" className="h-4 w-4" /> Create another {word.toLowerCase()}
      </button>
    </div>
  )
}

export function PayTag({ status }) {
  const [label, cls] = PAY_STATUS[status] || PAY_STATUS.unpaid
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${cls}`}>{label}</span>
}

/** Money received for an invoice: what is paid, what is left, each payment, and adding one. */
function PaymentsCard({ doc, payments, paid }) {
  const { update, toast } = useStore()
  const st = payState(doc, paid)
  const [form, setForm] = useState(null)
  const cancelled = st.status === 'cancelled'
  const pct = st.total > 0 ? Math.min(100, (paid / st.total) * 100) : 0

  const open = () => setForm({ amount: String(st.balance), date: today(), mode: '', note: '' })
  const add = () => {
    const amt = Math.round((Number(form.amount) || 0) * 100) / 100
    if (!(amt > 0)) return toast('Enter the amount received', 'error')
    if (amt > st.balance) return toast(`Only ${money(st.balance)} is left to pay`, 'error')
    if (!form.date) return toast('Choose the payment date', 'error')
    update('payments', (l) => [...l, newPayment(doc.id, { ...form, amount: amt })])
    setForm(null)
    toast(amt === st.balance ? 'Payment added. Paid in full' : `Payment added. Balance ${money(st.balance - amt)}`)
  }
  const remove = (p) => {
    if (!confirm(`Delete the payment of ${money(p.amount)} on ${fmtDate(p.date)}?`)) return
    update('payments', (l) => l.filter((x) => x.id !== p.id))
    toast('Payment deleted')
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-slate-900">Payments</h2>
        <PayTag status={st.status} />
      </div>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between text-slate-600">
          <dt>Total</dt>
          <dd className="font-medium text-slate-800">{money(st.total)}</dd>
        </div>
        <div className="flex justify-between text-slate-600">
          <dt>Paid</dt>
          <dd className="font-medium text-emerald-700">{money(paid)}</dd>
        </div>
        <div className="flex justify-between text-base font-bold text-slate-900">
          <dt>Balance</dt>
          <dd>{money(st.balance)}</dd>
        </div>
      </dl>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>
      {st.status === 'overdue' && <p className="text-sm text-rose-700">Due on {fmtDate(doc.dueDate)}, not fully paid yet.</p>}
      {!cancelled && st.balance > 0 && (
        <div className="flex items-center justify-between gap-2">
          <RemindedNote name={doc.customer?.name || 'No customer'} />
          <WhatsAppButton name={doc.customer?.name?.trim() || 'Customer'} rows={[{ inv: doc, balance: st.balance }]} />
        </div>
      )}

      {payments.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200" aria-label="Payment history">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-900">{fmtDate(p.date)}</div>
                {(p.mode || p.note) && (
                  <div className="truncate text-xs text-slate-500">{[p.mode, p.note].filter(Boolean).join(' · ')}</div>
                )}
              </div>
              <div className="font-semibold text-slate-900">{money(p.amount)}</div>
              <button
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                onClick={() => remove(p)}
                aria-label={`Delete payment of ${money(p.amount)} on ${fmtDate(p.date)}`}
              >
                <Icon name="trash" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {cancelled ? (
        <p className="text-sm text-slate-500">This invoice is cancelled: no more payments can be added.</p>
      ) : form ? (
        <div className="space-y-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                autoFocus
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </Field>
            <Field label="Date">
              <input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <Field label="Mode (optional)">
              <select className="input" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                <option value="">—</option>
                {PAY_MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Note (optional)">
              <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </Field>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" onClick={add}>
              <Icon name="check" className="h-4 w-4" /> Save payment
            </button>
            <button className="btn-ghost" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        st.balance > 0 && (
          <button className="btn-secondary w-full" onClick={open}>
            <Icon name="plus" className="h-4 w-4" /> Add payment
          </button>
        )
      )}
    </div>
  )
}

export function StatusTag({ status }) {
  const [label, cls] = QUOTE_STATUS[status] || QUOTE_STATUS.open
  return <span className={`ml-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${cls}`}>{label}</span>
}
