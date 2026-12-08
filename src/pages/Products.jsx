import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { sortProducts } from '../components/ProductPicker'
import { Card, Empty, Field, PageTitle } from '../components/ui'
import { useStore } from '../lib/store'
import { DEFAULT_UNIT, GST_RATES, unitOf } from '../lib/invoice'
import UnitPicker from '../components/UnitPicker'
import { money } from '../lib/utils'

const blank = (rate, unit = DEFAULT_UNIT) => ({ name: '', price: '', unit, gstRate: String(rate ?? 18), hsn: '' })

export default function Products() {
  const { data, update, toast } = useStore()
  const defaultTemplate = data.templates.find((t) => t.id === data.settings.defaultTemplateId)
  const defaultRate = defaultTemplate?.defaultGstRate ?? 18
  const [q, setQ] = useState('')
  // null: form closed. { original: null } adds, { original: name } edits that product.
  const [form, setForm] = useState(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return sortProducts(data.products).filter(
      (p) => !s || p.name.toLowerCase().includes(s) || (p.hsn || '').includes(s),
    )
  }, [data.products, q])

  const openAdd = () => setForm({ original: null, ...blank(defaultRate) })
  const openEdit = (p) => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setForm({
      original: p.name,
      name: p.name,
      price: String(p.price ?? ''),
      unit: unitOf(p),
      gstRate: String(p.gstRate ?? defaultRate),
      hsn: p.hsn || '',
    })
  }

  const save = (addAnother) => {
    const name = form.name.trim()
    if (!name) return toast('Enter a product name', 'error')
    const taken = data.products.some(
      (p) => p.name.toLowerCase() === name.toLowerCase() && p.name !== form.original,
    )
    if (taken) return toast(`"${name}" is already in your list`, 'error')
    const old = data.products.find((p) => p.name === form.original)
    const product = {
      ...old,
      name,
      price: Number(form.price) || 0,
      unit: unitOf(form),
      gstRate: Number(form.gstRate) || 0,
      hsn: form.hsn.trim(),
    }
    update('products', (l) =>
      form.original ? l.map((p) => (p.name === form.original ? product : p)) : [...l, product],
    )
    toast(form.original ? 'Product updated' : 'Product added')
    setForm(addAnother ? { original: null, ...blank(form.gstRate, unitOf(form)) } : null)
  }

  const remove = (p) => {
    if (!confirm(`Remove "${p.name}" from your products? Old invoices are not changed.`)) return
    update('products', (l) => l.filter((x) => x.name !== p.name))
    if (form?.original === p.name) setForm(null)
    toast('Product removed')
  }

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  return (
    <div className="space-y-4">
      <PageTitle
        title="Products"
        subtitle="Save them once, then pick from a list on every invoice."
        action={
          !form && (
            <button className="btn-primary" onClick={openAdd}>
              <Icon name="plus" className="h-4 w-4" /> Add
            </button>
          )
        }
      />

      {form && (
        <Card title={form.original ? 'Edit product' : 'New product'}>
          <datalist id="gst-rates-products">
            {GST_RATES.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Product / service name *" className="col-span-2">
              <input
                className="input"
                autoFocus
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && save(false)}
              />
            </Field>
            <Field label="Price (₹)">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0.00"
                value={form.price}
                onChange={(e) => set({ price: e.target.value })}
              />
            </Field>
            <Field label="Unit">
              <UnitPicker value={form.unit} onChange={(unit) => set({ unit })} label="Unit" className="w-full" />
            </Field>
            <Field label="GST %">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                list="gst-rates-products"
                value={form.gstRate}
                onChange={(e) => set({ gstRate: e.target.value })}
              />
            </Field>
            <Field label="HSN/SAC (optional)">
              <input
                className="input"
                inputMode="numeric"
                value={form.hsn}
                onChange={(e) => set({ hsn: e.target.value })}
              />
            </Field>
          </div>
          <p className="mt-2 text-xs text-slate-500">GST % and HSN are used only when GST is on for an invoice.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary flex-1 py-3" onClick={() => save(false)}>
              <Icon name="check" /> Save
            </button>
            {!form.original && (
              <button className="btn-secondary flex-1 py-3" onClick={() => save(true)}>
                Save & add another
              </button>
            )}
            <button className="btn-ghost py-3" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </Card>
      )}

      {!data.products.length && !form ? (
        <Empty
          icon="box"
          title="No products yet"
          text="Add the products or services you sell. When you make an invoice, pick them from a list instead of typing."
          action={
            <button className="btn-primary" onClick={openAdd}>
              <Icon name="plus" className="h-4 w-4" /> Add product
            </button>
          }
        />
      ) : (
        data.products.length > 0 && (
          <>
            {data.products.length > 5 && (
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute top-3 left-3 h-5 w-5 text-slate-400" />
                <input
                  className="input pl-10"
                  placeholder="Search products"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
            )}
            <div className="card divide-y divide-slate-100 p-0">
              {list.map((p) => (
                <div key={p.name} className="flex items-center gap-3 px-4 py-3">
                  <button className="min-w-0 flex-1 text-left" onClick={() => openEdit(p)}>
                    <div className="truncate font-medium text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      {[
                        `GST ${p.gstRate ?? 0}%`,
                        p.hsn && `HSN ${p.hsn}`,
                        p.uses && `used ${p.uses} time${p.uses === 1 ? '' : 's'}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </button>
                  <div className="shrink-0 text-right">
                    <span className="font-semibold text-slate-900">{money(p.price)}</span>
                    <span className="text-xs text-slate-500"> / {unitOf(p)}</span>
                  </div>
                  <button
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                    onClick={() => openEdit(p)}
                    aria-label={`Edit ${p.name}`}
                  >
                    <Icon name="edit" className="h-4 w-4" />
                  </button>
                  <button
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => remove(p)}
                    aria-label={`Remove ${p.name}`}
                  >
                    <Icon name="trash" className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {!list.length && <p className="p-6 text-center text-sm text-slate-500">No match for "{q}"</p>}
            </div>
            <p className="text-center text-xs text-slate-500">
              {data.products.length} product{data.products.length === 1 ? '' : 's'} · most used first. New names
              you type on an invoice are added here too.
            </p>
          </>
        )
      )}
    </div>
  )
}
