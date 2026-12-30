/**
 * Export complet (#61) : tout homedash dans un fichier `.homedash` chiffré, pour
 * passer d'une machine à l'autre (Mac ↔ PC). Contrairement à l'export simple
 * (backup.ts), il emporte les jetons (GitHub, Basecamp, Trello) et les connexions des
 * sites (cookies des onglets, fournis par l'appli) : il n'existe donc que
 * chiffré, avec un mot de passe choisi à l'export.
 *
 * Chiffrement : clé tirée du mot de passe par scrypt, puis AES-256-GCM (un
 * octet modifié et le fichier est refusé). Rien n'est écrit à l'import sans
 * accord : l'aperçu ne fait que lire, l'import prend un instantané avant et
 * garde une copie des jetons qu'il remplace.
 */

import crypto from 'node:crypto'
import fs from 'node:fs'

import * as backup from './backup.ts'
import * as store from './store.ts'

export const MIN_PASSWORD = 8
const N = 2 ** 15
const R = 8
const P = 1

type Obj = Record<string, any>

export type Payload = {
  homedash_full: 1
  created: number
  version: string
  files: { config: unknown; notes: unknown; usage: unknown }
  secrets: Obj
  /** {partition: cookies[]} tels que les donne Electron (`session.cookies.get`). */
  cookies: Record<string, Obj[]>
}

function key(password: string, salt: Buffer, n = N, r = R, p = P): Buffer {
  return crypto.scryptSync(password.normalize('NFC'), salt, 32, { N: n, r, p, maxmem: 128 * n * r * 2 })
}

function readJson<T>(name: string, fallback: T): T {
  try {
    return store.read<T>(name, fallback)
  } catch {
    return fallback
  }
}

/** Le contenu de l'export, en clair : ne quitte ce module que chiffré. */
export function collect(cookies: unknown, version: string): Payload {
  const jar: Record<string, Obj[]> = {}
  if (cookies && typeof cookies === 'object' && !Array.isArray(cookies)) {
    for (const [partition, list] of Object.entries(cookies as Obj)) {
      if (/^persist:homedash-tabs(-[a-z0-9-]{1,40})?$/.test(partition) && Array.isArray(list)) jar[partition] = list.filter((c) => c && typeof c === 'object')
    }
  }
  return {
    homedash_full: 1,
    created: Date.now() / 1000,
    version,
    files: backup.bundle('export-complet').files as Payload['files'],
    secrets: readJson<Obj>(store.SECRETS, {}),
    cookies: jar,
  }
}

/** Contenu → fichier `.homedash` (JSON, données chiffrées). */
export function seal(payload: Payload, password: string): string {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new RangeError(`mot de passe de ${MIN_PASSWORD} caractères au moins`)
  const salt = crypto.randomBytes(16)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(password, salt), iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf-8'), cipher.final()])
  return JSON.stringify({
    homedash_full: 1,
    created: payload.created,
    kdf: { name: 'scrypt', N, r: R, p: P, salt: salt.toString('base64') },
    cipher: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  })
}

/** Fichier `.homedash` → contenu ; lève une erreur lisible si ce n'en est pas un ou si le mot de passe est faux. */
export function open(file: unknown, password: unknown): Payload {
  let f: Obj
  try {
    f = typeof file === 'string' ? JSON.parse(file) : (file as Obj)
  } catch {
    throw new RangeError("ce fichier n'est pas un export complet homedash")
  }
  if (!f || f.homedash_full !== 1 || f.cipher !== 'aes-256-gcm' || f.kdf?.name !== 'scrypt') throw new RangeError("ce fichier n'est pas un export complet homedash")
  const n = Number(f.kdf.N)
  const r = Number(f.kdf.r)
  const p = Number(f.kdf.p)
  // Paramètres bornés : un fichier fabriqué ne doit pas faire travailler la machine des minutes.
  if (!(n >= 2 ** 14 && n <= 2 ** 17 && r >= 1 && r <= 16 && p >= 1 && p <= 4)) throw new RangeError('fichier invalide')
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(String(password ?? ''), Buffer.from(f.kdf.salt, 'base64'), n, r, p), Buffer.from(f.iv, 'base64'))
    decipher.setAuthTag(Buffer.from(f.tag, 'base64'))
    const clear = Buffer.concat([decipher.update(Buffer.from(f.data, 'base64')), decipher.final()])
    const payload = JSON.parse(clear.toString('utf-8'))
    if (payload?.homedash_full !== 1) throw new Error('contenu')
    return payload
  } catch {
    throw new RangeError('mot de passe incorrect, ou fichier abîmé')
  }
}

