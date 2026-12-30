/** « À faire » quand GitHub est illisible en tout ou partie (#204) : pannes, redémarrage, deux comptes, changement d'utilisateur. */
import { afterEach, expect, it, vi } from 'vitest'
import * as events from '../server/events.ts'
import * as accounts from '../server/accounts.ts'
import { GitHubAccount, setFetch } from '../server/github.ts'
import * as todo from '../server/todo.ts'
import { isIgnored, withIgnored } from '../src/lib/todoIgnore.ts'
afterEach(() => { setFetch((i, init) => fetch(i, init)); vi.restoreAllMocks() })
type W = { status: (url: string, auth: string) => number; ci: string; run: string; sha: string; etag: boolean; pulls?: any; asked: any[] }
function world(o: Partial<W> = {}) {
  const w: W = { status: () => 200, ci: 'failure', run: 'run/1', sha: 's', etag: false, asked: [{ login: 'alice' }], ...o }
  setFetch(async (input, init) => {
    const url = String(input), h: any = init?.headers || {}
    const st = w.status(url, h.Authorization || '')
    if (st === 0) throw new Error('net')
    if (st !== 200) return new Response('{}', { status: st })
    const repo = /repos\/acme\/(\w+)/.exec(url)?.[1] || 'x'
    let v: any = []
    const pr = (n: number, login: string, ref: string, extra = {}) => ({ number: n, title: `${repo}${n}`, html_url: `https://github.com/acme/${repo}/pull/${n}`, user: { login }, head: { ref, sha: `${w.sha}-${repo}-${n}` }, ...extra })
    if (url.includes('/pulls?state=open')) v = [pr(1, 'alice', 'f'), pr(2, 'bob', 'g', { requested_reviewers: w.asked }), pr(3, 'renovate[bot]', 'renovate/base-site')]
    else if (url.includes('/pulls?state=closed')) v = [pr(8, 'alice', 'm', { merged_at: new Date().toISOString(), merge_commit_sha: 'mm' }), pr(9, 'renovate[bot]', 'renovate/base-site', { merged_at: new Date().toISOString(), merge_commit_sha: 'rm' })]
    else if (url.includes('/check-runs')) v = { check_runs: [{ name: 'a', status: 'completed', conclusion: w.ci, html_url: `${w.run}/${repo}` }] }
    else if (/repos\/acme\/\w+$/.test(url)) v = { default_branch: 'main' }
    else if (url.includes('/branches')) v = [{ name: 'main', commit: { sha: 'x' } }]
    else if (url.includes('/issues?')) v = [{ number: 4, title: 'i', html_url: `i/${repo}`, body: '<!-- homedash:bc https://3.basecamp.com/1 -->', comments: 1, updated_at: '2026-12-30T00:00:00Z' }]
    else if (url.includes('/issues/4/comments')) v = [{ id: 77, body: '<!-- homedash:bc-report --> ok', created_at: new Date().toISOString(), user: { login: 'alice' } }]
    else if (url.includes('/actions/runs')) v = { workflow_runs: [] }
    const H: any = w.etag ? { ETag: '"' + url.length + '"' } : {}
    return new Response(JSON.stringify(v), { status: 200, headers: H })
  })
  return w
}
const cfg = { me: 'alice', users: ['alice', 'bob'], repos: ['acme/app', 'acme/lib'], base_site_repos: ['acme/app'], upstream_repo: '' }
function acc() { events.reset(); events.clear(); const a = new GitHubAccount(); a.configure(cfg); a.applyToken('t', 'ui'); return a }
const kinds = (since: number) => events.payload(since).events.map((e) => `${e.kind}:${e.repo}`).sort()
const seq = () => events.payload().seq
const ids = (a: GitHubAccount) => a.todo().map((t) => t.id.replace('https://github.com/acme/', '')).sort()

for (const code of [401, 403, 429, 404, 500, 0]) for (const etag of [false, true])
  it(`panne ${code} etag=${etag}, toutes sections, puis retour`, async () => {
    const w = world({ etag }); const a = acc(); await a.rebuild('t'); await a.rebuild('t')
    const b = a.todo(), s = seq(); expect(b.length).toBeGreaterThan(4)
    w.status = () => code; await a.rebuild('t'); expect(a.todo()).toEqual(b); 
    w.status = () => 200; await a.rebuild('t'); expect(a.todo()).toEqual(b); expect(kinds(s)).toEqual([]); expect(a.todoError()).toBeNull()
  })
