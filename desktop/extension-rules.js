/**
 * Les règles de sécurité des extensions (#203), sans Electron : des fonctions pures, testées
 * (`tests-ts/extensionrules.test.ts`). extensions.js et main.js les appliquent.
 */

/** Identifiant d'extension : 32 lettres de a à p. Tout le reste (dont `../…`) est refusé. */
const isStoreId = (id) => typeof id === 'string' && /^[a-p]{32}$/.test(id)

const STORE_ORIGIN = 'https://chromewebstore.google.com'

/** Lien du Store, ou identifiant seul → identifiant ('' si ce n'en est pas un). */
function storeId(text) {
  const t = String(text || '').trim()
  if (isStoreId(t)) return t
  try {
    const u = new URL(t)
    if (u.protocol !== 'https:' || (u.hostname !== 'chromewebstore.google.com' && u.hostname !== 'chrome.google.com')) return ''
    return u.pathname.split('/').find(isStoreId) || ''
  } catch {
    return ''
  }
}

/** La plus haute version parmi des noms de dossiers `<version>_0` ; tout autre nom est ignoré. */
const latestVersion = (names) =>
  names
    .filter((n) => /^\d+(\.\d+){0,3}_0$/.test(n))
    .sort((a, b) => a.slice(0, -2).localeCompare(b.slice(0, -2), 'en', { numeric: true }))
    .pop() || ''

/** Téléchargements et mises à jour : https, chez Google seulement. */
const GOOGLE = ['google.com', 'googleapis.com', 'googleusercontent.com', 'gstatic.com']
function isGoogleHttps(url) {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.username && !u.password && GOOGLE.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`))
  } catch {
    return false
  }
}

/** `fetch` des bibliothèques : chaque adresse, redirections comprises, doit passer `isGoogleHttps`. */
function googleOnly(fetchImpl) {
  return async (input, init = {}) => {
    let url = String(input?.url ?? input)
    let opts = { ...init, redirect: 'manual' }
    for (let hop = 0; hop < 6; hop++) {
      if (!isGoogleHttps(url)) throw new Error(`adresse refusée : ${url}`)
      const res = await fetchImpl(url, opts)
      const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
      if (!to) return res
      url = new URL(to, url).href
      if (res.status !== 307 && res.status !== 308) opts = { redirect: 'manual' }
    }
    throw new Error('trop de redirections')
  }
}

/** L'extension qui appelle, lue chez Chromium (portée du worker, origine du cadre), jamais dans le message. */
function callerId(event) {
  const origin = event?.type === 'service-worker' ? event.serviceWorker?.scope : event?.senderFrame?.origin
  const m = /^chrome-extension:\/\/([a-p]{32})(\/|$)/.exec(String(origin || ''))
  return m ? m[1] : ''
}

/** Adresse qu'une extension peut faire ouvrir : le web, ou ses propres pages. */
function allowedExtensionUrl(url, id) {
  try {
    const u = new URL(url, `chrome-extension://${id}/`)
    if (u.protocol === 'http:' || u.protocol === 'https:' || u.href === 'about:blank') return true
    return u.protocol === 'chrome-extension:' && u.host === id
  } catch {
    return false
  }
}

const OPENS_URL = new Set(['tabs.create', 'tabs.update', 'windows.create'])

/**
 * Un appel `chrome.*` passé par electron-chrome-extensions : raison du refus, ou ''.
 * `caller` vient de `callerId`, `claimed` est l'identifiant que le message annonce.
 */
function refusedCall({ handler, args, caller, claimed, permissions }) {
  if (!caller || caller !== claimed) return "l'appelant n'est pas l'extension annoncée"
  // La bibliothèque ne vérifie pas cette permission : sans elle, pas de cookies.
  if (String(handler).startsWith('cookies.') && !permissions?.includes('cookies')) return 'permission « cookies » absente'
  if (OPENS_URL.has(handler))
    for (const a of args) {
      if (!a || typeof a !== 'object' || a.url === undefined) continue
      for (const url of [a.url].flat()) if (!allowedExtensionUrl(url, caller)) return 'adresse refusée'
    }
  return ''
}

/** Un fichier de Mes sites : `GET /api/file` de la page homedash (`home` = son origine). */
function isFileUrl(url, home) {
  try {
    const u = new URL(url)
    return u.origin === new URL(home).origin && u.pathname === '/api/file'
  } catch {
    return false
  }
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal', '0.0.0.0']

/** Une adresse sous laquelle le serveur de homedash répondrait sur le réseau : interdite aux sessions de sites. */
function isHomedashServer(url, ports, extraHosts = '') {
  try {
    const u = new URL(url)
    const port = u.port || (u.protocol === 'https:' || u.protocol === 'wss:' ? '443' : '80')
    if (!ports.map(String).includes(port)) return false
    const host = u.hostname.toLowerCase().replace(/\.$/, '')
    const extra = String(extraHosts).split(',').map((h) => h.trim().toLowerCase())
    return LOCAL_HOSTS.includes(host) || extra.includes(host)
  } catch {
    return false
  }
}

module.exports = { STORE_ORIGIN, allowedExtensionUrl, callerId, googleOnly, isFileUrl, isGoogleHttps, isHomedashServer, isStoreId, latestVersion, refusedCall, storeId }
