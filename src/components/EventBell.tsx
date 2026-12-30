import { useCallback, useEffect, useRef, useState } from 'react'
import { useDismiss } from '../hooks/useDismiss'
import type { BcData } from '../lib/basecamp'
import type { TrData } from '../lib/trello'
import { hhmm, type HdEvent, type InApp, type TodoLine } from '../lib/events'
import { agoShort } from '../lib/local'
import { notifState, toggleNotifications, type NotifState } from '../lib/notifications'
import { confirmDialog } from './ConfirmHost'
import { EventRow } from './EventFeed'
import { activityOf, groupEvents, levelOf, othersOf, titleOf, type BellPrefs } from '../lib/bellPrefs'
import type { SiteMessage } from '../lib/siteMessages'
import { isIgnored, unreadLine, type Ignorable, type Ignored } from '../lib/todoIgnore'
import type { CustomTab } from '../types'

const SHOWN = 20

/** Une ligne et son « Ignorer » (à côté, pas dedans : la ligne est elle-même un bouton ou un lien). */
function Ignoring({ children, onIgnore }: { children: React.ReactNode; onIgnore: () => void }) {
  return (
    <div className="bell-todo">
      {children}
      <button className="bell-ignore" onClick={onIgnore} title="La retirer jusqu'à ce que son état change">
        Ignorer
      </button>
    </div>
  )
}

/** Une ligne « À faire » : même rangée que le journal, sans heure (c'est un état, pas un moment). */
function TodoRow({ line: t, quiet, showAccount, onHere, onOut }: { line: TodoLine; quiet: boolean; showAccount: boolean; onHere?: () => void; onOut: () => void }) {
  const cls = `ev-row is-todo is-${t.level}${quiet ? ' is-quiet' : ''}`
  const inner = (
    <div className="ev-main">
      <div className="ev-title">
        {showAccount && t.account ? <span className="ev-account">{t.account}</span> : null}
        {t.title}
      </div>
      {t.body ? <div className="ev-body">{t.body}</div> : null}
    </div>
  )
  if (onHere)
    return (
      <button className={cls} onClick={onHere} title={t.source === 'local' ? "Ouvrir l'onglet Local" : 'Ouvrir dans homedash'}>
        {inner}
      </button>
    )
  if (!t.url) return <div className={cls}>{inner}</div>
  return (
    <a className={cls} href={t.url} target="_blank" rel="noreferrer" title={t.url} onClick={onOut}>
      {inner}
    </a>
  )
}

/** Notifs Basecamp : une icône par rubrique. */
const BC_ICON: Record<string, string> = {
  inbox: '📥',
  chats: '💬',
  pings: '💬',
  mentions: '@',
  bubbles: '🫧',
}

type Filter = 'all' | 'code' | 'basecamp' | 'trello'
const CODE_SOURCES = new Set(['github', 'local'])

const NOTIF_LABEL: Record<NotifState, string> = {
  unsupported: 'non supportées par ce navigateur',
  insecure: 'indisponibles à cette adresse : ouvre homedash par localhost',
  denied: 'bloquées dans le navigateur',
  default: 'désactivées',
  muted: 'en sourdine',
  on: 'actives',
}

/**
 * Une seule cloche, trois zones (#204) :
 *  · **À faire** : ce qui attend une action maintenant (CI en échec, revue demandée, Renovate KO, rapport à publier,
 *    branches à nettoyer, notifs Basecamp / Trello non lues), d'après l'état courant : la ligne part quand c'est réglé.
 *    Seule zone comptée ;
 *  · **Messages** : les notifications des sites (appli de bureau), en mémoire seulement ;
 *  · **Activité** : ce qui est simplement arrivé (journal), une PR = une ligne. Jamais comptée.
 * Ouvrir la cloche marque l'activité comme lue ; le repère « nouveau » est figé à l'ouverture.
 */
type Message = SiteMessage & { tab: CustomTab }