it('un seul depot en echec, etat change ailleurs', async () => {
  const w = world(); const a = acc(); await a.rebuild('t'); const s = seq()
  w.status = (u) => (u.includes('/lib') ? 403 : 200); w.ci = 'success'; await a.rebuild('t')
  expect(ids(a).some((i) => i.includes('app/pull/1'))).toBe(false); expect(ids(a).some((i) => i.includes('lib/pull/1'))).toBe(true)
  w.status = () => 200; await a.rebuild('t'); expect(ids(a).filter((i) => i.includes('fail'))).toEqual([])
})
it('REDEMARRAGE en panne totale', async () => { const w = world({ status: () => 401 }); const a = acc(); const s = seq(); await a.rebuild('t'); await a.rebuild('t'); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('REDEMARRAGE en panne puis reglages enregistres (configure) avant retour', async () => { const w = world({ status: () => 401 }); const a = acc(); const s = seq(); await a.rebuild('t'); a.configure(cfg); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('REDEMARRAGE un seul depot en panne', async () => { const w = world({ status: (u) => (u.includes('/lib') ? 403 : 200) }); const a = acc(); const s = seq(); await a.rebuild('t'); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('REDEMARRAGE check-runs seuls refuses', async () => { const w = world({ status: (u) => (u.includes('check-runs') ? 403 : 200) }); const a = acc(); const s = seq(); await a.rebuild('t'); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('REDEMARRAGE commentaires de rapport refuses', async () => { const w = world({ status: (u) => (u.includes('/issues/4/comments') ? 403 : 200) }); const a = acc(); const s = seq(); await a.rebuild('t'); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('check-runs refuses en route', async () => { const w = world(); const a = acc(); await a.rebuild('t'); const b = a.todo(), s = seq(); w.status = (u) => (u.includes('check-runs') ? 403 : 200); await a.rebuild('t'); expect(a.todo()).toEqual(b); expect(a.todoError()).toContain('refusé'); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('changer d utilisateur PENDANT la panne puis retour', async () => { const w = world(); const a = acc(); await a.rebuild('t'); const s = seq(), b = ids(a); w.status = () => 403; a.setUser('bob'); await a.rebuild('t'); expect(ids(a)).toEqual(b); w.status = () => 200; await a.rebuild('t'); expect(kinds(s)).toEqual([]) })
it('collegue affiche : mon echec est-il notifie ?', async () => { const w = world({ ci: 'success' }); const a = acc(); a.setUser('bob'); await a.rebuild('t', ['prs']); const s = seq(); w.ci = 'failure'; await a.rebuild('t', ['prs']); expect(events.payload(s).events.map((e) => e.url)).toContain('https://github.com/acme/app/pull/1'); expect(ids(a)).toContain('pr-fail:app/pull/1'); expect(ids(a)).not.toContain('pr-fail:app/pull/2') })
it('ignorer puis changement d etat, panne au milieu', async () => {
  const w = world(); const a = acc(); const L = () => a.todo().find((t) => t.id.startsWith('pr-fail') && t.repo === 'app')!
  await a.rebuild('t'); const ig = withIgnored({}, L()); expect(isIgnored(L(), ig)).toBe(true)
  w.status = () => 401; await a.rebuild('t'); expect(isIgnored(L(), ig)).toBe(true); w.status = () => 200; await a.rebuild('t'); expect(isIgnored(L(), ig)).toBe(true)
  w.run = 'run/2'; await a.rebuild('t'); expect(isIgnored(L(), ig)).toBe(false); w.run = 'run/1'; w.sha = 'z'; await a.rebuild('t'); expect(isIgnored(L(), ig)).toBe(false)
})
it('deux comptes, un seul expire', async () => {
  const w = world(); const a = acc(), b = new GitHubAccount(); a.ACCOUNT = { id: 'a', label: 'Perso' }; b.ACCOUNT = { id: 'b', label: 'Pro' }
  b.configure({ ...cfg, repos: ['acme/pro'], base_site_repos: [] }); b.applyToken('t2', 'ui'); vi.spyOn(accounts, 'allMods').mockReturnValue([a, b])
  await a.rebuild('t'); await b.rebuild('t2'); const before = todo.list().length, s = seq()
  w.status = (_u, h) => (h.includes('t2') ? 401 : 200); await a.rebuild('t'); await b.rebuild('t2')
  expect(todo.list()).toHaveLength(before); expect(todo.errors()).toHaveLength(1)
  w.status = () => 200; await b.rebuild('t2'); expect(todo.errors()).toEqual([]); expect(kinds(s)).toEqual([])
})
it('deux comptes, MEME depot, un expire, CI reparee', async () => {
  const w = world(); const a = acc(), b = new GitHubAccount(); a.ACCOUNT = { id: 'a', label: 'Perso' }; b.ACCOUNT = { id: 'b', label: 'Pro' }
  b.configure(cfg); b.applyToken('t2', 'ui'); vi.spyOn(accounts, 'allMods').mockReturnValue([a, b])
  await a.rebuild('t'); await b.rebuild('t2'); w.status = (_u, h) => (h.includes('t2') ? 401 : 200); w.ci = 'success'; await a.rebuild('t'); await b.rebuild('t2')
  expect(todo.list().filter((t) => t.kind.includes('fail'))).toEqual([])
  expect(todo.errors()).toHaveLength(1)
})

it('collegue choisi, liste des mergees refusee un peu tard', async () => {
  let down = false
  setFetch(async (i) => {
    const u = String(i)
    if (u.includes('state=closed')) { if (down) { await new Promise((r) => setTimeout(r, 30)); return new Response('{}', { status: 403 }) }
      return new Response(JSON.stringify([{ number: 8, title: 'a', html_url: 'x', user: { login: 'alice' }, head: { ref: 'm', sha: 'q' }, merged_at: new Date().toISOString(), merge_commit_sha: 'mm' }])) }
    return new Response(u.includes('check-runs') ? '{"check_runs":[]}' : '[]')
  })
  const a = new GitHubAccount(); a.configure({ me: 'alice', users: ['alice', 'bob'], repos: ['acme/app'] }); a.applyToken('t', 'ui')
  await a.rebuild('t', ['prs', 'merged']); expect(a.data.merged).toHaveLength(1)
  down = true; a.setUser('bob'); await a.rebuild('t', ['prs', 'merged'])
  expect(a.data.merged).toEqual([])
})
