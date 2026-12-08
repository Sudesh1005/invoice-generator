// Google sign-in and Google Drive calls, straight from the browser (no server).
//
// Scope drive.file: the app can only see files it created itself, never the rest of the
// user's Drive. Everything lives in one "Invoice Generator" folder in the user's own Drive.

export const CLIENT_ID = '294906549011-tsql6peidnjg968bsijp9h2t95flh6ta.apps.googleusercontent.com'
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
export const FOLDER_NAME = 'Invoice Generator'
export const KEEP_COPIES = 10
const FORMAT = '2'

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

async function findByKind(token, kind, { order = 'modifiedTime desc' } = {}) {
  const query = `appProperties has { key='kind' and value='${kind}' } and trashed=false`
  const files = []
  let page = ''
  do {
    const r = await json(
      call(
        token,
        `${API}/files?q=${q(query)}&orderBy=${q(order)}&pageSize=1000&spaces=drive` +
          `&fields=nextPageToken,files(${FIELDS})${page ? '&pageToken=' + q(page) : ''}`,
      ),
    )
    files.push(...(r.files || []))
    page = r.nextPageToken
  } while (page)
  return files
}

async function createFolder(token, { name, kind, parent }) {
  return json(
    call(token, `${API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parent ? { parents: [parent] } : {}),
        appProperties: { kind },
      }),
    }),
  )
}

/** Finds (or makes) the app folder and its data file. Returns { folderId, file|null }. */
export async function locate(token) {
  const folders = await findByKind(token, 'folder')
  const folderId = folders[0]?.id || (await createFolder(token, { name: FOLDER_NAME, kind: 'folder' })).id
  const files = await findByKind(token, 'main')
  return { folderId, file: files[0] || null }
}

/** Finds (or makes) the "changes" folder inside the app folder. */
export async function changesFolder(token, folderId) {
  const found = await findByKind(token, 'changes-folder')
  return found[0]?.id || (await createFolder(token, { name: 'changes', kind: 'changes-folder', parent: folderId })).id
}

export const fileInfo = (token, id) => json(call(token, `${API}/files/${id}?fields=${FIELDS}`))

// ---- Reading and writing data files ----
// Files are saved gzip-compressed (about 6 times smaller). Files saved earlier as plain JSON
// are still read.

const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'
const through = (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream))

async function pack(content) {
  const text = JSON.stringify(content)
  if (!canZip) return { body: text, type: 'application/json', ext: '.json' }
  return { body: await through(text, new CompressionStream('gzip')).blob(), type: 'application/gzip', ext: '.json.gz' }
}

/** Reads a data file, a change file or a daily copy, compressed or not. */
export async function download(token, id) {
  const res = await call(token, `${API}/files/${id}?alt=media`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  const zipped = bytes[0] === 0x1f && bytes[1] === 0x8b
  const text = zipped ? await through(bytes, new DecompressionStream('gzip')).text() : new TextDecoder().decode(bytes)
  return JSON.parse(text)
}

/**
 * Uploads a file. With `id` it replaces that file's content (and name); without, it creates
 * one in `parent`. `name` has no extension: .json.gz is added. Returns the file's info.
 */
export async function putFile(token, { id, parent, name, props, content }) {
  const file = await pack(content)
  const meta = { name: name + file.ext, mimeType: file.type, ...(props ? { appProperties: props } : {}) }
  if (!id) meta.parents = [parent]
  const boundary = 'invoice' + Math.random().toString(36).slice(2)
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
    `--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`,
    file.body,
    `\r\n--${boundary}--`,
  ])
  return json(
    call(token, `${UPLOAD}/files${id ? '/' + id : ''}?uploadType=multipart&fields=${FIELDS}`, {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }),
  )
}

/** Saves the whole data as the main file. */
export const putMain = (token, { id, folderId, content }) =>
  putFile(token, { id, parent: folderId, name: 'invoice-data', props: { kind: 'main', format: FORMAT }, content })

/** Main files saved before change files existed must be rewritten once in the new format. */
export const isOldFormat = (info) => info?.appProperties?.format !== FORMAT

// ---- Change files: small files holding only what changed ----

/** Change files, oldest first. */
export const listChanges = (token) => findByKind(token, 'change', { order: 'createdTime' })

export function putChange(token, { parent, device, content }) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return putFile(token, { parent, name: `${stamp} ${device}`, props: { kind: 'change', device }, content })
}

export async function deleteFiles(token, ids) {
  for (let i = 0; i < ids.length; i += 5)
    await Promise.all(
      ids.slice(i, i + 5).map((id) =>
        call(token, `${API}/files/${id}`, { method: 'DELETE' }).catch((e) => {
          if (e.status !== 404) throw e
        }),
      ),
    )
}

// ---- Daily copies, to go back to an older day ----

export const listCopies = (token) => findByKind(token, 'copy')

/** Copies the main file as "Backup <day>.json(.gz)" and keeps only the newest KEEP_COPIES. */
export async function saveCopy(token, { id, name = '', folderId, day }) {
  // Another phone may have made today's copy already.
  if ((await listCopies(token)).some((c) => c.appProperties?.day === day)) return
  await call(token, `${API}/files/${id}/copy?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: `Backup ${day}.json${name.endsWith('.gz') ? '.gz' : ''}`,
      parents: [folderId],
      appProperties: { kind: 'copy', day },
    }),
  })
  const copies = await listCopies(token)
  await deleteFiles(
    token,
    copies.slice(KEEP_COPIES).map((c) => c.id),
  ).catch(() => {})
}
