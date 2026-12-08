import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { get, set } from 'idb-keyval'
import { migrateInvoices } from './templateVersions'
import { emptyMeta, mergeCopies, stampAll, stampChange, SYNC_KEYS } from './syncMerge'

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

// Change times of every record, for merging with Google Drive. Kept next to the data.
const META_KEY = 'syncMeta'
const pick = (d) => Object.fromEntries(SYNC_KEYS.map((k) => [k, d[k]]))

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
  const meta = useRef(emptyMeta())
  // Counts local changes, so a sync that ran while the user typed doesn't mark them as saved.
  const changes = useRef(0)
  const listeners = useRef(new Set())

  const saveMeta = () => set(META_KEY, meta.current)
  const changed = () => {
    changes.current++
    meta.current = { ...meta.current, dirty: true }
    saveMeta()
    for (const fn of listeners.current) fn()
  }

  useEffect(() => {
    ;(async () => {
      const raw = {}
      for (const k of STORE_KEYS) raw[k] = await readKey(k)
      const m = await get(META_KEY)
      if (m?.stamps) meta.current = m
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
    if (SYNC_KEYS.includes(key)) {
      const st = stampChange(key, cur[key], next, meta.current)
      if (st) {
        meta.current = {
          ...meta.current,
          stamps: { ...meta.current.stamps, [key]: st.stamps },
          tombs: { ...meta.current.tombs, [key]: st.tombs },
        }
        changed()
      }
    }
    return writeKey(key, next)
  }, [])

  /** Replaces everything (restore, delete all). Counts as a change to every record. */
  const replaceAll = useCallback(async (src) => {
    const { data: d } = normalize(src)
    const st = stampAll(ref.current, d, meta.current)
    meta.current = { ...meta.current, ...st }
    for (const k of STORE_KEYS) await writeKey(k, d[k])
    ref.current = d
    setData(d)
    changed()
  }, [])

  // ---- For the Google Drive sync ----

  /** This device's data with its change times, to merge with Drive. */
  const syncState = useCallback(
    () => ({
      data: pick(ref.current),
      stamps: meta.current.stamps,
      tombs: meta.current.tombs,
    }),
    [],
  )

  /** Merges a copy from Drive into this device. Returns { merged, remoteChanged, localChanged }. */
  const mergeRemote = useCallback(
    async (remote) => {
      const result = mergeCopies(syncState(), remote)
      const { merged, localChanged } = result
      meta.current = {
        ...meta.current,
        stamps: merged.stamps,
        tombs: merged.tombs,
      }
      if (localChanged) {
        const { data: d } = normalize({ ...ref.current, ...merged.data })
        for (const k of SYNC_KEYS) if (d[k] !== ref.current[k]) await writeKey(k, d[k])
        ref.current = { ...d, draft: ref.current.draft }
        setData(ref.current)
      }
      await saveMeta()
      return result
    },
    [syncState],
  ) // eslint-disable-line react-hooks/exhaustive-deps

  /** Wipes this device only (switching Google accounts). Nothing is sent to Drive. */
  const resetLocal = useCallback(async () => {
    const { data: d } = normalize({})
    for (const k of STORE_KEYS) await writeKey(k, d[k])
    meta.current = emptyMeta()
    await saveMeta()
    ref.current = d
    setData(d)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const sync = {
    state: syncState,
    merge: mergeRemote,
    reset: resetLocal,
    isDirty: () => !!meta.current.dirty,
    changeCount: () => changes.current,
    /** Marks the data as saved to Drive, unless it changed again since `count`. */
    markClean: (count) => {
      if (count !== changes.current) return
      meta.current = { ...meta.current, dirty: false }
      saveMeta()
    },
    markDirty: () => changed(),
    onChange: (fn) => {
      listeners.current.add(fn)
      return () => listeners.current.delete(fn)
    },
    hasData: () => {
      const d = ref.current
      return !!(d.templates.length || d.invoices.length || d.products.length || d.customers.length)
    },
  }
  const syncRef = useRef(sync)
  syncRef.current = sync

  const getData = useCallback(() => ref.current, [])

  const toast = useCallback((msg, type = 'ok') => {
    const id = Date.now()
    setToastMsg({ msg, type, id })
    setTimeout(() => setToastMsg((t) => (t?.id === id ? null : t)), 2800)
  }, [])

  return (
    <StoreContext.Provider value={{ data, update, replaceAll, toast, getData, syncRef }}>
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
