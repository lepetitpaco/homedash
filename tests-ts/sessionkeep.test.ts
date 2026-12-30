/** Connexions des sites d'une ouverture à l'autre (#201) : cookies de session datés, puis écrits sur disque. */

import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// desktop/session-keep.js est du CommonJS de l'appli : chargé tel quel, sans Electron.
const { KEEP_DAYS, cookieDetails, keepSession, keepSessions, keeper } = createRequire(import.meta.url)('../desktop/session-keep.js')

type Cookie = Record<string, unknown>

function fakeSession(cookies: Cookie[]) {
  const set: Cookie[] = []
  const calls: string[] = []
  return {
    set,
    calls,
    flushStorageData: () => calls.push('storage'),
    cookies: {
      get: async () => cookies,
      set: async (d: Cookie) => {
        if (d.name === 'refuse') throw new Error('refusé')
        calls.push('set')
        set.push(d)
      },
      flushStore: async () => {
        calls.push('flush')
      },
    },
  }
}

const SESSION = { name: 'sid', value: 'v', domain: 'app.test', hostOnly: true, path: '/', secure: true, httpOnly: true, session: true, sameSite: 'lax' }

describe('connexions des sites à la fermeture', () => {
  it('un cookie de session reçoit une date, les autres ne sont pas touchés ; tout est écrit', async () => {
    const s = fakeSession([{ ...SESSION, name: 'refuse' }, SESSION, { name: 'long', value: 'x', domain: '.app.test', session: false, expirationDate: 4e9 }])
    await keepSession(s, 1_000_000)
    expect(s.set).toEqual([
      { url: 'https://app.test/', name: 'sid', value: 'v', path: '/', secure: true, httpOnly: true, sameSite: 'lax', expirationDate: 1000 + KEEP_DAYS * 86400 },
    ])
    expect(s.calls).toEqual(['storage', 'set', 'flush'])
  })
  it('cookie de domaine : le domaine est gardé ; cookie d’hôte : aucun domaine', () => {
    expect(cookieDetails({ ...SESSION, domain: '.app.test', hostOnly: false })).toMatchObject({ url: 'https://app.test/', domain: '.app.test' })
    expect(cookieDetails(SESSION)).not.toHaveProperty('domain')
    expect(cookieDetails({ ...SESSION, sameSite: 'unspecified', secure: false })).toMatchObject({ url: 'http://app.test/' })
    expect(cookieDetails({ ...SESSION, sameSite: 'unspecified' })).toMatchObject({ sameSite: 'unspecified' })
    expect(cookieDetails({ ...SESSION, sameSite: undefined })).toMatchObject({ sameSite: 'unspecified' })
  })
  it('une session qui ne répond pas ne bloque pas la fermeture', async () => {
    const stuck = { cookies: { get: () => new Promise(() => {}) }, flushStorageData: () => {} }
    const ok = fakeSession([SESSION])
    await keepSessions([stuck, ok], 50)
    expect(ok.calls).toContain('flush')
  })
  it('demandes rapprochées : jamais deux passages à la fois, un seul de plus ensuite', async () => {
    const s = fakeSession([SESSION])
    const run = keeper(() => [s])
    await Promise.all([run(), run(), run()])
    expect(s.calls.filter((c) => c === 'flush')).toHaveLength(2)
  })
})
