/**
 * Connexions des sites d'une ouverture à l'autre (#201), sans rien d'Electron : testé avec de fausses sessions.
 *
 * Un cookie « de session » (sans date) ne vit qu'en mémoire : quitter ou mettre l'appli à jour le perdait, donc la
 * connexion du site avec. Avant de quitter, il reçoit une date : il est alors écrit avec les autres, dans le même
 * stockage. Le stockage des sites (localStorage) et les cookies sont écrits sur disque.
 *
 * Pas seulement en quittant : un plantage ou une extinction de Windows ne préviennent pas. Le même passage a lieu
 * toutes les 5 minutes et quand la fenêtre se cache (`keeper`).
 */

/** Durée donnée à un cookie de session : le site garde le dernier mot (il peut expirer ou retirer la connexion). */
const KEEP_DAYS = 90

/** Un cookie lu (`session.cookies.get`) → ce qu'attend `session.cookies.set`. */
function cookieDetails(c) {
  const host = String(c.domain || '').replace(/^\./, '')
  return {
    url: `${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`,
    name: c.name,
    value: c.value,
    // Cookie d'hôte : pas de domaine, sinon il deviendrait valable pour les sous-domaines.
    ...(c.hostOnly ? {} : { domain: c.domain }),
    path: c.path,
    secure: !!c.secure,
    httpOnly: !!c.httpOnly,
    ...(c.expirationDate ? { expirationDate: c.expirationDate } : {}),
    // Toujours dit, `unspecified` compris : omis, Electron en choisirait un autre.
    sameSite: c.sameSite || 'unspecified',
  }
}

/** Une session : cookies de session datés, puis tout écrit sur disque. Un cookie refusé n'arrête pas les autres. */
async function keepSession(s, now = Date.now()) {
  // En premier : synchrone, il passe même si la suite n'a pas le temps.
  s.flushStorageData()
  const expirationDate = Math.floor(now / 1000) + KEEP_DAYS * 86400
  for (const c of await s.cookies.get({})) {
    if (!c.session) continue
    try {
      await s.cookies.set({ ...cookieDetails(c), expirationDate })
    } catch {
      /* cookie que Chromium refuse de reposer : il reste tel quel */
    }
  }
  await s.cookies.flushStore()
}

/** Toutes les sessions de sites ; jamais plus de `ms` : quitter ne doit pas rester bloqué. */
async function keepSessions(sessions, ms = 3000) {
  let timer
  await Promise.race([
    Promise.all(sessions.map((s) => keepSession(s).catch(() => undefined))),
    new Promise((done) => (timer = setTimeout(done, ms))),
  ])
  clearTimeout(timer)
}

/**
 * Le passage à faire à la demande (minuterie, fenêtre cachée, fermeture) : jamais deux à la fois. Demandé pendant
 * qu'un autre tourne, un seul de plus suit, partagé par tous ceux qui attendent.
 */
function keeper(sessions, ms) {
  let current = null
  let next = null
  const run = () => {
    if (!current) return (current = keepSessions(sessions(), ms).finally(() => (current = null)))
    return (next ||= current.then(() => {
      next = null
      return run()
    }))
  }
  return run
}

module.exports = { KEEP_DAYS, cookieDetails, keepSession, keepSessions, keeper }
