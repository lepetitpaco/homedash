/**
 * Dans chaque site, et dans son service worker (#204) : quand le site affiche une notification, en donner
 * une copie à homedash. L'objet d'origine est appelé tel quel : la notification du système ne change pas,
 * et rien n'est offert au site (le pont reste dans la fonction enveloppante).
 */
const { contextBridge, ipcRenderer } = require('electron')

// <tap> : exécuté dans le monde de la page ; autonome, testé (tests-ts/sitenotif.test.ts).
function tap(report) {
  const tell = (title, options) => {
    try {
      report({ title: String(title), body: String(options?.body ?? ''), tag: String(options?.tag ?? '') })
    } catch {
      /* jamais aux dépens du site */
    }
  }
  const Native = self.Notification
  if (typeof Native === 'function') {
    self.Notification = new Proxy(Native, {
      construct(target, args, newTarget) {
        const n = Reflect.construct(target, args, newTarget)
        if (target.permission === 'granted') tell(args[0], args[1])
        return n
      },
    })
  }
  const Registration = self.ServiceWorkerRegistration
  if (Registration?.prototype?.showNotification) {
    Registration.prototype.showNotification = new Proxy(Registration.prototype.showNotification, {
      apply(target, registration, args) {
        const done = Reflect.apply(target, registration, args)
        done.then(
          () => tell(args[0], args[1]),
          () => {},
        )
        return done
      },
    })
  }
}
// </tap>

try {
  contextBridge.executeInMainWorld({ func: tap, args: [(m) => ipcRenderer.send('homedash:site-notif', m)] })
} catch {
  /* Electron sans ce pont : pas de copie, les notifications du site marchent comme avant */
}
