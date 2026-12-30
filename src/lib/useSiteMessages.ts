/** Les messages des sites pour la cloche (#204), gardés dans l'état de la page : voir `siteMessages.ts`. */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { sessionOf } from './customTabs'
import { desktop, partitionOf } from './desktop'
import { addMessage, messagesOn, siteOfWorker, type SiteMessage } from './siteMessages'
import type { CustomTab, TabSession } from '../types'

export function useSiteMessages(tabs: CustomTab[], guestTab: RefObject<Map<number, string>>, sessions: TabSession[]) {
  const [list, setList] = useState<SiteMessage[]>([])
  const seq = useRef(0)
  // l'abonnement ne se refait pas à chaque rendu : les sites et comptes du moment passent par une ref
  const now = useRef({ tabs, sessions })
  now.current = { tabs, sessions }

  useEffect(
    () =>
      desktop?.onSiteNotification?.((n) => {
        const { tabs, sessions } = now.current
        const tab =
          n.id !== undefined
            ? tabs.find((t) => t.id === guestTab.current?.get(n.id as number)) // une copie de vue Flux n'y est pas
            : siteOfWorker(tabs, n.origin ?? '', n.partition ?? '', (t) => partitionOf(sessionOf(t, sessions)?.id))
        if (!tab || !messagesOn(tab)) return
        const key = ++seq.current
        setList((l) => addMessage(l, { key, tabId: tab.id, title: n.title, body: n.body, tag: n.tag, ts: Date.now() / 1000 }))
      }),
    [guestTab],
  )

  const messages = useMemo(
    () => list.flatMap((m) => {
      const tab = tabs.find((t) => t.id === m.tabId)
      return tab && messagesOn(tab) ? [{ ...m, tab }] : []
    }),
    [list, tabs],
  )
  const drop = useCallback((key: number) => setList((l) => l.filter((m) => m.key !== key)), [])
  const clear = useCallback(() => setList([]), [])
  return { messages, drop, clear }
}
