import { hasSiteNotifications } from '../lib/desktop'
import { messagesOn } from '../lib/siteMessages'
import type { CustomTab } from '../types'
import SiteIcon, { isImageIcon } from './SiteIcon'

/** Réglages → Notifications → « Messages des sites » (#204) : quels sites écrivent dans la cloche. */
export default function SetSiteMessages({ tabs, onChange }: { tabs: CustomTab[]; onChange: (next: CustomTab[]) => void }) {
  // Sites intégrés dont les notifications ne sont pas coupées : les autres n'en donnent aucune.
  const sites = tabs.filter((t) => t.embed && t.notify !== false)
  if (!hasSiteNotifications) return <p className="set-state">Dans l’appli de bureau seulement : un navigateur ne laisse pas lire les notifications des sites.</p>
  if (!sites.length) return <p className="set-state">Aucun site avec des notifications dans <em>Mes sites</em>.</p>
  const set = (id: string, on: boolean) => onChange(tabs.map((t) => (t.id === id ? { ...t, bellMessages: on ? undefined : false } : t)))
  return (
    <div className="set-bell-kinds">
      {sites.map((t) => [
        <span key={`${t.id}-l`}>
          <span className="set-bell-icon" aria-hidden="true">
            {isImageIcon(t.icon) ? <SiteIcon url={t.url} name={t.label} image={t.icon} /> : t.icon || <SiteIcon url={t.url} name={t.label} />}
          </span>
          {t.label}
        </span>,
        <span key={`${t.id}-c`} className="xs-seg" role="radiogroup" aria-label={t.label}>
          {[true, false].map((on) => (
            <button key={String(on)} type="button" role="radio" aria-checked={messagesOn(t) === on} className={messagesOn(t) === on ? 'is-on' : ''} onClick={() => set(t.id, on)}>
              {on ? 'Dans la cloche' : 'Coupé'}
            </button>
          ))}
        </span>,
      ])}
    </div>
  )
}
