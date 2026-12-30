/**
 * Extensions de navigateur dans les sites (#132, #203). Tout ce qui les concerne
 * est ici ; main.js ne fait qu'appeler ce module.
 *
 * Une seule origine : le Chrome Web Store (`<profil>/Extensions/<id>/<version>_0`).
 * Elles sont chargées dans chaque session de **sites**, jamais dans celle de la
 * page homedash. Rien par défaut, et sans extension rien n'est même chargé des
 * deux bibliothèques (require paresseux). L'ajout d'un dossier non empaqueté
 * (#132) a été retiré (#203) : la clé `extensions` qu'il a laissée dans
 * desktop.json n'est plus lue.
 *
 * Bibliothèques (MIT, samuelmaddock/electron-browser-shell) :
 *  · electron-chrome-extensions : chrome.tabs, action, contextMenus, storage.sync
 *    (replié sur local) dans les pages et service workers des extensions ;
 *  · electron-chrome-web-store : installation et mise à jour. Son préchargement et
 *    ses messages ne sont posés que sur la session de la fenêtre du Store, verrouillée
 *    sur le Store : elle vérifie l'origine par « commence par », un site ordinaire
 *    ne doit donc jamais pouvoir lui parler. Aucune extension ne s'exécute dans cette
 *    session (voir `storeShim`), et « Retirer » y est remplacé par le nôtre.
 *
 * Les règles (identifiants, adresses, appelant réel) sont dans extension-rules.js.
 */
const { app, BrowserWindow, dialog, ipcMain, nativeImage, session, shell, webContents } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const rules = require('./extension-rules')
const { STORE_ORIGIN, isStoreId, storeId } = rules

const EXT_MAX = 20
/** Session de la fenêtre du Store : ni un site, ni la page homedash. */
const STORE_PARTITION = 'persist:homedash-store'
/** Le Store, et l'écran de consentement aux cookies que Google intercale. */
const STORE_HOSTS = new Set(['chromewebstore.google.com', 'consent.google.com'])
const UPDATE_EVERY = 5 * 60 * 60 * 1000
/** Le seul avertissement : la confirmation d'ajout et Réglages affichent ce texte. */
const WARNING =
  "Une extension agit sur tes sites comme toi, tous comptes compris : elle peut lire et modifier ce qu'ils affichent, ce que tu y tapes (mots de passe compris) et leurs connexions (cookies), utiliser ce qu'eux utilisent (presse-papiers, micro, caméra), et envoyer tout cela sur internet. N'ajoute que des extensions que tu connais."

let webStoreLib = null
/** La bibliothèque retient `fetch` à son chargement : on lui en donne un qui ne sort pas de chez Google en https. */
function webStore() {
  if (webStoreLib) return webStoreLib
  const real = globalThis.fetch
  globalThis.fetch = rules.googleOnly(real)
  try {
    webStoreLib = require('electron-chrome-web-store')
  } finally {
    globalThis.fetch = real
  }
  return webStoreLib
}

/**
 * @param {object} host ce que main.js prête : `win()`, `guests`, `sitePartition` (la commune), `setupSite(partition)`,
 *   `sites()` (partitions déjà préparées), `knownSites()`, `fromHome(event)`, `userAgent(ua)`.
 */
