/** Aperçu avant import (Réglages → Sauvegardes → Changer de machine) : ce que le serveur dit du fichier, mis en listes. */

type Counts = { links: number; tabs: number; notes: number; github_tokens: number; basecamp: boolean; trello: boolean }

/** Réponse de `/api/import/preview`, sans aucun secret. `simple` : sauvegarde `.json` ; `full` : export `.homedash`. */
export type ImportSummary = Counts & {
  kind: 'simple' | 'full'
  created: number
  version?: string
  title: string
  github_accounts: number
  /** Comptes GitHub du fichier qui resteront sans jeton. */
  github_missing: string[]
  /** Comptes connectés ici dont le fichier n'a pas le jeton (export complet). */
  github_lost?: string[]
  /** État actuel de cette machine. */
  current: Counts
  cookies?: number
  cookie_sites?: number
  /** Sites de la barre sans connexion dans le fichier. */
  sites_without?: string[]
}

export type PreviewSection = { title: string; items: string[] }

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count > 1 ? many : one}`

function services(c: Counts): string[] {
  return [c.github_tokens ? `GitHub (${n(c.github_tokens, 'jeton')})` : '', c.basecamp ? 'Basecamp' : '', c.trello ? 'Trello' : ''].filter(Boolean)
}

/** `desktop` : l'appli de bureau, seule à pouvoir reprendre les connexions des sites. */
export function previewSections(s: ImportSummary, desktop: boolean): PreviewSection[] {
  const full = s.kind === 'full'
  const kept = [`Réglages « ${s.title} »`, n(s.links, 'lien'), `${n(s.tabs, 'site')} dans la barre`, n(s.notes, 'note'), "Compteurs d'ouverture"]
  const replaced = [`Tes réglages actuels : ${n(s.current.links, 'lien')}, ${n(s.current.tabs, 'site')}, ${n(s.current.notes, 'note')} (sauvegardés juste avant)`]
  const reconnect: string[] = []
  if (s.github_missing.length) reconnect.push(`GitHub, sans jeton : ${s.github_missing.join(', ')}`)

  if (!full) {
    replaced.push('Les jetons et les connexions des sites de cette machine ne bougent pas')
    if (s.tabs) reconnect.push("Les sites jamais connectés sur cette machine : un fichier .json n'emporte pas leurs connexions")
  } else {
    if (services(s).length) kept.push(`Connexions : ${services(s).join(', ')}`)
    if (services(s.current).length) replaced.push(`Tes connexions actuelles : ${services(s.current).join(', ')} (une copie est gardée à part)`)
    if (s.github_lost?.length) reconnect.push(`GitHub : connecté ici, absent du fichier : ${s.github_lost.join(', ')}`)
    if (s.current.basecamp && !s.basecamp) reconnect.push('Basecamp : connecté ici, absent du fichier')
    if (s.current.trello && !s.trello) reconnect.push('Trello : connecté ici, absent du fichier')
    if (!desktop) {
      reconnect.push("Les sites de la barre : leurs connexions ne se reprennent que dans l'appli de bureau")
    } else {
      if (s.cookies) {
        kept.push(`Cookies de ${n(s.cookie_sites ?? 0, 'site')} de la barre`)
        replaced.push('Les connexions de ces sites sur cette machine, sans retour possible')
      }
      if (s.sites_without?.length) reconnect.push(`Sites sans connexion dans le fichier : ${s.sites_without.join(', ')}`)
      if (s.cookies) reconnect.push('Selon le site (Google, Microsoft…), une nouvelle connexion peut être demandée sur une autre machine')
    }
  }

  return [
    { title: 'Repris du fichier', items: kept },
    { title: 'Remplacé sur cette machine', items: replaced },
    { title: 'À reconnecter ensuite', items: reconnect.length ? reconnect : ['Rien à prévoir'] },
  ]
}

/** Quel fichier a-t-on choisi ? D'après son contenu, pas son nom. */
export function fileKind(text: string): 'simple' | 'full' | null {
  try {
    const d = JSON.parse(text) as { homedash_backup?: unknown; homedash_full?: unknown } | null
    return d?.homedash_full === 1 ? 'full' : d?.homedash_backup === 1 ? 'simple' : null
  } catch {
    return null
  }
}
