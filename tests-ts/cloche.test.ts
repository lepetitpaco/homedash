/** Cloche (#204) : « À faire » d'après l'état, une PR = une ligne, revue / mention GitHub, messages des sites. */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'

import * as events from '../server/events.ts'
import { GitHubAccount, setFetch } from '../server/github.ts'
import { COMMENTS_EVERY, Inbox, mentions, reviewsIn } from '../server/ghinbox.ts'
import { cleanupLine } from '../server/localgit.ts'
import { REPORT_DAYS, reports } from '../server/todo.ts'
import { activityOf, cleanPrefs, groupEvents, latestPerPr, levelOf, titleOf, todoCount } from '../src/lib/bellPrefs.ts'
import { addMessage, MESSAGES_MAX, MESSAGES_PER_SITE, messagesOn, siteOfWorker, type SiteMessage } from '../src/lib/siteMessages.ts'
import { isIgnored, withIgnored } from '../src/lib/todoIgnore.ts'

afterEach(() => setFetch((i, init) => fetch(i, init)))

const ev = (kind: string, url: string, seq: number, source = 'github') => ({
  seq,
  ts: 1_800_000_000 - (1000 - seq),
  kind,
  url,
  source,
  tag: `${kind}:${seq}`,
  title: kind,
  body: '',
  repo: 'app',
})
const PR = 'https://github.com/acme/app/pull/12'

describe('activité', () => {
  it('une PR = une ligne, avec son dernier état', () => {
    const list = [ev('pr-pass', PR, 3), ev('pr-fail', PR, 2), ev('branch-merged', 'https://github.com/acme/app/tree/x', 1)]
    expect(latestPerPr(list).map((e) => e.kind)).toEqual(['pr-pass', 'branch-merged'])
  })
  it('ne répète pas ce qui est « À faire », ni le ménage local', () => {
    const list = [ev('pr-fail', PR, 3), ev('local-cleanup', '', 2, 'local'), ev('pr-merged', `${PR}3`, 1)]
    expect(activityOf(list, [{ kind: 'pr-fail', url: PR }]).map((e) => e.kind)).toEqual(['pr-merged'])
  })
  it('le ménage local d’un jour fait une ligne qui dit un nombre', () => {
    const [g, ...rest] = groupEvents([ev('local-cleanup', '', 2, 'local'), ev('local-cleanup', '', 1, 'local')])
    expect(rest).toEqual([])
    expect(titleOf(g)).toBe('🧹 2 branches devenues inutiles')
  })
  it('le compteur ne compte que les lignes « Compter »', () => {
    const lines = [{ kind: 'pr-fail' }, { kind: 'local-cleanup' }, { kind: 'gh-review' }]
    expect(todoCount(lines, undefined)).toBe(3)
    expect(todoCount(lines, { local: 'quiet', review: 'hide' })).toBe(1)
  })
})

