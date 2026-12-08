// Small shared helpers: ids, dates, money, words, files.

export const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

export function today() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + days)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export const fmtDate = (iso) =>
  iso
    ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : ''

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const plain = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** ₹1,23,456.00 */
export const money = (n) => inr.format(Number(n) || 0)
/** 1,23,456.00 */
export const num = (n) => plain.format(Number(n) || 0)

export function formatBytes(b) {
  if (!b) return '0 KB'
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), u.length - 1)
  return `${(b / 1024 ** i).toFixed(i < 2 ? 0 : 1)} ${u[i]}`
}

export const sizeOf = (x) => new Blob([JSON.stringify(x ?? null)]).size

// ---------- Amount in words (Indian system: lakh / crore) ----------
const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function words(n) {
  if (n === 0) return ''
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '')
  const join = (big, label, rest) =>
    `${words(big)} ${label}${rest ? ' ' + words(rest) : ''}`
  if (n < 1000) return join(Math.floor(n / 100), 'Hundred', n % 100)
  if (n < 1e5) return join(Math.floor(n / 1000), 'Thousand', n % 1000)
  if (n < 1e7) return join(Math.floor(n / 1e5), 'Lakh', n % 1e5)
  return join(Math.floor(n / 1e7), 'Crore', n % 1e7)
}

export function amountInWords(amount) {
  const total = Math.round((Number(amount) || 0) * 100)
  const rupees = Math.floor(total / 100)
  const paise = total % 100
  if (!rupees && !paise) return 'Rupees Zero Only'
  const parts = []
  if (rupees) parts.push(`Rupees ${words(rupees)}`)
  if (paise) parts.push(`${words(paise)} Paise`)
  return parts.join(' and ') + ' Only'
}

// ---------- Colors ----------
export function hexA(hex, alpha) {
  const h = (hex || '#4f46e5').replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

// ---------- Files ----------
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const safeFileName = (s) =>
  String(s || 'invoice').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(0, 80)

/** Read an image file, shrink it to fit maxSize px, return a data URL. */
export function imageToDataUrl(file, maxSize = 400) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file'))
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * scale))
      c.height = Math.max(1, Math.round(img.height * scale))
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      // WebP keeps transparency and is small; browsers without WebP encoding fall back to PNG.
      resolve(c.toDataURL('image/webp', 0.9))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read this image'))
    }
    img.src = url
  })
}

// ---------- QR images ----------
const trimCache = new Map()

/**
 * Cut the white / transparent border off an image and centre it on a white square,
 * so an uploaded QR fills its box edge to edge. Never crops into the code itself.
 * Returns a PNG data URL (the original if it cannot be read).
 */
export function trimToSquare(src) {
  if (!src) return Promise.resolve(src)
  if (trimCache.has(src)) return trimCache.get(src)
  const job = new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d', { willReadFrequently: true })
      g.drawImage(img, 0, 0)
      const px = g.getImageData(0, 0, w, h).data
      // Border = see-through or near-white (JPEG noise included).
      const ink = (i) => px[i + 3] > 16 && (px[i] < 235 || px[i + 1] < 235 || px[i + 2] < 235)
      let top = h
      let left = w
      let right = -1
      let bottom = -1
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (ink((y * w + x) * 4)) {
            if (y < top) top = y
            if (y > bottom) bottom = y
            if (x < left) left = x
            if (x > right) right = x
          }
      if (right < 0) return resolve(src) // blank image: leave as is
      const cw = right - left + 1
      const ch = bottom - top + 1
      const side = Math.max(cw, ch)
      const out = document.createElement('canvas')
      out.width = side
      out.height = side
      const o = out.getContext('2d')
      o.fillStyle = '#ffffff'
      o.fillRect(0, 0, side, side)
      o.imageSmoothingEnabled = false
      o.drawImage(c, left, top, cw, ch, Math.floor((side - cw) / 2), Math.floor((side - ch) / 2), cw, ch)
      resolve(out.toDataURL('image/png'))
    }
    img.onerror = () => resolve(src)
    img.src = src
  })
  trimCache.set(src, job)
  return job
}
