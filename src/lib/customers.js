// Customers: who an invoice is for (name, phone, email, GST details) and where it is delivered.

export const emptyCustomer = () => ({
  name: '',
  phone: '',
  email: '',
  gstin: '',
  state: '',
  address: '',
})

/**
 * The customer details an invoice keeps (and a saved customer holds), with defaults filled in.
 * `address` is the delivery address. Data saved with the earlier "ship to a different address"
 * option uses that shipping address.
 */
export function customerDetails(c = {}) {
  const shipped = c.shipSame === false && c.ship?.address?.trim()
  return {
    name: c.name || '',
    phone: c.phone || '',
    email: c.email || '',
    gstin: c.gstin || '',
    state: c.state || '',
    address: (shipped ? c.ship.address : c.address) || '',
  }
}

/** Most used first, then A–Z. */
export const sortCustomers = (list) =>
  [...list].sort((a, b) => (b.uses || 0) - (a.uses || 0) || a.name.localeCompare(b.name))

const digits = (s) => String(s || '').replace(/\D/g, '')

/** Customers whose name, phone, email or GSTIN contains the text. */
export function findCustomers(list, text) {
  const q = text.trim().toLowerCase()
  const sorted = sortCustomers(list)
  if (!q) return sorted
  const qd = digits(q)
  return sorted.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.gstin || '').toLowerCase().includes(q) ||
      (qd.length >= 3 && digits(c.phone).includes(qd)),
  )
}

/** One short line under the name: phone, then GSTIN, email or the first line of the address. */
export function customerHint(c) {
  const d = customerDetails(c)
  return [d.phone, d.gstin || d.email || d.address.split('\n')[0]].filter((x) => x && x.trim()).join(' · ')
}

/**
 * Adds the invoice's customer to the saved list, or updates the saved one with the same name
 * (its details become the ones on this invoice) and counts one more use.
 */
export function rememberCustomer(list, customer) {
  const name = customer.name.trim()
  if (!name) return list
  const key = name.toLowerCase()
  const old = list.find((c) => c.name.toLowerCase() === key)
  const saved = { ...customerDetails(customer), name, uses: (old?.uses || 0) + 1 }
  return [saved, ...list.filter((c) => c.name.toLowerCase() !== key)]
}