/** Sites qui gardent leur connexion hors des cookies (stockage du navigateur) : l'export ne l'emporte pas. */
const STORAGE_LOGIN = ['discord.com', 'web.whatsapp.com', 'web.telegram.org']

/** `host` est-il `domain` ou un de ses sous-domaines ? */
const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`)

/** La session d'un onglet (même règle que `partitionOf`, src/lib/desktop.ts, que le serveur n'importe pas). */
function partitionOf(session: unknown): string {
  const slug = String(session ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return slug ? `persist:homedash-tabs-${slug}` : 'persist:homedash-tabs'
}

/** Un cookie de `domain` est-il envoyé au site `host`, ou posé par un de ses sous-domaines ? */
function sameSite(domain: string, host: string): boolean {
  const d = domain.replace(/^\./, '').toLowerCase()
  return !!d && (d === host || host.endsWith(`.${d}`) || d.endsWith(`.${host}`))
}

/** Sites de la barre : ceux dont le fichier emporte des cookies, et les autres (à reconnecter, peut-être). */
function siteConnections(cfg: Obj, cookies: Payload['cookies']): { connected: string[]; without: string[] } {
  const connected: string[] = []
  const without: string[] = []
  const sessions = new Set((Array.isArray(cfg.tabSessions) ? cfg.tabSessions : []).map((s: Obj) => s?.id))
  for (const tab of Array.isArray(cfg.tabs) ? cfg.tabs : []) {
    let host = ''
    try {
      const u = new URL(String(tab.url))
      if (u.protocol === 'http:' || u.protocol === 'https:') host = u.hostname.toLowerCase()
    } catch {
      /* adresse relative (fichier du disque) : rien à connecter */
    }
    if (!host || host === '127.0.0.1' || under(host, 'localhost')) continue
    const jar = cookies[partitionOf(sessions.has(tab.session) ? tab.session : '')] || []
    const has = !STORAGE_LOGIN.some((s) => under(host, s)) && jar.some((c) => sameSite(String(c.domain || ''), host))
    ;(has ? connected : without).push(String(tab.label || host))
  }
  return { connected, without }
}

/**
 * Comptes GitHub qui ont un jeton. L'ancien jeton unique (`github_token`) compte : il rejoint le premier compte
 * (même règle que `accounts.migrateSecrets`).
 */
function tokenIds(secrets: Obj | undefined, cfg: Obj): string[] {
  const saved = secrets?.github_tokens
  const ids = saved && typeof saved === 'object' ? Object.keys(saved).filter((id) => saved[id]) : []
  const first = String(cfg.github_accounts?.[0]?.id || 'main')
  return secrets?.github_token && !ids.includes(first) ? [...ids, first] : ids
}

/** Ce qu'on voit d'un jeu de données (fichier ou machine actuelle), sans aucun secret. */
function counts(files: Partial<Payload['files']> | undefined, secrets: Obj | undefined): Obj {
  const cfg = (files?.config || {}) as Obj
  return {
    links: (cfg.groups || []).reduce((n: number, g: Obj) => n + (g.links || []).length, 0),
    tabs: (cfg.tabs || []).length,
    notes: Array.isArray(files?.notes) ? (files.notes as unknown[]).length : 0,
    github_tokens: tokenIds(secrets, cfg).length,
    basecamp: !!secrets?.basecamp?.access_token,
    trello: !!(secrets?.trello?.api_key && secrets.trello.token),
  }
}

/** Comptes GitHub utilisés par la config (GitHub actif) qui n'auront pas de jeton (nom affiché). */
function missingTokens(cfg: Obj, secrets: Obj | undefined): string[] {
  if (!store.featureOn(cfg, 'github')) return []
  const tokens = tokenIds(secrets, cfg)
  // Le compte vide posé par défaut n'est pas « à reconnecter » : il faut un utilisateur ou un dépôt suivi.
  const used = (a: Obj) => !!a?.me || [a?.repos, a?.users, a?.branch_repos].some((l) => Array.isArray(l) && l.length > 0)
  return (Array.isArray(cfg.github_accounts) ? cfg.github_accounts : [])
    .filter((a: Obj) => used(a) && !tokens.includes(a.id))
    .map((a: Obj) => String(a.label || a.id))
}

/** Comptes connectés ici dont le fichier n'a pas le jeton : l'import les déconnecte. */
function lostTokens(payload: Payload): string[] {
  const here = (backup.bundle().files.config || {}) as Obj
  const kept = tokenIds(payload.secrets, (payload.files?.config || {}) as Obj)
  const accounts: Obj[] = Array.isArray(here.github_accounts) ? here.github_accounts : []
  return tokenIds(readJson<Obj>(store.SECRETS, {}), here)
    .filter((id) => !kept.includes(id))
    .map((id) => String(accounts.find((a) => a?.id === id)?.label || id))
}

/** L'état de cette machine : ce qu'un import va remplacer. */
function current(): Obj {
  return counts(backup.bundle().files as Payload['files'], readJson<Obj>(store.SECRETS, {}))
}

/** Ce que contient l'export, sans aucun secret : pour l'aperçu avant import. */
export function summary(p: Payload): Obj {
  const cfg = (p.files?.config || {}) as Obj
  const sites = siteConnections(cfg, p.cookies || {})
  const lost = lostTokens(p)
  return {
    kind: 'full',
    created: p.created,
    version: p.version,
    title: cfg.title || 'homedash',
    ...counts(p.files, p.secrets),
    github_accounts: (cfg.github_accounts || []).length,
    github_missing: missingTokens(cfg, p.secrets).filter((name) => !lost.includes(name)),
    github_lost: lost,
    cookies: Object.values(p.cookies || {}).reduce((n, list) => n + list.length, 0),
    cookie_sites: sites.connected.length,
    sites_without: sites.without,
    sessions: Object.keys(p.cookies || {}).length,
    current: current(),
  }
}

/**
 * La même chose pour une sauvegarde simple (`.json`) : réglages, notes et compteurs seulement, les jetons et les
 * connexions de cette machine restent. Lève une erreur lisible si le fichier n'est pas restaurable.
 */
export function summaryOfBackup(data: unknown): Obj {
  const problem = backup.check(data)
  if (problem) throw new RangeError(problem)
  const bundle = data as backup.Bundle
  const cfg = bundle.files.config as Obj
  const secrets = readJson<Obj>(store.SECRETS, {})
  return {
    kind: 'simple',
    created: Number(bundle.created) || 0,
    title: cfg.title || 'homedash',
    ...counts(bundle.files as Payload['files'], secrets),
    github_accounts: (cfg.github_accounts || []).length,
    github_missing: missingTokens(cfg, secrets),
    current: current(),
  }
}

/** Le contenu d'un fichier importé est-il une sauvegarde simple ? Rend ses données, ou null. */
export function asBackup(file: unknown): unknown {
  try {
    const data = typeof file === 'string' ? JSON.parse(file) : file
    return (data as Obj | null)?.homedash_backup === 1 ? data : null
  } catch {
    return null
  }
}

/**
 * Applique un export : réglages, notes et compteurs (validés), jetons. Un
 * instantané est pris avant, et les jetons remplacés sont gardés à côté
 * (`secrets.avant-import-….json`, en 600). Rend les cookies, que l'appli remet
 * dans ses sessions.
 */
export function apply(p: Payload, include: { settings?: boolean; secrets?: boolean; cookies?: boolean }): { before: string; cookies: Record<string, Obj[]> } {
  const files = p.files || ({} as Payload['files'])
  if (include.settings) {
    const problem = backup.check({ homedash_backup: 1, files })
    if (problem) throw new RangeError(problem)
  }
  const before = backup.snapshot('avant-import')
  if (include.settings) backup.restoreFiles(files)
  if (include.secrets && p.secrets && typeof p.secrets === 'object') {
    const current = fs.existsSync(store.pathOf(store.SECRETS)) ? readJson<Obj>(store.SECRETS, {}) : null
    if (current && Object.keys(current).length) store.write(`secrets.avant-import-${store.stamp()}.json`, current, 0o600)
    store.write(store.SECRETS, p.secrets, 0o600)
  }
  return { before, cookies: include.cookies ? p.cookies || {} : {} }
}
