/**
 * La zone « Messages » de la cloche (#204) : les notifications que les sites affichent, telles que l'appli les copie.
 * **En mémoire seulement** : ni stockage du navigateur, ni config, ni journal ; recharger homedash les oublie.
 */
import type { CustomTab } from '../types'
import { srcOf } from './customTabs'

export const MESSAGES_MAX = 30
/** Un site bavard ne chasse pas les autres. */
export const MESSAGES_PER_SITE = 5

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

const originOf = (url: string) => {
  try {
    return new URL(srcOf(url)).origin
  } catch {
    return ''
  }
}
const noWww = (origin: string) => origin.replace('://www.', '://')

/**
 * Le site d'un service worker : même connexion, même origine (schéma, hôte, port), au `www.` près. Jamais un voisin de
 * domaine (`a.github.io` n'est pas `b.github.io`). Deux sites de même origine : le premier.
 */
export function siteOfWorker<T extends Pick<CustomTab, 'url'>>(tabs: T[], origin: string, partition: string, partitionFor: (t: T) => string): T | undefined {
  if (!origin) return undefined
  const mine = tabs.filter((t) => partitionFor(t) === partition)
  return mine.find((t) => originOf(t.url) === origin) ?? mine.find((t) => noWww(originOf(t.url)) === noWww(origin))
}

/** Plus récent d'abord ; même site et même `tag` = remplacé, comme la notification du système. */
export function addMessage(list: SiteMessage[], next: SiteMessage): SiteMessage[] {
  const rest = next.tag ? list.filter((m) => m.tabId !== next.tabId || m.tag !== next.tag) : list
  let same = 0
  return [next, ...rest].filter((m) => m.tabId !== next.tabId || ++same <= MESSAGES_PER_SITE).slice(0, MESSAGES_MAX)
}
