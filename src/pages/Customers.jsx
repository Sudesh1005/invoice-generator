import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import CustomerFields from '../components/CustomerFields'
import { Card, Empty, PageTitle } from '../components/ui'
import { useStore } from '../lib/store'
import { customerDetails, customerHint, emptyCustomer, findCustomers } from '../lib/customers'

export default function Customers({ go }) {
  const { data, update, toast } = useStore()
  const [q, setQ] = useState('')
  // null: form closed. { original: null } adds, { original: name } edits that customer.
  const [form, setForm] = useState(null)

  const list = useMemo(() => findCustomers(data.customers, q), [data.customers, q])

  const openAdd = () => setForm({ original: null, value: emptyCustomer() })
  const openEdit = (c) => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setForm({ original: c.name, value: customerDetails(c) })
  }

  const save = () => {
    const name = form.value.name.trim()
    if (!name) return toast('Enter a customer name', 'error')
    const taken = data.customers.some((c) => c.name.toLowerCase() === name.toLowerCase() && c.name !== form.original)
    if (taken) return toast(`"${name}" is already in your list`, 'error')
    const old = data.customers.find((c) => c.name === form.original)
    const customer = { ...old, ...customerDetails(form.value), name, uses: old?.uses || 0 }
    update('customers', (l) =>
      form.original ? l.map((c) => (c.name === form.original ? customer : c)) : [customer, ...l],
    )
    toast(form.original ? 'Customer updated' : 'Customer added')
    setForm(null)
  }

  const remove = (c) => {
    if (!confirm(`Remove "${c.name}" from your customers? Old invoices are not changed.`)) return
    update('customers', (l) => l.filter((x) => x.name !== c.name))
    if (form?.original === c.name) setForm(null)
    toast('Customer removed')
  }

  return (
    <div className="space-y-4">
      <PageTitle
        title="Customers"
        subtitle="Save billing and shipping details once, then pick them on any invoice."
        action={
          !form && (
            <button className="btn-primary" onClick={openAdd}>
              <Icon name="plus" className="h-4 w-4" /> Add
            </button>
          )
        }
      />

      {form && (
        <Card title={form.original ? 'Edit customer' : 'New customer'}>
          <CustomerFields
            value={form.value}
            onChange={(value) => setForm((f) => ({ ...f, value }))}
            nameInput={
              <input
                className="input"
                autoFocus
                aria-label="Customer name"
                value={form.value.name}
                onChange={(e) => setForm((f) => ({ ...f, value: { ...f.value, name: e.target.value } }))}
              />
            }
          />
          <div className="mt-4 flex gap-2">
            <button className="btn-primary flex-1 py-3" onClick={save}>
              <Icon name="check" /> Save
            </button>
            <button className="btn-ghost py-3" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </Card>
      )}

      {!data.customers.length && !form ? (
        <Empty
          icon="users"
          title="No customers yet"
          text="Add the customers you bill often. On an invoice, pick them from a list and their billing and shipping details are filled in."
          action={
            <button className="btn-primary" onClick={openAdd}>
              <Icon name="plus" className="h-4 w-4" /> Add customer
            </button>
          }
        />
      ) : (
        data.customers.length > 0 && (
          <>
            {data.customers.length > 5 && (
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute top-3 left-3 h-5 w-5 text-slate-400" />
                <input
                  className="input pl-10"
                  placeholder="Search by name, phone or GSTIN"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
            )}
            <div className="card divide-y divide-slate-100 p-0">
              {list.map((c) => (
                <div key={c.name} className="flex items-center gap-3 px-4 py-3">
                  <button className="min-w-0 flex-1 text-left" onClick={() => openEdit(c)}>
                    <div className="truncate font-medium text-slate-900">{c.name}</div>
                    <div className="truncate text-xs text-slate-500">
                      {[
                        customerHint(c),
                        c.shipSame === false && 'ships elsewhere',
                        c.uses && `${c.uses} invoice${c.uses === 1 ? '' : 's'}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </button>
                  <button
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                    onClick={() => openEdit(c)}
                    aria-label={`Edit ${c.name}`}
                  >
                    <Icon name="edit" className="h-4 w-4" />
                  </button>
                  <button
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => remove(c)}
                    aria-label={`Remove ${c.name}`}
                  >
                    <Icon name="trash" className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {!list.length && <p className="p-6 text-center text-sm text-slate-500">No match for "{q}"</p>}
            </div>
            <p className="text-center text-xs text-slate-500">
              {data.customers.length} customer{data.customers.length === 1 ? '' : 's'} · most used first. New customers
              on an invoice are added here too.
            </p>
          </>
        )
      )}

      <button className="btn-ghost w-full" onClick={() => go('create')}>
        <Icon name="back" className="h-4 w-4" /> Back to the invoice
      </button>
    </div>
  )
}
