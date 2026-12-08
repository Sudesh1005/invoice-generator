import { useMemo, useState } from 'react'
import InvoiceDocument from '../components/InvoiceDocument'
import Icon from '../components/Icon'
import { Empty, Scaled } from '../components/ui'
import { useStore } from '../lib/store'
import { calcTotals, isCancelled, nextNumberFor } from '../lib/invoice'
import { downloadBlob, fmtDate, money, safeFileName, today, uid } from '../lib/utils'
import { invoicePdfBlob } from '../lib/pdf'
import { templateFor } from '../lib/templateVersions'

// eslint-disable-next-line no-unused-vars
const withoutCancel = ({ status, cancelledAt, cancelReason, ...rest }) => rest

export default function Preview({ id, go }) {
  const { data, update, toast } = useStore()
  const invoice = data.invoices.find((x) => x.id === id)
  const template = templateFor(data, invoice)
  const totals = useMemo(() => (invoice ? calcTotals(invoice) : null), [invoice])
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

  const cancelled = isCancelled(invoice)
  const fileName = `${safeFileName(invoice.number)}${invoice.customer?.name ? '_' + safeFileName(invoice.customer.name) : ''}${cancelled ? '_CANCELLED' : ''}.pdf`

  const makeBlob = () => invoicePdfBlob(invoice, template, totals)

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
    const { createdAt, updatedAt, total, ...rest } = withoutCancel(invoice) // eslint-disable-line no-unused-vars
    update('draft', {
      ...rest,
      id: uid(),
      templateVersionId: null, // a copy uses the business details as they are now
      number: nextNumberFor(data, today()).number,
      date: today(),
      dueDate: '',
      items: invoice.items.map((i) => ({ ...i, id: uid() })),
    })
    toast('Copied into a new invoice')
    go('create')
  }

  // GST rules: an issued invoice is never deleted (that would leave a gap in the numbers).
  // It is cancelled instead: kept, marked CANCELLED, and its number is not used again.
  const setStatus = (change) =>
    update('invoices', (list) => list.map((x) => (x.id === invoice.id ? { ...change(x), updatedAt: Date.now() } : x)))

  const cancel = () => {
    const reason = prompt(
      `Cancel invoice ${invoice.number}?\n\nIt stays in History marked CANCELLED, and its number is not used again.\n\nReason (optional):`,
      '',
    )
    if (reason === null) return
    setStatus((x) => ({ ...x, status: 'cancelled', cancelledAt: Date.now(), cancelReason: reason.trim() }))
    toast('Invoice cancelled')
  }

  const undoCancel = () => {
    if (!confirm(`Make invoice ${invoice.number} active again?`)) return
    setStatus(withoutCancel)
    toast('Invoice is active again')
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
          {!cancelled && (
            <button className="btn-secondary" onClick={() => go(`edit/${invoice.id}`)}>
              <Icon name="edit" className="h-4 w-4" /> Edit
            </button>
          )}
          <button className="btn-secondary" onClick={duplicate}>
            <Icon name="copy" className="h-4 w-4" /> Duplicate
          </button>
          {cancelled ? (
            <button className="btn-secondary" onClick={undoCancel}>
              <Icon name="refresh" className="h-4 w-4" /> Undo cancel
            </button>
          ) : (
            <button className="btn-secondary text-rose-600" onClick={cancel}>
              <Icon name="ban" className="h-4 w-4" /> Cancel invoice
            </button>
          )}
        </div>
      </div>

      {cancelled && (
        <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
          <div className="font-semibold">Cancelled{invoice.cancelledAt ? ` on ${fmtDate(new Date(invoice.cancelledAt).toISOString().slice(0, 10))}` : ''}</div>
          {invoice.cancelReason && <div>Reason: {invoice.cancelReason}</div>}
          <div className="mt-1 text-rose-700">
            Kept for your records. Its number is not used again, and it is not counted in History totals.
          </div>
        </div>
      )}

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
          !cancelled && (
            <button className="btn-secondary py-3 md:hidden" onClick={() => go(`edit/${invoice.id}`)}>
              <Icon name="edit" /> Edit
            </button>
          )
        )}
      </div>

      <div className="mx-auto max-w-[794px] overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
        <Scaled>
          <InvoiceDocument invoice={invoice} template={template} totals={totals} />
        </Scaled>
      </div>

      {/* Secondary actions on mobile */}
      <div className={`grid gap-2 md:hidden ${cancelled ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {!cancelled && (
          <button className="btn-secondary" onClick={() => go(`edit/${invoice.id}`)}>
            <Icon name="edit" className="h-4 w-4" /> Edit
          </button>
        )}
        <button className="btn-secondary" onClick={duplicate}>
          <Icon name="copy" className="h-4 w-4" /> Copy
        </button>
        {cancelled ? (
          <button className="btn-secondary" onClick={undoCancel}>
            <Icon name="refresh" className="h-4 w-4" /> Undo cancel
          </button>
        ) : (
          <button className="btn-secondary text-rose-600" onClick={cancel}>
            <Icon name="ban" className="h-4 w-4" /> Cancel
          </button>
        )}
      </div>
      <button className="btn-ghost w-full" onClick={() => go('create')}>
        <Icon name="plus" className="h-4 w-4" /> Create another invoice
      </button>
    </div>
  )
}
