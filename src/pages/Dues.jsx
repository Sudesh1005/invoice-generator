import { useId, useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { Empty } from '../components/ui'
import { useStore } from '../lib/store'
import { duesByCustomer, paidByInvoice, payState, phoneOf, remindDays, reminderState, reminderText, whatsappLink } from '../lib/payments'
import { fmtDate, money } from '../lib/utils'
import { PayTag } from './Preview'

const keyOf = (name) => (name?.trim() || 'No customer').toLowerCase()

// The WhatsApp mark: white rim, green speech bubble, white phone. Drawn here, so it works offline.
const BUBBLE = 'M24 3.5C12.7 3.5 3.5 12.6 3.5 23.8c0 3.7 1 7.2 2.8 10.2L3.5 44.5l10.8-2.8c2.9 1.6 6.2 2.4 9.7 2.4 11.3 0 20.5-9.1 20.5-20.3S35.3 3.5 24 3.5z'
const PHONE =
  'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z'
export function WhatsAppIcon({ className = 'h-9 w-9' }) {
  const id = useId()
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5BD066" />
          <stop offset="1" stopColor="#27B43E" />
        </linearGradient>
      </defs>
      <path d={BUBBLE} fill="#fff" stroke="#cbd5e1" strokeWidth="0.8" />
      <path d={BUBBLE} fill={`url(#${id})`} transform="translate(24 24) scale(0.84) translate(-24 -24)" />
      <path d={PHONE} fill="#fff" transform="translate(13.6 13.4) scale(0.87)" />
    </svg>
  )
}

/**
 * The WhatsApp icon: opens WhatsApp with "Hi, <name>, INV-0001 (05 Dec) balance ₹2,000 pending."
 * ready to send, and notes when the customer was last reminded.
 * rows: the unpaid invoices to list, [{ inv, balance }].
 */
export function WhatsAppButton({ name, rows }) {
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
      title="Send WhatsApp reminder"
      aria-label={`WhatsApp reminder to ${name}`}
      className="inline-flex shrink-0 rounded-full p-0.5 drop-shadow-sm transition hover:scale-105 active:scale-95"
    >
      <WhatsAppIcon />
    </a>
  )
}

const REMIND_COLOR = { never: 'text-rose-600', stale: 'text-amber-700', recent: 'text-slate-500' }

/**
 * When this customer was last reminded, coloured by whether to remind again:
 * red "Not reminded yet", amber when it was the "remind again" days or longer ago, grey otherwise.
 * `due`: the customer owes money (only then is "Not reminded yet" shown).
 */
export function RemindedNote({ name, due = true, className = '' }) {
  const { data } = useStore()
  const st = reminderState(data.settings.reminded?.[keyOf(name)], remindDays(data.settings))
  if (st.level === 'never' && !due) return null
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${REMIND_COLOR[st.level]} ${className}`} data-remind={st.level}>
      <Icon name="bell" className="h-3 w-3" />
      {st.text}
    </span>
  )
}

/** The Dues tab in History: customers who still owe money, largest balance first. */
export function DuesList({ go }) {
  const { data } = useStore()
  const all = useMemo(() => duesByCustomer(data), [data])
  const total = all.reduce((s, g) => s + g.balance, 0)
  // Customers to remind: never reminded, or not in the last "remind again" days.
  const toRemind = all.filter((g) => g.remind.level !== 'recent').length
  const [onlyRemind, setOnlyRemind] = useState(false)
  const groups = onlyRemind ? all.filter((g) => g.remind.level !== 'recent') : all
  const days = remindDays(data.settings)

  if (!all.length)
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
      {(toRemind > 0 || onlyRemind) && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm ring-1 ring-rose-200">
          <span className="flex items-center gap-2 text-rose-800">
            <Icon name="bell" className="h-4 w-4 shrink-0" />
            {toRemind
              ? `${toRemind} customer${toRemind === 1 ? '' : 's'} not reminded in ${days} days`
              : 'Everyone is reminded'}
          </span>
          <button className="shrink-0 font-semibold text-rose-700" onClick={() => setOnlyRemind(!onlyRemind)}>
            {onlyRemind ? 'Show all' : 'Show'}
          </button>
        </div>
      )}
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
                <RemindedNote name={g.name} className="mt-0.5 flex" />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="font-semibold text-slate-900">{money(g.balance)}</div>
                <Icon name="back" className="h-4 w-4 rotate-180 text-slate-400" />
              </div>
            </button>
            <WhatsAppButton name={g.name} rows={g.invoices} />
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
