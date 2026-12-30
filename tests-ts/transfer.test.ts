/** Sauvegardes et transfert (#201) : aperçu des deux formats, anciens fichiers, sauvegarde auto seulement si ça change. */

import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'

import * as backup from '../server/backup.ts'
import * as fullexport from '../server/fullexport.ts'
import * as store from '../server/store.ts'
import { fileKind, previewSections } from '../src/lib/importPreview.ts'

const CONFIG = {
  title: 'chez moi',
  groups: [{ name: 'Liens', links: [{ name: 'A', url: 'https://a.test' }] }],
  tabSessions: [{ id: 'pro', name: 'Pro' }],
  tabs: [
    { id: 'gm', label: 'Gmail', url: 'https://mail.google.com' },
    { id: 'pro', label: 'Suivi', url: 'https://suivi.test', session: 'pro' },
    { id: 'dc', label: 'Discord', url: 'https://discord.com/app' },
    { id: 'no', label: 'Jamais', url: 'https://jamais.test' },
    { id: 'file', label: 'Fichier', url: 'http://localhost:7777/api/file?p=x' },
  ],
  github_accounts: [{ id: 'main', label: 'Perso', me: 'p' }, { id: 'work', label: 'Boulot', repos: ['o/r'] }, { id: 'vide', label: 'Vide', repos: [] }],
}
const c = (domain: string) => ({ name: 'k', value: 'secret-cookie', domain, path: '/' })
const COOKIES = {
  'persist:homedash-tabs': [c('.google.com'), c('discord.com'), c('.publicite.test'), c('.suivi.test')],
  'persist:homedash-tabs-pro': [c('login.suivi.test')],
}

beforeEach(() => {
  fs.rmSync(path.join(store.DATA_DIR(), 'backups'), { recursive: true, force: true })
  store.write(store.CONFIG, CONFIG)
  store.write(store.NOTES, [{ id: 'n1', text: 'note' }])
  store.write(store.USAGE, {})
  store.write(store.SECRETS, { github_tokens: { main: 'ghp_secret' }, trello: { api_key: 'cle-trello', token: 'jeton-trello' } }, 0o600)
})

const sealed = () => fullexport.open(fullexport.seal(fullexport.collect(COOKIES, '2.0.0'), 'motdepasse'), 'motdepasse')

describe('aperçu', () => {
  it('ne compte que les sites de la barre, et voit Trello', () => {
    const sum = fullexport.summary(sealed())
    expect(sum).toMatchObject({ kind: 'full', trello: true, basecamp: false, github_tokens: 1, cookie_sites: 2 })
    expect(sum.sites_without).toEqual(['Discord', 'Jamais'])
    expect(sum.github_missing).toEqual(['Boulot'])
    for (const secret of ['ghp_secret', 'cle-trello', 'jeton-trello', 'secret-cookie']) expect(JSON.stringify(sum)).not.toContain(secret)
    const text = JSON.stringify(previewSections(sum as never, true))
    expect(text).toContain('Connexions : GitHub (1 jeton), Trello')
    expect(text).toContain('Cookies de 2 sites de la barre')
    expect(text).toContain('Sites sans connexion dans le fichier : Discord, Jamais')
  })
  it('un service connecté ici mais absent du fichier est signalé', () => {
    const payload = sealed()
    payload.secrets = {}
    const text = JSON.stringify(previewSections(fullexport.summary(payload) as never, false))
    expect(text).toContain('Trello : connecté ici, absent du fichier')
    expect(text).toContain("appli de bureau")
  })
  it('sauvegarde .json : mêmes listes, jetons et connexions de la machine gardés', () => {
    const file = JSON.stringify(backup.bundle())
    expect(fileKind(file)).toBe('simple')
    const sum = fullexport.summaryOfBackup(fullexport.asBackup(file))
    expect(sum).toMatchObject({ kind: 'simple', links: 1, tabs: 5, notes: 1 })
    expect(JSON.stringify(previewSections(sum as never, true))).toContain('ne bougent pas')
    expect(() => fullexport.summaryOfBackup({ homedash_backup: 1, files: {} })).toThrow(RangeError)
  })
  it('le format se reconnaît au contenu', () => {
    expect(fileKind(fullexport.seal(fullexport.collect({}, '2.0.0'), 'motdepasse'))).toBe('full')
    expect(fileKind('pas du json')).toBeNull()
    expect(fileKind('{"groups":[]}')).toBeNull()
    expect(fullexport.asBackup('pas du json')).toBeNull()
  })
})

