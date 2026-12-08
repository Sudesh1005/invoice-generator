// Customers: who an invoice is billed to, and where the goods are shipped.

export const emptyShip = () => ({ name: '', address: '', state: '' })

export const emptyCustomer = () => ({
  name: '',
  phone: '',
  address: '',
  gstin: '',
  state: '',
  shipSame: true,
  ship: emptyShip(),
})

/** The customer details an invoice keeps (and a saved customer holds), with defaults filled in. */
export const customerDetails = (c = {}) => ({
  name: c.name || '',
  phone: c.phone || '',
  address: c.address || '',
  gstin: c.gstin || '',
  state: c.state || '',
  shipSame: c.shipSame !== false,
  ship: { ...emptyShip(), ...(c.ship || {}) },
})

/** Most used first, then A–Z. */
export const sortCustomers = (list) =>
  [...list].sort((a, b) => (b.uses || 0) - (a.uses || 0) || a.name.localeCompare(b.name))

const digits = (s) => String(s || '').replace(/\D/g, '')

/** Customers whose name, phone or GSTIN contains the text. */
export function findCustomers(list, text) {
  const q = text.trim().toLowerCase()
  const sorted = sortCustomers(list)
  if (!q) return sorted
  const qd = digits(q)
  return sorted.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.gstin || '').toLowerCase().includes(q) ||
      (qd.length >= 3 && digits(c.phone).includes(qd)),
  )
}

/** One short line under the name: phone, GSTIN or the first line of the address. */
export const customerHint = (c) =>
  [c.phone, c.gstin || (c.address || '').split('\n')[0]].filter((x) => x && x.trim()).join(' · ')

/**
 * Adds the invoice's customer to the saved list, or updates the saved one with the same name
 * (its details become the ones on this invoice) and counts one more use.
 */
export function rememberCustomer(list, customer) {
  const name = customer.name.trim()
  if (!name) return list
  const key = name.toLowerCase()
  const old = list.find((c) => c.name.toLowerCase() === key)
  const saved = { ...old, ...customerDetails(customer), name, uses: (old?.uses || 0) + 1 }
  return [saved, ...list.filter((c) => c.name.toLowerCase() !== key)]
}
