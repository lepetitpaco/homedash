/**
 * La zone « À faire » de la cloche (#204) : ce qui attend une action **maintenant**, calculé depuis
 * l'état courant et jamais depuis le journal. Une ligne disparaît donc toute seule quand le problème
 * est réglé (CI repassée au vert, revue rendue, branche supprimée, rapport publié ou écarté).
 *
 * Les notifications Basecamp / Trello non lues n'y sont pas : la page les a déjà en direct.
 */

import * as accounts from './accounts.ts'
import * as basecamp from './basecamp.ts'
import * as localgit from './localgit.ts'
import type { TodoLine } from './todoline.ts'
import * as trello from './trello.ts'

/** Un rapport plus ancien que ça et jamais publié n'est plus une chose à faire. */
export const REPORT_DAYS = 14

type Obj = Record<string, any>

/** Rapports écrits sur une issue liée, pas encore publiés ni écartés. */
export function reports(kind: 'bc' | 'tr', issues: Obj[], done: Obj, now = Date.now()): TodoLine[] {
  const tool = kind === 'bc' ? 'Basecamp' : 'Trello'
  return issues
    .filter((i) => {
      const rep = i.report
      if (!rep?.id || String(rep.id) in done || done[`${i.repo}#${i.number}`]?.dismissed) return false
      const ts = Date.parse(rep.ts || '')
      return Number.isNaN(ts) || now - ts < REPORT_DAYS * 86400_000
    })
    .map((i): TodoLine => ({
      id: `${kind}-report:${i.url || `${i.repo}#${i.number}`}`,
      state: String(i.report.id),
      kind: `${kind}-report`,
      level: 'ok',
      source: kind === 'bc' ? 'basecamp' : 'trello',
      title: `📤 Rapport à publier — ${i.repo} #${i.number}`,
      body: `${i.title} · sur ${kind === 'bc' ? 'la tâche' : 'la carte'} ${tool}`,
      repo: i.repo,
      url: i.url || '',
    }))
}

export function list(): TodoLine[] {
  // les comptes lisibles en dernier : à adresse égale, ce sont eux qui l'emportent
  const mods = accounts.allMods().filter((m) => m.token() && m.enabled())
  mods.sort((a, b) => Number(!a.todoError()) - Number(!b.todoError()))
  // ce qu'un compte en échec garde en mémoire cède devant un autre qui le lit à jour (réglé entre-temps, peut-être)
  const outdated = (m: (typeof mods)[number], t: { kind: string; url: string }) =>
    !!m.todoError() &&
    !m.reads(t.kind, t.url) &&
    mods.some((o) => o !== m && o.reads(t.kind, t.url) && (/^ren-|^rm-|-report$/.test(t.kind) || o.login() === m.login()))
  const out: TodoLine[] = []
  for (const m of mods) {
    const account = mods.length > 1 ? m.ACCOUNT.label || m.ACCOUNT.id : undefined
    out.push(...m.todo().filter((t) => !outdated(m, t)).map((t) => ({ ...t, account })))
  }
  const issues = (kind: 'bc' | 'tr') =>
    mods.flatMap((m) => (kind === 'bc' ? m.bcIssues() : m.trIssues()).issues.filter((i) => !outdated(m, { kind: `${kind}-report`, url: i.url || '' })))
  if (basecamp.active()) out.push(...reports('bc', issues('bc'), basecamp.posted()))
  if (trello.active()) out.push(...reports('tr', issues('tr'), trello.posted()))
  out.push(...localgit.todo())
  // deux comptes peuvent suivre le même repo : une adresse = une ligne (`id` la contient)
  return [...new Map(out.map((t) => [t.id, t])).values()]
}

/** Pourquoi la zone n'est pas à jour, compte par compte. */
export function errors(): string[] {
  const mods = accounts.allMods().filter((m) => m.token() && m.enabled())
  return mods.flatMap((m) => {
    const why = m.todoError()
    return why ? [`${mods.length > 1 ? `${m.ACCOUNT.label || m.ACCOUNT.id} : ` : ''}${why}`] : []
  })
}
