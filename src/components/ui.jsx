import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import Icon from './Icon'
import { imageToDataUrl, trimToSquare } from '../lib/utils'

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export function Card({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function PageTitle({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900 md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** Two-option toggle, e.g. % / ₹ */
export function Segmented({ value, options, onChange }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
            value === v ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ checked, onChange, label, description }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 text-left"
      role="switch"
      aria-checked={checked}
    >
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked ? 'bg-indigo-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </span>
    </button>
  )
}

/** Shows a fixed-width (A4 = 794px) element shrunk to fit its container. */
export function Scaled({ children, width = 794 }) {
  const outer = useRef(null)
  const inner = useRef(null)
  const [box, setBox] = useState({ scale: 1, height: 0 })

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return
      const scale = Math.min(1, outer.current.clientWidth / width)
      setBox({ scale, height: inner.current.offsetHeight * scale })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(outer.current)
    ro.observe(inner.current)
    return () => ro.disconnect()
  }, [width])

  return (
    <div ref={outer} className="w-full overflow-hidden" style={{ height: box.height || undefined }}>
      <div
        ref={inner}
        style={{ width, transform: `scale(${box.scale})`, transformOrigin: 'top left' }}
      >
        {children}
      </div>
    </div>
  )
}

export function QRImage({ text, size = 110 }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let alive = true
    // No margin: the code fills its box (the white page around it is enough to scan).
    QRCode.toDataURL(text, { margin: 0, width: Math.round(size * 3), errorCorrectionLevel: 'M' })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null))
    return () => {
      alive = false
    }
  }, [text, size])
  if (!src) return <div style={{ width: size, height: size }} />
  return <img src={src} alt="QR code" style={{ width: size, height: size }} />
}

/** An uploaded QR with its border trimmed so it fills the box. */
export function TrimmedQR({ src, size }) {
  const [shown, setShown] = useState(src)
  useEffect(() => {
    let alive = true
    setShown(src)
    trimToSquare(src).then((s) => alive && setShown(s))
    return () => {
      alive = false
    }
  }, [src])
  return <img src={shown} alt="QR code" style={{ width: size, height: size, objectFit: 'contain' }} />
}

export function ImageInput({ label, hint, value, onChange, maxSize = 400, onError }) {
  const input = useRef(null)
  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onChange(await imageToDataUrl(file, maxSize))
    } catch (err) {
      onError?.(err.message)
    }
  }
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => input.current.click()}
          className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 hover:border-indigo-400"
        >
          {value ? (
            <img src={value} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="flex flex-col items-center text-xs text-slate-500">
              <Icon name="upload" />
              Upload
            </span>
          )}
        </button>
        <div className="flex flex-col gap-2">
          <button type="button" className="btn-secondary" onClick={() => input.current.click()}>
            {value ? 'Change' : 'Choose image'}
          </button>
          {value && (
            <button type="button" className="text-left text-sm text-rose-600" onClick={() => onChange('')}>
              Remove
            </button>
          )}
        </div>
      </div>
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
    </div>
  )
}

export function Empty({ icon, title, text, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 rounded-full bg-indigo-50 p-3 text-indigo-600">
        <Icon name={icon} className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
