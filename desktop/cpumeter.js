/**
 * CPU des processus de l'appli pour le journal de performance (main.js). Sans
 * Electron : testé à part (tests-ts/cpumeter.test.ts).
 *
 * `percentCPUUsage` d'Electron couvre le temps « depuis le dernier appel à
 * app.getAppMetrics() », quel qu'en soit l'auteur : le relevé des 5 min ne
 * mesurait que les dernières secondes depuis le guetteur de pics (#202). Chaque
 * lecteur garde donc ses propres repères sur le temps CPU cumulé.
 */

/** En deçà, une moyenne ne veut rien dire (deux lectures coup sur coup). */
const MIN_SPAN = 5000

/**
 * `read(metrics)` rend pid → % de la machine (comme percentCPUUsage : divisé par
 * le nombre de cœurs), en moyenne depuis la lecture précédente de CE lecteur.
 *
 * `maxGap` (ms) : au-delà, la machine a dormi entre les deux lectures et la
 * moyenne serait diluée : `read` repart de là et rend `null`. `read.rebase()`
 * repose les repères au réveil.
 */
function cpuMeter(cores, maxGap = Infinity) {
  let seen = new Map()
  let readAt = 0
  function measure(metrics, now) {
    const next = new Map()
    const out = new Map()
    for (const m of metrics) {
      const total = m.cpu.cumulativeCPUUsage // secondes depuis la naissance du processus
      if (typeof total !== 'number') {
        out.set(m.pid, m.cpu.percentCPUUsage)
        continue
      }
      const prev = seen.get(m.pid)
      // Un pid repris par un autre processus n'a pas la même date de naissance.
      const same = prev && prev.born === m.creationTime
      // Né depuis la lecture précédente : tout son temps CPU tient dans cet intervalle.
      const from = same ? prev.at : readAt && m.creationTime >= readAt ? readAt : m.creationTime
      const span = (now - from) / 1000
      const used = same ? total - prev.total : total
      out.set(m.pid, span > 0 ? (Math.max(0, used) / span / cores) * 100 : 0)
      next.set(m.pid, { total, at: now, born: m.creationTime })
    }
    seen = next
    readAt = now
    return out
  }
  function read(metrics, now = Date.now()) {
    if (readAt && now - readAt < MIN_SPAN) return null // repères gardés
    const slept = readAt && now - readAt > maxGap
    const out = measure(metrics, now)
    return slept ? null : out
  }
  read.rebase = (metrics, now = Date.now()) => void measure(metrics, now)
  return read
}

/**
 * Famille d'un processus, pour le détail du CPU. `guests` : pids des sites ;
 * `page` : pid de la page homedash ; `server` : nom du processus du serveur.
 */
function processKind(m, { page, guests, server }) {
  if (m.type === 'Browser') return 'main'
  if (m.type === 'GPU') return 'gpu'
  if (m.name === server) return 'server'
  if (m.type === 'Utility') return 'utility' // réseau, son, vidéo…
  if (m.pid === page) return 'page'
  if (guests.has(m.pid)) return 'sites'
  if (m.type === 'Tab') return 'frames' // cadres intégrés des sites, extensions, fenêtres annexes
  return 'other'
}

module.exports = { cpuMeter, processKind }