describe('À faire', () => {
  it('le ménage tient en une ligne, et part quand les branches sont supprimées', () => {
    const repo = (name: string, kinds: string[]) => ({ name, branches: kinds.map((k, i) => ({ name: `b${i}`, action: { kind: k } })) })
    expect(cleanupLine([repo('a', ['delete', 'delete']), repo('b', ['delete', 'keep'])])).toMatchObject([
      { id: 'local-cleanup', title: '🧹 3 branches à nettoyer', body: 'a, b' },
    ])
    expect(cleanupLine([repo('a', ['keep'])])).toEqual([])
  })
  it('rapport : part une fois publié, écarté, ou trop vieux', () => {
    const now = Date.parse('2027-01-10T00:00:00Z')
    const issue = (ts: string) => ({ repo: 'acme/app', number: 4, title: 't', url: 'u', report: { id: 9, ts } })
    const fresh = issue('2027-01-09T00:00:00Z')
    expect(reports('bc', [fresh], {}, now)).toHaveLength(1)
    expect(reports('bc', [fresh], { '9': { ts: 1 } }, now)).toEqual([])
    expect(reports('tr', [fresh], { 'acme/app#4': { dismissed: true } }, now)).toEqual([])
    expect(reports('bc', [issue(new Date(now - (REPORT_DAYS + 1) * 86400_000).toISOString())], {}, now)).toEqual([])
  })
  it('CI en échec et revue demandée suivent l’état du compte', async () => {
    events.reset()
    let ci = 'failure'
    let asked = [{ login: 'alice' }]
    const calls: string[] = []
    setFetch(async (input) => {
      const url = String(input)
      calls.push(url)
      const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 })
      if (url.includes('/pulls?state=open'))
        return json([
          { number: 1, title: 'la mienne', html_url: `${PR}0`, user: { login: 'alice' }, head: { ref: 'f', sha: 's1' } },
          { number: 2, title: 'à relire', html_url: `${PR}1`, user: { login: 'bob' }, head: { ref: 'g', sha: 's2' }, requested_reviewers: asked },
        ])
      if (url.includes('/check-runs')) return json({ check_runs: [{ status: 'completed', conclusion: ci }] })
      return json([])
    })
    const acc = new GitHubAccount()
    acc.configure({ me: 'alice', repos: ['acme/app'] })
    acc.applyToken('jeton-factice', 'ui')
    await acc.rebuild('jeton-factice', ['prs'])
    expect(acc.todo().map((t) => t.kind)).toEqual(['gh-review', 'pr-fail'])
    // aucun appel de plus pour les revues : la liste des PRs suffit
    expect(calls.filter((c) => c.includes('requested_reviewers') || c.includes('/search/'))).toEqual([])
    ci = 'success'
    asked = []
    await acc.rebuild('jeton-factice', ['prs'])
    expect(acc.todo()).toEqual([])
  })
})

describe('revue, commentaire, mention', () => {
  it('lit la demande de revue dans la liste des PRs, sans les brouillons', () => {
    const pr = (draft: boolean) => ({ number: 1, draft, requested_reviewers: [{ login: 'Alice' }] })
    expect(reviewsIn('app', [pr(false), pr(true)], 'alice')).toHaveLength(1)
  })
  it('reconnaît une mention, pas une adresse ni un nom plus long', () => {
    expect(mentions('merci @alice !', 'alice')).toBe(true)
    expect(mentions('a@alice.fr', 'alice')).toBe(false)
    expect(mentions('@alice-b', 'alice')).toBe(false)
  })
  it('annonce les nouveaux commentaires seulement, sans robots ni les miens, et sans leur texte', async () => {
    const inbox = new Inbox()
    const t0 = 1_800_000_000
    let list: any[] = []
    let calls = 0
    const get = async (p: string) => (calls++, p.includes('/issues/') ? list : [])
    const run = (now: number) => inbox.comments(['app'], () => 'acme', get, 'alice', new Set(['app#1']), now)
    const comment = (id: number, n: number, login: string, body: string, at: number, type = 'User') => ({
      id,
      user: { login, type },
      body,
      created_at: new Date(at * 1000).toISOString(),
      issue_url: `https://api.github.com/repos/acme/app/issues/${n}`,
      html_url: `u${id}`,
    })
    list = [comment(1, 1, 'bob', 'ancien', t0 - 5000)]
    expect(await run(t0)).toEqual([])
    // trop tôt : aucun appel
    const before = calls
    expect(await run(t0 + COMMENTS_EVERY - 1)).toEqual([])
    expect(calls).toBe(before)
    list = [
      comment(2, 1, 'bob', 'texte privé', t0 + 60),
      comment(3, 7, 'carl', 'vu @alice ?', t0 + 60),
      comment(4, 7, 'carl', 'sans moi', t0 + 60),
      comment(5, 1, 'alice', 'moi', t0 + 60),
      comment(6, 1, 'ci', 'robot', t0 + 60, 'Bot'),
      ...list,
    ]
    const found = await run(t0 + COMMENTS_EVERY)
    expect(found.map((e) => e.kind)).toEqual(['gh-comment', 'gh-mention'])
    expect(JSON.stringify(found)).not.toContain('texte privé')
  })
})

