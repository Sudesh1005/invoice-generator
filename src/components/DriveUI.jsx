import { useEffect, useState } from 'react'
import Icon from './Icon'
import { Card } from './ui'
import { useSync } from '../lib/sync'
import { useStore } from '../lib/store'
import { FOLDER_NAME, KEEP_COPIES } from '../lib/drive'
import { fmtDate, formatBytes } from '../lib/utils'

export function GoogleLogo({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  )
}

export function GoogleButton({ onClick, busy, children = 'Connect Google Drive', className = '' }) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={`flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3.5 text-base font-semibold text-slate-800 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-60 ${className}`}
    >
      {busy ? (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
      ) : (
        <GoogleLogo />
      )}
      {busy ? 'Connecting…' : children}
    </button>
  )
}

export function ago(ts) {
  if (!ts) return ''
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  return fmtDate(new Date(ts).toISOString().slice(0, 10))
}

/** Re-renders every 30 s, so "2 min ago" stays true. */
function useTick() {
  const [, set] = useState(0)
  useEffect(() => {
    const h = setInterval(() => set((n) => n + 1), 30_000)
    return () => clearInterval(h)
  }, [])
}

const BADGE = {
  syncing: ['refresh', 'Saving…', 'bg-slate-100 text-slate-600', 'animate-spin'],
  idle: ['cloud', 'Drive', 'bg-slate-100 text-slate-600', ''],
  saved: ['cloud', 'Saved', 'bg-emerald-50 text-emerald-700', ''],
  offline: ['cloudOff', 'Offline', 'bg-slate-100 text-slate-600', ''],
  reconnect: ['refresh', 'Reconnect', 'bg-amber-100 text-amber-800 ring-1 ring-amber-300', ''],
  error: ['cloudOff', 'Not saved', 'bg-rose-50 text-rose-700', ''],
}

