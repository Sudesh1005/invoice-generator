import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { get, set } from 'idb-keyval'
import { migrateInvoices } from './templateVersions'

// Everything is kept in the browser's IndexedDB, one key per collection.
export const STORE_KEYS = ['templates', 'templateVersions', 'invoices', 'products', 'customers', 'settings', 'draft']

export const DEFAULT_SETTINGS = {
  prefix: 'INV-',
  nextNumber: 1,
  defaultTemplateId: null,
  lastBackup: null,
}

const DEFAULTS = {
  templates: [],
  templateVersions: [],
  invoices: [],
  products: [],
  customers: [],
  settings: DEFAULT_SETTINGS,
  draft: null,
}

function normalize(src) {
  const d = {}
  for (const k of STORE_KEYS) d[k] = src?.[k] ?? DEFAULTS[k]
  for (const k of ['templates', 'templateVersions', 'invoices', 'products', 'customers'])
    if (!Array.isArray(d[k])) d[k] = []
  d.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) }
  const migrated = migrateInvoices(d.invoices, d.templates, d.templateVersions)
  if (migrated) Object.assign(d, migrated)
  return { data: d, migrated: !!migrated }
}

const StoreContext = createContext(null)

// The draft is small and changes on every keystroke. localStorage writes at once,
// so the last keystrokes survive even if the page closes mid-save.
const DRAFT_KEY = 'invoice-draft'
const readKey = async (k) => {
  if (k !== 'draft') return get(k)
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
  } catch {
    return null
  }
}
const writeKey = (k, v) => {
  if (k !== 'draft') return set(k, v)
  try {
    if (v == null) localStorage.removeItem(DRAFT_KEY)
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(v))
  } catch {
    /* storage full: the draft is only a convenience */
  }
  return Promise.resolve()
}

export function StoreProvider({ children }) {
  const [data, setData] = useState(null)
  const [toastMsg, setToastMsg] = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    ;(async () => {
      const raw = {}
      for (const k of STORE_KEYS) raw[k] = await readKey(k)
      const { data: d, migrated } = normalize(raw)
      if (migrated) {
        await writeKey('templateVersions', d.templateVersions)
        await writeKey('invoices', d.invoices)
      }
      ref.current = d
      setData(d)
    })()
  }, [])

  /** update('invoices', list => [...]) or update('draft', value). Saves to the device. */
  const update = useCallback((key, value) => {
    const cur = ref.current
    const next = typeof value === 'function' ? value(cur[key]) : value
    ref.current = { ...cur, [key]: next }
    setData(ref.current)
    return writeKey(key, next)
  }, [])

  const replaceAll = useCallback(async (src) => {
    const { data: d } = normalize(src)
    for (const k of STORE_KEYS) await writeKey(k, d[k])
    ref.current = d
    setData(d)
  }, [])

  const toast = useCallback((msg, type = 'ok') => {
    const id = Date.now()
    setToastMsg({ msg, type, id })
    setTimeout(() => setToastMsg((t) => (t?.id === id ? null : t)), 2800)
  }, [])

  return (
    <StoreContext.Provider value={{ data, update, replaceAll, toast }}>
      {children}
      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4">
          <div
            className={`rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
              toastMsg.type === 'error' ? 'bg-rose-600' : 'bg-slate-900'
            }`}
          >
            {toastMsg.msg}
          </div>
        </div>
      )}
    </StoreContext.Provider>
  )
}

export const useStore = () => useContext(StoreContext)

/** Ask the browser not to evict our data when the device runs low on space. */
export async function requestPersist() {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
