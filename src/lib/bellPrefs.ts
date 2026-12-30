/**
 * Ce qui sonne dans la cloche (issues #131, #204) :
 *
 *  · **par type** (Réglages → Notifications) : `notify` = en notification du bureau, et compté si la ligne est
 *    « À faire » ; `quiet` = dans la liste seulement ; `hide` = nulle part. Défaut `notify`, sauf les commentaires ;
 *  · **regroupement** : une PR = une ligne (dernier état), les commentaires d'une PR ensemble, une version Renovate
 *    (un événement par repo) en une ligne.
 *
 * Pur : le serveur (`events.ts`, `todo.ts`) décide toujours seul de ce qui existe.
 */
/** Ce dont le regroupement a besoin d'un événement (`HdEvent`, sans dépendre de la page). */
export type BellEvent = { seq: number; ts: number; kind: string; title: string; body: string; repo: string }

export type BellLevel = 'notify' | 'quiet' | 'hide'
export type BellFamily = 'review' | 'ci-fail' | 'ci-pass' | 'merged' | 'mention' | 'comment' | 'renovate' | 'renovate-fail' | 'local' | 'basecamp' | 'trello'
export type BellPrefs = Partial<Record<BellFamily, BellLevel>>

export const BELL_LEVELS: { id: BellLevel; label: string; title: string }[] = [
  { id: 'notify', label: 'Compter', title: 'Ce qui est à faire compte dans la cloche ; en notification du bureau si elles sont actives' },
  { id: 'quiet', label: 'Discret', title: 'Dans la liste seulement : ni compteur, ni notification' },
  { id: 'hide', label: 'Masqué', title: 'Nulle part (le serveur continue de le noter au journal)' },
]

/**
 * Dans l'ordre de la page de réglages. `kinds` : les `kind` du serveur rangés dans la famille. `todo` : la famille a des
 * lignes dans « À faire », seules comptées ; les autres ne sont que de l'activité (#204).
 */
export const BELL_FAMILIES: { id: BellFamily; icon: string; label: string; kinds: string[]; todo?: boolean; def?: BellLevel }[] = [
  { id: 'review', icon: '👀', label: 'Revue demandée', kinds: ['gh-review'], todo: true },
  { id: 'ci-fail', icon: '✗', label: 'CI en échec sur une PR', kinds: ['pr-fail'], todo: true },
  { id: 'ci-pass', icon: '✓', label: 'CI qui repasse au vert', kinds: ['pr-pass'] },
  { id: 'merged', icon: '🎉', label: 'PR et branches mergées', kinds: ['pr-merged', 'branch-merged'] },
  { id: 'mention', icon: '@', label: 'Mentions GitHub', kinds: ['gh-mention'] },
  { id: 'comment', icon: '💬', label: 'Commentaires sur mes PRs', kinds: ['gh-comment'], def: 'quiet' },
  { id: 'renovate', icon: '🤖', label: 'Renovate : disponible, mergée, validée', kinds: ['ren-new', 'rm-new', 'rm-pass'] },
  { id: 'renovate-fail', icon: '⛔', label: 'Renovate en échec', kinds: ['ren-fail', 'rm-fail'], todo: true },
  { id: 'local', icon: '🧹', label: 'Branches locales à nettoyer', kinds: ['local-cleanup'], todo: true },
  { id: 'basecamp', icon: '🏕', label: 'Basecamp : notifications, tâches, rapports', kinds: ['bc-notif', 'bc-task', 'bc-report'], todo: true },
  { id: 'trello', icon: '📋', label: 'Trello : notifications, cartes, rapports', kinds: ['tr-notif', 'tr-task', 'tr-report'], todo: true },
]

const FAMILY_OF = new Map(BELL_FAMILIES.flatMap((f) => f.kinds.map((k) => [k, f.id] as const)))
const LEVELS = new Set<string>(BELL_LEVELS.map((l) => l.id))
const defaultOf = (fam: BellFamily | null): BellLevel => BELL_FAMILIES.find((f) => f.id === fam)?.def ?? 'notify'

/** Famille d'un `kind` ; `null` = hors réglage (mise à jour de homedash, type inconnu) : toujours compté. */
export function familyOf(kind: string): BellFamily | null {
  return FAMILY_OF.get(kind) ?? null
}

/** Niveau d'un événement ; une valeur absente ou inconnue = le défaut de sa famille. */
export function levelOf(prefs: BellPrefs | null | undefined, kind: string): BellLevel {
  const fam = familyOf(kind)
  const v = fam ? prefs?.[fam] : undefined
  return v && LEVELS.has(v) ? v : defaultOf(fam)
}

