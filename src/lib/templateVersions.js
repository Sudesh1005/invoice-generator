// Invoices keep the business details (logo, address, bank, QR …) they were made with.
// Each invoice points at a saved copy of its template ("version"). Invoices made with the
// same template content share one copy, so images are not stored again for every invoice.
import { uid } from './utils'

const IGNORE = new Set(['vid', 'templateId', 'updatedAt', 'savedAt'])

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .filter((k) => !IGNORE.has(k))
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`
  return JSON.stringify(value ?? null)
}

const sameContent = (a, b) => stable(a) === stable(b)

/** The version for this template's current content: reused if one matches. Returns [vid, versions]. */
export function ensureVersion(versions, template) {
  const found = versions.find((v) => v.templateId === template.id && sameContent(v, template))
  if (found) return [found.vid, versions]
  const vid = uid()
  const { updatedAt, ...rest } = template // eslint-disable-line no-unused-vars
  return [vid, [...versions, { ...rest, vid, templateId: template.id, savedAt: Date.now() }]]
}

/** Drop versions no invoice or quotation uses any more. */
export const pruneVersions = (versions, ...lists) => {
  const used = new Set(lists.flat().map((i) => i.templateVersionId).filter(Boolean))
  return versions.filter((v) => used.has(v.vid))
}

/** The business details an invoice shows: its saved copy, else the live template. */
export const templateFor = (data, invoice) =>
  data.templateVersions.find((v) => v.vid === invoice?.templateVersionId) ||
  data.templates.find((t) => t.id === invoice?.templateId) ||
  null

/** True when the invoice's saved details differ from its template as it is now. */
export function isOutdated(data, invoice) {
  const v = data.templateVersions.find((x) => x.vid === invoice?.templateVersionId)
  const live = data.templates.find((t) => t.id === invoice?.templateId)
  return !!(v && live && !sameContent(v, live))
}

/**
 * Invoices made before versions existed point only at a template.
 * Freeze them to that template as it is today. Returns null when nothing needed changing.
 */
export function migrateInvoices(invoices, templates, versions) {
  let list = versions
  let changed = false
  const next = invoices.map((inv) => {
    if (inv.templateVersionId) return inv
    const t = templates.find((x) => x.id === inv.templateId)
    if (!t) return inv
    const [vid, updated] = ensureVersion(list, t)
    list = updated
    changed = true
    return { ...inv, templateVersionId: vid }
  })
  return changed ? { invoices: next, templateVersions: list } : null
}
