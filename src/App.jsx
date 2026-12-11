import { useEffect, useState } from 'react'
import Icon from './components/Icon'
import { useStore } from './lib/store'
import { newInvoice } from './lib/invoice'
import InvoiceForm from './pages/InvoiceForm'
import Preview from './pages/Preview'
import History from './pages/History'
import CustomerDues from './pages/Dues'
import Templates from './pages/Templates'
import TemplateEditor from './pages/TemplateEditor'
import Settings from './pages/Settings'
import Products from './pages/Products'
import Customers from './pages/Customers'
import Privacy from './pages/Privacy'
import { useSync } from './lib/sync'
import { ConnectScreen, SyncBadge } from './components/DriveUI'

// Hash routes (#/create, #/preview/<id> …) so the phone's back button works.
const parseRoute = () => {
  const [name = 'create', id] = window.location.hash.replace(/^#\/?/, '').split('/')
  return { name: name || 'create', id }
}

const NAV = [
  ['create', 'New Invoice', 'file'],
  ['products', 'Products', 'box'],
  ['history', 'History', 'list'],
  ['templates', 'Templates', 'layout'],
  ['settings', 'Settings', 'sliders'],
]
const NAV_OF = { preview: 'history', edit: 'history', dues: 'history', template: 'templates', customers: 'settings' }

export default function App() {
  const { data } = useStore()
  const sync = useSync()
  const [route, setRoute] = useState(parseRoute)

  useEffect(() => {
    const on = () => {
      setRoute(parseRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const go = (path) => {
    window.location.hash = '/' + path
  }

  if (!data)
    return (
      <div className="flex min-h-dvh items-center justify-center text-slate-500">Loading…</div>
    )

  const active = NAV_OF[route.name] || route.name
  const noTemplate = data.templates.length === 0

  let page
  if (route.name === 'privacy') {
    page = <Privacy go={go} />
  } else if (sync.needsChoice) {
    page = <ConnectScreen go={go} />
  } else if (noTemplate && !['template', 'settings', 'products', 'customers'].includes(route.name)) {
    page = <Welcome go={go} />
  } else {
    switch (route.name) {
      case 'preview':
        page = <Preview key={route.id} id={route.id} go={go} />
        break
      case 'edit': {
        const inv = [...data.invoices, ...data.quotations].find((i) => i.id === route.id)
        // A cancelled invoice or a converted quotation cannot be changed: show it instead.
        page = inv && inv.status !== 'cancelled' && inv.status !== 'converted' ? (
          <InvoiceForm key={route.id} initial={structuredClone(inv)} mode="edit" go={go} />
        ) : (
          <Preview id={route.id} go={go} />
        )
        break
      }
      case 'history':
        page = (
          <History
            key={route.id || 'invoices'}
            tab={['quotations', 'dues'].includes(route.id) ? route.id : 'invoices'}
            go={go}
          />
        )
        break
      case 'dues':
        page = <CustomerDues key={route.id} id={route.id} go={go} />
        break
      case 'templates':
        page = <Templates go={go} />
        break
      case 'template':
        page = <TemplateEditor key={route.id} id={route.id} go={go} />
        break
      case 'products':
        page = <Products />
        break
      case 'customers':
        page = <Customers go={go} />
        break
      case 'settings':
        page = <Settings go={go} />
        break
      default:
        page = (
          <InvoiceForm
            key="create"
            initial={fixDraft(data.draft, data) || newInvoice(data)}
            mode="create"
            go={go}
          />
        )
    }
  }

  return (
    <div className="min-h-dvh bg-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <button onClick={() => go('create')} className="flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-8 w-8" />
            <span className="font-bold text-slate-900">Invoice Generator</span>
          </button>
          <div className="flex items-center gap-2">
            <nav className="hidden gap-1 md:flex">
              {NAV.map(([key, label, icon]) => (
                <button
                  key={key}
                  onClick={() => go(key)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                    active === key ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon name={icon} className="h-4 w-4" /> {label}
                </button>
              ))}
            </nav>
            <SyncBadge go={go} />
          </div>
        </div>
      </header>

      <main
        className={`mx-auto px-4 pt-5 pb-28 md:pb-12 ${
          route.name === 'preview' ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {page}
      </main>

      {!sync.needsChoice && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {NAV.map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => go(key)}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active === key ? 'text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon name={icon} className="h-6 w-6" />
              {label}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

/** A draft saved before any template existed gets the default template once there is one. */
function fixDraft(draft, data) {
  if (!draft) return null
  if (draft.templateId && data.templates.some((t) => t.id === draft.templateId)) return draft
  return { ...draft, templateId: data.settings.defaultTemplateId || data.templates[0]?.id || null }
}

function Welcome({ go }) {
  const steps = [
    ['layout', 'Set up your template once', 'Logo, address, bank details and payment QR.'],
    ['file', 'Add products', 'Name, quantity and price. GST is optional.'],
    ['download', 'Generate & download', 'See the invoice, then save it as a PDF.'],
  ]
  return (
    <div className="space-y-5">
      <div className="card bg-gradient-to-br from-indigo-600 to-violet-600 text-white ring-0">
        <h1 className="text-2xl font-bold">Welcome 👋</h1>
        <p className="mt-1 text-indigo-100">Make professional invoices in under a minute.</p>
      </div>
      <div className="card space-y-4">
        {steps.map(([icon, title, text], i) => (
          <div key={title} className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Icon name={icon} />
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                {i + 1}. {title}
              </div>
              <div className="text-sm text-slate-500">{text}</div>
            </div>
          </div>
        ))}
      </div>
      <button className="btn-primary w-full py-3.5 text-base" onClick={() => go('template/new')}>
        Set up my business <Icon name="back" className="h-4 w-4 rotate-180" />
      </button>
      <p className="text-center text-sm text-slate-500">
        Have a backup file?{' '}
        <button className="font-medium text-indigo-600" onClick={() => go('settings')}>
          Restore it
        </button>
      </p>
    </div>
  )
}
