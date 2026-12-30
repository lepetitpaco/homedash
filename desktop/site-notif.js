/**
 * Notifications des sites dans la cloche (#204), côté processus principal : brancher les sessions des
 * sites et relayer à la page homedash. La notification du système n'est pas touchée. Le texte ne fait
 * que passer : homedash ne l'écrit nulle part (ni disque, ni journal, ni console).
 * Chromium, lui, garde dans le profil du site les notifications d'un service worker, avec ou sans homedash.
 */
const { ipcMain } = require('electron')
const path = require('node:path')

const PRELOAD = path.join(__dirname, 'site-notif-preload.js')
const CHANNEL = 'homedash:site-notif'
/** Au plus tant de messages par fenêtre de 10 s et par source : un site ne doit pas noyer la page. */
const BURST = 20

const counts = new Map()

/** Le message borné, ou null (mal formé, ou rafale). */
function clean(source, m, now = Date.now()) {
  if (!m || typeof m !== 'object' || typeof m.title !== 'string') return null
  let c = counts.get(source)
  if (!c || now - c.since > 10_000) counts.set(source, (c = { since: now, n: 0 }))
  if (++c.n > BURST) return null
  const cut = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
  return { title: cut(m.title, 200), body: cut(m.body, 500), tag: cut(m.tag, 200) }
}

let hooked = false

/** `guests` : ids des webviews de sites ; `send(msg)` : vers la page homedash. */
function attach(s, partition, { guests, send }) {
  if (typeof s.registerPreloadScript !== 'function') return
  s.registerPreloadScript({ type: 'frame', filePath: PRELOAD })
  s.registerPreloadScript({ type: 'service-worker', filePath: PRELOAD })
  if (!hooked) {
    hooked = true
    ipcMain.on(CHANNEL, (e, m) => {
      // seulement un site de Mes sites : ni popup de connexion, ni page d'extension
      if (!guests.has(e.sender.id)) return
      const msg = clean(e.sender.id, m)
      if (msg) send({ id: e.sender.id, ...msg })
    })
  }
  // Un service worker n'a pas de webview : on l'écoute à son démarrage, le site se déduit de son adresse.
  const seen = new WeakSet()
  s.serviceWorkers.on('running-status-changed', ({ versionId, runningStatus }) => {
    if (runningStatus !== 'starting' && runningStatus !== 'running') return
    const worker = s.serviceWorkers.getWorkerFromVersionID(versionId)
    if (!worker || seen.has(worker)) return
    seen.add(worker)
    worker.ipc.on(CHANNEL, (_e, m) => {
      if (!/^https?:/.test(worker.scope)) return
      const msg = clean(worker.scope, m)
      if (msg) send({ partition, origin: new URL(worker.scope).origin, ...msg })
    })
  })
}

module.exports = { attach, clean }
