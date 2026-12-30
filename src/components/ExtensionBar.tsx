import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { desktop, type ExtensionAction, type ExtensionInfo } from '../lib/desktop'
import ContextMenu, { type MenuState } from './ContextMenu'

type Props = {
  /** Le site affiché (`x:…`), `null` ailleurs. */
  view: string | null
  /** Webview → onglet (App). */
  guests: RefObject<Map<number, string>>
  /** « Gérer les extensions » : Réglages → Mes sites. */
  onManage: () => void
}

/**
 * Les extensions dans la barre du haut (#203), comme à côté de l'adresse d'un navigateur : les icônes de celles
 * du site affiché, et le bouton 🧩 qui les liste toutes. Rien tant qu'aucune n'est installée.
 */
export default function ExtensionBar({ view, guests, onManage }: Props) {
  const [items, setItems] = useState<{ guest: number; actions: ExtensionAction[] }>({ guest: 0, actions: [] })
  const [list, setList] = useState<ExtensionInfo[]>([])
  const [menu, setMenu] = useState<MenuState | null>(null)
  // Recliquer 🧩 ferme le menu : l'appui l'a déjà fermé quand le clic arrive.
  const closedAt = useRef(0)
  const closeMenu = useCallback(() => {
    closedAt.current = Date.now()
    setMenu(null)
  }, [])
  const available = !!desktop?.extensions && !!desktop.features?.includes('extension-store')

  useEffect(() => {
    if (!available) return
    let alive = true
    const load = () =>
      void desktop?.extensions?.({ action: 'list' }).then((r) => alive && r && setList(r.list)).catch(() => undefined)
    load()
    const off = desktop?.onExtensionsChange?.(load)
    return () => {
      alive = false
      off?.()
    }
  }, [available])

  useEffect(() => {
    const api = desktop?.extensions
    setItems({ guest: 0, actions: [] })
    setMenu(null)
    if (!api || !available || !view) return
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
    void load(20)
    const off = desktop?.onExtensionsChange?.(() => void load(0))
    return () => {
      alive = false
      clearTimeout(retry)
      off?.()
    }
  }, [view, guests, available])

  const activate = (id: string) => void desktop?.extensions?.({ action: 'activate', guest: items.guest, id })
  const settings = (id: string) =>
    void desktop?.extensions?.({ action: 'settings', id }).then((r) => {
      // La raison s'affiche dans Réglages.
      if (r?.error) onManage()
    })

  const openMenu = (button: HTMLElement) => {
    if (Date.now() - closedAt.current < 300) return
    const r = button.getBoundingClientRect()
    setMenu({
      x: r.left,
      y: r.bottom + 6,
      title: 'Extensions',
      items: [
        ...list.map((x) => ({
          label: x.name,
          icon: x.icon ? <img className="ext-menu-icon" src={x.icon} alt="" /> : '🧩',
          chips: [
            ...(items.actions.some((a) => a.id === x.id) ? [{ label: 'Ouvrir', onSelect: () => activate(x.id) }] : []),
            ...(x.settings && !x.error ? [{ label: '⚙ Réglages', onSelect: () => settings(x.id) }] : []),
          ],
        })),
        { sep: true as const },
        { label: 'Gérer les extensions', icon: '🛠', onSelect: onManage },
        { label: 'Chrome Web Store', icon: '＋', onSelect: () => void desktop?.extensions?.({ action: 'store' }) },
      ],
    })
  }

  if (!list.length) return null
  return (
    <div className="ext-bar" aria-label="Extensions">
      {items.actions.map((a) => (
        <button
          key={a.id}
          type="button"
          className="icon-btn set-ext-icon"
          title={a.title}
          aria-label={a.badge ? `${a.title} (${a.badge})` : a.title}
          onClick={() => activate(a.id)}
        >
          {a.icon ? <img src={a.icon} alt="" /> : a.name.slice(0, 1).toUpperCase()}
          {a.badge ? (
            <i className="set-ext-badge" style={a.color ? { background: a.color } : undefined}>
              {a.badge}
            </i>
          ) : null}
        </button>
      ))}
      <button
        type="button"
        className="icon-btn"
        title="Extensions"
        aria-label="Extensions"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={(e) => (menu ? closeMenu() : openMenu(e.currentTarget))}
      >
        🧩
      </button>
      {createPortal(<ContextMenu state={menu} onClose={closeMenu} />, document.body)}
    </div>
  )
}
