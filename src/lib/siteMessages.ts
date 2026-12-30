/**
 * La zone « Messages » de la cloche (#204) : les notifications que les sites affichent, telles que l'appli les copie.
 * **En mémoire seulement** : ni stockage du navigateur, ni config, ni journal ; recharger homedash les oublie.
 */
import type { CustomTab } from '../types'
import { hostOf } from './customTabs'

export const MESSAGES_MAX = 30

export type SiteNotification = {
  /** Webview d'origine ; absent pour un service worker (`origin` et `partition` disent alors d'où il vient). */
  id?: number
  partition?: string
  origin?: string
  title: string
  body: string
  tag: string
}

export type SiteMessage = { key: number; tabId: string; title: string; body: string; tag: string; ts: number }

/** Les messages d'un site s'affichent-ils ? Coupé avec ses notifications, ou pour la cloche seulement. */
export const messagesOn = (t: Pick<CustomTab, 'notify' | 'bellMessages'>): boolean => t.notify !== false && t.bellMessages !== false

const bare = (url: string) => hostOf(url).replace(/^www\./, '')
const domain = (host: string) => host.split('.').slice(-2).join('.')

/**
 * Le site d'un service worker : même connexion, même hôte ; à défaut le seul site du même domaine.
 * Deux sites à la même adresse sur la même connexion : le premier.
 */
export function siteOfWorker<T extends Pick<CustomTab, 'url'>>(tabs: T[], origin: string, partition: string, partitionFor: (t: T) => string): T | undefined {
  const host = bare(origin)
  if (!host) return undefined
  const mine = tabs.filter((t) => partitionFor(t) === partition)
  const exact = mine.find((t) => bare(t.url) === host)
  if (exact) return exact
  const near = mine.filter((t) => domain(bare(t.url)) === domain(host))
  return near.length === 1 ? near[0] : undefined
}

/** Plus récent d'abord ; même site et même `tag` = remplacé, comme la notification du système. */
export function addMessage(list: SiteMessage[], next: SiteMessage): SiteMessage[] {
  const rest = next.tag ? list.filter((m) => m.tabId !== next.tabId || m.tag !== next.tag) : list
  return [next, ...rest].slice(0, MESSAGES_MAX)
}
