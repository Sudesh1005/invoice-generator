import { useMemo, useState } from 'react'
import InvoiceDocument from '../components/InvoiceDocument'
import Icon from '../components/Icon'
import { Card, Field, ImageInput, PageTitle, Scaled, Segmented, Switch } from '../components/ui'
import { requestPersist, useStore } from '../lib/store'
import { calcTotals, SAMPLE_INVOICE } from '../lib/invoice'
import { trimToSquare, uid } from '../lib/utils'
import { isValidGstin, stateFromGstin, STATES } from '../lib/gst'

const COLORS = ['#4f46e5', '#0f766e', '#2563eb', '#b91c1c', '#c2410c', '#7c3aed', '#be185d', '#1e293b']

export const blankTemplate = () => ({
  id: uid(),
  name: '',
  businessName: '',
  logo: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  gstin: '',
  state: '',
  bank: { accountName: '', accountNumber: '', ifsc: '', bankName: '', branch: '' },
  qrMode: 'upi',
  upiId: '',
  qrImage: '',
  signature: '',
  terms: '',
  footerNote: 'Thank you for your business!',
  color: COLORS[0],
  gstByDefault: false,
  defaultGstRate: 18,
})

export default function TemplateEditor({ id, go }) {
  const { data, update, toast } = useStore()
  const existing = data.templates.find((t) => t.id === id)
  const [t, setT] = useState(() => (existing ? structuredClone(existing) : blankTemplate()))
  const [showPreview, setShowPreview] = useState(false)
  const isFirst = data.templates.length === 0

  const set = (patch) => setT((p) => ({ ...p, ...patch }))
  const setBank = (patch) => setT((p) => ({ ...p, bank: { ...p.bank, ...patch } }))
  const sample = useMemo(
    () => ({ ...SAMPLE_INVOICE, gst: { ...SAMPLE_INVOICE.gst, enabled: t.gstByDefault } }),
    [t.gstByDefault],
  )
  const onError = (msg) => toast(msg, 'error')

  const save = async () => {
    if (!t.businessName.trim()) return toast('Please enter your business name', 'error')
    if (t.qrMode === 'upi' && t.upiId && !/^[\w.-]+@[\w.-]+$/.test(t.upiId.trim()))
      return toast('UPI ID looks wrong. Example: name@okaxis', 'error')
    const final = { ...t, name: t.name.trim() || t.businessName.trim(), updatedAt: Date.now() }
    await update('templates', (list) =>
      list.some((x) => x.id === final.id) ? list.map((x) => (x.id === final.id ? final : x)) : [...list, final],
    )
    if (isFirst || !data.settings.defaultTemplateId)
      await update('settings', (s) => ({ ...s, defaultTemplateId: final.id }))
    // Keep the draft pointing at a template once the first one exists.
    if (data.draft && !data.draft.templateId) await update('draft', { ...data.draft, templateId: final.id })
    requestPersist()
    toast('Template saved')
    go(isFirst ? 'create' : 'templates')
  }

  return (
    <div className="space-y-4">
      <PageTitle
        title={existing ? 'Edit template' : isFirst ? 'Set up your business' : 'New template'}
        subtitle="You fill this once. Every invoice uses it automatically."
      />

      <Card title="Business details">
        <div className="space-y-3">
          <ImageInput
            label="Logo"
            hint="PNG or JPG. It is resized automatically."
            value={t.logo}
            onChange={(logo) => set({ logo })}
            onError={onError}
          />
          <Field label="Business name *">
            <input className="input" value={t.businessName} onChange={(e) => set({ businessName: e.target.value })} />
          </Field>
          <Field label="Address">
            <textarea rows={3} className="input" value={t.address} onChange={(e) => set({ address: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Phone">
              <input className="input" type="tel" inputMode="tel" value={t.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <input className="input" type="email" inputMode="email" value={t.email} onChange={(e) => set({ email: e.target.value })} />
            </Field>
            <Field label="Website">
              <input className="input" value={t.website} onChange={(e) => set({ website: e.target.value })} />
            </Field>
            <Field
              label="GSTIN"
              hint={
                t.gstin && !isValidGstin(t.gstin)
                  ? '⚠ This does not look like a GSTIN (15 characters, e.g. 33ABCDE1234F1Z5).'
                  : undefined
              }
            >
              <input
                className="input uppercase"
                maxLength={15}
                value={t.gstin}
                onChange={(e) => set({ gstin: e.target.value.toUpperCase().trim() })}
              />
            </Field>
            <Field
              label="State"
              className="sm:col-span-2"
              hint={
                stateFromGstin(t.gstin)
                  ? 'Taken from your GSTIN.'
                  : 'Used to choose CGST + SGST or IGST on each invoice.'
              }
            >
              <select
                className="input"
                disabled={!!stateFromGstin(t.gstin)}
                value={stateFromGstin(t.gstin) || t.state || ''}
                onChange={(e) => set({ state: e.target.value })}
              >
                <option value="">Choose your state</option>
                {STATES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name} ({code})
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </div>
      </Card>

      <Card title="Bank details" subtitle="Printed at the bottom of the invoice. Leave empty to hide.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Account holder name">
            <input className="input" value={t.bank.accountName} onChange={(e) => setBank({ accountName: e.target.value })} />
          </Field>
          <Field label="Account number">
            <input
              className="input"
              inputMode="numeric"
              value={t.bank.accountNumber}
              onChange={(e) => setBank({ accountNumber: e.target.value })}
            />
          </Field>
          <Field label="IFSC code">
            <input
              className="input uppercase"
              maxLength={11}
              value={t.bank.ifsc}
              onChange={(e) => setBank({ ifsc: e.target.value.toUpperCase() })}
            />
          </Field>
          <Field label="Bank name">
            <input className="input" value={t.bank.bankName} onChange={(e) => setBank({ bankName: e.target.value })} />
          </Field>
          <Field label="Branch" className="sm:col-span-2">
            <input className="input" value={t.bank.branch} onChange={(e) => setBank({ branch: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card title="Payment QR code">
        <Segmented
          value={t.qrMode}
          onChange={(qrMode) => set({ qrMode })}
          options={[
            ['upi', 'From UPI ID'],
            ['image', 'Upload QR'],
            ['none', 'No QR'],
          ]}
        />
        <div className="mt-4">
          {t.qrMode === 'upi' && (
            <Field
              label="UPI ID"
              hint="A QR with the invoice amount is made for every invoice. Customers scan it with GPay, PhonePe or Paytm."
            >
              <input
                className="input"
                placeholder="yourname@okaxis"
                autoCapitalize="off"
                value={t.upiId}
                onChange={(e) => set({ upiId: e.target.value.trim() })}
              />
            </Field>
          )}
          {t.qrMode === 'image' && (
            <ImageInput
              label="QR image"
              hint="Upload just the QR code (crop away logos and text). White borders are removed automatically. The amount is not included."
              value={t.qrImage}
              onChange={async (qrImage) => set({ qrImage: qrImage && (await trimToSquare(qrImage)) })}
              maxSize={600}
              onError={onError}
            />
          )}
          {t.qrMode === 'none' && <p className="text-sm text-slate-500">No QR code will be printed.</p>}
        </div>
      </Card>

      <Card title="Signature, terms & footer">
        <div className="space-y-3">
          <ImageInput
            label="Signature / seal (optional)"
            value={t.signature}
            onChange={(signature) => set({ signature })}
            onError={onError}
          />
          <Field label="Terms & conditions">
            <textarea
              rows={3}
              className="input"
              placeholder={'1. Goods once sold will not be taken back.\n2. Payment due within 15 days.'}
              value={t.terms}
              onChange={(e) => set({ terms: e.target.value })}
            />
          </Field>
          <Field label="Footer note">
            <input className="input" value={t.footerNote} onChange={(e) => set({ footerNote: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card title="Look & defaults">
        <div className="space-y-4">
          <div>
            <span className="label">Theme color</span>
            <div className="flex flex-wrap items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set({ color: c })}
                  className={`h-9 w-9 rounded-full ring-offset-2 ${t.color === c ? 'ring-2 ring-slate-900' : ''}`}
                  style={{ background: c }}
                  aria-label={`Color ${c}`}
                />
              ))}
              <input
                type="color"
                value={t.color}
                onChange={(e) => set({ color: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                aria-label="Custom color"
              />
            </div>
          </div>
          <Switch
            checked={t.gstByDefault}
            onChange={(gstByDefault) => set({ gstByDefault })}
            label="Turn GST on for new invoices"
            description="You can still switch it off on any invoice"
          />
          <Field label="Default GST rate for new products (%)">
            <input
              className="input sm:w-40"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={t.defaultGstRate}
              onChange={(e) => set({ defaultGstRate: e.target.value })}
            />
          </Field>
          <Field label="Template name (only you see this)" hint="Useful if you have more than one business.">
            <input
              className="input"
              placeholder={t.businessName || 'e.g. Main shop'}
              value={t.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Preview"
        action={
          <button className="btn-secondary" onClick={() => setShowPreview((v) => !v)}>
            <Icon name="eye" className="h-4 w-4" /> {showPreview ? 'Hide' : 'Show'}
          </button>
        }
      >
        {showPreview ? (
          <div className="overflow-hidden rounded-lg ring-1 ring-slate-200">
            <Scaled>
              <InvoiceDocument invoice={sample} template={t} totals={calcTotals(sample)} />
            </Scaled>
          </div>
        ) : (
          <p className="text-sm text-slate-500">See how your invoice will look with sample products.</p>
        )}
      </Card>

      <div className="sticky bottom-[76px] z-20 flex gap-2 md:bottom-4">
        {!isFirst && (
          <button className="btn-secondary flex-1 py-3 shadow-lg" onClick={() => go('templates')}>
            Cancel
          </button>
        )}
        <button className="btn-primary flex-[2] py-3 text-base shadow-lg" onClick={save}>
          <Icon name="check" /> Save template
        </button>
      </div>
    </div>
  )
}