describe('jetons GitHub et sous-domaines', () => {
  it('un jeton connecté ici et absent du fichier est signalé, une seule fois', () => {
    const payload = sealed()
    payload.secrets = {}
    const sum = fullexport.summary(payload)
    expect(sum.github_lost).toEqual(['Perso'])
    expect(sum.github_missing).toEqual(['Boulot'])
    expect(JSON.stringify(previewSections(sum as never, true))).toContain('GitHub : connecté ici, absent du fichier : Perso')
  })
  it('l’ancien jeton unique compte pour le premier compte', () => {
    const payload = sealed()
    payload.secrets = { github_token: 'ancien' }
    expect(fullexport.summary(payload)).toMatchObject({ github_tokens: 1, github_lost: [], github_missing: ['Boulot'] })
  })
  it('sous-domaines : un Discord bêta reste à reconnecter, un site *.localhost ne compte pas', () => {
    const payload = sealed()
    ;(payload.files.config as any).tabs = [
      { id: 'a', label: 'Canary', url: 'https://canary.discord.com' },
      { id: 'b', label: 'Local', url: 'http://outil.localhost:3000' },
    ]
    expect(fullexport.summary(payload).sites_without).toEqual(['Canary'])
  })
})

describe('anciens fichiers', () => {
  const OLD_CONFIG = { groups: [{ name: 'Vieux', links: [{ name: 'B', url: 'https://b.test' }] }] }
  it('une sauvegarde sans notes ni compteurs ni date se restaure', () => {
    const old = { homedash_backup: 1, files: { config: OLD_CONFIG } }
    expect(fullexport.summaryOfBackup(old)).toMatchObject({ links: 1, tabs: 0, notes: 0 })
    backup.restore(old)
    expect(store.read<any>(store.CONFIG, {}).groups[0].name).toBe('Vieux')
    expect(store.read<any>(store.NOTES, [])).toHaveLength(1)
  })
  it('un export sans Trello, ni comptes, ni cookies s’importe', () => {
    const old = { homedash_full: 1, created: 1, version: '2.0.0', files: { config: OLD_CONFIG }, secrets: { github_token: 'ancien' }, cookies: {} }
    const payload = fullexport.open(fullexport.seal(old as never, 'motdepasse'), 'motdepasse')
    expect(fullexport.summary(payload)).toMatchObject({ links: 1, trello: false, cookie_sites: 0, sites_without: [] })
    fullexport.apply(payload, { settings: true, secrets: true, cookies: true })
    expect(store.read<any>(store.CONFIG, {}).groups[0].name).toBe('Vieux')
    expect(store.readSecret('github_token')).toBe('ancien')
  })
})

describe('sauvegarde automatique', () => {
  /** La dernière automatique a plus d'un jour. */
  const age = () => {
    for (const b of backup.listing()) {
      const then = new Date(Date.now() - 2 * 86400_000)
      fs.utimesSync(path.join(backup.dir(), b.name), then, then)
    }
  }
  const autos = () => backup.listing().length

  it('rien de neuf : pas de copie de plus ; les compteurs et les adresses des vues Flux ne comptent pas', () => {
    store.write(store.CONFIG, { ...CONFIG, splitViews: [{ id: 'sv', name: 'Flux', last: [null] }] })
    backup.autoOnce()
    expect(autos()).toBe(1)
    age()
    backup.autoOnce()
    store.write(store.USAGE, { a: { count: 3, last: 1 } })
    store.write(store.CONFIG, { splitViews: [{ last: ['https://a.test/page'], name: 'Flux', id: 'sv' }], ...CONFIG })
    backup.autoOnce()
    expect(autos()).toBe(1)
  })
  it('une note ou un réglage qui change : une nouvelle', () => {
    backup.autoOnce()
    age()
    store.write(store.NOTES, [{ id: 'n1', text: 'autre' }])
    backup.autoOnce()
    expect(autos()).toBe(2)
    age()
    store.write(store.CONFIG, { ...CONFIG, title: 'neuf' })
    backup.autoOnce()
    expect(autos()).toBe(3)
  })
  it('dernière sauvegarde illisible : on en refait une', () => {
    backup.autoOnce()
    fs.writeFileSync(path.join(backup.dir(), backup.listing()[0].name), '{')
    age() // après l'écriture, qui remet la date à maintenant
    backup.autoOnce()
    expect(autos()).toBe(2)
  })
})
