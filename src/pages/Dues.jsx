import { useMemo } from 'react'
import Icon from '../components/Icon'
import { Empty } from '../components/ui'
import { useStore } from '../lib/store'
import { duesByCustomer, paidByInvoice, payState, phoneOf, remindedText, reminderText, whatsappLink } from '../lib/payments'
import { fmtDate, money } from '../lib/utils'
import { PayTag } from './Preview'

const keyOf = (name) => (name?.trim() || 'No customer').toLowerCase()

/**
 * Opens WhatsApp with "Hi, <name>, INV-0001 (05 Dec) balance ₹2,000 pending." ready to send,
 * and notes when the customer was last reminded.
 * rows: the unpaid invoices to list, [{ inv, balance }].
 */
export function WhatsAppButton({ name, rows, compact = false }) {
  const { data, update } = useStore()
  const key = keyOf(name)
  const href = whatsappLink(phoneOf(data, name), reminderText(name, rows))
  const mark = () => update('settings', (s) => ({ ...s, reminded: { ...(s.reminded || {}), [key]: Date.now() } }))
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={mark}
      aria-label={`WhatsApp reminder to ${name}`}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold text-white bg-[#25D366] hover:bg-[#1ebe5b] ${
        compact ? 'p-2' : 'px-3 py-2 text-sm'
      }`}
    >
      <Icon name="chat" className="h-4 w-4" />
      {!compact && 'WhatsApp'}
    </a>
  )
}

/** "Reminded 3 days ago", if a reminder was sent to this customer. */
export function RemindedNote({ name, className = '' }) {
  const { data } = useStore()
  const text = remindedText(data.settings.reminded?.[keyOf(name)])
  return text ? <span className={`text-xs text-slate-500 ${className}`}>{text}</span> : null
}

/** The Dues tab in History: customers who still owe money, largest balance first. */
export function DuesList({ go }) {
  const { data } = useStore()
  const groups = useMemo(() => duesByCustomer(data), [data])
  const total = groups.reduce((s, g) => s + g.balance, 0)

  if (!groups.length)
    return (
      <div className="card text-center text-sm text-slate-500">
        <Icon name="check" className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
        Nothing pending. Every invoice is paid.
      </div>
    )
  return (
    <>
      <div className="flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
        <span className="text-sm font-medium text-amber-800">Total pending</span>
        <span className="text-lg font-bold text-amber-900">{money(total)}</span>
      </div>
      <div className="card divide-y divide-slate-100 p-0">
        {groups.map((g) => (
          <div key={g.key} className="flex items-center gap-2 pr-3 hover:bg-slate-50">
            <button
              onClick={() => go(`dues/${encodeURIComponent(g.key)}`)}
              className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3.5 pl-4 text-left"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-slate-900">{g.name}</div>
                <div className="text-sm text-slate-500">
                  {g.invoices.length} bill{g.invoices.length === 1 ? '' : 's'}
                  {g.overdue > 0 && <span className="text-rose-600"> · {g.overdue} overdue</span>}
                </div>
                <RemindedNote name={g.name} className="block" />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="font-semibold text-slate-900">{money(g.balance)}</div>
                <Icon name="back" className="h-4 w-4 rotate-180 text-slate-400" />
              </div>
            </button>
            <WhatsAppButton name={g.name} rows={g.invoices} compact />
          </div>
        ))}
      </div>
    </>
  )
}

/** One customer: their unpaid invoices and every payment they made, by date. */
export default function CustomerDues({ id, go }) {
  const { data } = useStore()
  const key = decodeURIComponent(id || '')
  const view = useMemo(() => {
    const paid = paidByInvoice(data.payments)
    const invoices = data.invoices.filter((i) => keyOf(i.customer?.name) === key)
    const rows = invoices.map((inv) => ({ inv, ...payState(inv, paid.get(inv.id) || 0) }))
    const due = rows
      .filter((r) => ['overdue', 'part', 'unpaid'].includes(r.status))
      // Overdue first, then the oldest
      .sort((a, b) => (b.status === 'overdue') - (a.status === 'overdue') || (a.inv.date || '').localeCompare(b.inv.date || ''))
    const byId = new Map(invoices.map((i) => [i.id, i]))
    const payments = (data.payments || [])
      .filter((p) => byId.has(p.invoiceId))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0))
    const live = rows.filter((r) => r.status !== 'cancelled')
    return {
      name: invoices[0]?.customer?.name?.trim() || 'No customer',
      due,
      payments,
      byId,
      balance: due.reduce((s, r) => s + r.balance, 0),
      billed: live.reduce((s, r) => s + r.total, 0),
      received: live.reduce((s, r) => s + r.paid, 0),
    }
  }, [data, key])

  if (!view.byId.size)
    return (
      <Empty
        icon="list"
        title="Customer not found"
        text="No invoices for this customer."
        action={<button className="btn-primary" onClick={() => go('history/dues')}>Back to Dues</button>}
      />
    )

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button className="btn-ghost -ml-2 px-2" onClick={() => go('history/dues')} aria-label="Back">
          <Icon name="back" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-slate-900">{view.name}</h1>
          <p className="text-sm text-slate-500">
            Billed {money(view.billed)} · Received {money(view.received)}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-amber-800">Balance to collect</span>
          <span className="text-lg font-bold text-amber-900">{money(view.balance)}</span>
        </div>
        {view.due.length > 0 && (
          <div className="mt-2 flex items-center justify-between gap-2">
            <RemindedNote name={view.name} />
            <WhatsAppButton name={view.name} rows={view.due} />
          </div>
        )}
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Unpaid invoices</h2>
        {view.due.length ? (
          <div className="card divide-y divide-slate-100 p-0">
            {view.due.map(({ inv, total, paid, balance, status }) => (
              <button
                key={inv.id}
                onClick={() => go(`preview/${inv.id}`)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{inv.number}</div>
                  <div className="text-xs text-slate-500">
                    {fmtDate(inv.date)} · Total {money(total)} · Paid {money(paid)}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-semibold text-slate-900">{money(balance)}</div>
                  <PayTag status={status} />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="card text-center text-sm text-slate-500">All invoices are paid.</p>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Payments received</h2>
        {view.payments.length ? (
          <div className="card divide-y divide-slate-100 p-0" aria-label="Payments received">
            {view.payments.map((p) => (
              <button
                key={p.id}
                onClick={() => go(`preview/${p.invoiceId}`)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">{fmtDate(p.date)}</div>
                  <div className="truncate text-xs text-slate-500">
                    {[view.byId.get(p.invoiceId)?.number, p.mode, p.note].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="shrink-0 font-semibold text-emerald-700">{money(p.amount)}</div>
              </button>
            ))}
          </div>
        ) : (
          <p className="card text-center text-sm text-slate-500">No payments yet.</p>
        )}
      </section>
    </div>
  )
}
