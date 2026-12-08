// Google sign-in and Google Drive calls, straight from the browser (no server).
//
// Scope drive.file: the app can only see files it created itself, never the rest of the
// user's Drive. Everything lives in one "Invoice Generator" folder in the user's own Drive.

export const CLIENT_ID = '294906549011-tsql6peidnjg968bsijp9h2t95flh6ta.apps.googleusercontent.com'
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
export const FOLDER_NAME = 'Invoice Generator'
const MAIN_NAME = 'invoice-data.json'
export const KEEP_COPIES = 10

/** Google said the sign-in is no longer valid: the user must tap Reconnect. */
export class AuthError extends Error {}
/** No internet. */
export class OfflineError extends Error {}

// ---- Sign-in (Google Identity Services, token model) ----

let gisPromise
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gisPromise = null
      reject(new OfflineError('Could not reach Google. Check your internet.'))
    }
    document.head.appendChild(s)
  })
  return gisPromise
}

/** Starts loading Google's sign-in script early, so the popup opens at once on tap. */
export const preloadGis = () => loadGis().catch(() => {})

/**
 * Opens Google's popup and returns { token, expiresAt }. Must run from a tap.
 * hint: the email to sign in with (no account picker when it is already allowed).
 */
export async function signIn({ hint, chooseAccount } = {}) {
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error_description || r.error))
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE))
          return reject(new Error('Please tick "See, edit, create and delete" for Google Drive and try again.'))
        resolve({
          token: r.access_token,
          expiresAt: Date.now() + (Number(r.expires_in) || 3600) * 1000,
        })
      },
      error_callback: (e) =>
        reject(
          new Error(
            e?.type === 'popup_closed'
              ? 'Google sign-in was closed.'
              : e?.type === 'popup_failed_to_open'
                ? 'The Google popup was blocked. Allow popups for this site and try again.'
                : 'Google sign-in failed.',
          ),
        ),
    })
    client.requestAccessToken({
      prompt: chooseAccount ? 'select_account' : '',
      login_hint: hint || undefined,
    })
  })
}

export function signOut(token) {
  try {
    if (token) window.google?.accounts?.oauth2?.revoke(token, () => {})
  } catch {
    /* already signed out */
  }
}

// ---- Drive REST calls ----

async function call(token, url, opts = {}) {
  let res
  try {
    res = await fetch(url, {
      ...opts,
      headers: { Authorization: `Bearer ${token}`, ...opts.headers },
    })
  } catch {
    throw new OfflineError('No internet')
  }
  if (res.status === 401) throw new AuthError('Google sign-in expired')
  if (res.status === 404) {
    const e = new Error('Not found')
    e.status = 404
    throw e
  }
  if (!res.ok) {
    let msg = `Google Drive error ${res.status}`
    try {
      msg = (await res.json())?.error?.message || msg
    } catch {
      /* not JSON */
    }
    const e = new Error(msg)
    e.status = res.status
    throw e
  }
  return res.status === 204 ? null : res
}
const json = async (p) => (await p)?.json()

export const getAccount = async (token) => {
  const r = await json(call(token, `${API}/about?fields=user(displayName,emailAddress,photoLink)`))
  return { email: r.user?.emailAddress || '', name: r.user?.displayName || '' }
}

const FIELDS = 'id,name,version,modifiedTime,size,trashed,appProperties'
const q = (s) => encodeURIComponent(s)

async function findByKind(token, kind, extra = '') {
  const query = `appProperties has { key='kind' and value='${kind}' } and trashed=false${extra}`
  const r = await json(
    call(
      token,
      `${API}/files?q=${q(query)}&orderBy=modifiedTime desc&pageSize=100&fields=files(${FIELDS})&spaces=drive`,
    ),
  )
  return r.files || []
}

async function createFolder(token) {
  return json(
    call(token, `${API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        appProperties: { kind: 'folder' },
      }),
    }),
  )
}

/** Finds (or makes) the app folder and its data file. Returns { folderId, file|null }. */
export async function locate(token) {
  const folders = await findByKind(token, 'folder')
  const folderId = folders[0]?.id || (await createFolder(token)).id
  const files = await findByKind(token, 'main')
  return { folderId, file: files[0] || null }
}

export const fileInfo = (token, id) => json(call(token, `${API}/files/${id}?fields=${FIELDS}`))

export const download = (token, id) => json(call(token, `${API}/files/${id}?alt=media`))

/** Saves the data file: creates it in the folder if `id` is empty. Returns its info. */
export async function upload(token, { id, folderId, content }) {
  const body = JSON.stringify(content)
  if (id)
    return json(
      call(token, `${UPLOAD}/files/${id}?uploadType=media&fields=${FIELDS}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      }),
    )
  const boundary = 'invoice' + Math.random().toString(36).slice(2)
  const meta = {
    name: MAIN_NAME,
    parents: [folderId],
    mimeType: 'application/json',
    appProperties: { kind: 'main' },
  }
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
  return json(
    call(token, `${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart,
    }),
  )
}

// ---- Daily copies, to go back to an older day ----

export const listCopies = (token) => findByKind(token, 'copy')

/** Copies the data file as "Backup <day>.json" and keeps only the newest KEEP_COPIES. */
export async function saveCopy(token, { id, folderId, day }) {
  // Another phone may have made today's copy already.
  if ((await listCopies(token)).some((c) => c.appProperties?.day === day)) return
  await call(token, `${API}/files/${id}/copy?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `Backup ${day}.json`,
      parents: [folderId],
      appProperties: { kind: 'copy', day },
    }),
  })
  const copies = await listCopies(token)
  for (const old of copies.slice(KEEP_COPIES))
    await call(token, `${API}/files/${old.id}`, { method: 'DELETE' }).catch(() => {})
}
