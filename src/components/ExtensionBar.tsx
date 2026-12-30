import { useEffect, useState, type RefObject } from 'react'
import { desktop, type ExtensionAction } from '../lib/desktop'

type Props = {
  /** Le site affiché (`x:…`). */
  view: string
  /** Webview → onglet (App). */
  guests: RefObject<Map<number, string>>
}

/**
 * Les icônes des extensions du site affiché (#203), comme à côté de l'adresse d'un navigateur : un clic ouvre
 * sa fenêtre. L'appli donne les images et les compteurs ; rien n'est affiché sans extension à icône.
 */
export default function ExtensionBar({ view, guests }: Props) {
  const [items, setItems] = useState<{ guest: number; actions: ExtensionAction[] }>({ guest: 0, actions: [] })

  useEffect(() => {
    const api = desktop?.extensions
    if (!api || !desktop?.features?.includes('extension-store')) return
    let alive = true
    let retry: ReturnType<typeof setTimeout> | undefined
    const load = async (tries: number) => {
      clearTimeout(retry)
      // La dernière attachée : un site rechargé garde un temps l'ancienne.
      const guest = [...(guests.current ?? [])].filter(([, tab]) => `x:${tab}` === view).map(([id]) => id).sort((a, b) => b - a)[0]
      // La webview d'un site ouvert à l'instant n'est pas encore connue : quelques essais.
      if (guest === undefined) {
        if (tries > 0) retry = setTimeout(() => void load(tries - 1), 500)
        return
      }
      const r = await api({ action: 'toolbar', guest }).catch(() => null)
      if (alive) setItems({ guest, actions: r?.actions ?? [] })
    }
    setItems({ guest: 0, actions: [] })
    void load(20)
    const off = desktop.onExtensionsChange?.(() => void load(0))
    return () => {
      alive = false
      clearTimeout(retry)
      off?.()
    }
  }, [view, guests])

  if (!items.actions.length) return null
  return (
    <div className="ext-bar" aria-label="Extensions">
      {items.actions.map((a) => (
        <button
          key={a.id}
          type="button"
          className="icon-btn set-ext-icon"
          title={a.title}
          aria-label={a.badge ? `${a.title} (${a.badge})` : a.title}
          onClick={() => void desktop?.extensions?.({ action: 'activate', guest: items.guest, id: a.id })}
        >
          {a.icon ? <img src={a.icon} alt="" /> : a.name.slice(0, 1).toUpperCase()}
          {a.badge ? (
            <i className="set-ext-badge" style={a.color ? { background: a.color } : undefined}>
              {a.badge}
            </i>
          ) : null}
        </button>
      ))}
    </div>
  )
}
