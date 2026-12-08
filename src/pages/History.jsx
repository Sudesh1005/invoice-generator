import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { Empty, PageTitle, Segmented } from '../components/ui'
import { useStore } from '../lib/store'
import { calcTotals, isCancelled, newInvoice, quoteStatus } from '../lib/invoice'
import { fmtDate, money } from '../lib/utils'
import { StatusTag } from './Preview'

/** Saved invoices and quotations, each in its own tab. */
export default function History({ go, tab = 'invoices' }) {
  const { data, update } = useStore()
  const [q, setQ] = useState('')
  const quotes = tab === 'quotations'
  const all = quotes ? data.quotations : data.invoices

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
            : `${n} invoice${n === 1 ? '' : 's'} · ${money(total)}`
        }
      />
      <Segmented
        value={tab}
        onChange={(v) => v !== tab && go(v === 'quotations' ? 'history/quotations' : 'history')}
        options={[
          ['invoices', `Invoices (${data.invoices.length})`],
          ['quotations', `Quotations (${data.quotations.length})`],
        ]}
      />
      {all.length > 0 && (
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
      {!all.length ? (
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
                    inv.gst?.enabled && <div className="text-xs text-emerald-600">GST</div>
                  )}
                </div>
                <Icon name="back" className="h-4 w-4 rotate-180 text-slate-400" />
              </div>
            </button>
          ))}
          {!list.length && <p className="p-6 text-center text-sm text-slate-500">No match for "{q}"</p>}
        </div>
      )}
    </div>
  )
}
