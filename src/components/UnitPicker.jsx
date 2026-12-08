import { useState } from 'react'
import { DEFAULT_UNIT, MAX_UNIT_LENGTH, UNITS } from '../lib/invoice'

/**
 * Unit of a quantity: pick a common one, or choose "Other…" and type any unit.
 * A unit not in the list shows as a text box; clearing it goes back to the list.
 */
export default function UnitPicker({ value, onChange, label, className = 'w-24' }) {
  const [typing, setTyping] = useState(false)
  const custom = typing || !UNITS.includes(value)
  if (custom)
    return (
      <input
        className={`input shrink-0 px-2 ${className}`}
        aria-label={label}
        autoFocus={typing}
        maxLength={MAX_UNIT_LENGTH}
        placeholder="Unit"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => {
          const v = e.target.value.trim()
          setTyping(false)
          onChange(v || DEFAULT_UNIT)
        }}
      />
    )
  return (
    <select
      className={`input shrink-0 px-2 ${className}`}
      aria-label={label}
      value={value}
      onChange={(e) => (e.target.value === '__other' ? (setTyping(true), onChange('')) : onChange(e.target.value))}
    >
      {UNITS.map((u) => (
        <option key={u} value={u}>
          {u}
        </option>
      ))}
      <option value="__other">Other…</option>
    </select>
  )
}