/** Ne garde que des niveaux connus et différents du défaut : la config reste courte. */
export function cleanPrefs(prefs: unknown): BellPrefs {
  const out: BellPrefs = {}
  if (!prefs || typeof prefs !== 'object') return out
  for (const f of BELL_FAMILIES) {
    const v = (prefs as Record<string, unknown>)[f.id]
    if (typeof v === 'string' && LEVELS.has(v) && v !== (f.def ?? 'notify')) out[f.id] = v as BellLevel
  }
  return out
}

// ── Regroupement ────────────────────────────────────────────────────────────

const GROUPED = new Set(['ren-new', 'ren-fail', 'rm-new', 'rm-pass', 'rm-fail'])
const TALK = new Set(['gh-mention', 'gh-comment'])
const VERSION = /\bv?(\d+\.\d+\.\d+)\b/

/** Clé de regroupement : même type Renovate, même version ; le ménage local d'un jour. `null` = ligne seule. */
export function groupKey(e: Pick<BellEvent, 'kind' | 'title' | 'body'> & { url?: string }): string | null {
  if (e.kind === 'local-cleanup') return e.kind
  if (TALK.has(e.kind)) return e.url ? `talk:${e.url.split('#')[0]}` : null
  if (!GROUPED.has(e.kind)) return null
  const v = VERSION.exec(`${e.title} ${e.body}`)?.[1]
  return v ? `${e.kind}:${v}` : null
}

export type EventGroup<E extends BellEvent = BellEvent> = {
  /** Le plus récent : sa ligne, son lien, son heure. */
  head: E
  /** Tous, `head` compris, du plus récent au plus ancien. */
  items: E[]
}

/**
 * Regroupe une liste déjà triée (plus récent d'abord). Un groupe se forme sur la même journée
 * locale seulement : une version qui traîne sur deux jours garde une ligne par jour.
 */
export function groupEvents<E extends BellEvent>(events: E[]): EventGroup<E>[] {
  const out: EventGroup<E>[] = []
  const open = new Map<string, EventGroup<E>>()
  for (const e of events) {
    const k = groupKey(e)
    const d = new Date(e.ts * 1000)
    const key = k && `${k}|${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const g = key ? open.get(key) : undefined
    if (g) {
      g.items.push(e)
      continue
    }
    const fresh = { head: e, items: [e] }
    out.push(fresh)
    if (key) open.set(key, fresh)
  }
  return out
}

/** Les repos des autres lignes d'un groupe, pour le dire sous le titre. */
export function othersOf(g: EventGroup<BellEvent>): string[] {
  return [...new Set(g.items.slice(1).map((e) => e.repo).filter((r) => r && r !== g.head.repo))]
}

/** Titre d'une ligne regroupée : le ménage local dit un nombre, pas le nom de la dernière branche. */
export function titleOf(g: EventGroup<BellEvent>): string {
  return g.head.kind === 'local-cleanup' && g.items.length > 1 ? `🧹 ${g.items.length} branches devenues inutiles` : g.head.title
}

const PULL = /\/pull\/\d+$/

/**
 * Une PR = une ligne, avec son dernier état (#204). Liste triée, plus récente d'abord. Se fait **avant** de masquer un
 * type : sinon « CI en échec » réapparaîtrait quand « CI verte » est masquée.
 */
export function latestPerPr<E extends { url?: string; source?: string; kind: string }>(events: E[]): E[] {
  const seen = new Set<string>()
  return events.filter((e) => {
    // un même commentaire vu par deux comptes ne compte qu'une fois
    if (e.source !== 'github' || !e.url || !(PULL.test(e.url) || TALK.has(e.kind))) return true
    if (seen.has(e.url)) return false
    seen.add(e.url)
    return true
  })
}

/** Le compteur de la cloche : les lignes « À faire » dont le type est réglé sur « Compter ». */
export function todoCount(lines: { kind: string }[], prefs: BellPrefs | null | undefined): number {
  return lines.filter((l) => levelOf(prefs, l.kind) === 'notify').length
}

/**
 * L'activité de la cloche, sans ce qui relève de « À faire » : un échec encore en cours, et ce dont la zone du haut tient
 * seule l'état (ménage local, revue, rapport) : réglé, ça ne redescend pas ici.
 */
export function activityOf<E extends { kind: string; url: string; tag: string }>(events: E[], todo: { kind: string; url: string }[]): E[] {
  const urls = new Set(todo.map((t) => t.url).filter(Boolean))
  return events.filter(
    (e) => !/^local-cleanup$|-report$|^gh-review$/.test(e.kind) && !(/fail$/.test(e.kind) && urls.has(e.url)),
  )
}
