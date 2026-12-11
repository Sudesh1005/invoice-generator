import { useEffect, useMemo, useRef, useState } from 'react'
import { Card, Field, PageTitle, Segmented, Switch } from '../components/ui'
import Icon from '../components/Icon'
import ProductPicker from '../components/ProductPicker'
import UnitPicker from '../components/UnitPicker'
import CustomerPicker from '../components/CustomerPicker'
import CustomerFields from '../components/CustomerFields'
import { customerDetails, rememberCustomer } from '../lib/customers'
import { useStore } from '../lib/store'
import { useSync } from '../lib/sync'
import {
  afterNumberUsed,
  calcTotals,
  fyOf,
  fyReset,
  GST_RATES,
  kindOf,
  DEFAULT_UNIT,
  unitOf,
  listOf,
  newInvoice,
  newItem,
  nextNumberFor,
  switchKind,
} from '../lib/invoice'
import { addDays, money, r2 } from '../lib/utils'
import { gstPlace, stateLabel } from '../lib/gst'
import { taxLines } from '../lib/invoiceView'
import { newPayment, PAY_CHOICES, PAY_MODES, paymentsOf } from '../lib/payments'
import { ensureVersion, isOutdated, pruneVersions, templateFor } from '../lib/templateVersions'

const DUE_OPTIONS = [
  ['', 'No due date'],
  ['0', 'On receipt'],
  ['7', '7 days'],
  ['15', '15 days'],
  ['30', '30 days'],
]
// A quotation's "Valid until".
const VALID_OPTIONS = [
  ['7', '7 days'],
  ['15', '15 days'],
  ['30', '30 days'],
]

