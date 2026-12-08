// GST state codes (first two digits of a GSTIN) and place-of-supply rules.

export const STATES = [
  ['01', 'Jammu and Kashmir'],
  ['02', 'Himachal Pradesh'],
  ['03', 'Punjab'],
  ['04', 'Chandigarh'],
  ['05', 'Uttarakhand'],
  ['06', 'Haryana'],
  ['07', 'Delhi'],
  ['08', 'Rajasthan'],
  ['09', 'Uttar Pradesh'],
  ['10', 'Bihar'],
  ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'],
  ['13', 'Nagaland'],
  ['14', 'Manipur'],
  ['15', 'Mizoram'],
  ['16', 'Tripura'],
  ['17', 'Meghalaya'],
  ['18', 'Assam'],
  ['19', 'West Bengal'],
  ['20', 'Jharkhand'],
  ['21', 'Odisha'],
  ['22', 'Chhattisgarh'],
  ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'],
  ['26', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['27', 'Maharashtra'],
  ['29', 'Karnataka'],
  ['30', 'Goa'],
  ['31', 'Lakshadweep'],
  ['32', 'Kerala'],
  ['33', 'Tamil Nadu'],
  ['34', 'Puducherry'],
  ['35', 'Andaman and Nicobar Islands'],
  ['36', 'Telangana'],
  ['37', 'Andhra Pradesh'],
  ['38', 'Ladakh'],
  ['97', 'Other Territory'],
]

const BY_CODE = Object.fromEntries(STATES)

export const stateName = (code) => BY_CODE[code] || ''

/** "33 - Tamil Nadu" */
export const stateLabel = (code) => (BY_CODE[code] ? `${code} - ${BY_CODE[code]}` : '')

/** State code from a GSTIN's first two digits, or '' if they are not a state. */
export const stateFromGstin = (gstin) => {
  const code = (gstin || '').trim().slice(0, 2)
  return BY_CODE[code] ? code : ''
}

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

/** Format check only (15 characters, the usual pattern). */
export const isValidGstin = (gstin) => GSTIN_RE.test((gstin || '').trim().toUpperCase())

/** Business's state: from its GSTIN, else the state picked in the template. */
export const businessState = (template) => stateFromGstin(template?.gstin) || template?.state || ''

/** Customer's state: from their GSTIN, else the state picked on the invoice. */
export const customerState = (customer) => stateFromGstin(customer?.gstin) || customer?.state || ''

/** True when the goods go to a different address than the billing one. */
export const shipsElsewhere = (customer) => customer?.shipSame === false

/** Where the goods go: the ship-to state when shipping elsewhere, else the customer's state. */
export const supplyState = (customer) =>
  (shipsElsewhere(customer) && customer.ship?.state) || customerState(customer)

/**
 * Place of supply and GST type, worked out from the two states.
 * Goods shipped to another address are supplied where they are shipped.
 * A customer with no state is treated as local (same state as the business).
 * type is null when the business state is unknown: the user then picks it.
 */
export function gstPlace(template, customer) {
  const from = businessState(template)
  const to = supplyState(customer) || from
  if (!from) return { place: to, type: null }
  return { place: to, type: to === from ? 'intra' : 'inter' }
}
