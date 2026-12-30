/**
 * Pont entre la page homedash et l'appli. Exposé seulement à la page homedash
 * (main.js retire tout preload des webviews) : de quoi savoir qu'on tourne dans
 * l'appli, poser le badge du Dock et ouvrir un lien dans le navigateur par
 * défaut. Rien d'autre : pas de Node, pas de fichier, pas de commande.
 */
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('homedashDesktop', {
  version: process.versions.electron,
  /** Version de l'appli elle-même (desktop/package.json), ≥ 1.4.0. */
  appVersion: ipcRenderer.sendSync('homedash:app-version'),
  platform: process.platform,
  /** Ce que cette version de l'appli sait faire (absent = appli 1.0.0). */
  features: [
    'sessions',
    'reload-tab',
    'links',
    'audio',
    'update',
    'menu',
    'notif-settings',
    'clear-data',
    'link-flip',
    // 2.0 : serveur intégré, mise à jour par les Releases, ⌘R = l'onglet ouvert (#63),
    // connexion Basecamp en un clic, export complet avec les connexions des sites (#61).
    'app-server',
    'release-update',
    'reload-swap',
    'basecamp-connect',
    'full-export',
    // Mémoire de chaque site (Réglages → Mes sites).
    'tab-memory',
    // Ctrl+Tab : changer de site (#102).
    'site-switch',
    // ⌘⇧F dans un site : mode focus (#144).
    'focus-key',
    // Extensions de navigateur dans les sites, depuis le Chrome Web Store (#132, #203). Les mots `extensions` et
    // `extension-settings` des applis d'avant (dossiers non empaquetés) ne sont plus annoncés.
    'extension-store',
    // Vue scindée : plusieurs sites côte à côte (#160).
    'split-view',
    // Notifications des sites dans la cloche (#204).
    'site-notifications',
  ],
  /** Nombre affiché sur l'icône du Dock (0 = rien). */
  setBadge: (n) => ipcRenderer.send('homedash:badge', n),
  /**
   * Met homedash à jour depuis la dernière Release GitHub (téléchargée, vérifiée,
   * données sauvegardées, puis l'appli se remplace et se relance), après
   * confirmation dans une fenêtre du système. Résout { ok, reason?, relaunch? }.
   */
  update: () => ipcRenderer.invoke('homedash:update'),
  /** Connexion à Basecamp dans une fenêtre de l'appli, retour intercepté. Résout { ok, reason? }. */
  basecampConnect: () => ipcRenderer.invoke('homedash:basecamp-connect'),
  /**
   * Cookies des sessions d'onglets, pour l'export complet ({ partition: cookies[] }),
   * et leur réimport. Seulement les sessions des onglets, jamais celle de homedash.
   */
  exportCookies: (partitions) => ipcRenderer.invoke('homedash:cookies-export', partitions),
  importCookies: (data) => ipcRenderer.invoke('homedash:cookies-import', data),
  /** Avancement de la mise à jour ({ line, kind }). Renvoie de quoi se désabonner. */
  onUpdateLog: (cb) => {
    const handler = (_e, msg) => cb(msg)
    ipcRenderer.on('homedash:update-log', handler)
    return () => ipcRenderer.removeListener('homedash:update-log', handler)
  },
  /** Menu de l'appli → une page de homedash (`settings`, `help-news`, `help-guide`). */
  onMenu: (cb) => {
    const handler = (_e, target) => cb(target)
    ipcRenderer.on('homedash:menu', handler)
    return () => ipcRenderer.removeListener('homedash:menu', handler)
  },
  /**
   * Effacer cookies, stockage et cache d'une session d'onglets : d'un site
   * (`host`) ou de tout le compte (sans `host`). Résout true si c'est fait.
   */
  clearData: (partition, host) => ipcRenderer.invoke('homedash:clear-data', { partition, host }),
  /** Mémoire de l'appli et de chaque site chargé : { total_mb, tabs: { id de webview: { mb, pid } } }. */
  tabMemory: () => ipcRenderer.invoke('homedash:tab-memory'),
  /** Réglages de notifications du système, sur la page de homedash (pastille de l'icône). */
  openNotificationSettings: () => ipcRenderer.send('homedash:notif-settings'),
  /** Ouvre une adresse http(s) dans le navigateur par défaut. */
  openExternal: (url) => ipcRenderer.send('homedash:open', url),
  /**
   * Action du menu de clic droit d'un site (copier, coller, précédent…) sur sa
   * webview `id`, ou `copyText` pour mettre un texte (un lien) au presse-papiers.
   */
  guestAction: (id, action, extra) => ipcRenderer.send('homedash:guest', { id, action, ...(extra || {}) }),
  /** Un site émet du son ou s'arrête ({ id, audible }). Renvoie de quoi se désabonner. */
  onAudio: (cb) => {
    const handler = (_e, state) => cb(state)
    ipcRenderer.on('homedash:audio', handler)
    return () => ipcRenderer.removeListener('homedash:audio', handler)
  },
  /** Clic (`click`) ou Échap (`escape`) dans un site. Renvoie de quoi se désabonner. */
  onGuestDown: (cb) => {
    const handler = (_e, kind) => cb(kind)
    ipcRenderer.on('homedash:guest-down', handler)
    return () => ipcRenderer.removeListener('homedash:guest-down', handler)
  },
  /** Ctrl+Tab : `next`, `prev`, puis `open` (Ctrl relâché), un rang (chiffre) ou `cancel`. Renvoie de quoi se désabonner. */
  /** Extensions des sites (#203) : { action, link?, guest?, id?, key? } → { list, error?, note?, actions? }. */
  extensions: (req) => ipcRenderer.invoke('homedash:extensions', req),
  /** Une icône d'extension, son compteur ou la liste a changé. Renvoie de quoi se désabonner. */
  onExtensionsChange: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('homedash:ext-changed', handler)
    return () => ipcRenderer.removeListener('homedash:ext-changed', handler)
  },
  /** ⌘⇧F tapé dans un site : basculer le mode focus (#144). Renvoie de quoi se désabonner. */
  onFocusToggle: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('homedash:focus', handler)
    return () => ipcRenderer.removeListener('homedash:focus', handler)
  },
  /**
   * Vue scindée (#160) : la page dit si elle est ouverte et quelles touches les sites retiennent
   * ({ open, table, field, sync, ids }) ; { open: false } la ferme.
   */
  splitConfig: (cfg) => ipcRenderer.send('homedash:split-config', cfg),
  /** Une action sur un panneau (id de sa webview) : scroll, touche ou clic du site. Résout true si faite. */
  splitDo: (id, op) => ipcRenderer.invoke('homedash:split-do', { id, op }),
  /** Touche retenue dans un site de la vue scindée ({ id, key, code, shift, alt }). Renvoie de quoi se désabonner. */
  onSplitKey: (cb) => {
    const handler = (_e, k) => cb(k)
    ipcRenderer.on('homedash:split-key', handler)
    return () => ipcRenderer.removeListener('homedash:split-key', handler)
  },
  /** La souris entre (`hover`), clique (`pick`) ou sort (`leave`) d'un site de la vue scindée (id de sa webview). Renvoie de quoi se désabonner. */
  onSplitHover: (cb) => {
    const handler = (_e, id, kind) => cb(id, kind)
    ipcRenderer.on('homedash:split-hover', handler)
    return () => ipcRenderer.removeListener('homedash:split-hover', handler)
  },
  /** Notification d'un site ({ id?, partition?, origin?, title, body, tag }), en mémoire seulement. Renvoie de quoi se désabonner. */
  onSiteNotification: (cb) => {
    const handler = (_e, msg) => cb(msg)
    ipcRenderer.on('homedash:site-notification', handler)
    return () => ipcRenderer.removeListener('homedash:site-notification', handler)
  },
  onSiteSwitch: (cb) => {
    const handler = (_e, step) => cb(step)
    ipcRenderer.on('homedash:site-switch', handler)
    return () => ipcRenderer.removeListener('homedash:site-switch', handler)
  },
  /** ⌘R (menu de l'appli ; ⇧⌘R avant la 2.0) : recharger l'onglet ouvert. Renvoie de quoi se désabonner. */
  onReloadTab: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('homedash:reload-tab', handler)
    return () => ipcRenderer.removeListener('homedash:reload-tab', handler)
  },
})

// Ctrl+Tab change de site (main.js) : Tab ne doit pas aussi déplacer le focus ici.
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Tab' || !e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    e.stopImmediatePropagation()
  },
  true,
)