describe('messages des sites', () => {
  const msg = (key: number, tag = ''): SiteMessage => ({ key, tabId: 'x-a', title: 't', body: '', tag, ts: key })
  it('même tag = remplacé, et la liste est bornée', () => {
    expect(addMessage([msg(1, 'a')], msg(2, 'a')).map((m) => m.key)).toEqual([2])
    let list: SiteMessage[] = []
    for (let i = 0; i < MESSAGES_MAX + 5; i++) list = addMessage(list, { ...msg(i), tabId: `x-${i}` })
    expect(list).toHaveLength(MESSAGES_MAX)
  })
  it('coupés avec les notifications, ou pour la cloche seule', () => {
    expect(messagesOn({})).toBe(true)
    expect(messagesOn({ notify: false })).toBe(false)
    expect(messagesOn({ bellMessages: false })).toBe(false)
  })
  it('retrouve le site d’un service worker par son origine entière et sa connexion', () => {
    const tabs = [
      { url: 'https://mail.example.com/', s: 'p' },
      { url: 'http://localhost:3000/', s: 'p' },
      { url: 'http://localhost:4000/', s: 'p' },
      { url: 'https://www.other.net/x', s: 'p' },
      { url: 'https://a.github.io/', s: 'p' },
    ]
    const find = (origin: string, partition = 'p') => siteOfWorker(tabs, origin, partition, (t) => t.s)?.url
    expect(find('http://localhost:4000')).toBe(tabs[2].url)
    expect(find('https://other.net')).toBe(tabs[3].url)
    expect(find('https://b.github.io')).toBeUndefined()
    expect(find('https://chat.example.com')).toBeUndefined()
    expect(find('https://mail.example.com', 'autre')).toBeUndefined()
  })
  it('la copie ne change pas la notification du site, et ne dit rien sans permission', async () => {
    const src = readFileSync(new URL('../desktop/site-notif-preload.js', import.meta.url), 'utf8')
    const body = /\/\/ <tap>[^\n]*\n([\s\S]*?)\/\/ <\/tap>/.exec(src)![1]
    class Native {
      static permission = 'granted'
      title: string
      constructor(title: string) {
        this.title = title
      }
    }
    class Registration {
      showNotification(_t: string) {
        return Promise.resolve()
      }
    }
    const self = { Notification: Native as any, ServiceWorkerRegistration: Registration }
    const seen: any[] = []
    new Function('self', 'report', `${body}; tap(report)`)(self, (m: unknown) => seen.push(m))
    const n = new self.Notification('bonjour', { body: 'corps' })
    expect(n).toBeInstanceOf(Native)
    expect(self.Notification.permission).toBe('granted')
    await new Registration().showNotification('par le worker')
    await Promise.resolve()
    expect(seen.map((m) => m.title)).toEqual(['bonjour', 'par le worker'])
    Native.permission = 'denied'
    new self.Notification('muette')
    expect(seen).toHaveLength(2)
  })
})

