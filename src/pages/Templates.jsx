import Icon from '../components/Icon'
import { Empty, PageTitle } from '../components/ui'
import { useStore } from '../lib/store'
import { uid } from '../lib/utils'

export default function Templates({ go }) {
  const { data, update, toast } = useStore()
  const { templates, settings, invoices } = data

  const setDefault = (id) => {
    update('settings', (s) => ({ ...s, defaultTemplateId: id }))
    toast('Default template changed')
  }

  const duplicate = (t) => {
    const copy = { ...structuredClone(t), id: uid(), name: `${t.name || t.businessName} (copy)` }
    update('templates', (list) => [...list, copy])
    toast('Template copied')
  }

  const remove = (t) => {
    const used = invoices.filter((i) => i.templateId === t.id).length
    const msg = used
      ? `${used} saved invoice(s) use "${t.name}". They will lose their logo and details. Delete anyway?`
      : `Delete template "${t.name}"?`
    if (!confirm(msg)) return
    const rest = templates.filter((x) => x.id !== t.id)
    update('templates', rest)
    if (settings.defaultTemplateId === t.id)
      update('settings', (s) => ({ ...s, defaultTemplateId: rest[0]?.id ?? null }))
    toast('Template deleted')
  }

  if (!templates.length)
    return (
      <Empty
        icon="layout"
        title="No templates yet"
        text="A template holds your logo, address, bank details and QR code."
        action={<button className="btn-primary" onClick={() => go('template/new')}>Create template</button>}
      />
    )

  return (
    <div className="space-y-4">
      <PageTitle
        title="Templates"
        subtitle="Your business details, ready for every invoice."
        action={
          <button className="btn-primary" onClick={() => go('template/new')}>
            <Icon name="plus" className="h-4 w-4" /> New
          </button>
        }
      />
      <div className="space-y-3">
        {templates.map((t) => {
          const isDefault = settings.defaultTemplateId === t.id
          return (
            <div key={t.id} className="card">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl"
                  style={{ background: t.logo ? '#f8fafc' : t.color }}
                >
                  {t.logo ? (
                    <img src={t.logo} alt="" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xl font-bold text-white">{(t.businessName || '?')[0]}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold text-slate-900">{t.name || t.businessName}</span>
                    {isDefault && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="truncate text-sm text-slate-500">
                    {t.address?.split('\n')[0] || t.phone || 'No address'}
                  </div>
                </div>
                <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: t.color }} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <button className="btn-secondary" onClick={() => go(`template/${t.id}`)}>
                  <Icon name="edit" className="h-4 w-4" /> Edit
                </button>
                {!isDefault && (
                  <button className="btn-secondary" onClick={() => setDefault(t.id)}>
                    <Icon name="star" className="h-4 w-4" /> Make default
                  </button>
                )}
                <button className="btn-secondary" onClick={() => duplicate(t)}>
                  <Icon name="copy" className="h-4 w-4" /> Copy
                </button>
                <button className="btn-ghost text-rose-600" onClick={() => remove(t)}>
                  <Icon name="trash" className="h-4 w-4" /> Delete
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
