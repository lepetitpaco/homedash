/**
 * Revue demandée, commentaire et mention GitHub (#204), pour un compte.
 *
 * Sans droit de plus sur le jeton (l'API « notifications » en demande un et refuse les jetons fins) :
 *  · revue demandée : lue dans la liste des PRs ouvertes, **déjà chargée** → aucun appel de plus ;
 *  · commentaires : les deux listes de commentaires de chaque repo suivi, à adresse fixe (un 304 est
 *    hors quota), au plus une fois toutes les `COMMENTS_EVERY` secondes.
 * Le texte d'un commentaire n'est jamais gardé : seuls son auteur et son lien vont au journal.
 */

import * as events from './events.ts'

export const COMMENTS_EVERY = 120
/** Marge entre l'horloge de GitHub et la nôtre. */
const MARGIN = 600
const SEEN_MAX = 2000
const PARALLEL = 10

export type Review = { repo: string; number: number; title: string; url: string; sha: string }

/** PRs ouvertes d'un repo où la revue de `me` est attendue (les brouillons attendront). */
export function reviewsIn(repo: string, pulls: any[], me: string): Review[] {
  const want = me.toLowerCase()
  if (!want) return []
  return pulls
    .filter((pr) => !pr.draft && (pr.requested_reviewers || []).some((r: any) => String(r?.login || '').toLowerCase() === want))
    .map((pr) => ({ repo, number: pr.number, title: pr.title || '', url: pr.html_url || '', sha: pr.head?.sha || '' }))
}

export function mentions(body: unknown, me: string): boolean {
  if (!me) return false
  const login = me.replace(/[^\w-]/g, '')
  return new RegExp(`(^|[^\\w/.-])@${login}(?![\\w-])`, 'i').test(String(body || ''))
}

type Get = (path: string, params: Record<string, unknown>) => Promise<any>

export class Inbox {
  /** Revues attendues de moi, repo par repo. */
  private byRepo = new Map<string, Review[]>()
  /** Revues déjà connues, repo par repo ; un repo absent n'est pas amorcé : sa première lecture n'annonce rien. */
  private knownReviews = new Map<string, Set<number>>()
  private seen = new Set<string>()
  /** Début de la dernière passe des commentaires, en secondes ; 0 = jamais. */
  private last = 0
  /** Dernière lecture réussie de chaque liste de commentaires : un échec ne fait rien perdre. */
  private readAt = new Map<string, number>()

  reset(): void {
    this.byRepo.clear()
    this.knownReviews.clear()
    this.readAt.clear()
    this.seen.clear()
    this.last = 0
  }

  note(repo: string, pulls: any[], me: string): void {
    this.byRepo.set(repo, reviewsIn(repo, pulls, me))
  }

  /** Les revues attendues sur les repos suivis. */
  reviews(repos: string[]): Review[] {
    return repos.flatMap((r) => this.byRepo.get(r) || [])
  }

  /** Événements des demandes de revue apparues depuis la passe d'avant. Un repo illisible garde les siennes. */
  newReviews(repos: string[]): events.Event[] {
    const out: events.Event[] = []
    for (const repo of repos) {
      const list = this.byRepo.get(repo)
      if (!list) continue
      const known = this.knownReviews.get(repo)
      this.knownReviews.set(repo, new Set(list.map((r) => r.number)))
      for (const r of known ? list.filter((x) => !known.has(x.number)) : [])
        out.push(
          events.event('gh-review', 'info', 'github', `👀 Revue demandée — ${r.repo} #${r.number}`, {
            body: r.title,
            repo: r.repo,
            url: r.url,
            tag: `review:${r.repo}#${r.number}`,
            sticky: true,
          }),
        )
    }
    return out
  }

  /**
   * Nouveaux commentaires : une mention de moi partout, sinon un commentaire sur une de mes PRs
   * ouvertes (`mine` = `repo#numéro`). Mes propres messages et les robots sont ignorés.
   */
  async comments(repos: string[], owner: (repo: string) => string, get: Get, me: string, mine: Set<string>, now = Date.now() / 1000): Promise<events.Event[]> {
    if (!me || now - this.last < COMMENTS_EVERY) return []
    this.last = now
    const out: events.Event[] = []
    const asked = repos.flatMap((repo) => ['issues', 'pulls'].map((kind) => ({ repo, kind })))
    for (let i = 0; i < asked.length; i += PARALLEL) {
      const chunk = asked.slice(i, i + PARALLEL)
      const lists = await Promise.all(
        chunk.map(({ repo, kind }) => get(`/repos/${owner(repo)}/${repo}/${kind}/comments`, { sort: 'updated', direction: 'desc', per_page: 30 })),
      )
      for (const [j, { repo, kind }] of chunk.entries()) {
        const list = lists[j]
        if (!Array.isArray(list)) continue
        const read = this.readAt.get(`${repo}:${kind}`)
        const since = read ? read - MARGIN : 0
        this.readAt.set(`${repo}:${kind}`, now)
        for (const c of list) {
          const key = `${kind}:${c.id}`
          if (this.seen.has(key)) continue
          this.seen.add(key)
          const author = String(c.user?.login || '')
          if (!since || Date.parse(c.created_at || '') / 1000 < since) continue
          if (c.user?.type === 'Bot' || author.toLowerCase() === me.toLowerCase()) continue
          const n = Number(/\/(\d+)$/.exec(c.issue_url || c.pull_request_url || '')?.[1] || 0)
          const mentioned = mentions(c.body, me)
          if (!mentioned && !mine.has(`${repo}#${n}`)) continue
          out.push(
            events.event(mentioned ? 'gh-mention' : 'gh-comment', 'info', 'github', `${mentioned ? '💬 Mention' : '💬 Commentaire'} — ${repo} #${n}`, {
              body: `par ${author}`,
              repo,
              url: c.html_url || '',
              tag: `comment:${key}`,
            }),
          )
        }
      }
    }
    while (this.seen.size > SEEN_MAX) this.seen.delete(this.seen.values().next().value as string)
    return out
  }
}