module.exports = function createExtensions(host) {
  const isWeb = (url) => /^https?:\/\//i.test(url)
  const storeDir = () => path.join(app.getPath('userData'), 'Extensions')

  /** partition → (identifiant → id de l'extension chargée) */
  const loaded = new Map()
  /** identifiant → { name, version, error, settings?, popup? } du dernier chargement */
  const status = new Map()
  const queues = new Map()
  /** session → instance d'electron-chrome-extensions */
  const apis = new Map()
  /** fenêtres des extensions (popup, réglages) : clé `partition|id` → fenêtre */
  const windows = new Map()
  /** dernier geste vers une extension : sans lui, elle n'ouvre rien dans le navigateur (pages de bienvenue). */
  let gesture = 0
  /** entrées du dernier menu d'extension montré, par clé */
  let menuRefs = new Map()

  // ── ce qui est installé ───────────────────────────────────────────────────
  const readManifest = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))

  /** Les extensions du Store : la plus haute version de chaque dossier d'identifiant. */
  function fromStore() {
    let ids = []
    try {
      ids = fs.readdirSync(storeDir()).filter(isStoreId)
    } catch {
      return []
    }
    const out = []
    for (const id of ids.sort()) {
      let version = ''
      try {
        version = rules.latestVersion(fs.readdirSync(path.join(storeDir(), id)).filter((v) => fs.existsSync(path.join(storeDir(), id, v, 'manifest.json'))))
      } catch {
        /* dossier illisible : ignoré */
      }
      if (version) out.push({ id, dir: path.join(storeDir(), id, version) })
    }
    return out
  }

  const isStored = (id) => fromStore().some((x) => x.id === id)

  /** Nom affichable d'un manifeste pas encore chargé (`__MSG_…__` lu dans `_locales`). */
  function localized(dir, manifest, value) {
    const m = /^__MSG_(.+)__$/.exec(String(value || ''))
    if (!m) return String(value || '')
    for (const lang of ['fr', manifest.default_locale, 'en', 'en_US']) {
      if (!lang) continue
      try {
        const messages = JSON.parse(fs.readFileSync(path.join(dir, '_locales', lang, 'messages.json'), 'utf8'))
        const hit = Object.entries(messages).find(([k]) => k.toLowerCase() === m[1].toLowerCase())
        if (hit?.[1]?.message) return hit[1].message
      } catch {
        /* langue absente : la suivante */
      }
    }
    return m[1]
  }

  /** Ses réglages : la popup de son icône, sinon sa page d'options (chemin dans l'extension). */
  function settingsPage(m) {
    const popup = (m?.action || m?.browser_action || {}).default_popup
    const options = m?.options_page || m?.options_ui?.page
    const page = String(popup || options || '').replace(/^\/+/, '')
    return page && !page.includes('..') ? { settings: page, popup: !!popup } : {}
  }

  // ── chargement dans les sites ─────────────────────────────────────────────
  /** L'instance d'electron-chrome-extensions d'une session de sites, créée à la première extension. */
  function apiFor(s) {
    let api = apis.get(s)
    if (api) return api
    const { ElectronChromeExtensions } = require('electron-chrome-extensions')
    const preload = (id, file) => s.registerPreloadScript({ id, type: 'service-worker', filePath: path.join(__dirname, file) })
    // L'ordre compte : avant celui de la bibliothèque pour les sites, après pour les extensions (voir les fichiers).
    preload('homedash-site-worker', 'extension-site-worker-preload.js')
    api = new ElectronChromeExtensions({
      session: s,
      createTab: async (details) => {
        const w = openFromExtension(s, details.url)
        return [w.webContents, w]
      },
      createWindow: async (details) => openFromExtension(s, Array.isArray(details.url) ? details.url[0] : details.url),
      // Seules les fenêtres d'extension se ferment : jamais celle de homedash, ni un site.
      removeTab: (_tab, w) => isExtensionWindow(w) && !w.isDestroyed() && w.close(),
      removeWindow: (w) => isExtensionWindow(w) && !w.isDestroyed() && w.close(),
    })
    guardCalls(s, api)
    keepWindowsAlive(api)
    apis.set(s, api)
    preload('homedash-extension-worker', 'extension-worker-preload.js')
    // Compteur ou icône changé : la barre du haut de la page se relit.
    const actions = api.api.browserAction
    const update = actions.onUpdate.bind(actions)
    actions.onUpdate = () => {
      update()
      changed()
    }
    for (const id of host.guests) {
      const g = webContents.fromId(id)
      if (g && !g.isDestroyed() && g.session === s) addTab(api, g)
    }
    return api
  }

  /**
   * La bibliothèque croit l'identifiant écrit dans le message : on le compare à l'appelant réel, et on refuse ce
   * qu'elle laisserait passer (cookies sans permission, `file:`). Sans ce point d'accroche, pas d'extension du tout.
   */
  function guardCalls(s, api) {
    const router = api.ctx?.router
    if (typeof router?.onExtensionMessage !== 'function' || typeof router.addListener !== 'function') throw new Error('electron-chrome-extensions a changé')
    const permissions = (id) => s.extensions.getExtension(id)?.manifest?.permissions
    const call = router.onExtensionMessage.bind(router)
    router.onExtensionMessage = async (event, claimed, handler, ...args) => {
      const caller = rules.callerId(event)
      const why = rules.refusedCall({ handler, args, caller, claimed, permissions: permissions(caller) })
      if (why) throw new Error(`${handler} refusé : ${why}`)
      return call(event, claimed, handler, ...args)
    }
    const listen = router.addListener.bind(router)
    router.addListener = (listener, id, name) => {
      // `cookies.onChanged` livre les valeurs : même permission que `chrome.cookies`.
      if (String(name).startsWith('cookies.') && !permissions(id)?.includes('cookies')) return
      return listen(listener, id, name)
    }
  }

  const isExtensionWindow = (w) => !!w && [...windows.values()].includes(w)

  /**
   * Une page ouverte par `tabs.create` devient un « onglet » de la bibliothèque : à la fin du chargement, sa
   * partie `webNavigation` faisait planter le rendu (fenêtre figée, muette ; reproduit avec Ghostery, dont
   * l'accueil revenait alors à chaque démarrage). Cet écouteur-là est retiré pour les fenêtres d'extension.
   */
  function keepWindowsAlive(api) {
    const store = api.ctx?.store
    if (typeof store?.addTab !== 'function') throw new Error('electron-chrome-extensions a changé')
    const add = store.addTab.bind(store)
    const EVENT = 'did-frame-finish-load'
    store.addTab = (tab, w) => {
      if (!isExtensionWindow(w)) return add(tab, w)
      const before = new Set(tab.listeners(EVENT))
      add(tab, w)
      for (const listener of tab.listeners(EVENT)) if (!before.has(listener)) tab.removeListener(EVENT, listener)
    }
  }

  let changeTimer = null
  function changed() {
    if (changeTimer) return
    changeTimer = setTimeout(() => {
      changeTimer = null
      host.win()?.webContents.send('homedash:ext-changed')
    }, 250)
  }

  function addTab(api, guest) {
    const win = host.win()
    if (win && !win.isDestroyed()) api.addTab(guest, win)
  }

  /** Une webview de site vient d'être attachée. */
  function addGuest(guest) {
    const api = apis.get(guest.session)
    if (api) addTab(api, guest)
    guest.on('focus', () => apis.get(guest.session)?.selectTab(guest))
    guest.once('destroyed', changed)
  }

  /** Charge dans cette session ce qui ne l'est pas encore ; une file par session. */
  function prepare(partition) {
    const run = async () => {
      const list = fromStore()
      if (!list.length) return
      const s = session.fromPartition(partition)
      if (!s.extensions) return
      const mine = loaded.get(partition) ?? new Map()
      loaded.set(partition, mine)
      // Avant de charger : la bibliothèque lit les icônes et pose son préchargement au chargement.
      try {
        apiFor(s)
      } catch (err) {
        console.error('extensions : API Chrome indisponibles, aucune extension chargée', err)
        return
      }
      for (const { id: key, dir } of list) {
        if (mine.has(key)) continue
        try {
          const ext = await s.extensions.loadExtension(dir)
          mine.set(key, ext.id)
          status.set(key, { name: ext.name, version: ext.version, error: '', ...settingsPage(ext.manifest) })
          // Manifeste v3 : Electron ne démarre pas toujours le service worker tout seul.
          if (ext.manifest.background?.service_worker)
            await s.serviceWorkers.startWorkerForScope(`chrome-extension://${ext.id}/`).catch(() => undefined)
        } catch (err) {
          status.set(key, { name: path.basename(dir), version: '', error: String(err?.message || err) })
        }
      }
      changed()
    }
    const next = (queues.get(partition) ?? Promise.resolve()).then(run, run)
    queues.set(partition, next)
    return next
  }

  const prepareAll = () => Promise.all([...host.sites()].map(prepare))

  /**
   * Au démarrage, avant la page : les sites montés tout de suite (non-lus) ont déjà leurs extensions.
   * Rien à faire sans extension ; jamais plus de 3 s d'attente.
   */
  function ready() {
    scheduleUpdates()
    if (!fromStore().length) return Promise.resolve()
    const all = host.knownSites().map((p) => {
      host.setupSite(p)
      return queues.get(p) ?? prepare(p)
    })
    return Promise.race([Promise.all(all), new Promise((ok) => setTimeout(ok, 3000))])
  }

  /** Retire une extension de toutes les sessions où elle est. */
  function unload(key) {
    for (const [partition, mine] of loaded) {
      const id = mine.get(key)
      if (!id) continue
      windows.get(`${partition}|${id}`)?.close()
      try {
        session.fromPartition(partition).extensions.removeExtension(id)
      } catch {
        /* déjà partie */
      }
      mine.delete(key)
    }
    status.delete(key)
    changed()
  }

  // ── mises à jour (Store) ──────────────────────────────────────────────────
  let updating = null
  /** Rien n'est demandé à Google sans extension du Store. Résout le nombre de mises à jour. */
  function update() {
    if (updating) return updating
    updating = (async () => {
      const before = fromStore()
      if (!before.length) return 0
      host.setupSite(host.sitePartition)
      await prepare(host.sitePartition)
      const { updateExtensions } = webStore()
      await updateExtensions(session.fromPartition(host.sitePartition))
      // La bibliothèque a rechargé la session commune et effacé l'ancien dossier : les autres suivent.
      const moved = fromStore().filter((x) => before.some((b) => b.id === x.id && b.dir !== x.dir))
      for (const x of moved) unload(x.id)
      if (moved.length) await prepareAll()
      return moved.length
    })().finally(() => (updating = null))
    return updating
  }

  let scheduled = false
  function scheduleUpdates() {
    if (scheduled) return
    scheduled = true
    const check = () => void update().catch((e) => console.error('extensions : mise à jour impossible', e))
    setTimeout(check, 60 * 1000)
    setInterval(check, UPDATE_EVERY)
  }

  // ── installation (Store) ──────────────────────────────────────────────────
  async function confirm(parent, name) {
    const r = await dialog.showMessageBox(parent, {
      type: 'warning',
      message: `Ajouter « ${name} » à tes sites ?`,
      detail: WARNING,
      buttons: ['Annuler', 'Ajouter'],
      defaultId: 0,
      cancelId: 0,
    })
    return r.response === 1
  }

  const full = () => fromStore().length >= EXT_MAX

  /** Lien collé : téléchargée à part, confirmée, puis seulement rangée et chargée. Renvoie une erreur lisible ou ''. */
  async function installFromLink(link) {
    const id = storeId(link)
    if (!id) return "Ce n'est pas l'adresse d'une extension : copie celle de sa page sur le Chrome Web Store."
    if (isStored(id)) return 'Cette extension est déjà ajoutée.'
    if (full()) return `${EXT_MAX} extensions au plus.`
    const staging = path.join(app.getPath('userData'), 'Extensions.staging')
    try {
      const { downloadExtension } = webStore()
      fs.rmSync(path.join(staging, id), { recursive: true, force: true })
      const dir = await downloadExtension(id, staging)
      const manifest = readManifest(dir)
      if (manifest.theme) return 'Les thèmes ne sont pas pris en charge.'
      if (!(await confirm(host.win(), localized(dir, manifest, manifest.name)))) return ''
      fs.mkdirSync(storeDir(), { recursive: true })
      fs.rmSync(path.join(storeDir(), id), { recursive: true, force: true })
      fs.renameSync(path.join(staging, id), path.join(storeDir(), id))
    } catch (e) {
      console.error('extensions : installation', e)
      return "Le téléchargement depuis le Chrome Web Store n'a pas abouti : vérifie le lien et ta connexion."
    } finally {
      fs.rmSync(staging, { recursive: true, force: true })
    }
    host.setupSite(host.sitePartition)
    await prepareAll()
    return ''
  }

  let storeWindow = null
  let storeReady = null
  const storeParent = () => (storeWindow && !storeWindow.isDestroyed() ? storeWindow : host.win())

  /**
   * Ce que la bibliothèque voit comme « extensions de la session du Store » : la liste du disque. Rien n'y est
   * jamais chargé ni exécuté (une extension y aurait les messages du Store, donc la main sur le disque) ; après
   * un téléchargement, `loadExtension` ne fait que charger dans les sites.
   */
  function storeShim() {
    const fake = ({ id, dir }) => {
      const manifest = readManifest(dir)
      return { id, path: dir, url: `chrome-extension://${id}/`, manifest, name: localized(dir, manifest, manifest.name), version: manifest.version }
    }
    const find = (id) => fromStore().find((x) => x.id === id)
    return {
      getExtension: (id) => (find(id) ? fake(find(id)) : null),
      getAllExtensions: () => fromStore().map(fake),
      loadExtension: async (dir) => {
        const hit = fromStore().find((x) => x.dir === path.resolve(dir))
        if (!hit) throw new Error('extension non reconnue')
        host.setupSite(host.sitePartition)
        void prepareAll()
        return fake(hit)
      },
      removeExtension: () => undefined,
    }
  }

  /** « Retirer » depuis le Store : identifiant vérifié, extension installée, confirmation. */
  async function uninstallFromStore(event, id) {
    if (event.sender.session !== session.fromPartition(STORE_PARTITION) || event.senderFrame?.origin !== STORE_ORIGIN) return 'unknown_error'
    if (!isStoreId(id) || !isStored(id)) return 'invalid_id'
    const r = await dialog.showMessageBox(storeParent(), {
      type: 'question',
      message: `Retirer « ${list().find((x) => x.id === id)?.name || id} » ?`,
      buttons: ['Annuler', 'Retirer'],
      defaultId: 0,
      cancelId: 0,
    })
    if (r.response !== 1) return 'user_cancelled'
    remove(id)
    if (!event.sender.isDestroyed()) event.sender.send('chrome.management.onUninstalled', id)
    return 'success'
  }

  function remove(id) {
    if (!isStoreId(id) || !isStored(id)) return
    unload(id)
    fs.rmSync(path.join(storeDir(), id), { recursive: true, force: true })
  }

  function setupStore() {
    if (storeReady) return storeReady
    const s = session.fromPartition(STORE_PARTITION)
    const ua = host.userAgent(s.getUserAgent())
    s.setUserAgent(ua)
    s.setPermissionRequestHandler((_wc, _p, done) => done(false))
    s.setPermissionCheckHandler(() => false)
    Object.defineProperty(s, 'extensions', { value: storeShim(), configurable: false })
    storeReady = webStore()
      .installChromeWebStore({
        session: s,
        extensionsPath: storeDir(),
        loadExtensions: false,
        autoUpdate: false,
        beforeInstall: async (details) => {
          if (!isStoreId(details.id) || details.frame?.origin !== STORE_ORIGIN) return { action: 'deny' }
          if (isStored(details.id) || full()) {
            await dialog.showMessageBox(storeParent(), {
              type: 'info',
              message: isStored(details.id) ? 'Cette extension est déjà ajoutée.' : `${EXT_MAX} extensions au plus.`,
              detail: 'Elles se gèrent dans Réglages → Mes sites → Extensions.',
            })
            return { action: 'deny' }
          }
          return { action: (await confirm(storeParent(), details.localizedName || details.manifest.name)) ? 'allow' : 'deny' }
        },
      })
      .then(() => {
        // La bibliothèque efface `Extensions/<id>` sans vérifier `id` ni demander : remplacé.
        ipcMain.removeHandler('chrome.management.uninstall')
        ipcMain.handle('chrome.management.uninstall', uninstallFromStore)
      })
    return storeReady
  }

  /** La fenêtre du Chrome Web Store : on n'y va nulle part ailleurs. */
  async function openStore() {
    if (storeWindow && !storeWindow.isDestroyed()) {
      storeWindow.show()
      storeWindow.focus()
      return
    }
    await setupStore()
    const w = new BrowserWindow({
      width: 1100,
      height: 800,
      parent: host.win() ?? undefined,
      title: 'Chrome Web Store',
      autoHideMenuBar: true,
      webPreferences: { session: session.fromPartition(STORE_PARTITION), sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    storeWindow = w
    const allowed = (url) => {
      try {
        const u = new URL(url)
        return u.protocol === 'https:' && STORE_HOSTS.has(u.hostname)
      } catch {
        return false
      }
    }
    const guard = (e, url) => {
      if (allowed(url)) return
      e.preventDefault()
      if (isWeb(url)) void shell.openExternal(url)
    }
    w.webContents.on('will-navigate', guard)
    w.webContents.on('will-redirect', (e, url, _inPlace, isMainFrame) => isMainFrame && guard(e, url))
    w.webContents.setWindowOpenHandler(({ url }) => {
      if (isWeb(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
    w.on('closed', () => {
      storeWindow = null
      changed()
    })
    void w.loadURL(`${STORE_ORIGIN}/category/extensions`).catch(() => undefined)
  }

  // ── fenêtres des extensions ───────────────────────────────────────────────
  /**
   * Popup ou page d'options, sur la session d'un site (là où l'extension lit son stockage). Sans Node ;
   * navigation limitée à l'extension, un lien web part dans le navigateur.
   * `popup` : à la taille de son contenu. `transient` (icône) : se ferme quand on clique ailleurs.
   */
  function openWindow(partition, id, url, name, popup, transient = false) {
    const key = `${partition}|${id}`
    const open = windows.get(key)
    if (open && !open.isDestroyed()) {
      open.show()
      open.focus()
      return open
    }
    const base = `chrome-extension://${id}/`
    const w = new BrowserWindow({
      // Une popup prend sa taille une fois chargée (plus bas) ; une page d'options, celle d'un onglet.
      width: popup ? 800 : 900,
      height: popup ? 600 : 720,
      minWidth: 240,
      minHeight: 200,
      show: false,
      title: name,
      // Seule la popup de l'icône reste au-dessus de homedash ; une page (options, accueil) est une fenêtre à part.
      parent: (transient && host.win()) || undefined,
      autoHideMenuBar: true,
      webPreferences: { session: session.fromPartition(partition), sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    w.webContents.setWindowOpenHandler(({ url: to }) => {
      if (isWeb(to)) void shell.openExternal(to)
      return { action: 'deny' }
    })
    w.webContents.on('will-navigate', (e, to) => {
      if (to.startsWith(base)) return
      e.preventDefault()
      if (isWeb(to)) void shell.openExternal(to)
    })
    // Le titre reste le nom de l'extension (sa page peut n'en avoir aucun).
    w.on('page-title-updated', (e) => e.preventDefault())
    w.on('closed', () => windows.get(key) === w && windows.delete(key))
    w.on('focus', () => (gesture = Date.now()))
    if (transient) w.on('blur', () => !w.webContents.isDevToolsOpened() && w.close())
    windows.set(key, w)
    w.once('ready-to-show', () => w.show())
    if (popup)
      // Comme Chrome : la popup à la largeur de son contenu (souvent fixée en CSS), 600 de haut, 800 × 600 au plus ;
      // au-delà, elle défile. (La taille « préférée » de Chromium figeait la fenêtre sous Electron 44 : la popup de
      // la bibliothèque, qui s'en sert, n'est pas utilisée.)
      w.webContents.once('did-finish-load', () => {
        w.webContents
          .executeJavaScript(
            // bord droit du contenu + sa marge + la barre de défilement verticale : sans elles, une barre horizontale
            '(() => { const b = document.body, r = b.getBoundingClientRect(); return r.width < innerWidth - 20 ? r.right + parseFloat(getComputedStyle(b).marginRight || 0) + innerWidth - document.documentElement.clientWidth : 0 })()',
          )
          .then((cw) => {
            if (w.isDestroyed()) return
            const width = Math.max(240, cw > 0 && cw <= 800 ? Math.ceil(cw) : 420)
            w.setContentSize(width, 600)
            w.center()
            // Ce qui dépasse encore (la barre verticale prend sa place au contenu) : élargie d'autant, une fois.
            return new Promise((ok) => setTimeout(ok, 250))
              .then(() => (w.isDestroyed() ? 0 : w.webContents.executeJavaScript('document.documentElement.scrollWidth - document.documentElement.clientWidth')))
              .then((over) => {
                if (!w.isDestroyed() && over > 0 && over < 80) w.setContentSize(Math.min(800, width + over), 600)
              })
          })
          .catch(() => undefined)
      })
    void w.loadURL(url).catch(() => undefined)
    return w
  }

  /**
   * `chrome.tabs.create` / `windows.create` : sa propre page dans une fenêtre ; le web seulement après un geste. Sans
   * geste, ses pages ne s'ouvrent que depuis la session commune : sinon chaque compte ouvrirait son propre accueil.
   */
  function openFromExtension(s, url) {
    const own = /^chrome-extension:\/\/([a-p]{32})\//.exec(String(url || ''))
    const partition = [...loaded.keys()].find((p) => session.fromPartition(p) === s)
    const asked = Date.now() - gesture < 8000
    if (own && partition && (asked || partition === host.sitePartition)) return openWindow(partition, own[1], url, s.extensions.getExtension(own[1])?.name || 'Extension', false)
    if (isWeb(String(url || '')) && asked) void shell.openExternal(url)
    // La bibliothèque attend un onglet : homedash n'en crée pas pour une extension.
    throw new Error("homedash n'ouvre pas d'onglet pour une extension")
  }

  // ── icônes et menus, dessinés par la page ─────────────────────────────────
  const guestOf = (id) => {
    if (!host.guests.has(id)) return null
    const g = webContents.fromId(id)
    return g && !g.isDestroyed() ? g : null
  }

  /** Les icônes d'extension du site affiché : nom, image, compteur. */
  async function toolbar(guestId) {
    const g = guestOf(guestId)
    const api = g && apis.get(g.session)
    if (!api) return []
    api.selectTab(g)
    const out = []
    const actions = api.api.browserAction
    for (const a of actions.getState().actions) {
      const ext = g.session.extensions.getExtension(a.id)
      if (!ext) continue
      const view = { ...a, ...(a.tabs?.[guestId] || {}) }
      let icon = ''
      try {
        const res = actions.handleCRXRequest({ url: `crx://extension-icon/${a.id}/32/1?tabId=${guestId}` })
        if (res.ok) icon = `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
      } catch {
        /* sans image : la première lettre */
      }
      const c = view.color
      out.push({
        id: a.id,
        name: ext.name,
        title: String(view.title || ext.name).slice(0, 200),
        icon,
        badge: String(view.text || '').slice(0, 4),
        color: Array.isArray(c) ? `rgb(${c.slice(0, 3).map(Number).join(',')})` : /^#[0-9a-f]{3,8}$/i.test(c) ? c : '',
      })
    }
    return out
  }

  /** Clic sur l'icône : sa popup, sinon `action.onClicked`. */
  function activate(guestId, id) {
    const g = guestOf(guestId)
    const api = g && apis.get(g.session)
    const ext = api && g.session.extensions.getExtension(id)
    if (!ext) return
    gesture = Date.now()
    api.selectTab(g)
    const actions = api.api.browserAction
    const url = actions.getPopupUrl(id, guestId)
    const partition = [...loaded.keys()].find((p) => session.fromPartition(p) === g.session)
    if (url && url.startsWith(`chrome-extension://${id}/`) && partition) openWindow(partition, id, url, ext.name, true, true)
    else actions.activateClick({ eventType: 'click', extensionId: id, tabId: guestId, anchorRect: { x: 0, y: 0, width: 1, height: 1 } })
  }

  /** Les entrées `contextMenus` d'un clic droit dans un site, à plat : { key, label, depth, enabled }. */
  function menuItems(guest, params) {
    menuRefs = new Map()
    const api = apis.get(guest.session)
    if (!api) return []
    const out = []
    const walk = (items, depth) => {
      for (const item of items) {
        if (item.type === 'separator' || !item.visible || out.length >= 40) continue
        const key = `m${out.length}`
        menuRefs.set(key, { item, guest })
        out.push({ key, label: String(item.label).slice(0, 80), depth, enabled: item.enabled && !item.submenu })
        if (item.submenu) walk(item.submenu.items, depth + 1)
      }
    }
    try {
      walk(api.getContextMenuItems(guest, params), 0)
    } catch (err) {
      console.error('extensions : menu', err)
    }
    return out
  }

  function clickMenu(key) {
    const ref = menuRefs.get(key)
    if (!ref || ref.guest.isDestroyed()) return
    gesture = Date.now()
    ref.item.click({}, host.win() ?? undefined, ref.guest)
  }

  // ── Réglages → Mes sites → Extensions ─────────────────────────────────────
  function smallIcon(dir) {
    try {
      const icons = readManifest(dir).icons || {}
      const best = Object.keys(icons).sort((a, b) => Number(b) - Number(a))[0]
      if (!best) return ''
      const file = path.join(dir, path.normalize(`/${icons[best]}`))
      const img = nativeImage.createFromPath(file)
      return img.isEmpty() ? '' : img.resize({ width: 32, height: 32 }).toDataURL()
    } catch {
      return ''
    }
  }

  function list() {
    return fromStore().map(({ id, dir }) => {
      let st = status.get(id)
      if (!st) {
        try {
          const m = readManifest(dir)
          st = { name: localized(dir, m, m.name), version: m.version, error: '', ...settingsPage(m) }
        } catch {
          st = { name: id, version: '', error: '' }
        }
      }
      return {
        id,
        name: st.name,
        version: st.version,
        error: st.error,
        settings: !!st.settings,
        loaded: [...loaded.values()].some((m) => m.has(id)),
        icon: smallIcon(dir),
      }
    })
  }

  async function handle(req) {
    const action = String(req?.action || 'list')
    let error = ''
    if (action === 'install') {
      error = await installFromLink(req?.link)
    } else if (action === 'store') {
      await openStore()
    } else if (action === 'update') {
      try {
        const n = await update()
        return { list: list(), warning: WARNING, note: n ? `${n} extension${n > 1 ? 's' : ''} mise${n > 1 ? 's' : ''} à jour.` : 'Tout est à jour.' }
      } catch (e) {
        console.error('extensions : mise à jour', e)
        error = "La recherche de mises à jour n'a pas abouti : réessaie plus tard."
      }
    } else if (action === 'remove') {
      remove(String(req?.id || ''))
    } else if (action === 'settings') {
      const key = String(req?.id || '')
      if (!isStored(key)) return { list: list(), warning: WARNING }
      host.setupSite(host.sitePartition)
      await prepare(host.sitePartition)
      const id = loaded.get(host.sitePartition)?.get(key)
      const st = status.get(key)
      if (!id || !st?.settings) error = "Cette extension n'a pas de réglages à ouvrir."
      else openWindow(host.sitePartition, id, `chrome-extension://${id}/${st.settings}`, st.name, st.popup)
    } else if (action === 'reload') {
      // Un content script ne s'applique qu'au prochain chargement de la page.
      for (const id of host.guests) webContents.fromId(id)?.reload()
    } else if (action === 'toolbar') {
      return { list: [], actions: await toolbar(Number(req?.guest)) }
    } else if (action === 'activate') {
      activate(Number(req?.guest), String(req?.id || ''))
      return { list: [] }
    } else if (action === 'menu') {
      clickMenu(String(req?.key || ''))
      return { list: [] }
    }
    return { list: list(), error, warning: WARNING }
  }

  ipcMain.handle('homedash:extensions', (e, req) => (host.fromHome(e) ? handle(req) : null))

  return { prepare, ready, addGuest, menuItems }
}
