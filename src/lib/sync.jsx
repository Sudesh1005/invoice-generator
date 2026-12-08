import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useStore } from './store'
import { today } from './utils'
import {
  AuthError,
  download,
  fileInfo,
  getAccount,
  listCopies,
  locate,
  OfflineError,
  preloadGis,
  saveCopy,
  signIn,
  signOut,
  upload,
} from './drive'

// Keeps this device's data and the copy in the user's Google Drive the same.
// The device copy is the main one: the app works offline, and changes go to Drive a few
// seconds later. Opening the app (or coming back to it) brings in changes from other phones.

const SESSION_KEY = 'drive-session'
const SKIPPED_KEY = 'drive-skipped'
const LAST_EMAIL_KEY = 'drive-last-email'
const SAVE_DELAY = 2500

const readJson = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null')
  } catch {
    return null
  }
}
const tokenValid = (s) => !!(s?.token && s.expiresAt - 60_000 > Date.now())
const counts = (d) =>
  [
    [d?.invoices?.length, 'invoice'],
    [d?.templates?.length, 'template'],
    [d?.products?.length, 'product'],
  ]
    .filter(([n]) => n)
    .map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`)
    .join(', ')

const SyncContext = createContext(null)

export function SyncProvider({ children }) {
  const { data, syncRef, toast, replaceAll } = useStore()
  const store = () => syncRef.current
  const [session, setSessionState] = useState(() => readJson(SESSION_KEY))
  const sessionRef = useRef(session)
  const [skipped, setSkipped] = useState(() => localStorage.getItem(SKIPPED_KEY) === '1')
  const [status, setStatus] = useState(session ? 'idle' : 'off')
  const [error, setError] = useState('')
  const [lastSync, setLastSync] = useState(session?.lastSync || null)
  const [busy, setBusy] = useState('')
  const [question, setQuestion] = useState(null)
  const running = useRef(null)
  const again = useRef(false)
  const timer = useRef(null)

  const setSession = (s) => {
    sessionRef.current = s
    setSessionState(s)
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  }
  const patchSession = (p) => sessionRef.current && setSession({ ...sessionRef.current, ...p })

  /** Brings in Drive's changes and sends ours. Returns what came from Drive, if anything. */
  const runSync = useCallback(async () => {
    if (running.current) {
      again.current = true
      return running.current
    }
    const job = (async () => {
      const s = sessionRef.current
      if (!s) return null
      if (!navigator.onLine) {
        setStatus('offline')
        return null
      }
      if (!tokenValid(s)) {
        setStatus('reconnect')
        return null
      }
      setStatus('syncing')
      const count = store().changeCount()
      const { token } = s
      try {
        let folderId = s.folderId
        let info = null
        if (s.fileId) {
          info = await fileInfo(token, s.fileId).catch((e) => {
            if (e.status === 404) return null
            throw e
          })
          if (info?.trashed) info = null
        }
        if (!info || !folderId) {
          const loc = await locate(token)
          folderId = loc.folderId
          info = loc.file
        }

        let pulled = null
        let mustUpload = !info || store().isDirty()
        if (info && info.version !== s.seenVersion) {
          const remote = await download(token, info.id)
          if (remote?.app === 'invoice-generator' && remote.data) {
            const r = await store().merge({
              data: remote.data,
              stamps: remote.stamps || {},
              tombs: remote.tombs || {},
            })
            pulled = { ...r, remote }
            if (r.remoteChanged) mustUpload = true
          } else mustUpload = true
        }

        let copyDay = s.copyDay
        if (mustUpload) {
          // Once a day, keep the previous copy as "Backup <day>.json" before replacing it.
          if (info && copyDay !== today()) {
            await saveCopy(token, { id: info.id, folderId, day: today() })
            copyDay = today()
          }
          info = await upload(token, {
            id: info?.id,
            folderId,
            content: {
              app: 'invoice-generator',
              version: 1,
              savedAt: new Date().toISOString(),
              ...store().state(),
            },
          })
        }
        store().markClean(count)
        const now = Date.now()
        patchSession({
          folderId,
          fileId: info.id,
          seenVersion: info.version,
          copyDay,
          lastSync: now,
        })
        setLastSync(now)
        setError('')
        setStatus('saved')
        return pulled
      } catch (e) {
        if (e instanceof AuthError) {
          patchSession({ token: null, expiresAt: 0 })
          setStatus('reconnect')
        } else if (e instanceof OfflineError) {
          setStatus('offline')
        } else {
          setError(e.message)
          setStatus('error')
        }
        return null
      }
    })()
    running.current = job
    try {
      return await job
    } finally {
      running.current = null
      if (again.current) {
        again.current = false
        setTimeout(() => runSync(), 0)
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const loaded = !!data

  // Save to Drive a few seconds after each change.
  useEffect(() => {
    if (!loaded) return
    return store().onChange(() => {
      if (!sessionRef.current) return
      clearTimeout(timer.current)
      timer.current = setTimeout(runSync, SAVE_DELAY)
    })
  }, [loaded]) // eslint-disable-line react-hooks/exhaustive-deps

  // On opening the app, on coming back to it, and when the internet returns.
  useEffect(() => {
    if (!loaded) return
    if (sessionRef.current) runSync()
    const onVisible = () => document.visibilityState === 'visible' && sessionRef.current && runSync()
    const onOnline = () => sessionRef.current && runSync()
    const onOffline = () => sessionRef.current && setStatus('offline')
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [loaded, runSync])

  // Google's script is loaded early, so the sign-in popup opens straight from the tap.
  useEffect(() => {
    if (!sessionRef.current || !tokenValid(sessionRef.current)) preloadGis()
  }, [])

  const ask = (q) => new Promise((resolve) => setQuestion({ ...q, resolve }))
  const answer = (v) => {
    question?.resolve(v)
    setQuestion(null)
  }

  /** Sign in (first time, or again after it expired) and bring in the Drive data. */
  const connect = async ({ again: isReconnect } = {}) => {
    if (busy) return
    setBusy(isReconnect ? 'reconnect' : 'connect')
    try {
      const prevSession = sessionRef.current
      const t = await signIn(isReconnect && prevSession?.email ? { hint: prevSession.email } : { chooseAccount: true })
      const account = await getAccount(t.token)
      const lastEmail = prevSession?.email || localStorage.getItem(LAST_EMAIL_KEY)

      if (lastEmail && lastEmail !== account.email && store().hasData()) {
        const choice = await ask({
          title: 'Different Google account',
          text: `This phone has data saved with ${lastEmail}. You signed in as ${account.email}.`,
          options: [
            [
              'replace',
              `Use ${account.email}'s data only`,
              'Removes the other account’s data from this phone. It stays safe in that account’s Drive.',
            ],
            ['merge', 'Keep both', 'Adds this phone’s data to the new account.'],
          ],
        })
        if (!choice) {
          signOut(t.token)
          return
        }
        if (choice === 'replace') await store().reset()
      }

      const same = prevSession?.email === account.email
      setSession({
        ...(same ? prevSession : {}),
        email: account.email,
        name: account.name,
        token: t.token,
        expiresAt: t.expiresAt,
        ...(same
          ? {}
          : {
              folderId: null,
              fileId: null,
              seenVersion: null,
              copyDay: null,
              lastSync: null,
            }),
      })
      localStorage.setItem(LAST_EMAIL_KEY, account.email)
      localStorage.removeItem(SKIPPED_KEY)
      setSkipped(false)
      if (!same) store().markDirty()

      const pulled = await runSync()
      if (isReconnect && same) toast('Reconnected to Google Drive')
      else if (pulled?.remote?.data && counts(pulled.remote.data))
        toast(`Loaded from Google Drive: ${counts(pulled.remote.data)}`)
      else toast('Connected. Your data is saved to Google Drive.')
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy('')
    }
  }

  const disconnect = () => {
    const s = sessionRef.current
    if (!s) return
    if (
      !confirm(
        `Disconnect ${s.email}?\n\nYour data stays on this phone and in your Google Drive, but new changes will not be saved to Drive.`,
      )
    )
      return
    signOut(s.token)
    setSession(null)
    localStorage.setItem(SKIPPED_KEY, '1')
    setSkipped(true)
    setStatus('off')
    toast('Google Drive disconnected')
  }

  const skip = () => {
    localStorage.setItem(SKIPPED_KEY, '1')
    setSkipped(true)
  }

  /** Before giving out an invoice number: get the latest from Drive (waits at most a few seconds). */
  const freshen = async () => {
    const s = sessionRef.current
    if (!s || !tokenValid(s) || !navigator.onLine) return
    await Promise.race([runSync(), new Promise((r) => setTimeout(r, 6000))])
  }

  const copies = async () => {
    const s = sessionRef.current
    if (!tokenValid(s)) throw new AuthError('Please reconnect first')
    return listCopies(s.token)
  }

  const restoreCopy = async (copy) => {
    const s = sessionRef.current
    if (!tokenValid(s)) throw new AuthError('Please reconnect first')
    const remote = await download(s.token, copy.id)
    if (!remote?.data) throw new Error('This copy is empty or damaged')
    await replaceAll({ ...remote.data, draft: null })
    await runSync()
  }

  const value = {
    connected: !!session,
    account: session ? { email: session.email, name: session.name } : null,
    needsChoice: !session && !skipped,
    status: session ? status : 'off',
    error,
    lastSync,
    busy,
    connect: () => connect(),
    reconnect: () => connect({ again: true }),
    disconnect,
    skip,
    syncNow: runSync,
    freshen,
    copies,
    restoreCopy,
  }

  return (
    <SyncContext.Provider value={value}>
      {children}
      {question && <QuestionDialog q={question} onAnswer={answer} />}
    </SyncContext.Provider>
  )
}

export const useSync = () => useContext(SyncContext)

function QuestionDialog({ q, onAnswer }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" role="dialog" aria-modal="true">
        <h2 className="text-lg font-semibold text-slate-900">{q.title}</h2>
        <p className="mt-1 text-sm text-slate-600">{q.text}</p>
        <div className="mt-4 space-y-2">
          {q.options.map(([value, label, hint]) => (
            <button
              key={value}
              className="w-full rounded-xl p-3 text-left ring-1 ring-slate-200 hover:bg-indigo-50 hover:ring-indigo-300"
              onClick={() => onAnswer(value)}
            >
              <div className="font-medium text-slate-900">{label}</div>
              {hint && <div className="text-xs text-slate-500">{hint}</div>}
            </button>
          ))}
        </div>
        <button className="btn-ghost mt-3 w-full" onClick={() => onAnswer(null)}>
          Cancel
        </button>
      </div>
    </div>
  )
}
