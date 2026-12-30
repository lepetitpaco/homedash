/** « Ignorer » une ligne « À faire » (#204) : retenu dans le navigateur, et seulement tant que son état ne change pas. */
import { useCallback, useState } from 'react'

const KEY = 'homedash:todo-ignored'
const MAX = 200

export type Ignorable = { id: string; state: string }
export type Ignored = Record<string, string>

/** La ligne d'une notification Basecamp ou Trello non lue : un nouveau message la fait revenir. */
export const unreadLine = (source: 'bc' | 'tr', n: { id: string | number; ts?: number | null; unread_count?: number }): Ignorable => ({
  id: `${source}:unread:${n.id}`,
  state: `${n.ts ?? ''}:${n.unread_count ?? ''}`,
})

export const isIgnored = (line: Ignorable, ignored: Ignored): boolean => ignored[line.id] === line.state

/** Borné : les plus anciennes sortent. */
export function withIgnored(ignored: Ignored, line: Ignorable): Ignored {
  const { [line.id]: _old, ...rest } = ignored
  return Object.fromEntries([...Object.entries(rest), [line.id, line.state]].slice(-MAX))
}

function read(): Ignored {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}') as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Ignored) : {}
  } catch {
    return {}
  }
}

function write(v: Ignored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    /* stockage indisponible : valable jusqu'au rechargement */
  }
}

export function useIgnored() {
  const [ignored, setIgnored] = useState<Ignored>(read)
  const ignore = useCallback((line: Ignorable) => {
    setIgnored((cur) => {
      const next = withIgnored(cur, line)
      write(next)
      return next
    })
  }, [])
  const restore = useCallback(() => {
    write({})
    setIgnored({})
  }, [])
  return { ignored, ignore, restore }
}