export default function EventBell({
  events,
  todo,
  todoErrors,
  ignored,
  onIgnore,
  onRestore,
  count,
  latest,
  prefs,
  messages,
  onOpenMessage,
  onClearMessages,
  seen,
  error,
  onOpen,
  onShowAll,
  onClear,
  inApp,
  basecamp,
  onOpenBasecamp,
  trello,
  onOpenTrello,
}: {
  /** Basecamp connecté : ses notifs non lues dans la même cloche. */
  basecamp?: BcData | null
  /** « Mes tâches → » : l'onglet Basecamp. */
  onOpenBasecamp?: () => void
  /** Trello connecté : ses notifs non lues dans la même cloche. */
  trello?: TrData | null
  /** « Mes cartes → » : l'onglet Trello. */
  onOpenTrello?: () => void
  events: HdEvent[]
  todo: TodoLine[]
  todoErrors: string[]
  ignored: Ignored
  onIgnore: (line: Ignorable) => void
  onRestore: () => void
  /** Le compteur : « À faire » seulement. */
  count: number
  /** `seq` du plus récent : panneau ouvert, ce qui arrive est lu. */
  latest: number
  prefs: BellPrefs | undefined
  messages: Message[]
  onOpenMessage: (m: Message) => void
  onClearMessages: () => void
  seen: number
  error: string | null
  /** Appelé à l'ouverture et à chaque nouvel événement panneau ouvert : marque comme lu. */
  onOpen: () => void
  onShowAll: () => void
  onClear: () => void
  inApp: InApp
}) {
  const [open, setOpen] = useState(false)
  const [mark, setMark] = useState(seen)
  const [notif, setNotif] = useState<NotifState>('default')
  const [filter, setFilter] = useState<Filter>('all')
  const bc = basecamp?.enabled ? basecamp : null
  const tr = trello?.enabled ? trello : null
  // « Masqué » vaut aussi pour les non lues en direct.
  const bcAll = bc && levelOf(prefs, 'bc-notif') !== 'hide' ? bc.unreads : []
  const trAll = tr && levelOf(prefs, 'tr-notif') !== 'hide' ? tr.unreads : []
  const wrap = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])

  const toggle = () => {
    if (!open) {
      setMark(seen)
      setNotif(notifState()) // la permission a pu changer dans un autre onglet
    }
    setOpen(!open)
  }

  // Panneau ouvert = lu, y compris ce qui arrive pendant qu'on le regarde.
  useEffect(() => {
    if (open) onOpen()
  }, [open, latest, onOpen])

  useDismiss(open, wrap, close)

  const multiAccount = new Set(events.map((ev) => ev.account).filter(Boolean)).size > 1
  // Une notif encore non lue est en tête : sa ligne du journal ne la répète pas.
  const unreadTags = new Set([
    ...(bc?.unreads ?? []).map((n) => `bc:notif:${n.id}`),
    ...(tr?.unreads ?? []).map((n) => `tr:notif:${n.id}`),
  ])
  const inFilter = (source: string) => (filter === 'all' ? true : filter === 'code' ? CODE_SOURCES.has(source) : source === filter)
  const journal = activityOf(events, todo).filter((e) => !unreadTags.has(e.tag) && inFilter(e.source))
  // Une version Renovate sur six repos = une ligne (issue #131).
  const groups = groupEvents(journal)
  const shown = groups.slice(0, SHOWN)
  const wanted = (l: Ignorable) => !isIgnored(l, ignored)
  const kept = todo.filter(wanted)
  const bcKept = bcAll.filter((n) => wanted(unreadLine('bc', n)))
  const trKept = trAll.filter((n) => wanted(unreadLine('tr', n)))
  const lines = kept.filter((t) => inFilter(t.source))
  const unreads = filter === 'all' || filter === 'basecamp' ? bcKept : []
  const trUnreads = filter === 'all' || filter === 'trello' ? trKept : []
  const toDo = lines.length + unreads.length + trUnreads.length
  const hidden = todo.length - kept.length + (bcAll.length - bcKept.length) + (trAll.length - trKept.length)
  const codeTodo = kept.filter((t) => CODE_SOURCES.has(t.source)).length
  const codeErrors = filter === 'all' || filter === 'code' ? todoErrors : []
  const blocked = notif === 'unsupported' || notif === 'insecure' || notif === 'denied'
  const go = (fn: () => void) => () => {
    setOpen(false)
    fn()
  }

  return (
    <div className="bell" ref={wrap}>
      <button
        className={`icon-btn bell-btn${open ? ' is-open' : ''}`}
        onClick={toggle}
        title={[count ? `${count} à faire` : '', messages.length ? `${messages.length} message(s)` : ''].filter(Boolean).join(' · ') || 'Notifications'}
        aria-label="Notifications"
        aria-expanded={open}
      >
        🔔
        {count ? <span className="bell-badge">{count > 99 ? '99+' : count}</span> : null}
      </button>

      {open ? (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            {bc || tr ? (
              <span className="bell-filters" role="radiogroup">
                {(
                  [
                    ['all', 'Tout'],
                    ['code', `GitHub & Local${codeTodo ? ` · ${codeTodo}` : ''}`],
                    ...(bc ? [['basecamp', `🏕 Basecamp${bcKept.length ? ` · ${bcKept.length}` : ''}`] as const] : []),
                    ...(tr ? [['trello', `📋 Trello${trKept.length ? ` · ${trKept.length}` : ''}`] as const] : []),
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    role="radio"
                    aria-checked={filter === id}
                    className={`bell-filter${filter === id ? ' is-on' : ''}`}
                    onClick={() => setFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </span>
            ) : null}
            <span className="set-spacer" />
            {events.length > 0 ? (
              <button
                className="bell-link"
                title="Vider le journal — les événements ne sont pas reconstituables"
                onClick={go(() => {
                  void confirmDialog({
                    title: `Vider le journal (${events.length} événements) ?`,
                    body: "Les événements passés ne sont pas reconstituables. Les prochains s'y inscriront normalement.",
                    confirmLabel: 'Vider',
                    danger: true,
                  }).then((ok) => ok && onClear())
                })}
              >
                vider
              </button>
            ) : null}
            <button className="bell-link" onClick={go(onShowAll)}>
              Tout voir →
            </button>
          </div>

          <div className="bell-list">
            {filter === 'basecamp' && onOpenBasecamp ? (
              <div className="bell-section">
                🏕 Basecamp
                <span className="set-spacer" />
                <button className="bell-link" onClick={go(onOpenBasecamp)}>
                  Mes tâches →
                </button>
              </div>
            ) : null}
            {filter === 'trello' && onOpenTrello ? (
              <div className="bell-section">
                📋 Trello
                <span className="set-spacer" />
                <button className="bell-link" onClick={go(onOpenTrello)}>
                  Mes cartes →
                </button>
              </div>
            ) : null}
            {bc?.error && (filter === 'all' || filter === 'basecamp') ? <p className="gh-empty">⚠ {bc.error}</p> : null}
            {tr?.error && (filter === 'all' || filter === 'trello') ? <p className="gh-empty">⚠ {tr.error}</p> : null}
            {error ? <p className="gh-empty">✗ journal illisible : {error}</p> : null}
            <div className="bell-section">
              À faire{toDo ? ` · ${toDo}` : ''}
              {hidden ? (
                <>
                  <span className="set-spacer" />
                  <button className="bell-link" onClick={onRestore}>
                    réafficher les ignorées ({hidden})
                  </button>
                </>
              ) : null}
            </div>
            {codeErrors.map((why) => (
              <p key={why} className="bell-warn">⚠ GitHub illisible : {why}. La liste ci-dessous date de la dernière lecture.</p>
            ))}
            {!toDo && !codeErrors.length ? <p className="bell-none">Rien à faire.</p> : null}
            {lines.map((t) => {
              const e = { ...t, seq: 0, ts: 0, tag: t.id, sticky: false }
              const here = inApp(e)
              return (
                <Ignoring key={t.id} onIgnore={() => onIgnore(t)}>
                  <TodoRow line={t} quiet={levelOf(prefs, t.kind) === 'quiet'} showAccount={multiAccount} onHere={here && go(here)} onOut={close} />
                </Ignoring>
              )
            })}
            {unreads.map((n) => (
              <Ignoring key={n.id} onIgnore={() => onIgnore(unreadLine('bc', n))}>
              <a
                className="ev-row is-info is-unread"
                href={n.url}
                target="_blank"
                rel="noreferrer"
                title={n.excerpt || n.title}
                onClick={() => setOpen(false)}
              >
                <time className="ev-time">{n.ts ? agoShort(n.ts).replace('il y a ', '') : ''}</time>
                <div className="ev-main">
                  <div className="ev-title">
                    <span aria-hidden="true">{BC_ICON[n.section] ?? '🏕'} </span>
                    {n.title}
                    {n.unread_count > 1 ? <span className="bc-notif-count"> · {n.unread_count}</span> : null}
                    <span className="ev-unread">non lue</span>
                  </div>
                  <div className="ev-body">
                    {[n.project, n.creator && n.excerpt ? `${n.creator} — ${n.excerpt}` : n.creator || n.excerpt]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
              </a>
              </Ignoring>
            ))}
            {trUnreads.map((n) => (
              <Ignoring key={`tr:${n.id}`} onIgnore={() => onIgnore(unreadLine('tr', n))}>
              <a
                className="ev-row is-info is-unread"
                href={n.url}
                target="_blank"
                rel="noreferrer"
                title={n.excerpt || n.title}
                onClick={() => setOpen(false)}
              >
                <time className="ev-time">{n.ts ? agoShort(n.ts).replace('il y a ', '') : ''}</time>
                <div className="ev-main">
                  <div className="ev-title">
                    <span aria-hidden="true">📋 </span>
                    {n.title}
                    <span className="ev-unread">non lue</span>
                  </div>
                  <div className="ev-body">
                    {[n.board, n.creator && n.excerpt ? `${n.creator} — ${n.excerpt}` : n.creator || n.excerpt]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
              </a>
              </Ignoring>
            ))}
            {messages.length && filter === 'all' ? (
              <>
                <div className="bell-section">
                  Messages · {messages.length}
                  <span className="set-spacer" />
                  <button className="bell-link" onClick={onClearMessages} title="Retirer ces messages d'ici (rien ne change dans les sites)">
                    effacer
                  </button>
                </div>
                {messages.map((m) => (
                  <button key={m.key} className="ev-row is-info" onClick={go(() => onOpenMessage(m))} title={`Ouvrir ${m.tab.label}`}>
                    <time className="ev-time">{hhmm(m.ts)}</time>
                    <div className="ev-main">
                      <div className="ev-title">
                        <span className="ev-account">{m.tab.label}</span>
                        {m.title}
                      </div>
                      {m.body ? <div className="ev-body">{m.body}</div> : null}
                    </div>
                  </button>
                ))}
              </>
            ) : null}
            <div className="bell-section">Activité</div>
            {!shown.length && !error ? (
              <p className="bell-none">
                {filter === 'basecamp'
                  ? 'Les notifications Basecamp lues et les nouvelles tâches arriveront ici.'
                  : filter === 'trello'
                    ? 'Les notifications Trello lues et les nouvelles cartes arriveront ici.'
                    : 'CI qui repasse au vert, PR mergée, commentaire, version disponible arriveront ici.'}
              </p>
            ) : null}
            {shown.map((g) => (
              <EventRow
                key={g.head.seq}
                event={g.head}
                title={titleOf(g)}
                others={othersOf(g)}
                count={g.items.length}
                fresh={g.items.some((e) => e.seq > mark)}
                showAccount={multiAccount}
                showDay
                inApp={(ev) => {
                  const here = inApp(ev)
                  return here && go(here)
                }}
              />
            ))}
            {groups.length > SHOWN ? (
              <button className="bell-link bell-more" onClick={go(onShowAll)}>
                {groups.length - SHOWN} de plus : tout voir →
              </button>
            ) : null}
          </div>

          <div className="bell-foot">
            <span>
              Notifications système : <strong>{NOTIF_LABEL[notif]}</strong>
            </span>
            {!blocked ? (
              <button className="bell-link" onClick={() => void toggleNotifications().then(setNotif)}>
                {notif === 'on' ? 'mettre en sourdine' : 'activer'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
