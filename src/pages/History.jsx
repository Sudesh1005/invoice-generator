import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { Empty, PageTitle, Segmented } from '../components/ui'
import { useStore } from '../lib/store'
import { calcTotals, isCancelled, newInvoice, quoteStatus } from '../lib/invoice'
import { fmtDate, money } from '../lib/utils'
import { isDue, newPayment, oldUnpaid, paidByInvoice, payState } from '../lib/payments'
import { PayTag, StatusTag } from './Preview'
import { DuesList, RemindedNote } from './Dues'

const SHOW = [
  ['all', 'All'],
  ['unpaid', 'Unpaid'],
  ['paid', 'Paid'],
]

/** Saved invoices and quotations, each in its own tab, and what customers still owe (Dues). */
export default function History({ go, tab = 'invoices' }) {
  const { data, update, toast } = useStore()
  const [q, setQ] = useState('')
  const [show, setShow] = useState('all')
  const quotes = tab === 'quotations'
  const dues = tab === 'dues'
  const paidMap = useMemo(() => paidByInvoice(data.payments), [data.payments])
  const stateOf = (i) => payState(i, paidMap.get(i.id) || 0)
  const all = useMemo(() => {
    const src = quotes ? data.quotations : data.invoices
    if (quotes || show === 'all') return src
    return src.filter((i) => {
      const st = payState(i, paidMap.get(i.id) || 0).status
      return show === 'paid' ? st === 'paid' : isDue(st)
    })
  }, [quotes, show, data.quotations, data.invoices, paidMap])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return [...all]
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0))
      .filter(
        (i) =>
          !s ||
          i.number.toLowerCase().includes(s) ||
          (i.customer?.name || '').toLowerCase().includes(s),
      )
  }, [all, q])

  const amount = (i) => i.total ?? calcTotals(i).grandTotal
  // Cancelled invoices stay in the list but are not part of the total.
  const total = list.reduce((sum, i) => sum + (isCancelled(i) ? 0 : amount(i)), 0)
  const open = list.filter((i) => ['open', 'accepted'].includes(quoteStatus(i))).length
  const pending = data.invoices.reduce((sum, i) => sum + (isDue(stateOf(i).status) ? stateOf(i).balance : 0), 0)

  // Invoices from before payments were tracked show as Unpaid. Settle them once, or keep them.
  const old = quotes || dues || data.settings.oldInvoicesSettled ? [] : oldUnpaid(data)
  const settleOld = (markPaid) => {
    if (markPaid) {
      if (!confirm(`Mark ${old.length} old invoice${old.length === 1 ? '' : 's'} as paid in full?`)) return
      update('payments', (l) => [
        ...l,
        ...old.map((i) => newPayment(i.id, { amount: stateOf(i).total, date: i.date, note: 'Marked paid (old invoice)' })),
      ])
    }
    update('settings', (st) => ({ ...st, oldInvoicesSettled: true }))
    toast(markPaid ? `${old.length} old invoice${old.length === 1 ? '' : 's'} marked as paid` : 'Old invoices kept as unpaid')
  }

  const create = () => {
    if (quotes) update('draft', newInvoice(data, 'quotation'))
    go('create')
  }

  if (!data.invoices.length && !data.quotations.length)
    return (
      <Empty
        icon="list"
        title="No invoices yet"
        text="Invoices and quotations you make are saved here. You can open, download or copy them later."
        action={<button className="btn-primary" onClick={() => go('create')}>Create invoice</button>}
      />
    )

  const n = list.length
  return (
    <div className="space-y-4">
      <PageTitle
        title="History"
        subtitle={
          quotes
            ? `${n} quotation${n === 1 ? '' : 's'} · ${open} open`
            : dues
              ? `Pending ${money(pending)}`
              : `${n} invoice${n === 1 ? '' : 's'} · ${money(total)}${pending > 0 ? ` · Pending ${money(pending)}` : ''}`
        }
      />
      <Segmented
        value={tab}
        onChange={(v) => v !== tab && go(v === 'invoices' ? 'history' : `history/${v}`)}
        options={[
          ['invoices', `Invoices (${data.invoices.length})`],
          ['quotations', `Quotations (${data.quotations.length})`],
          ['dues', 'Dues'],
        ]}
      />
      {old.length > 0 && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <div className="font-semibold">
            {old.length} older invoice{old.length === 1 ? '' : 's'} show{old.length === 1 ? 's' : ''} as Unpaid
          </div>
          <p className="mt-0.5 text-amber-800">
            {old.length === 1 ? 'It was' : 'They were'} made before payments were tracked. If they are already paid, mark
            them paid in one go.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => settleOld(true)}>
              <Icon name="check" className="h-4 w-4" /> Mark all old invoices as paid
            </button>
            <button className="btn-ghost" onClick={() => settleOld(false)}>
              Keep as unpaid
            </button>
          </div>
        </div>
      )}
      {dues && <DuesList go={go} />}
      {!quotes && !dues && data.invoices.length > 0 && (
        <div className="flex gap-2" role="group" aria-label="Show">
          {SHOW.map(([v, label]) => (
            <button
              key={v}
              aria-pressed={show === v}
              onClick={() => setShow(v)}
              className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ${
                show === v ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-600 ring-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {!dues && (quotes ? data.quotations : data.invoices).length > 0 && (
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-3 left-3 h-5 w-5 text-slate-400" />
          <input
            className="input pl-10"
            placeholder={`Search by ${quotes ? 'quotation' : 'invoice'} no or customer`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      )}
      {dues ? null : !(quotes ? data.quotations : data.invoices).length ? (
        <div className="card text-center">
          <p className="text-sm text-slate-500">
            {quotes
              ? 'No quotations yet. A quotation is a price offer you send before the invoice.'
              : 'No invoices yet.'}
          </p>
          <button className="btn-primary mt-3" onClick={create}>
            <Icon name="plus" className="h-4 w-4" /> Create {quotes ? 'quotation' : 'invoice'}
          </button>
        </div>
      ) : (
        <div className="card divide-y divide-slate-100 p-0">
          {list.map((inv) => (
            <button
              key={inv.id}
              onClick={() => go(`preview/${inv.id}`)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50"
            >
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">{inv.number}</div>
                <div className="truncate text-sm text-slate-500">
                  {inv.customer?.name || 'No customer'} · {fmtDate(inv.date)}
                </div>
                {!quotes && isDue(stateOf(inv).status) && <RemindedNote name={inv.customer?.name || 'No customer'} />}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="text-right">
                  <div className={`font-semibold ${isCancelled(inv) ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                    {money(amount(inv))}
                  </div>
                  {quotes ? (
                    <StatusTag status={quoteStatus(inv)} />
                  ) : isCancelled(inv) ? (
                    <div className="text-xs font-semibold text-rose-600">Cancelled</div>
                  ) : (
                    <div className="flex items-center justify-end gap-1.5">
                      {isDue(stateOf(inv).status) && stateOf(inv).paid > 0 && (
                        <span className="text-xs text-slate-500">Bal {money(stateOf(inv).balance)}</span>
                      )}
                      <PayTag status={stateOf(inv).status} />
                    </div>
                  )}
                </div>
                <Icon name="back" className="h-4 w-4 rotate-180 text-slate-400" />
              </div>
            </button>
          ))}
          {!list.length && (
            <p className="p-6 text-center text-sm text-slate-500">
              {q ? `No match for "${q}"` : show === 'paid' ? 'No paid invoices yet.' : 'Nothing unpaid.'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
