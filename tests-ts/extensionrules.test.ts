/** Règles de sécurité des extensions (#203) : identifiants, adresses, appelant réel. */

import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const r = createRequire(import.meta.url)('../desktop/extension-rules.js')
const ID = 'eimadpbcbfnmbkopoojfekhnkhdbieeh'
const OTHER = 'aapbdbdomjkkjkaonfhkkikfgjllcleb'

describe('identifiants et versions', () => {
  it('refuse tout ce qui n’est pas un identifiant, dont les chemins', () => {
    expect(r.isStoreId(ID)).toBe(true)
    for (const bad of ['../victime', `../${ID}`, `${ID}/..`, ID.toUpperCase(), ID.slice(1), '', undefined, [ID]]) expect(r.isStoreId(bad)).toBe(false)
  })
  it('lit l’identifiant d’un lien du Store, https seulement', () => {
    expect(r.storeId(`https://chromewebstore.google.com/detail/dark-reader/${ID}?hl=fr`)).toBe(ID)
    expect(r.storeId(ID)).toBe(ID)
    expect(r.storeId(`http://chromewebstore.google.com/detail/x/${ID}`)).toBe('')
    expect(r.storeId(`https://chromewebstore.google.com.evil.com/detail/x/${ID}`)).toBe('')
  })
  it('n’accepte que les dossiers <version>_0', () => {
    expect(r.latestVersion(['4.9.2_0', '4.9.10_0', '99_1', '100', 'a3f2-uuid', '..'])).toBe('4.9.10_0')
    expect(r.latestVersion(['tmp'])).toBe('')
  })
})

describe('téléchargements', () => {
  it('https chez Google seulement', () => {
    for (const ok of ['https://clients2.google.com/service/update2/crx', 'https://update.googleapis.com/x', 'https://clients2.googleusercontent.com/crx/a'])
      expect(r.isGoogleHttps(ok)).toBe(true)
    for (const bad of ['http://clients2.google.com/x', 'https://google.com.evil.com/x', 'https://evilgoogle.com/', 'https://a@google.com/', 'file:///etc/passwd'])
      expect(r.isGoogleHttps(bad)).toBe(false)
  })
  it('vérifie aussi les redirections', async () => {
    const seen: string[] = []
    const fetch = r.googleOnly(async (url: string) => {
      seen.push(url)
      return new Response(null, { status: 302, headers: { location: 'http://evil.com/a.crx' } })
    })
    await expect(fetch('https://clients2.google.com/a')).rejects.toThrow('adresse refusée')
    expect(seen).toEqual(['https://clients2.google.com/a'])
  })
})

describe('appels chrome.*', () => {
  const call = (o: object) => r.refusedCall({ handler: 'tabs.query', args: [], caller: ID, claimed: ID, permissions: [], ...o })
  it('lit l’appelant chez Chromium', () => {
    expect(r.callerId({ type: 'service-worker', serviceWorker: { scope: `chrome-extension://${ID}/` } })).toBe(ID)
    expect(r.callerId({ type: 'frame', senderFrame: { origin: `chrome-extension://${ID}` } })).toBe(ID)
    expect(r.callerId({ type: 'frame', senderFrame: { origin: 'https://example.com' } })).toBe('')
    expect(r.callerId({ type: 'service-worker', serviceWorker: { scope: 'https://example.com/' } })).toBe('')
  })
  it('refuse un identifiant usurpé, les cookies sans permission, les adresses locales', () => {
    expect(call({})).toBe('')
    expect(call({ claimed: OTHER })).not.toBe('')
    expect(call({ caller: '', claimed: undefined })).not.toBe('')
    expect(call({ handler: 'cookies.getAll' })).not.toBe('')
    expect(call({ handler: 'cookies.getAll', permissions: ['cookies'] })).toBe('')
    for (const url of ['file:///etc/passwd', `chrome-extension://${OTHER}/a.html`, 'javascript:alert(1)'])
      expect(call({ handler: 'tabs.update', args: [1, { url }] })).not.toBe('')
    for (const url of ['https://example.com', 'options.html']) expect(call({ handler: 'windows.create', args: [{ url: [url] }] })).toBe('')
  })
})

describe('serveur de homedash', () => {
  it('reconnaît un fichier de Mes sites', () => {
    expect(r.isFileUrl('http://localhost:7777/api/file?path=~/a', 'http://localhost:7777')).toBe(true)
    expect(r.isFileUrl('http://localhost:7777/api/config', 'http://localhost:7777')).toBe(false)
    expect(r.isFileUrl('https://example.com/api/file', 'http://localhost:7777')).toBe(false)
  })
  it('interdit aux sites les adresses locales du serveur, et elles seules', () => {
    for (const url of ['http://localhost:24000/api/config', 'http://127.0.0.1:24000/', 'http://[::1]:7777/x', 'ws://localhost.:24000/', 'http://2130706433:7777/'])
      expect(r.isHomedashServer(url, [7777, 24000])).toBe(true)
    for (const url of ['http://localhost:3000/', 'https://example.com/', 'http://example.com:7777/']) expect(r.isHomedashServer(url, [7777, 24000])).toBe(false)
  })
})