export default function InvoiceForm({ initial, mode, go }) {
  const { data, update, toast, getData } = useStore()
  const sync = useSync()
  // Older invoices get the current customer fields (email, delivery address).
  const [inv, setInv] = useState(() => ({ ...initial, customer: customerDetails(initial.customer) }))
  const [saving, setSaving] = useState(false)
  const done = useRef(false)
  const template = data.templates.find((t) => t.id === inv.templateId)
  // Business details this invoice prints: its saved copy when editing, else the template now.
  const business = templateFor(data, inv)
  const totals = useMemo(() => calcTotals(inv), [inv])
  // Payment taken when the invoice is made (kept in the draft until it is saved).
  const pay = { type: 'full', amount: '', date: '', mode: '', ...inv.pay }
  const setPay = (patch) => setInv((p) => ({ ...p, pay: { ...pay, ...p.pay, ...patch } }))
  // An invoice being edited keeps its payments; they are changed on its own page.
  const paidBefore = useMemo(
    () => (mode === 'edit' ? paymentsOf(data, inv.id).reduce((s, p) => r2(s + p.amount), 0) : 0),
    [mode, data, inv.id],
  )
  // The same form makes invoices and quotations; each has its own list and number series.
  const kind = kindOf(inv)
  const quote = kind === 'quotation'
  const word = quote ? 'Quotation' : 'Invoice'
  const listKey = listOf(inv)
  // A new invoice's number is set by the app (next free number in the date's financial year),
  // so it can't be typed twice. An edited invoice keeps its number.
  const autoNumber = useMemo(
    () => (mode === 'create' ? nextNumberFor(data, inv.date, kind) : null),
    [mode, data, inv.date, kind],
  )
  const shownNumber = autoNumber ? autoNumber.number : inv.number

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

  // Picking a saved product fills its price, unit, HSN and GST rate.
  const pickProduct = (item, prod) =>
    setItem(item.id, {
      name: prod.name,
      price: String(prod.price ?? ''),
      unit: unitOf(prod),
      hsn: prod.hsn || '',
      gstRate: String(prod.gstRate ?? item.gstRate),
    })

  // Typing a saved customer's exact name fills the rest, if nothing else is filled in yet.
  const onCustomerName = (name) => {
    const cust = data.customers.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())
    const c = inv.customer
    if (cust && !c.phone && !c.address && !c.gstin) setCustomer({ ...customerDetails(cust), name })
    else setCustomer({ name })
  }
  // Picking a saved customer fills their details and delivery address.
  const pickCustomer = (cust) => set({ customer: customerDetails(cust) })

  const setDue = (days) => set({ dueDate: days === '' ? '' : addDays(inv.date, Number(days)) })

  const startNew = () => {
    if (!confirm(`Clear this form and start a new ${word.toLowerCase()}?`)) return
    setInv(newInvoice(data, kind))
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
    if (!inv.date) return toast('Please choose the invoice date', 'error')
    // An edited invoice's number belongs to its financial year: its date must stay inside it.
    if (mode === 'edit' && fyReset(getData().settings) && initial.date && fyOf(inv.date) !== fyOf(initial.date))
      return toast(
        `${word} ${inv.number} is in financial year 20${fyOf(initial.date)}. Keep its date inside that year.`,
        'error',
      )
    const items = inv.items.filter((i) => i.name.trim())
    if (!items.length) return toast('Add at least one product', 'error')
    if (items.some((i) => !(Number(i.qty) > 0)))
      return toast('Qty must be more than 0', 'error')
    if (inv.items.some((i) => !i.name.trim() && Number(i.price)))
      return toast('A product row has a price but no name', 'error')
    // A GST invoice to a registered buyer must carry their address.
    if (
      !quote &&
      inv.gst.enabled &&
      inv.customer.gstin.trim() &&
      !inv.customer.address.trim() &&
      !confirm('This customer has a GSTIN but no address. GST invoices for registered buyers need an address. Save anyway?')
    )
      return
    // Payment taken now (new invoices only).
    const payNow = mode === 'create' && !quote ? pay.type : 'none'
    if (payNow === 'part') {
      const amt = Number(pay.amount)
      if (!(amt > 0)) return toast('Enter the amount received', 'error')
      if (r2(amt) >= totals.grandTotal) return toast('That is the full amount: choose "Full" instead', 'error')
    }
    if (mode === 'edit' && !quote && paidBefore > totals.grandTotal)
      return toast(
        `${money(paidBefore)} is already paid, more than the new total ${money(totals.grandTotal)}. Delete a payment on the invoice page first.`,
        'error',
      )
    // Another phone on the same Google account may have used this number: get the latest first.
    await sync.freshen()
    const data = getData() // the latest, including what just came from Drive
    const isNew = !data[listKey].some((x) => x.id === inv.id)
    // New: the next free number, worked out again now that the latest data is in.
    const fresh = isNew ? nextNumberFor(data, inv.date, kind) : null
    const number = fresh ? fresh.number : inv.number.trim()
    // The number shown may have been taken on another phone meanwhile: say so when saving.
    const moved =
      fresh && autoNumber && fresh.number !== autoNumber.number
        ? `${autoNumber.number} was just used on another phone, so this is ${fresh.number}`
        : ''
    // Two invoices (or quotations) may never share a number.
    if (data[listKey].some((x) => x.id !== inv.id && x.number.trim() === number))
      return toast(`${word} number ${number} is already used`, 'error')
    // A quotation turns into one invoice only.
    const source = isNew && inv.fromQuote ? data.quotations.find((q) => q.id === inv.fromQuote.id) : null
    if (source?.status === 'converted')
      return toast(`Quotation ${source.number} is already converted to ${source.invoiceNumber}`, 'error')

    const clean = items.map(({ _auto, ...rest }) => ({ ...rest, unit: unitOf(rest) })) // eslint-disable-line no-unused-vars -- older drafts may carry _auto
    // Keep the business details as they are now with this invoice, so later template edits
    // don't change it. An edited invoice keeps the copy it already has.
    let versions = data.templateVersions
    let vid = inv.templateVersionId
    if (!vid || !versions.some((v) => v.vid === vid)) [vid, versions] = ensureVersion(versions, template)

    const { pay: _pay, ...rest } = inv // eslint-disable-line no-unused-vars -- the payment is saved on its own
    const final = {
      ...rest,
      // Made with a payment choice: an invoice from before payments were tracked has no flag.
      ...(isNew && !quote ? { payTracked: true } : {}),
      templateVersionId: vid,
      placeOfSupply: inv.gst.enabled ? inv.placeOfSupply || '' : '',
      number,
      items: clean,
      createdAt: inv.createdAt || Date.now(),
      updatedAt: Date.now(),
    }
    final.total = calcTotals(final).grandTotal

    done.current = true
    const list = isNew ? [final, ...data[listKey]] : data[listKey].map((x) => (x.id === final.id ? final : x))
    const others = quote ? data.invoices : data.quotations
    await update('templateVersions', pruneVersions(versions, list, others))
    await update(listKey, list)
    // The next one gets the number after this one.
    if (fresh) await update('settings', (s) => afterNumberUsed(s, fresh.n, fresh.fy, kind))
    if (isNew && payNow !== 'none')
      await update('payments', (l) => [
        ...l,
        newPayment(final.id, {
          amount: payNow === 'full' ? final.total : pay.amount,
          date: payNow === 'full' ? final.date : pay.date || final.date,
          mode: pay.mode,
        }),
      ])
    // Made from a quotation: that quotation is now converted, and points at this invoice.
    if (source)
      await update('quotations', (qs) =>
        qs.map((q) =>
          q.id === source.id
            ? { ...q, status: 'converted', invoiceId: final.id, invoiceNumber: number, updatedAt: Date.now() }
            : q,
        ),
      )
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
                unit: unitOf(i),
                hsn: i.hsn || '',
                gstRate: Number(i.gstRate) || 0,
                uses: 1,
              },
        )
      }
      return [...m.values()]
    })
    if (final.customer.name.trim()) await update('customers', (list) => rememberCustomer(list, final.customer))
    if (mode === 'create') await update('draft', null)
    toast(moved || `${word} ${isNew ? 'saved' : 'updated'}`)
    go(`preview/${final.id}`)
  }

  const outdated = mode === 'edit' && isOutdated(data, inv)

  return (
    <div className="space-y-4">
      <PageTitle
        title={mode === 'edit' ? `Edit ${initial.number}` : `New ${word}`}
        subtitle={
          mode === 'edit'
            ? 'Change anything, then save again.'
            : quote
              ? 'A price offer for the customer. Turn it into an invoice later.'
              : 'Add products, then tap Generate.'
        }
        action={
          mode === 'create' && (
            <button className="btn-ghost" onClick={startNew}>
              <Icon name="plus" className="h-4 w-4" /> New
            </button>
          )
        }
      />

      {/* Invoice or quotation */}
      {mode === 'create' &&
        (inv.fromQuote ? (
          <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800 ring-1 ring-violet-200">
            From quotation <span className="font-semibold">{inv.fromQuote.number}</span>. Check the details, then tap
            Generate Invoice.
          </div>
        ) : (
          <div className="flex justify-center">
            <Segmented
              value={kind}
              onChange={(v) => v !== kind && setInv((p) => switchKind(p, v, data))}
              options={[
                ['invoice', 'Invoice'],
                ['quotation', 'Quotation'],
              ]}
            />
          </div>
        ))}

      {/* Template + invoice details */}
      <Card title={`${word} details`}>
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
          <Field
            label={`${word} number`}
            hint={
              autoNumber
                ? `Set automatically, in order.${quote ? '' : ' Starting number: Settings.'}`
                : `${quote ? 'A quotation' : 'An invoice'} keeps its number.`
            }
          >
            <div className="relative">
              <input className="input bg-slate-50 pr-10 text-slate-700" value={shownNumber} readOnly />
              <Icon name="lock" className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </Field>
          <Field label={`${word} date`}>
            <input
              type="date"
              className="input"
              value={inv.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </Field>
          <Field label={quote ? 'Valid until' : 'Due date'} className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              <select className="input sm:w-44" value="-" onChange={(e) => e.target.value !== '-' && setDue(e.target.value)}>
                <option value="-">Quick pick…</option>
                {(quote ? VALID_OPTIONS : DUE_OPTIONS).map(([v, l]) => (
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
      <Card title="Customer" subtitle="Pick a saved customer or type a new one.">
        <CustomerFields
          value={inv.customer}
          onChange={(customer) => set({ customer })}
          showTax={gstOn}
          nameInput={
            <CustomerPicker
              value={inv.customer.name}
              customers={data.customers}
              onChange={onCustomerName}
              onPick={pickCustomer}
              onManage={() => go('customers')}
            />
          }
        />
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
                <div className={`mt-2 grid gap-2 ${gstOn ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2'}`}>
                  {/* Qty and its unit share one cell; on wide screens it takes two columns. */}
                  <div className={gstOn ? 'sm:col-span-2' : ''}>
                    <label className="label" htmlFor={`qty-${item.id}`}>
                      Qty
                    </label>
                    <div className="flex gap-1">
                      <input
                        id={`qty-${item.id}`}
                        className="input min-w-0 flex-1"
                        inputMode="decimal"
                        type="number"
                        min="0"
                        step="any"
                        value={item.qty}
                        onChange={(e) => setItem(item.id, { qty: e.target.value })}
                      />
                      <UnitPicker
                        value={item.unit ?? DEFAULT_UNIT}
                        onChange={(unit) => setItem(item.id, { unit })}
                        label={`Product ${idx + 1} unit`}
                        className="w-20"
                      />
                    </div>
                  </div>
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

      {/* Payment: taken now (new invoice) or what was paid so far (edit) */}
      {!quote && mode === 'create' && (
        <Card title="Payment" subtitle="Did the customer pay for this invoice?">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Payment">
            {PAY_CHOICES.map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={pay.type === v}
                onClick={() => setPay({ type: v })}
                className={`rounded-md px-2 py-2 text-sm font-medium transition ${
                  pay.type === v ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {pay.type === 'part' && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label="Amount received (₹)" className="col-span-2 sm:col-span-1">
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="0.00"
                  value={pay.amount}
                  onChange={(e) => setPay({ amount: e.target.value })}
                />
              </Field>
              <Field label="Payment date">
                <input
                  className="input"
                  type="date"
                  value={pay.date || inv.date}
                  onChange={(e) => setPay({ date: e.target.value })}
                />
              </Field>
            </div>
          )}
          {pay.type === 'none' && (
            <p className="mt-3 text-sm text-slate-500">
              Full amount on credit. Add payments later on the invoice page.
            </p>
          )}
          {pay.type !== 'none' && (
            <Field label="Mode (optional)" className="mt-3">
              <select className="input" value={pay.mode} onChange={(e) => setPay({ mode: e.target.value })}>
                <option value="">—</option>
                {PAY_MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
          )}
          <div className="mt-3 flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <span className="text-slate-600">Balance after this</span>
            <span className="font-semibold text-slate-900">
              {money(
                pay.type === 'full'
                  ? 0
                  : pay.type === 'part'
                    ? Math.max(0, r2(totals.grandTotal - (Number(pay.amount) || 0)))
                    : totals.grandTotal,
              )}
            </span>
          </div>
        </Card>
      )}
      {!quote && mode === 'edit' && paidBefore > 0 && (
        <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600 ring-1 ring-slate-200">
          Paid so far: <b className="text-slate-900">{money(paidBefore)}</b>. Add or remove payments on the invoice
          page.
        </div>
      )}

      {/* Summary */}
      <Card title="Summary">
        <dl className="space-y-1.5 text-sm">
          <Row label="Sub total" value={money(totals.subTotal)} />
          {totals.discount > 0 && <Row label="Discount" value={`- ${money(totals.discount)}`} />}
          {gstOn && taxLines(totals).map(([label, value]) => <Row key={label} label={label} value={money(value)} />)}
          {totals.roundOff !== 0 && <Row label="Round off" value={money(totals.roundOff)} />}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
            <dt>Grand total</dt>
            <dd>{money(totals.grandTotal)}</dd>
          </div>
        </dl>
      </Card>

      {/* Action bar, at the end of the page */}
      <div>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-900 p-3 pl-4 text-white shadow-xl">
          <div>
            <div className="text-xs text-slate-400">Grand total</div>
            <div className="text-lg font-bold">{money(totals.grandTotal)}</div>
          </div>
          <button type="button" onClick={generate} disabled={saving} className="btn-primary px-5 py-3 text-base">
            <Icon name="check" /> {saving ? 'Saving…' : mode === 'edit' ? 'Save & View' : `Generate ${word}`}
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
