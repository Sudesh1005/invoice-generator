import { useId, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import { customerHint, findCustomers } from '../lib/customers'

/**
 * Customer name box with a dropdown of saved customers (search by name, phone or GSTIN).
 * Pick one to fill their details and delivery address, or just type a new name.
 */
export default function CustomerPicker({ value, customers, onChange, onPick, onManage }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef(null)
  const listId = useId()

  const matches = useMemo(() => {
    // An exact name (just picked) shows the whole list again, so it's easy to switch.
    const exact = customers.some((c) => c.name.toLowerCase() === value.trim().toLowerCase())
    return findCustomers(customers, exact ? '' : value)
  }, [value, customers])

  const pick = (c) => {
    onPick(c)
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
    <div className="relative">
      <div className="relative">
        <input
          ref={input}
          className="input scroll-mt-20 pr-11"
          placeholder={customers.length ? 'Type or pick a customer' : 'Customer name'}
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
          aria-label="Customer name"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
        />
        {customers.length > 0 && (
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={keepFocus}
            onClick={() => {
              input.current.focus()
              setOpen((o) => !o)
            }}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-indigo-600"
            aria-label="Show saved customers"
          >
            <Icon name="chevron" className={`h-5 w-5 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {/* Nothing to pick: stay closed so the boxes below can be tapped. */}
      {open && matches.length > 0 && (
        <div
          className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200"
          onPointerDown={keepFocus}
        >
          <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto py-1">
            {matches.map((c, i) => (
              <li
                key={c.name}
                role="option"
                aria-selected={i === active}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(c)}
                className={`cursor-pointer px-3 py-2.5 ${i === active ? 'bg-indigo-50' : ''}`}
              >
                <span className="block truncate font-medium text-slate-900">{c.name}</span>
                {customerHint(c) && <span className="block truncate text-xs text-slate-500">{customerHint(c)}</span>}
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
            <Icon name="users" className="h-4 w-4" /> Manage customers
          </button>
        </div>
      )}
    </div>
  )
}
