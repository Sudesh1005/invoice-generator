import { Field } from './ui'
import { isValidGstin, stateFromGstin, STATES } from '../lib/gst'

function StateSelect({ value, onChange, disabled, emptyLabel, label }) {
  return (
    <select
      className="input"
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
    >
      <option value="">{emptyLabel}</option>
      {STATES.map(([code, name]) => (
        <option key={code} value={code}>
          {name} ({code})
        </option>
      ))}
    </select>
  )
}

/**
 * Billing and shipping details of a customer, used on the invoice form and the Customers page.
 * nameInput: the box for the name (a picker on the invoice form).
 * showTax: show GSTIN and states (on the invoice form only when GST is on).
 */
export default function CustomerFields({ value: c, onChange, nameInput, showTax = true }) {
  const set = (patch) => onChange({ ...c, ...patch })
  const setShip = (patch) => onChange({ ...c, ship: { ...c.ship, ...patch } })
  const gstinState = stateFromGstin(c.gstin)

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Customer name">{nameInput}</Field>
      <Field label="Phone">
        <input
          className="input"
          type="tel"
          inputMode="tel"
          value={c.phone}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </Field>
      <Field label="Billing address" className="sm:col-span-2">
        <textarea rows={2} className="input" value={c.address} onChange={(e) => set({ address: e.target.value })} />
      </Field>
      {showTax && (
        <>
          <Field
            label="Customer GSTIN (optional)"
            hint={
              c.gstin && !isValidGstin(c.gstin)
                ? '⚠ This does not look like a GSTIN (15 characters, e.g. 33ABCDE1234F1Z5).'
                : undefined
            }
          >
            <input
              className="input uppercase"
              maxLength={15}
              value={c.gstin}
              onChange={(e) => set({ gstin: e.target.value.toUpperCase().trim() })}
            />
          </Field>
          <Field
            label="Customer state"
            hint={gstinState ? 'Taken from the GSTIN.' : 'Leave empty for a local customer (same state as you).'}
          >
            <StateSelect
              label="Customer state"
              disabled={!!gstinState}
              value={gstinState || c.state || ''}
              onChange={(state) => set({ state })}
              emptyLabel="Same state as my business"
            />
          </Field>
        </>
      )}

      <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-slate-50 p-3 sm:col-span-2">
        <input
          type="checkbox"
          className="h-5 w-5 accent-indigo-600"
          checked={c.shipSame}
          onChange={(e) => set({ shipSame: e.target.checked })}
        />
        <span>
          <span className="block text-sm font-medium text-slate-800">Ship to the billing address</span>
          <span className="block text-xs text-slate-500">Untick to add a different shipping address.</span>
        </span>
      </label>

      {!c.shipSame && (
        <>
          <Field label="Ship to name" hint="Leave empty to use the customer name.">
            <input
              className="input"
              placeholder={c.name || 'Customer name'}
              value={c.ship.name}
              onChange={(e) => setShip({ name: e.target.value })}
            />
          </Field>
          {showTax && (
            <Field label="Ship to state" hint="GST follows the state the goods go to.">
              <StateSelect
                label="Ship to state"
                value={c.ship.state}
                onChange={(state) => setShip({ state })}
                emptyLabel="Same as the customer state"
              />
            </Field>
          )}
          <Field label="Shipping address" className="sm:col-span-2">
            <textarea
              rows={2}
              className="input"
              value={c.ship.address}
              onChange={(e) => setShip({ address: e.target.value })}
            />
          </Field>
        </>
      )}
    </div>
  )
}
