import { useId, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import { money } from '../lib/utils'
import { unitOf } from '../lib/invoice'

/** Most used first, then A–Z. */
export const sortProducts = (list) =>
  [...list].sort((a, b) => (b.uses || 0) - (a.uses || 0) || a.name.localeCompare(b.name))

/**
 * Product name box with a dropdown of saved products.
 * Pick one to fill name, price, GST and HSN, or just type any name.
 */
export default function ProductPicker({ value, products, onChange, onPick, onManage, label }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef(null)
  const listId = useId()

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase()
    const sorted = sortProducts(products)
    if (!q) return sorted
    // An exact name (just picked) shows the whole list again, so it's easy to switch.
    if (sorted.some((p) => p.name.toLowerCase() === q)) return sorted
    return sorted.filter((p) => p.name.toLowerCase().includes(q) || (p.hsn || '').includes(q))
  }, [value, products])

  const pick = (p) => {
    onPick(p)
    setOpen(false)
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) setOpen(true)
      setActive((i) => Math.min(i + 1, matches.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault()
      pick(matches[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  // On phones, move the box near the top so the list (and the keyboard) have room below it.
  const makeRoom = () => {
    if (window.innerWidth >= 768) return
    setTimeout(() => input.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250)
  }

  // Keep focus in the box when tapping inside the dropdown.
  const keepFocus = (e) => e.preventDefault()

  return (
    <div className="relative min-w-0 flex-1">
      <div className="relative">
        <input
          ref={input}
          className="input scroll-mt-20 pr-11"
          placeholder={products.length ? 'Type or pick a product' : 'Product / service name'}
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => {
            setOpen(true)
            makeRoom()
          }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          aria-label={label}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
        />
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={keepFocus}
          onClick={() => {
            input.current.focus()
            setOpen((o) => !o)
          }}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-indigo-600"
          aria-label="Show saved products"
        >
          <Icon name="chevron" className={`h-5 w-5 transition ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Nothing to pick: stay closed so the price box below can be tapped. */}
      {open && matches.length > 0 && (
        <div
          className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200"
          onPointerDown={keepFocus}
        >
          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto py-1">
            {matches.map((p, i) => (
              <li
                key={p.name}
                role="option"
                aria-selected={i === active}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(p)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 ${
                  i === active ? 'bg-indigo-50' : ''
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900">{p.name}</span>
                  {(p.hsn || p.gstRate) && (
                    <span className="block text-xs text-slate-500">
                      {[p.hsn && `HSN ${p.hsn}`, p.gstRate != null && `GST ${p.gstRate}%`].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-sm font-semibold text-slate-700">
                  {money(p.price)}
                  <span className="text-xs font-normal text-slate-500"> / {unitOf(p)}</span>
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onManage()
            }}
            className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2.5 text-sm font-medium text-indigo-600 hover:bg-slate-50"
          >
            <Icon name="box" className="h-4 w-4" /> Manage products
          </button>
        </div>
      )}
    </div>
  )
}
