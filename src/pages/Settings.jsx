import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import { Card, Field, PageTitle } from '../components/ui'
import { requestPersist, useStore } from '../lib/store'
import { useSync } from '../lib/sync'
import { DriveCard } from '../components/DriveUI'
import { formatNumber } from '../lib/invoice'
import { downloadBlob, formatBytes, sizeOf, today } from '../lib/utils'

const BACKUP_KEYS = ['templates', 'templateVersions', 'invoices', 'products', 'customers', 'settings']

export default function Settings({ go }) {
  const { data, update, replaceAll, toast } = useStore()
  const sync = useSync()
  const { settings } = data
  const fileRef = useRef(null)

  const backup = () => {
    const payload = {
      app: 'invoice-generator',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: Object.fromEntries(BACKUP_KEYS.map((k) => [k, data[k]])),
    }
    downloadBlob(new Blob([JSON.stringify(payload)], { type: 'application/json' }), `invoice-backup-${today()}.json`)
    update('settings', (s) => ({ ...s, lastBackup: Date.now() }))
    toast('Backup file downloaded')
  }

  const restore = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const json = JSON.parse(await file.text())
      if (json?.app !== 'invoice-generator' || typeof json.data !== 'object')
        throw new Error('This is not an Invoice Generator backup file')
      const d = json.data
      const summary = `${d.templates?.length ?? 0} templates, ${d.invoices?.length ?? 0} invoices`
      const where = sync.connected ? ' on this phone and in Google Drive' : ' in the app'
      if (!confirm(`Restore ${summary}?\n\nThis REPLACES everything currently${where}.`)) return
      await replaceAll({ ...d, draft: null })
      toast('Backup restored')
    } catch (err) {
      toast(err instanceof SyntaxError ? 'The file is damaged or not a backup' : err.message, 'error')
    }
  }

  const clearAll = async () => {
    const where = sync.connected ? 'this phone AND your Google Drive' : 'this device'
    if (!confirm(`Delete ALL templates, invoices and products from ${where}?`)) return
    if (!confirm('Are you sure? Download a backup first if you may need this data.')) return
    await replaceAll({})
    toast('All data deleted')
  }

  const daysSinceBackup = settings.lastBackup
    ? Math.floor((Date.now() - settings.lastBackup) / 86400000)
    : null

  return (
    <div className="space-y-4">
      <PageTitle title="Settings" />

      <DriveCard go={go} />

      <StorageCard />

      <Card
        title="Backup file"
        subtitle={
          sync.connected
            ? 'Google Drive saves your data automatically. A file backup is an extra copy you keep yourself.'
            : 'Your data lives only on this device. Keep a backup file safe.'
        }
      >
        {!sync.connected && (
        <div
          className={`mb-4 rounded-lg p-3 text-sm ${
            daysSinceBackup == null || daysSinceBackup > 7
              ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
              : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
          }`}
        >
          {daysSinceBackup == null
            ? 'You have never made a backup.'
            : daysSinceBackup === 0
              ? 'Last backup: today.'
              : `Last backup: ${daysSinceBackup} day${daysSinceBackup === 1 ? '' : 's'} ago.`}
        </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary py-3" onClick={backup}>
            <Icon name="download" /> Backup
          </button>
          <button className="btn-secondary py-3" onClick={() => fileRef.current.click()}>
            <Icon name="upload" /> Restore
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Backup saves one .json file. Restore it on any phone or computer to get everything back.
        </p>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={restore} />
      </Card>

      <Card title="Invoice numbering">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prefix">
            <input
              className="input"
              value={settings.prefix}
              onChange={(e) => update('settings', (s) => ({ ...s, prefix: e.target.value }))}
            />
          </Field>
          <Field label="Next number">
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min="1"
              value={settings.nextNumber}
              onChange={(e) =>
                update('settings', (s) => ({ ...s, nextNumber: Math.max(1, parseInt(e.target.value) || 1) }))
              }
            />
          </Field>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Next invoice: <span className="font-semibold text-slate-800">{formatNumber(settings)}</span>
        </p>
      </Card>

      <Card title="Saved customers" subtitle="Products are managed in the Products tab.">
        <SavedList
          title="Customers"
          items={data.customers.map((c) => c.name)}
          onRemove={(name) => update('customers', (l) => l.filter((c) => c.name !== name))}
        />
      </Card>

      <Card title="Danger zone">
        <button className="btn-secondary w-full text-rose-600" onClick={clearAll}>
          <Icon name="trash" className="h-4 w-4" /> Delete all data
        </button>
      </Card>
    </div>
  )
}

function StorageCard() {
  const { data, toast } = useStore()
  const [est, setEst] = useState(null)
  const [persisted, setPersisted] = useState(null)

  useEffect(() => {
    navigator.storage?.estimate?.().then(setEst).catch(() => {})
    navigator.storage?.persisted?.().then(setPersisted).catch(() => {})
  }, [data])

  const parts = [
    ['Templates', data.templates.length, sizeOf(data.templates) + sizeOf(data.templateVersions), 'bg-indigo-500'],
    ['Invoices', data.invoices.length, sizeOf(data.invoices), 'bg-emerald-500'],
    ['Products & customers', data.products.length + data.customers.length, sizeOf(data.products) + sizeOf(data.customers), 'bg-amber-500'],
    ['Draft & settings', null, sizeOf(data.draft) + sizeOf(data.settings), 'bg-slate-400'],
  ]
  const appData = parts.reduce((s, p) => s + p[2], 0)
  const used = Math.max(est?.usage ?? 0, appData)
  const quota = est?.quota ?? 0
  const pct = quota ? Math.min(100, (used / quota) * 100) : 0

  const protect = async () => {
    const ok = await requestPersist()
    setPersisted(ok)
    toast(
      ok ? 'Data is protected' : 'Browser said no. Install the app (Add to Home Screen) and try again.',
      ok ? 'ok' : 'error',
    )
  }

  return (
    <Card title="Storage" subtitle="Space this app uses on your device.">
      <div className="flex items-end justify-between">
        <div className="text-2xl font-bold text-slate-900">{formatBytes(used)}</div>
        {quota > 0 && <div className="text-sm text-slate-500">of {formatBytes(quota)} available</div>}
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${pct > 80 ? 'bg-rose-500' : 'bg-indigo-600'}`}
          style={{ width: `${Math.max(pct, used ? 1 : 0)}%` }}
        />
      </div>
      {quota > 0 && <div className="mt-1 text-xs text-slate-500">{pct < 0.1 ? '< 0.1' : pct.toFixed(1)}% used</div>}
      {pct > 80 && (
        <p className="mt-2 text-sm text-rose-600">Storage is almost full. Take a backup and delete old invoices.</p>
      )}

      <div className="mt-4 space-y-2">
        <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Your data</div>
        {parts.map(([label, count, bytes, color]) => (
          <div key={label} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-slate-700">
              <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
              {label}
              {count != null && <span className="text-slate-400">({count})</span>}
            </span>
            <span className="font-medium text-slate-900">{formatBytes(bytes)}</span>
          </div>
        ))}
        {est?.usage > appData && (
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-slate-700">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              App files (offline copy)
            </span>
            <span className="font-medium text-slate-900">{formatBytes(est.usage - appData)}</span>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
        <div className="flex items-center gap-2 text-sm">
          <Icon name="shield" className={`h-5 w-5 ${persisted ? 'text-emerald-600' : 'text-slate-400'}`} />
          <div>
            <div className="font-medium text-slate-800">
              {persisted ? 'Data protected' : 'Data not protected'}
            </div>
            <div className="text-xs text-slate-500">
              {persisted
                ? 'The browser will not delete it when space is low.'
                : 'The browser may clear it if the device runs out of space.'}
            </div>
          </div>
        </div>
        {persisted === false && (
          <button className="btn-secondary shrink-0" onClick={protect}>
            Protect
          </button>
        )}
      </div>
    </Card>
  )
}

function SavedList({ title, items, onRemove }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button className="flex w-full items-center justify-between" onClick={() => setOpen((v) => !v)}>
        <span className="text-sm font-medium text-slate-800">
          {title} <span className="text-slate-400">({items.length})</span>
        </span>
        <span className="text-sm text-indigo-600">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <ul className="mt-2 divide-y divide-slate-100">
          {items.map((name) => (
            <li key={name} className="flex items-center justify-between py-2 text-sm">
              <span className="truncate">{name}</span>
              <button
                className="rounded p-1 text-slate-400 hover:text-rose-600"
                onClick={() => onRemove(name)}
                aria-label={`Remove ${name}`}
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </li>
          ))}
          {!items.length && <li className="py-2 text-sm text-slate-500">Nothing saved yet.</li>}
        </ul>
      )}
    </div>
  )
}
