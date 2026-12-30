/**
 * Préchargé dans les service workers des sessions de sites qui ont des extensions (extensions.js), après celui
 * d'electron-chrome-extensions. Comble deux trous d'Electron, constatés à l'essai (#203) :
 *  · `runtime.onInstalled` n'est jamais émis, or c'est là que Chrome conseille de créer ses entrées de clic droit
 *    et d'écrire ses réglages de départ : émis ici une fois par version (installation, puis mise à jour) ;
 *  · les entrées `contextMenus` ne survivent pas au redémarrage, alors que Chrome les garde : notées dans le
 *    stockage de l'extension et recréées.
 */
const { contextBridge } = require('electron')

function completeExtensionApis() {
  const chrome = globalThis.chrome
  if (!chrome?.runtime?.id || !chrome.storage?.local || !chrome.runtime.onInstalled) return
  const KEY = '__homedash'
  const version = chrome.runtime.getManifest().version
  const listeners = []
  chrome.runtime.onInstalled.addListener = (cb) => listeners.push(cb)

  const menus = new Map()
  let ready = false
  let cleared = false
  let saved = null
  const save = () => ready && chrome.storage.local.set({ [KEY]: { version, menus: [...menus.values()] } })
  const api = chrome.contextMenus
  let create = null
  if (api) {
    create = api.create
    const { remove, removeAll } = api
    api.create = (props, callback) => {
      const id = create(props, callback)
      menus.set(props.id ?? id, { ...props, id: props.id ?? id })
      save()
      return id
    }
    api.remove = (id, ...rest) => {
      menus.delete(id)
      save()
      return remove(id, ...rest)
    }
    api.removeAll = (...args) => {
      cleared = true
      menus.clear()
      save()
      return removeAll(...args)
    }
  }

  // Après le script du worker : ses écouteurs sont posés (le manifeste v3 l'exige au premier niveau).
  setTimeout(async () => {
    saved = (await chrome.storage.local.get(KEY))?.[KEY]
    ready = true
    if (saved?.version === version) {
      if (create && !cleared) for (const props of saved.menus || []) if (!menus.has(props.id)) api.create(props)
    } else {
      const details = saved ? { reason: 'update', previousVersion: saved.version } : { reason: 'install' }
      for (const cb of listeners) {
        try {
          cb(details)
        } catch (e) {
          console.error(e)
        }
      }
    }
    save()
  }, 300)
}

if (process.type === 'service-worker') contextBridge.executeInMainWorld({ func: completeExtensionApis })
