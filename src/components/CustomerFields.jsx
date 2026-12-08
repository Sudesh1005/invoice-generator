import { Field } from './ui'
import { isValidGstin, stateFromGstin, STATES } from '../lib/gst'

const Heading = ({ children }) => (
  <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase sm:col-span-2">{children}</div>
)

/**
 * Customer details (name, phone, email, GST) and the delivery address.
 * Used on the invoice form and the Customers page.
 * nameInput: the box for the name (a picker on the invoice form).
 * showTax: show GSTIN and state (on the invoice form only when GST is on).
 */
export default function CustomerFields({ value: c, onChange, nameInput, showTax = true }) {
  const set = (patch) => onChange({ ...c, ...patch })
  const gstinState = stateFromGstin(c.gstin)

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Heading>Customer</Heading>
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
      <Field label="Email" className="sm:col-span-2">
        <input
          className="input"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={c.email}
          onChange={(e) => set({ email: e.target.value.trim() })}
        />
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
            <select
              className="input"
              disabled={!!gstinState}
              value={gstinState || c.state || ''}
              onChange={(e) => set({ state: e.target.value })}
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

      <div className="mt-1 sm:col-span-2">
        <Heading>Delivery address</Heading>
      </div>
      <Field label="Delivery address" className="sm:col-span-2">
        <textarea
          rows={3}
          className="input"
          placeholder={'Door no, street\nArea, city - PIN'}
          value={c.address}
          onChange={(e) => set({ address: e.target.value })}
        />
      </Field>
    </div>
  )
}