describe('après la vérification', () => {
  const PULLS = [
    { number: 1, title: 'la mienne', html_url: 'https://github.com/acme/app/pull/1', user: { login: 'alice' }, head: { ref: 'f', sha: 's1' } },
    { number: 2, title: 'à relire', html_url: 'https://github.com/acme/app/pull/2', user: { login: 'bob' }, head: { ref: 'g', sha: 's2' }, requested_reviewers: [{ login: 'alice' }] },
  ]
  function fake() {
    const gh = { status: 200, ci: 'failure' }
    setFetch(async (input) => {
      const url = String(input)
      if (gh.status !== 200) return new Response('{}', { status: gh.status })
      const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 })
      if (url.includes('/pulls?state=open')) return json(PULLS)
      if (url.includes('/check-runs')) return json({ check_runs: [{ status: 'completed', conclusion: gh.ci, html_url: 'run/1' }] })
      return json([])
    })
    const acc = new GitHubAccount()
    acc.configure({ me: 'alice', users: ['alice', 'bob'], repos: ['acme/app'] })
    acc.applyToken('jeton-factice', 'ui')
    return { gh, acc, read: () => acc.rebuild('jeton-factice', ['prs']) }
  }

  it('mes PRs restent suivies quand un collègue est affiché', async () => {
    events.reset()
    const { gh, acc, read } = fake()
    gh.ci = 'success'
    acc.setUser('bob')
    await read()
    expect(acc.todo().map((t) => t.kind)).toEqual(['gh-review'])
    gh.ci = 'failure'
    await read()
    expect(acc.todo().map((t) => t.kind)).toEqual(['gh-review', 'pr-fail'])
  })

  it('jeton refusé : le dernier état reste, dit pourquoi, et rien n’est réannoncé ensuite', async () => {
    events.reset()
    events.clear()
    const { gh, acc, read } = fake()
    await read()
    await read()
    const seq = events.payload().seq
    const before = acc.todo()
    expect(before).toHaveLength(2)
    gh.status = 401
    await read()
    expect(acc.todo()).toEqual(before)
    expect(acc.todoError()).toContain('jeton expiré')
    gh.status = 403
    await read()
    expect(acc.todo()).toEqual(before)
    gh.status = 200
    await read()
    expect(acc.todoError()).toBeNull()
    expect(events.payload().seq).toBe(seq)
  })

  it('illisible dès le démarrage : la première lecture réussie n’annonce rien', async () => {
    events.reset()
    events.clear()
    const { gh, read } = fake()
    const seq = events.payload().seq
    gh.status = 403
    await read()
    gh.status = 200
    await read()
    expect(events.payload().seq).toBe(seq)
  })

  it('une revue rendue ou un rapport publié ne redescendent pas dans l’activité', () => {
    const list = [ev('gh-review', PR, 2), ev('bc-report', 'https://github.com/acme/app/issues/4', 1, 'basecamp')]
    expect(activityOf(list, [])).toEqual([])
  })
  it('les commentaires d’une PR font une ligne ; le même vu deux fois ne compte qu’une', () => {
    const list = [ev('gh-comment', `${PR}#c2`, 3), ev('gh-comment', `${PR}#c2`, 2), ev('gh-mention', `${PR}#c1`, 1)]
    const groups = groupEvents(latestPerPr(list))
    expect(groups).toHaveLength(1)
    expect(groups[0].items).toHaveLength(2)
  })
  it('commentaires discrets par défaut, mentions notifiées', () => {
    expect(levelOf(undefined, 'gh-comment')).toBe('quiet')
    expect(levelOf(undefined, 'gh-mention')).toBe('notify')
    expect(cleanPrefs({ comment: 'notify', mention: 'notify' })).toEqual({ comment: 'notify' })
  })
  it('un site bavard est plafonné sans chasser les autres', () => {
    let list: SiteMessage[] = [{ key: 0, tabId: 'x-b', title: 't', body: '', tag: '', ts: 0 }]
    for (let i = 1; i <= 20; i++) list = addMessage(list, { key: i, tabId: 'x-a', title: 't', body: '', tag: '', ts: i })
    expect(list).toHaveLength(MESSAGES_PER_SITE + 1)
  })
  it('une ligne ignorée revient quand son état change', () => {
    const ig = withIgnored({}, { id: 'pr-fail:u', state: 'sha1' })
    expect(isIgnored({ id: 'pr-fail:u', state: 'sha1' }, ig)).toBe(true)
    expect(isIgnored({ id: 'pr-fail:u', state: 'sha2' }, ig)).toBe(false)
  })
})
