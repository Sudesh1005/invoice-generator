// Merging this device's data with the copy in Google Drive.
//
// Every record carries a "last changed" time in `stamps`, and every deleted record leaves a
// "deleted at" time in `tombs`, so two phones can be merged record by record: the newer
// change wins, and a delete wins over changes made before it.

export const SYNC_KEYS = ['templates', 'templateVersions', 'invoices', 'products', 'customers', 'settings']
const LISTS = SYNC_KEYS.filter((k) => k !== 'settings')
// Lists shown newest first: records that only the other phone has go to the top.
const NEWEST_FIRST = new Set(['invoices', 'customers'])

const byName = (x) =>
  String(x?.name ?? '')
    .trim()
    .toLowerCase()
export const ID_OF = {
  templates: (x) => x?.id,
  templateVersions: (x) => x?.vid,
  invoices: (x) => x?.id,
  products: byName,
  customers: byName,
}

export const emptyMeta = () => ({ stamps: {}, tombs: {} })

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

function entries(key, value) {
  if (key === 'settings') return new Map(Object.entries(value || {}))
  const m = new Map()
  for (const item of Array.isArray(value) ? value : []) {
    const id = ID_OF[key](item)
    if (id != null && id !== '' && !m.has(id)) m.set(id, item)
  }
  return m
}

/**
 * Records what a local change did: changed and new records get time `now`, removed ones get a
 * delete time. Returns the new { stamps, tombs } for this key (or null if nothing changed).
 */
export function stampChange(key, prev, next, meta, now = Date.now()) {
  const before = entries(key, prev)
  const after = entries(key, next)
  const stamps = { ...(meta.stamps[key] || {}) }
  const tombs = { ...(meta.tombs[key] || {}) }
  let changed = false
  for (const [id, item] of after) {
    if (!before.has(id) || !same(before.get(id), item)) {
      stamps[id] = now
      delete tombs[id]
      changed = true
    }
  }
  for (const id of before.keys())
    if (!after.has(id)) {
      tombs[id] = now
      delete stamps[id]
      changed = true
    }
  return changed ? { stamps, tombs } : null
}

/** Marks every record as changed now and every missing one as deleted: used when data is replaced. */
export function stampAll(prevData, nextData, meta, now = Date.now()) {
  const out = { stamps: { ...meta.stamps }, tombs: { ...meta.tombs } }
  for (const key of SYNC_KEYS) {
    const before = entries(key, prevData?.[key])
    const after = entries(key, nextData?.[key])
    const stamps = {}
    const tombs = { ...(meta.tombs[key] || {}) }
    for (const id of after.keys()) {
      stamps[id] = now
      delete tombs[id]
    }
    if (key !== 'settings') for (const id of before.keys()) if (!after.has(id)) tombs[id] = now
    out.stamps[key] = stamps
    out.tombs[key] = tombs
  }
  return out
}

/**
 * Merges two copies: { data, stamps, tombs } each. Returns the merged copy and whether it
 * differs from the local one (save it here) or from the remote one (upload it).
 */
export function mergeCopies(local, remote) {
  const data = {}
  const stamps = {}
  const tombs = {}
  let localChanged = false
  let remoteChanged = false

  for (const key of SYNC_KEYS) {
    const L = entries(key, local.data?.[key])
    const R = entries(key, remote.data?.[key])
    const ls = local.stamps?.[key] || {}
    const rs = remote.stamps?.[key] || {}
    const lt = local.tombs?.[key] || {}
    const rt = remote.tombs?.[key] || {}
    const ks = {}
    const kt = {}
    const kept = new Map()

    const ids = new Set([...L.keys(), ...R.keys(), ...Object.keys(lt), ...Object.keys(rt)])
    for (const id of ids) {
      const inL = L.has(id)
      const inR = R.has(id)
      const lStamp = inL ? ls[id] || 0 : -1
      const rStamp = inR ? rs[id] || 0 : -1
      const tomb = Math.max(lt[id] || 0, rt[id] || 0)

      // On a tie the remote copy wins, so both phones settle on the same record.
      let side = null
      if (inL || inR) side = rStamp >= lStamp ? (inR ? 'R' : 'L') : 'L'
      const stamp = side === 'R' ? rStamp : side === 'L' ? lStamp : 0
      const deleted = !side || (tomb && tomb >= stamp)

      if (deleted) {
        if (tomb) kt[id] = tomb
        if (inL) localChanged = true
        if (inR) remoteChanged = true
        if (tomb && (lt[id] || 0) !== tomb) localChanged = true
        if (tomb && (rt[id] || 0) !== tomb) remoteChanged = true
        continue
      }
      const item = side === 'R' ? R.get(id) : L.get(id)
      kept.set(id, item)
      ks[id] = stamp
      if (!inL || (side === 'R' && (lStamp !== rStamp || !same(L.get(id), item)))) localChanged = true
      if (!inR || (side === 'L' && (lStamp !== rStamp || !same(R.get(id), item)))) remoteChanged = true
      if (lt[id]) localChanged = true
      if (rt[id]) remoteChanged = true
    }

    if (key === 'settings') {
      data.settings = Object.fromEntries(kept)
    } else {
      // Keep this phone's order; records new to it are added at the top or the end.
      const localOrder = [...L.keys()].filter((id) => kept.has(id))
      const extra = [...R.keys()].filter((id) => kept.has(id) && !L.has(id))
      const order = NEWEST_FIRST.has(key) ? [...extra, ...localOrder] : [...localOrder, ...extra]
      data[key] = order.map((id) => kept.get(id))
    }
    stamps[key] = ks
    tombs[key] = kt
  }

  // An invoice keeps the business details it was made with. If one phone pruned a saved copy
  // that the other phone's invoice still uses, bring that copy back.
  const have = new Set(data.templateVersions.map((v) => v.vid))
  for (const inv of data.invoices) {
    const vid = inv.templateVersionId
    if (!vid || have.has(vid)) continue
    const v =
      (local.data?.templateVersions || []).find((x) => x.vid === vid) ||
      (remote.data?.templateVersions || []).find((x) => x.vid === vid)
    if (!v) continue
    data.templateVersions.push(v)
    have.add(vid)
    stamps.templateVersions[vid] = Math.max(
      local.stamps?.templateVersions?.[vid] || 0,
      remote.stamps?.templateVersions?.[vid] || 0,
      tombs.templateVersions[vid] || 0,
    )
    delete tombs.templateVersions[vid]
    localChanged = true
    remoteChanged = true
  }

  return { merged: { data, stamps, tombs }, localChanged, remoteChanged }
}

export const LIST_KEYS = LISTS
