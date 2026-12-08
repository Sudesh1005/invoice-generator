import { useEffect, useMemo, useRef, useState } from 'react'
import { Card, Field, PageTitle, Segmented, Switch } from '../components/ui'
import Icon from '../components/Icon'
import ProductPicker from '../components/ProductPicker'
import { useStore } from '../lib/store'
import { useSync } from '../lib/sync'
import { calcTotals, formatNumber, GST_RATES, newInvoice, newItem } from '../lib/invoice'
import { addDays, money, r2 } from '../lib/utils'
import { gstPlace, isValidGstin, stateFromGstin, stateLabel, STATES } from '../lib/gst'
import { ensureVersion, isOutdated, pruneVersions, templateFor } from '../lib/templateVersions'

const DUE_OPTIONS = [
  ['', 'No due date'],
  ['0', 'On receipt'],
  ['7', '7 days'],
  ['15', '15 days'],
  ['30', '30 days'],
]

export default function InvoiceForm({ initial, mode, go }) {
  const { data, update, toast, getData } = useStore()
  const sync = useSync()
  const [inv, setInv] = useState(initial)
  const [saving, setSaving] = useState(false)
  const done = useRef(false)
  const template = data.templates.find((t) => t.id === inv.templateId)
  // Business details this invoice prints: its saved copy when editing, else the template now.
  const business = templateFor(data, inv)
  const totals = useMemo(() => calcTotals(inv), [inv])

  // GST type follows from the two states: same state CGST + SGST, other state IGST.
  const place = gstPlace(business, inv.customer)
  const gstOn = inv.gst.enabled
  useEffect(() => {
    if (!gstOn) return
    setInv((p) => {
      const type = place.type || p.gst.type
      if (p.gst.type === type && p.placeOfSupply === place.place) return p
      return { ...p, gst: { ...p.gst, type }, placeOfSupply: place.place }
    })
  }, [gstOn, place.type, place.place])

  // New invoices are saved as a draft while typing, so nothing is lost if the app closes.
  const latest = useRef(inv)
  latest.current = inv
  useEffect(() => {
    if (mode !== 'create') return
    const h = setTimeout(() => !done.current && update('draft', inv), 400)
    return () => clearTimeout(h)
  }, [inv, mode, update])

  // Also save right away when leaving the page or switching apps, so the last keystrokes are kept.
  useEffect(() => {
    if (mode !== 'create') return
    const flush = () => !done.current && update('draft', latest.current)
    const onHide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [mode, update])

  const set = (patch) => setInv((p) => ({ ...p, ...patch }))
  const setCustomer = (patch) => setInv((p) => ({ ...p, customer: { ...p.customer, ...patch } }))
  const setItem = (id, patch) =>
    setInv((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }))
  const addItem = () => setInv((p) => ({ ...p, items: [...p.items, newItem(template)] }))
  const removeItem = (id) =>
    setInv((p) => ({
      ...p,
      items: p.items.length > 1 ? p.items.filter((i) => i.id !== id) : [newItem(template)],
    }))
  const moveItem = (idx, dir) =>
    setInv((p) => {
      const items = [...p.items]
      const j = idx + dir
      if (j < 0 || j >= items.length) return p
      ;[items[idx], items[j]] = [items[j], items[idx]]
      return { ...p, items }
    })

  // Picking a saved product fills its price, HSN and GST rate.
  const pickProduct = (item, prod) =>
    setItem(item.id, {
      name: prod.name,
      price: String(prod.price ?? ''),
      hsn: prod.hsn || '',
      gstRate: String(prod.gstRate ?? item.gstRate),
    })

  const onCustomerName = (name) => {
    const cust = data.customers.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())
    const c = inv.customer
    if (cust && !c.phone && !c.address && !c.gstin)
      setCustomer({ ...cust, name })
    else setCustomer({ name })
  }

  const setDue = (days) => set({ dueDate: days === '' ? '' : addDays(inv.date, Number(days)) })

  const startNew = () => {
    if (!confirm('Clear this form and start a new invoice?')) return
    setInv(newInvoice(data))
  }

  const generate = async () => {
    if (saving) return
    setSaving(true)
    try {
      await save()
    } finally {
      setSaving(false)
    }
  }

  const save = async () => {
    if (!business) return toast('Please choose a template first', 'error')
    if (!inv.number.trim()) return toast('Invoice number is empty', 'error')
    const items = inv.items.filter((i) => i.name.trim())
    if (!items.length) return toast('Add at least one product', 'error')
    if (items.some((i) => !(Number(i.qty) > 0)))
      return toast('Pcs must be more than 0', 'error')
    if (inv.items.some((i) => !i.name.trim() && Number(i.price)))
      return toast('A product row has a price but no name', 'error')
    // Another phone on the same Google account may have used this number: get the latest first.
    await sync.freshen()
    const data = getData() // the latest, including what just came from Drive
    let number = inv.number.trim()
    const isNew = !data.invoices.some((x) => x.id === inv.id)
    const used = (n) => data.invoices.some((x) => x.id !== inv.id && x.number.trim() === n)
    if (used(number)) {
      let n = Number(data.settings.nextNumber) || 1
      while (used(formatNumber({ ...data.settings, nextNumber: n }))) n++
      const next = formatNumber({ ...data.settings, nextNumber: n })
      if (isNew && mode === 'create' && confirm(`Invoice number ${number} is already used. Use ${next} instead?`))
        number = next
      else if (!confirm(`Invoice number ${number} is already used. Save anyway?`)) return
    }

    const clean = items.map(({ _auto, ...rest }) => rest) // eslint-disable-line no-unused-vars -- older drafts may carry _auto
    // Keep the business details as they are now with this invoice, so later template edits
    // don't change it. An edited invoice keeps the copy it already has.
    let versions = data.templateVersions
    let vid = inv.templateVersionId
    if (!vid || !versions.some((v) => v.vid === vid)) [vid, versions] = ensureVersion(versions, template)

    const final = {
      ...inv,
      templateVersionId: vid,
      placeOfSupply: inv.gst.enabled ? inv.placeOfSupply || '' : '',
      number,
      items: clean,
      createdAt: inv.createdAt || Date.now(),
      updatedAt: Date.now(),
    }
    final.total = calcTotals(final).grandTotal

    done.current = true
    const invoices = isNew ? [final, ...data.invoices] : data.invoices.map((x) => (x.id === final.id ? final : x))
    await update('templateVersions', pruneVersions(versions, invoices))
    await update('invoices', invoices)
    // The next invoice gets the number after this one (or after the counter, if this one is lower).
    if (isNew)
      await update('settings', (s) => {
        const prefix = String(s.prefix || '')
        const n = number.startsWith(prefix) ? parseInt(number.slice(prefix.length), 10) : NaN
        const cur = Number(s.nextNumber) || 0
        return { ...s, nextNumber: n >= cur ? n + 1 : cur + 1 }
      })
    // New product names are added to the Products list. Saved products keep the price set
    // in the Products tab; they only count one more use, so the most used ones list first.
    await update('products', (list) => {
      const m = new Map(list.map((p) => [p.name.toLowerCase(), p]))
      for (const i of clean) {
        const key = i.name.trim().toLowerCase()
        const old = m.get(key)
        m.set(
          key,
          old
            ? { ...old, uses: (old.uses || 0) + 1 }
            : {
                name: i.name.trim(),
                price: Number(i.price) || 0,
                hsn: i.hsn || '',
                gstRate: Number(i.gstRate) || 0,
                uses: 1,
              },
        )
      }
      return [...m.values()]
    })
    const cust = final.customer
    if (cust.name.trim())
      await update('customers', (list) => [
        { ...cust, name: cust.name.trim() },
        ...list.filter((c) => c.name.toLowerCase() !== cust.name.trim().toLowerCase()),
      ])
    if (mode === 'create') await update('draft', null)
    toast(isNew ? 'Invoice saved' : 'Invoice updated')
    go(`preview/${final.id}`)
  }

  const custGstinState = stateFromGstin(inv.customer.gstin)
  const outdated = mode === 'edit' && isOutdated(data, inv)

  return (
    <div className="space-y-4">
      <PageTitle
        title={mode === 'edit' ? `Edit ${initial.number}` : 'New Invoice'}
        subtitle={mode === 'edit' ? 'Change anything, then save again.' : 'Add products, then tap Generate.'}
        action={
          mode === 'create' && (
            <button className="btn-ghost" onClick={startNew}>
              <Icon name="plus" className="h-4 w-4" /> New
            </button>
          )
        }
      />

      {/* Template + invoice details */}
      <Card title="Invoice details">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Template" className="sm:col-span-2">
            <div className="flex gap-2">
              <select
                className="input"
                value={inv.templateId || ''}
                onChange={(e) => set({ templateId: e.target.value, templateVersionId: null })}
              >
                {!template && <option value="">Choose a template</option>}
                {data.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name || t.businessName}
                  </option>
                ))}
              </select>
              {template && (
                <button
                  type="button"
                  className="btn-secondary shrink-0"
                  onClick={() => go(`template/${template.id}`)}
                  title="Edit template"
                >
                  <Icon name="edit" className="h-4 w-4" />
                </button>
              )}
            </div>
          </Field>
          <Field label="Invoice number">
            <input className="input" value={inv.number} onChange={(e) => set({ number: e.target.value })} />
          </Field>
          <Field label="Invoice date">
            <input
              type="date"
              className="input"
              value={inv.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </Field>
          <Field label="Due date" className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              <select className="input sm:w-44" value="-" onChange={(e) => e.target.value !== '-' && setDue(e.target.value)}>
                <option value="-">Quick pick…</option>
                {DUE_OPTIONS.map(([v, l]) => (
                  <option key={l} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <input
                type="date"
                className="input flex-1"
                value={inv.dueDate}
                onChange={(e) => set({ dueDate: e.target.value })}
              />
            </div>
          </Field>
        </div>
      </Card>

      {outdated && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          This invoice keeps the business details (address, bank, logo…) it was made with. Your template has
          changed since.{' '}
          <button
            type="button"
            className="font-semibold text-indigo-700 underline"
            onClick={() => set({ templateVersionId: null })}
          >
            Use current details
          </button>
        </div>
      )}

      {/* Customer */}
      <Card title="Customer" subtitle="Who is this invoice for?">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Customer name">
            <input
              className="input"
              list="customer-list"
              placeholder="Type or pick a saved customer"
              value={inv.customer.name}
              onChange={(e) => onCustomerName(e.target.value)}
            />
            <datalist id="customer-list">
              {data.customers.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Phone">
            <input
              className="input"
              type="tel"
              inputMode="tel"
              value={inv.customer.phone}
              onChange={(e) => setCustomer({ phone: e.target.value })}
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <textarea
              rows={2}
              className="input"
              value={inv.customer.address}
              onChange={(e) => setCustomer({ address: e.target.value })}
            />
          </Field>
          {gstOn && (
            <>
              <Field
                label="Customer GSTIN (optional)"
                hint={
                  inv.customer.gstin && !isValidGstin(inv.customer.gstin)
                    ? '⚠ This does not look like a GSTIN (15 characters, e.g. 33ABCDE1234F1Z5).'
                    : undefined
                }
              >
                <input
                  className="input uppercase"
                  maxLength={15}
                  value={inv.customer.gstin}
                  onChange={(e) => setCustomer({ gstin: e.target.value.toUpperCase().trim() })}
                />
              </Field>
              <Field
                label="Customer state"
                hint={custGstinState ? 'Taken from the GSTIN.' : 'Leave empty for a local customer (same state as you).'}
              >
                <select
                  className="input"
                  disabled={!!custGstinState}
                  value={custGstinState || inv.customer.state || ''}
                  onChange={(e) => setCustomer({ state: e.target.value })}
                >
                  <option value="">Same state as my business</option>
                  {STATES.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name} ({code})
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </div>
      </Card>

      {/* GST */}
      <Card>
        <Switch
          checked={gstOn}
          onChange={(v) => set({ gst: { ...inv.gst, enabled: v } })}
          label="Add GST"
          description={gstOn ? 'GST is added to every product' : 'Turn on to add GST to this invoice'}
        />
        {gstOn && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            {place.type ? (
              // Worked out from the states: nothing to choose.
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
                <div>
                  Place of supply: <span className="font-semibold">{stateLabel(place.place)}</span>
                </div>
                <div className="mt-0.5">
                  {place.type === 'intra' ? (
                    <>
                      <span className="font-semibold">CGST + SGST</span>: customer is in your state.
                    </>
                  ) : (
                    <>
                      <span className="font-semibold">IGST</span>: customer is in another state.
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                <span className="label">GST type</span>
                <Segmented
                  value={inv.gst.type}
                  onChange={(v) => set({ gst: { ...inv.gst, type: v } })}
                  options={[
                    ['intra', 'CGST + SGST'],
                    ['inter', 'IGST'],
                  ]}
                />
                <p className="mt-2 text-xs text-slate-500">
                  Add your GSTIN or state to the template and this is chosen for you.{' '}
                  {template && (
                    <button type="button" className="font-medium text-indigo-600" onClick={() => go(`template/${template.id}`)}>
                      Edit template
                    </button>
                  )}
                </p>
              </>
            )}
          </div>
        )}
      </Card>

      {/* Products */}
      <Card
        title="Products"
        subtitle={data.products.length ? 'Tap a product box to pick from your saved list, or type any name.' : 'Type product names, or save them in the Products tab to pick from a list.'}
      >
        <datalist id="gst-rates">
          {GST_RATES.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <div className="space-y-3">
          {inv.items.map((item, idx) => {
            const amount = r2((Number(item.qty) || 0) * (Number(item.price) || 0))
            return (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                    {idx + 1}
                  </span>
                  <ProductPicker
                    value={item.name}
                    products={data.products}
                    onChange={(name) => {
                      // Typing a saved name in full fills it in too, if the price is still empty.
                      const exact = data.products.find(
                        (p) => p.name.toLowerCase() === name.trim().toLowerCase(),
                      )
                      if (exact && !item.price) pickProduct(item, { ...exact, name })
                      else setItem(item.id, { name })
                    }}
                    onPick={(p) => pickProduct(item, p)}
                    onManage={() => go('products')}
                    label={`Product ${idx + 1} name`}
                  />
                  <button
                    type="button"
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => removeItem(item.id)}
                    aria-label="Remove product"
                  >
                    <Icon name="trash" />
                  </button>
                </div>
                <div className={`mt-2 grid gap-2 ${gstOn ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}>
                  <Field label="Pcs">
                    <input
                      className="input"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="any"
                      value={item.qty}
                      onChange={(e) => setItem(item.id, { qty: e.target.value })}
                    />
                  </Field>
                  <Field label="Price (₹)">
                    <input
                      className="input"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0.00"
                      value={item.price}
                      onChange={(e) => setItem(item.id, { price: e.target.value })}
                    />
                  </Field>
                  {gstOn && (
                    <>
                      <Field label="GST %">
                        <input
                          className="input"
                          list="gst-rates"
                          inputMode="decimal"
                          type="number"
                          min="0"
                          step="any"
                          value={item.gstRate}
                          onChange={(e) => setItem(item.id, { gstRate: e.target.value })}
                        />
                      </Field>
                      <Field label="HSN/SAC">
                        <input
                          className="input"
                          inputMode="numeric"
                          value={item.hsn}
                          onChange={(e) => setItem(item.id, { hsn: e.target.value })}
                        />
                      </Field>
                    </>
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex gap-1">
                    {idx > 0 && (
                      <button type="button" className="chip" onClick={() => moveItem(idx, -1)}>
                        ↑ Up
                      </button>
                    )}
                    {idx < inv.items.length - 1 && (
                      <button type="button" className="chip" onClick={() => moveItem(idx, 1)}>
                        ↓ Down
                      </button>
                    )}
                  </div>
                  <div className="text-sm text-slate-600">
                    Amount: <span className="font-semibold text-slate-900">{money(amount)}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <button type="button" onClick={addItem} className="btn-dashed mt-3 w-full">
          <Icon name="plus" /> Add product
        </button>
      </Card>

      {/* Discount, notes */}
      <Card title="Discount & notes">
        <div className="space-y-4">
          <div>
            <span className="label">Discount</span>
            <div className="flex items-center gap-2">
              <Segmented
                value={inv.discount.type}
                onChange={(v) => set({ discount: { ...inv.discount, type: v } })}
                options={[
                  ['percent', '%'],
                  ['amount', '₹'],
                ]}
              />
              <input
                className="input"
                inputMode="decimal"
                type="number"
                min="0"
                step="any"
                placeholder="0"
                value={inv.discount.value}
                onChange={(e) => set({ discount: { ...inv.discount, value: e.target.value } })}
                aria-label="Discount value"
              />
            </div>
          </div>
          <Switch
            checked={inv.roundOff}
            onChange={(v) => set({ roundOff: v })}
            label="Round off total"
            description="Round the grand total to the nearest rupee"
          />
          <Field label="Notes (optional, printed on this invoice)">
            <textarea
              rows={2}
              className="input"
              placeholder="e.g. Thank you for your order"
              value={inv.notes}
              onChange={(e) => set({ notes: e.target.value })}
            />
          </Field>
        </div>
      </Card>

      {/* Summary */}
      <Card title="Summary">
        <dl className="space-y-1.5 text-sm">
          <Row label="Sub total" value={money(totals.subTotal)} />
          {totals.discount > 0 && <Row label="Discount" value={`- ${money(totals.discount)}`} />}
          {gstOn && totals.intra && (
            <>
              <Row label="CGST" value={money(totals.cgst)} />
              <Row label="SGST" value={money(totals.sgst)} />
            </>
          )}
          {gstOn && !totals.intra && <Row label="IGST" value={money(totals.igst)} />}
          {totals.roundOff !== 0 && <Row label="Round off" value={money(totals.roundOff)} />}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
            <dt>Grand total</dt>
            <dd>{money(totals.grandTotal)}</dd>
          </div>
        </dl>
      </Card>

      {/* Sticky action bar */}
      <div className="sticky bottom-[76px] z-20 md:bottom-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 p-3 pl-4 text-white shadow-xl">
          <div>
            <div className="text-xs text-slate-400">Grand total</div>
            <div className="text-lg font-bold">{money(totals.grandTotal)}</div>
          </div>
          <button type="button" onClick={generate} disabled={saving} className="btn-primary px-5 py-3 text-base">
            <Icon name="check" /> {saving ? 'Saving…' : mode === 'edit' ? 'Save & View' : 'Generate Invoice'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between text-slate-600">
      <dt>{label}</dt>
      <dd className="font-medium text-slate-800">{value}</dd>
    </div>
  )
}
