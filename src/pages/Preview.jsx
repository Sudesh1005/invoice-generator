import { useMemo, useRef, useState } from 'react'
import InvoiceDocument from '../components/InvoiceDocument'
import Icon from '../components/Icon'
import { Empty, Scaled } from '../components/ui'
import { useStore } from '../lib/store'
import { calcTotals, formatNumber } from '../lib/invoice'
import { downloadBlob, money, safeFileName, today, uid } from '../lib/utils'
import { elementToPdf } from '../lib/pdf'

export default function Preview({ id, go }) {
  const { data, update, toast } = useStore()
  const invoice = data.invoices.find((x) => x.id === id)
  const template = data.templates.find((t) => t.id === invoice?.templateId)
  const totals = useMemo(() => (invoice ? calcTotals(invoice) : null), [invoice])
  const printRef = useRef(null)
  const [busy, setBusy] = useState('')

  if (!invoice)
    return (
      <Empty
        icon="file"
        title="Invoice not found"
        text="It may have been deleted."
        action={<button className="btn-primary" onClick={() => go('history')}>Go to history</button>}
      />
    )

  const fileName = `${safeFileName(invoice.number)}${invoice.customer?.name ? '_' + safeFileName(invoice.customer.name) : ''}.pdf`

  const makeBlob = async () => {
    const pdf = await elementToPdf(printRef.current)
    return pdf.output('blob')
  }

  const download = async () => {
    setBusy('download')
    try {
      downloadBlob(await makeBlob(), fileName)
      toast('PDF downloaded')
    } catch (e) {
      console.error(e)
      toast('Could not create the PDF', 'error')
    } finally {
      setBusy('')
    }
  }

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    navigator.canShare?.({ files: [new File([''], 'x.pdf', { type: 'application/pdf' })] })

  const share = async () => {
    setBusy('share')
    try {
      const file = new File([await makeBlob()], fileName, { type: 'application/pdf' })
      await navigator.share({ files: [file], title: `Invoice ${invoice.number}` })
    } catch (e) {
      if (e?.name !== 'AbortError') toast('Sharing failed, use Download instead', 'error')
    } finally {
      setBusy('')
    }
  }

  const duplicate = () => {
    const { createdAt, updatedAt, total, ...rest } = invoice // eslint-disable-line no-unused-vars
    update('draft', {
      ...rest,
      id: uid(),
      number: formatNumber(data.settings),
      date: today(),
      dueDate: '',
      items: invoice.items.map((i) => ({ ...i, id: uid() })),
    })
    toast('Copied into a new invoice')
    go('create')
  }

  const remove = () => {
    if (!confirm(`Delete invoice ${invoice.number}? This cannot be undone.`)) return
    update('invoices', (list) => list.filter((x) => x.id !== invoice.id))
    toast('Invoice deleted')
    go('history')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button className="btn-ghost -ml-2 px-2" onClick={() => go('history')} aria-label="Back">
            <Icon name="back" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{invoice.number}</h1>
            <p className="text-sm text-slate-500">
              {invoice.customer?.name || 'No customer'} · {money(totals.grandTotal)}
            </p>
          </div>
        </div>
        <div className="hidden gap-2 md:flex">
          <button className="btn-secondary" onClick={() => go(`edit/${invoice.id}`)}>
            <Icon name="edit" className="h-4 w-4" /> Edit
          </button>
          <button className="btn-secondary" onClick={duplicate}>
            <Icon name="copy" className="h-4 w-4" /> Duplicate
          </button>
          <button className="btn-secondary text-rose-600" onClick={remove}>
            <Icon name="trash" className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>

      {!template && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
          The template for this invoice was deleted. Tap Edit and choose another template.
        </div>
      )}

      {/* Main actions */}
      <div className="grid grid-cols-2 gap-2 md:flex md:justify-end">
        <button className="btn-primary py-3" onClick={download} disabled={!!busy}>
          <Icon name="download" /> {busy === 'download' ? 'Creating PDF…' : 'Download PDF'}
        </button>
        {canShareFiles ? (
          <button className="btn-secondary py-3" onClick={share} disabled={!!busy}>
            <Icon name="share" /> {busy === 'share' ? 'Preparing…' : 'Share'}
          </button>
        ) : (
          <button className="btn-secondary py-3 md:hidden" onClick={() => go(`edit/${invoice.id}`)}>
            <Icon name="edit" /> Edit
          </button>
        )}
      </div>

      <div className="mx-auto max-w-[794px] overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
        <Scaled>
          <InvoiceDocument invoice={invoice} template={template} totals={totals} />
        </Scaled>
      </div>

      {/* Secondary actions on mobile */}
      <div className="grid grid-cols-3 gap-2 md:hidden">
        <button className="btn-secondary" onClick={() => go(`edit/${invoice.id}`)}>
          <Icon name="edit" className="h-4 w-4" /> Edit
        </button>
        <button className="btn-secondary" onClick={duplicate}>
          <Icon name="copy" className="h-4 w-4" /> Copy
        </button>
        <button className="btn-secondary text-rose-600" onClick={remove}>
          <Icon name="trash" className="h-4 w-4" /> Delete
        </button>
      </div>
      <button className="btn-ghost w-full" onClick={() => go('create')}>
        <Icon name="plus" className="h-4 w-4" /> Create another invoice
      </button>

      {/* Full-size copy, off screen, used to make the PDF */}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <InvoiceDocument ref={printRef} invoice={invoice} template={template} totals={totals} />
      </div>
    </div>
  )
}