/** Small Drive status in the header. Tapping "Reconnect" signs in again. */
export function SyncBadge({ go }) {
  const sync = useSync()
  if (!sync.connected) return null
  const [icon, label, cls, spin] = BADGE[sync.status] || BADGE.idle
  const onClick = () => (sync.status === 'reconnect' ? sync.reconnect() : go('settings'))
  const title =
    sync.status === 'reconnect'
      ? 'Google sign-in expired. Tap to reconnect.'
      : sync.status === 'offline'
        ? 'No internet. Changes will be saved to Drive later.'
        : sync.status === 'error'
          ? sync.error
          : `Google Drive: ${sync.account.email}`
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${cls}`}
    >
      {sync.busy === 'reconnect' ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-300 border-t-amber-700" />
      ) : (
        <Icon name={icon} className={`h-4 w-4 ${spin}`} />
      )}
      {label}
    </button>
  )
}

/** First screen: connect Google Drive, or skip. */
export function ConnectScreen({ go }) {
  const sync = useSync()
  const points = [
    ['cloud', 'Saved in your own Google Drive', 'Invoices, products and templates are saved automatically.'],
    ['phone', 'Use it on any phone', 'New phone? Connect the same Google account and everything comes back.'],
    ['lock', 'Private to you', 'Only you can see your data. The app sees only its own folder in your Drive.'],
  ]
  return (
    <div className="mx-auto max-w-md space-y-5 py-2">
      <div className="text-center">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mx-auto h-16 w-16" />
        <h1 className="mt-3 text-2xl font-bold text-slate-900">Invoice Generator</h1>
        <p className="mt-1 text-slate-500">Connect your Google Drive to keep your data safe.</p>
      </div>
      <div className="card space-y-4">
        {points.map(([icon, title, text]) => (
          <div key={title} className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Icon name={icon} />
            </div>
            <div>
              <div className="font-semibold text-slate-900">{title}</div>
              <div className="text-sm text-slate-500">{text}</div>
            </div>
          </div>
        ))}
      </div>
      <GoogleButton onClick={sync.connect} busy={sync.busy === 'connect'} />
      <p className="text-center text-xs text-slate-500">
        Google may say “Google hasn’t verified this app”. Tap <b>Continue</b>, then <b>Allow</b>.
      </p>
      <div className="flex items-center justify-center gap-4 text-sm">
        <button className="font-medium text-slate-500 underline-offset-2 hover:underline" onClick={sync.skip}>
          Skip, use without Drive
        </button>
        <span className="text-slate-300">·</span>
        <button className="font-medium text-indigo-600" onClick={() => go('privacy')}>
          Privacy
        </button>
      </div>
    </div>
  )
}

/** Settings: the connected account, save now, older copies, disconnect. */
export function DriveCard({ go }) {
  const sync = useSync()
  const { toast } = useStore()
  const [list, setList] = useState(null)
  const [loading, setLoading] = useState('')
  useTick()

  if (!sync.connected)
    return (
      <Card
        title="Google Drive backup"
        subtitle="Save your data to your own Google Drive automatically, and use it on any phone."
      >
        <GoogleButton onClick={sync.connect} busy={sync.busy === 'connect'} />
        <button className="mt-3 text-sm font-medium text-indigo-600" onClick={() => go('privacy')}>
          How your data is kept private
        </button>
      </Card>
    )

  const s = sync.status
  const line =
    s === 'syncing'
      ? 'Saving to Google Drive…'
      : s === 'reconnect'
        ? 'Google sign-in expired. Reconnect to save your latest changes.'
        : s === 'offline'
          ? 'No internet. Changes will be saved when you are back online.'
          : s === 'error'
            ? `Could not save: ${sync.error}`
            : sync.lastSync
              ? `All changes saved · ${ago(sync.lastSync)}`
              : 'Connected'
  const tone =
    s === 'reconnect' || s === 'error'
      ? 'bg-amber-50 text-amber-800 ring-amber-200'
      : s === 'saved'
        ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
        : 'bg-slate-50 text-slate-700 ring-slate-200'

  const showCopies = async () => {
    if (list) return setList(null)
    setLoading('copies')
    try {
      setList(await sync.copies())
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setLoading('')
    }
  }

  const restore = async (c) => {
    const day = c.appProperties?.day || c.modifiedTime?.slice(0, 10)
    if (
      !confirm(
        `Go back to the copy from ${fmtDate(day)}?\n\nThis REPLACES all data on this phone and in Drive with that copy.`,
      )
    )
      return
    setLoading(c.id)
    try {
      await sync.restoreCopy(c)
      setList(null)
      toast(`Restored the copy from ${fmtDate(day)}`)
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setLoading('')
    }
  }

  return (
    <Card title="Google Drive backup" subtitle={`Saved in the “${FOLDER_NAME}” folder of your Drive.`}>
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-slate-200">
          <GoogleLogo />
        </div>
        <div className="min-w-0">
          {sync.account.name && <div className="truncate font-medium text-slate-900">{sync.account.name}</div>}
          <div className="truncate text-sm text-slate-500">{sync.account.email}</div>
        </div>
      </div>

      <div className={`mt-3 rounded-lg p-3 text-sm ring-1 ${tone}`}>{line}</div>
      {sync.driveSize > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          Data in Drive: {formatBytes(sync.driveSize)} (compressed). Each save sends only what changed.
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {s === 'reconnect' ? (
          <button className="btn-primary col-span-2 py-3" onClick={sync.reconnect} disabled={!!sync.busy}>
            <Icon name="refresh" className="h-4 w-4" /> {sync.busy ? 'Reconnecting…' : 'Reconnect'}
          </button>
        ) : (
          <button className="btn-secondary py-3" onClick={() => sync.syncNow()} disabled={s === 'syncing'}>
            <Icon name="refresh" className={`h-4 w-4 ${s === 'syncing' ? 'animate-spin' : ''}`} /> Save now
          </button>
        )}
        {s !== 'reconnect' && (
          <button className="btn-secondary py-3" onClick={showCopies} disabled={loading === 'copies'}>
            <Icon name="clock" className="h-4 w-4" /> {loading === 'copies' ? 'Loading…' : 'Older copies'}
          </button>
        )}
      </div>

      {list && (
        <div className="mt-3 rounded-lg ring-1 ring-slate-200">
          <div className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
            One copy is kept per day, for the last {KEEP_COPIES} days you used the app.
          </div>
          <ul className="divide-y divide-slate-100">
            {list.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="text-slate-800">{fmtDate(c.appProperties?.day || c.modifiedTime?.slice(0, 10))}</span>
                <button className="btn-ghost px-2 py-1 text-indigo-600" disabled={!!loading} onClick={() => restore(c)}>
                  {loading === c.id ? 'Restoring…' : 'Restore'}
                </button>
              </li>
            ))}
            {!list.length && (
              <li className="px-3 py-2 text-sm text-slate-500">
                No older copies yet. One is made each day you use the app.
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between text-sm">
        <button className="font-medium text-indigo-600" onClick={() => go('privacy')}>
          Privacy
        </button>
        <button className="font-medium text-rose-600" onClick={sync.disconnect}>
          Disconnect
        </button>
      </div>
    </Card>
  )
}
