import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { Empty, PageTitle } from '../components/ui'
import { useStore } from '../lib/store'
import { calcTotals, isCancelled } from '../lib/invoice'
import { fmtDate, money } from '../lib/utils'

export default function History({ go }) {
  const { data } = useStore()
  const [q, setQ] = useState('')

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return [...data.invoices]
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0))
      .filter(
        (i) =>
          !s ||
          i.number.toLowerCase().includes(s) ||
          (i.customer?.name || '').toLowerCase().includes(s),
      )
  }, [data.invoices, q])

  // Cancelled invoices stay in the list but are not part of the total.
  const total = list.reduce((sum, i) => sum + (isCancelled(i) ? 0 : (i.total ?? calcTotals(i).grandTotal)), 0)

  if (!data.invoices.length)
    return (
      <Empty
        icon="list"
        title="No invoices yet"
        text="Invoices you generate are saved here. You can open, download or copy them later."
        action={<button className="btn-primary" onClick={() => go('create')}>Create invoice</button>}
      />
    )

  return (
    <div className="space-y-4">
      <PageTitle
        title="History"
        subtitle={`${list.length} invoice${list.length === 1 ? '' : 's'} · ${money(total)}`}
      />
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute top-3 left-3 h-5 w-5 text-slate-400" />
        <input
          className="input pl-10"
          placeholder="Search by invoice no or customer"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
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
                  {money(inv.total ?? calcTotals(inv).grandTotal)}
                </div>
                {isCancelled(inv) ? (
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
    </div>
  )
}
