/**
 * Préchargé **avant** celui d'electron-chrome-extensions, dans les service workers des sessions qui ont des
 * extensions. Celui de la bibliothèque s'exécute aussi dans le service worker d'un site et y laisse un objet
 * `electron`, ineffaçable après coup (constaté à l'essai, #203) : un site pourrait se croire dans une autre appli.
 * La place est prise ici, vide : la bibliothèque n'y arrive plus (elle note alors « Unable to load preload script » au
 * journal de l'appli, sans effet sur le site). Les workers d'extension ne sont pas touchés.
 */
const { contextBridge } = require('electron')

if (process.type === 'service-worker')
  contextBridge.executeInMainWorld({
    func: () => {
      if (!globalThis.chrome?.runtime?.id) Object.defineProperty(globalThis, 'electron', { value: undefined, configurable: false })
    },
  })
