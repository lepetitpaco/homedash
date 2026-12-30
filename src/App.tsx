import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import ConfirmHost from './components/ConfirmHost'
import ContextMenu, { type MenuItem } from './components/ContextMenu'
import EditDialog from './components/EditDialog'
import BasecampView, { showBcIssues, showBcTask } from './components/BasecampView'
import TrelloView, { showTrIssues, showTrTask } from './components/TrelloView'
import TrIssueHost, { askTrIssue } from './components/TrIssueHost'
import CustomTabView from './components/CustomTabView'
import DockerIcon from './components/DockerIcon'
import SiteIcon, { isImageIcon, setIconProvider } from './components/SiteIcon'
import NameColorHost, { askNameColor } from './components/NameColorHost'
import { confirmDialog } from './components/ConfirmHost'
import AddTabDialog from './components/AddTabDialog'
import LoadTrouble from './components/LoadTrouble'
import UpdateProgress from './components/UpdateProgress'
import DockHint from './components/DockHint'
import Rail, { type RailLabels, type RailSize } from './components/Rail'
import RailLayoutPicker from './components/RailLayoutPicker'
import type { Bars } from './components/BarLayoutForm'
import SiteSwitcher from './components/SiteSwitcher'
import EventBell from './components/EventBell'
import EventFeed from './components/EventFeed'
import VersionMenu from './components/VersionMenu'
import WhatsNew from './components/WhatsNew'
import Footer from './components/Footer'
import GithubView from './components/GithubView'
import LocalRepos from './components/LocalRepos'
import QuickTiles from './components/QuickTiles'
import SearchResults from './components/SearchResults'
import Section, { type SectionCtx } from './components/Section'
import SettingsPage from './components/SettingsPage'
import Tabs, { type StripSize, type Tab, type TabId, type TabLook } from './components/Tabs'
import ExtensionBar from './components/ExtensionBar'
import TopBar from './components/TopBar'
import { useConfigState, type SaveState } from './hooks/useConfigState'
import { useContextMenus } from './hooks/useContextMenus'
import { useCopy } from './hooks/useCopy'
import { usePrefs } from './hooks/usePrefs'
import { useDocker } from './lib/docker'
import { dockerStopped, dockerTabId, dockerTabs } from './lib/dockerTabs'
import { keepFolderPlaces, placeForNew, railEntries } from './lib/railOrder'
import { orderSites, stepIndex, touchRecent } from './lib/siteSwitch'
import { copiesFor, keepLast, moveView, droppedSlots, makeView, newViewId, normalizeViews, removeView, renameView, siteNames, viewCounter, viewMode, viewSlots, withLast } from './lib/splitViews'
import { createLastKeeper } from './lib/lastKeeper'
import SplitViewComposer from './components/SplitViewComposer'
import SplitView, { type PaneSite, type Rect } from './components/SplitView'
import {
  LAYER_SELECTOR,
  hiddenPauseWanted,
  pauseWanted,
  FIELD_SELECTOR,
  isEditing,
  assignSites,
  canFocus,
  detectKeyboard,
  effectiveMuted,
  focusOnGesture,
  interceptTable,
  layoutOf,
  normalizeKeyboard,
  normalizeSplit,
  presetOf,
  resolveKey,
  withMode,
  type Focus,
  type SplitAction,
  type SplitPrefs,
} from './lib/splitView'
import { SEARCH_SCOPES, useSearch } from './hooks/useSearch'
import { useTabs } from './hooks/useTabs'
import { useUsage } from './hooks/useUsage'
import { useEvents, type HdEvent } from './lib/events'
import { levelOf, todoCount } from './lib/bellPrefs'
import { useSiteMessages } from './lib/useSiteMessages'
import { isIgnored, unreadLine, useIgnored } from './lib/todoIgnore'
import { lateCount, useBasecamp, type BcFound, type BcTask } from './lib/basecamp'
import { bcKey, issuesByTask, whereOf, type IssueTask } from './lib/bcIssues'
import { lateCount as trLateCount, useTrello, type TrCard } from './lib/trello'
import { issuesByCard, trKey, whereOf as trWhere, type IssueCard } from './lib/trIssues'
import IssueHost, { askIssue } from './components/IssueHost'
import {
  capturesLink,
  folderOf,
  hostOf,
  isLocal,
  linkTarget,
  samePage,
  preloads,
  moveTab,
  newFolderId,
  newSessionId,
  newTabId,
  sessionOf,
  srcOf,
  tabKey,
} from './lib/customTabs'
import { pauseHiddenOf } from './lib/catalog'
import { perfEvent, setPerfLog } from './lib/perf'
import { desktop, hasSessions, hasSplitView, navKey, OPEN_IN_TAB, partitionOf, REFRESH_DATA, RELOAD_TAB, reloadSwap, SLEEP_TAB, UNLOAD_TAB, type GuestMenu, type OpenInTab, type WebviewEl } from './lib/desktop'
import { useGithub } from './lib/ghboard'
import { useHealth } from './lib/health'
import { useLocal } from './lib/local'
import { loadNotes, type Note } from './lib/notes'
import { useChangelog } from './lib/changelog'
import { shouldShowWhatsNew, WHATS_NEW_EVENT, WHATS_NEW_SEEN, whatsNewSince } from './lib/whatsNew'
import { setUnread } from './lib/notifications'
import { settingsEntries } from './lib/settingsIndex'
import { NEW_TAB_EVENT, presetEditTab, presetNewTab, presetSettingsSection, showSettingsSection } from './lib/settingsNav'
import { featureOn, type CustomTab, type FlatLink, type UiConfig } from './types'
import type { Command } from './components/SearchResults'
import { clearVisits, recordVisit } from './lib/visits'
import { keys } from './lib/keys'
import { RECOUNT_TABS } from './lib/tabCount'
import SetupCard, { type SetupStep } from './components/SetupCard'
import { updateGroup } from './lib/mutate'
import { setGroupOpener } from './lib/openTabs'
import { unreadSites, UNREAD_SHOWN } from './lib/unreadSites'

const RAIL_KEY = 'homedash:rail'
const SWITCHER_DELAY_MS = 180
/** Onglet temporaire fermé tout seul après ce temps sans y aller. */
const TEMP_IDLE_MS = 3 * 3600_000
const RAIL_WIDTH: Record<RailSize, string> = { mini: '50px', icons: '68px', large: '84px' }
const RAIL_WIDTH_NAMED: Record<RailSize, string> = { mini: '170px', icons: '200px', large: '230px' }
/** Largeur d'une colonne d'icônes avec leur nom dessous. */
const RAIL_CELL: Record<RailSize, number> = { mini: 84, icons: 98, large: 114 }
const RAIL_COLUMNS: Partial<Record<RailLabels, number>> = { grid1: 1, grid2: 2, grid3: 3 }
const RAIL_OPEN_KEY = 'homedash:rail-open'
const RAIL_SIZE_KEY = 'homedash:rail-size'
/** Taille des pastilles quand les onglets sont en haut. */
const STRIP_SIZE_KEY = 'homedash:strip-size'
/** La barre choisie (gauche, ou onglets en haut) se cache et revient au survol de son bord. */
const AUTOHIDE_KEY = 'homedash:autohide'
/** Onglets de homedash (Raccourcis, GitHub…) : `rail` = dossier ⚡ dans la barre de gauche, sinon en haut. */
const DASH_PLACE_KEY = 'homedash:dash-place'
/** Style des onglets du haut : `underline` = soulignés, sinon pastilles. */
const TAB_STYLE_KEY = 'homedash:tab-style'
const RAIL_LABELS_KEY = 'homedash:rail-labels'
/** Lecture sûre du stockage du navigateur. */
const readPref = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const writePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* stockage indisponible */
  }
}
/** Dernières pastilles des onglets perso, par `tabKey`. */
const TAB_COUNTS_KEY = 'homedash:tab-counts'
/** Écart entre deux sites chargés au démarrage. */
const WARM_STEP_MS = 1500
const WARM_GIVE_UP_MS = 20_000

/** Éphémère, simple ou gardé : rangé en bas, son adresse suit la navigation. */
const isTemp = (t: CustomTab) => !!t.kept || t.id.startsWith('tmp-')

/** Le dash (⚡ et ses onglets natifs), comme espace d'origine d'un onglet ouvert par un lien. */
const DASH = 'links'
/** Barre d'onglets du haut (mesurée : voir `--strip-h`). */
const STRIP_ID = 'app-tabs'

/** `https://x.com/elonmusk/status/1…` → `x.com/elonmusk/status/1…` (titre du clic droit). */
function shortLink(url: string): string {
  try {
    const u = new URL(url)
    const path = (u.pathname + u.search).replace(/\/$/, '')
    const full = u.hostname.replace(/^www\./, '') + path
    return full.length > 46 ? full.slice(0, 45) + '…' : full
  } catch {
    return url
  }
}

const BADGES_KEY = 'homedash:badges-hidden'
function readBadgeHidden(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(BADGES_KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export default function App() {
  const { raw, cfg, error, saveState, setSaveState, persist, reload, retry: retryLoad, latest: latestRaw } = useConfigState()
  // Fonctionnalités coupées dans Réglages : ni onglet, ni commande, ni résultat de recherche.
  const on = {
    github: featureOn(raw, 'github'),
    basecamp: featureOn(raw, 'basecamp'),
    local: featureOn(raw, 'local'),
    trello: featureOn(raw, 'trello'),
  }
  const [notes, setNotes] = useState<Note[]>([])
  const [openNoteId, setOpenNoteId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // Cadence GitHub : vive sur GitHub et Raccourcis (carte Repos), lente ailleurs.
  const [ghFront, setGhFront] = useState(true)
  const gh = useGithub(ghFront)
  // Le serveur a retiré un dépôt disparu : sans relecture, la prochaine écriture serait refusée.
  const reposRemoved = gh.data?.enabled ? gh.data.repos_removed : undefined
  useEffect(() => {
    if (reposRemoved) reload()
  }, [reposRemoved, reload])
  const customTabs = useMemo(() => raw?.tabs ?? [], [raw])
  // Onglets éphémères (lien ouvert au clic droit) : dans la barre jusqu'à leur
  // fermeture ou au rechargement ; jamais dans la config, sauf « Garder ».
  const [temps, setTemps] = useState<CustomTab[]>([])
  // Onglets perso « officiels », et éphémères gardés (dans la config, rangés avec les éphémères).
  const regularTabs = useMemo(() => customTabs.filter((t) => !t.kept), [customTabs])
  const keptTabs = useMemo(() => customTabs.filter((t) => t.kept), [customTabs])
  const allTemps = useMemo(() => [...keptTabs, ...temps], [keptTabs, temps])
  // Containers Docker (issue #104) : des sites calculés, jamais dans la config.
  const dockerState = useDocker(raw?.docker?.enabled === true)
  const dockerHidden = raw?.docker?.hidden
  const dockerSites = useMemo(() => dockerTabs(dockerState.entries, dockerHidden), [dockerState.entries, dockerHidden])
  const dockerOff = useMemo(() => dockerStopped(dockerState.entries, dockerHidden), [dockerState.entries, dockerHidden])
  const allTabs = useMemo(() => [...regularTabs, ...allTemps, ...dockerSites], [regularTabs, allTemps, dockerSites])
  // Onglets ouverts par un lien, rangés dans l'espace d'où il vient : le dash ou un
  // onglet perso, en onglets en haut de celui-ci. Espace disparu = éphémère seul.
  const parentOf = useCallback(
    (t: CustomTab): string | null =>
      t.parent === DASH || (t.parent && regularTabs.some((r) => tabKey(r) === t.parent)) ? (t.parent ?? null) : null,
    [regularTabs],
  )
  /** Espace d'un onglet : le dash, un onglet perso (lui ou un de ses onglets), ou aucun (éphémère seul, Réglages). */
  const spaceOf = (key: string): string | null => {
    if (!key.startsWith('x:')) return key === 'settings' ? null : DASH
    const t = allTabs.find((x) => tabKey(x) === key)
    if (!t) return null
    return isTemp(t) ? parentOf(t) : key
  }
  const childrenOf = (space: string) => allTemps.filter((t) => parentOf(t) === space)
  // Compteurs masqués d'un clic droit (Local, Basecamp, Trello) : le nombre au moment du clic.
  // Il revient dès que ce nombre change. Préférence de l'écran, comme les dossiers repliés.
  const [badgeHidden, setBadgeHidden] = useState<Record<string, number>>(readBadgeHidden)
  const counted = (id: string, n: number) => (n && badgeHidden[id] === n ? 0 : n)
  const hideBadge = (id: string, n: number | null) => {
    setBadgeHidden((h) => {
      const next = { ...h }
      if (n === null) delete next[id]
      else next[id] = n
      try {
        localStorage.setItem(BADGES_KEY, JSON.stringify(next))
      } catch {
        /* stockage indisponible */
      }
      return next
    })
  }
  // Titre de la page de chaque onglet d'espace : son nom dans la barre (en mémoire seulement).
  const [childTitles, setChildTitles] = useState<Record<string, string>>({})
  // Adresse où est chaque onglet éphémère (gardé ou non), suivie pendant la navigation.
  const tempUrl = useRef(new Map<string, string>())
  // Page affichée dans chaque onglet (perso ou éphémère) : « Copier le lien » (issue #33).
  const pageUrl = useRef(new Map<string, string>())
  // Message bref en bas de l'écran (un lien a changé la page d'un site…).
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<number | null>(null)
  const flashNotice = (text: string) => {
    setNotice(text)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 5000)
  }
  // Lien à ouvrir dans un onglet perso, pas encore pris par lui (voir openInTab).
  const pendingLinks = useRef(new Map<string, string>())
  const takeLink = useCallback((key: string) => {
    const url = pendingLinks.current.get(key)
    pendingLinks.current.delete(key)
    return url
  }, [])

  // ── son ─────────────────────────────────────────────────────────────────
  // Onglets qui émettent du son (main.js le signale), et ceux qu'on a coupés.
  const [audible, setAudible] = useState<Record<string, boolean>>({})
  const [muted, setMuted] = useState<Record<string, boolean>>({})
  // Vue scindée : webview des COPIES (case → id). Une copie n'est pas un site : elle a sa propre clé `copy:<case>`.
  const copyGuests = useRef(new Map<number, number>())
  useEffect(
    () =>
      desktop?.onAudio?.(({ id, audible: on }) => {
        const copy = [...copyGuests.current].find(([, gid]) => gid === id)
        if (copy) {
          const k = `copy:${copy[0]}`
          setAudible((a) => (!!a[k] === on ? a : { ...a, [k]: on }))
          return
        }
        const tid = guestTab.current.get(id)
        if (!tid) return
        const key = `x:${tid}`
        setAudible((a) => (!!a[key] === on ? a : { ...a, [key]: on }))
      }),
    [],
  )

  // ── mise en veille ──────────────────────────────────────────────────────
  // Onglets déchargés (webview démontée, mémoire rendue) ; rechargés au clic.
  const [asleep, setAsleep] = useState<string[]>([])
  const asleepRef = useRef(asleep)
  asleepRef.current = asleep
  const lastSeen = useRef(new Map<string, number>())
  const startedAt = useRef(Date.now())
  // Webview → onglet : de quel onglet vient un lien ou un clic droit (appli de bureau).
  const guestTab = useRef(new Map<number, string>())
  // main.js appelle ces deux fonctions (executeJavaScript) : liens et clic droit dans les sites.
  const routeRef = useRef<(url: string, fromId: number, flip?: boolean) => boolean>(() => false)
  const menuRef = useRef<(m: GuestMenu) => boolean>(() => false)
  useEffect(() => {
    if (!desktop) return
    const w = window as unknown as Record<string, unknown>
    w.__homedashRoute = (url: string, fromId: number, flip?: boolean) => routeRef.current(url, fromId, flip)
    w.__homedashMenu = (m: GuestMenu) => menuRef.current(m)
    // Journal de performance (main.js) : nom et compte de l'onglet de chaque webview.
    w.__homedashTabs = () => {
      const out: Record<number, { id: string; label: string; account: string | null }> = {}
      for (const [id, tid] of guestTab.current) {
        const t = allTabsRef.current.find((x) => x.id === tid)
        if (t) out[id] = { id: t.id, label: t.label, account: sessionsRef.current.find((s) => s.id === t.session)?.name ?? null }
      }
      return out
    }
    return () => {
      delete w.__homedashRoute
      delete w.__homedashMenu
      delete w.__homedashTabs
    }
  }, [])
  const tabFolders = useMemo(() => raw?.tabFolders ?? [], [raw])
  const tabSessions = useMemo(() => raw?.tabSessions ?? [], [raw])
  const sessionsRef = useRef(tabSessions)
  sessionsRef.current = tabSessions
  const { tab, selectTab, goBack, stepTab } = useTabs(cfg?.title, allTabs)
  // Onglets temporaires pas regardés depuis 3 h : fermés tout seuls (issue #60).
  // Chacun garde un site chargé (100 à 400 Mo) ; avant, ils s'accumulaient jusqu'au
  // redémarrage. Les gardés (ancien réglage) ne bougent pas.
  const tempSeen = useRef(new Map<string, number>())
  useEffect(() => {
    tempSeen.current.set(tab, Date.now())
  }, [tab])
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now()
      setTemps((ts) => {
        const keep = ts.filter((t) => {
          const key = `x:${t.id}`
          if (!tempSeen.current.has(key)) tempSeen.current.set(key, now)
          return key === tabNowRef.current || now - (tempSeen.current.get(key) ?? now) < TEMP_IDLE_MS
        })
        return keep.length === ts.length ? ts : keep
      })
    }, 10 * 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const tabNowRef = useRef(tab)
  tabNowRef.current = tab
  // Onglet d'une fonctionnalité coupée (mémorisé, ou `?tab=`) : retour à l'accueil.
  useEffect(() => {
    if ((tab === 'github' || tab === 'basecamp' || tab === 'local' || tab === 'trello') && raw && !featureOn(raw, tab)) selectTab('links')
  }, [tab, raw, selectTab])
  // ⇧⌘R (appli de bureau) : le site ouvert, ou homedash sur un onglet natif.
  useEffect(() => setGhFront(tab === 'github' || tab === 'links'), [tab])
  const tabRef = useRef(tab)
  tabRef.current = tab
  // Précédent / suivant (boutons de la souris, ⌘[ ⌘], balayage) : dans le site
  // ouvert s'il a de l'historique, sinon d'onglet en onglet. `tabsOnly` : main.js
  // a déjà essayé dans le site.
  const navRef = useRef<(dir: 'back' | 'forward', tabsOnly?: boolean) => boolean>(() => false)
  navRef.current = (dir, tabsOnly) => {
    if (!tabsOnly && desktop && tabRef.current.startsWith('x:')) {
      try {
        const v = document.querySelector('.xtab:not(.is-parked) webview') as WebviewEl | null
        if (v && (dir === 'back' ? v.canGoBack() : v.canGoForward())) {
          if (dir === 'back') v.goBack()
          else v.goForward()
          return true
        }
      } catch {
        /* webview pas encore attachée */
      }
    }
    return stepTab(dir)
  }
  // Liens de homedash dans l'appli (Réglages → `ui.openLinks`) : l'onglet perso du
  // site, sinon un éphémère. Renvoie `false` → le navigateur. `flip` (⌘clic) :
  // l'inverse du réglage (issue #32). `searched` : venu de la recherche, pas du
  // site affiché (voir plus bas). Défini plus bas.
  const inAppRef = useRef<(url: string, flip?: boolean, searched?: boolean) => boolean>(() => false)
  const openLink = useCallback((url: string) => {
    if (!inAppRef.current(url)) window.open(url, '_blank', 'noopener')
  }, [])
  const openSearched = useCallback((url: string) => {
    if (!inAppRef.current(url, false, true)) window.open(url, '_blank', 'noopener')
  }, [])
  useEffect(() => {
    if (!desktop) return
    // Après React (phase de bulle) : un lien dont le clic a déjà été pris en charge est laissé.
    // `data-outside` : lien fait pour le navigateur (onglet « ouvrir à part », connexion…).
    // ⌘clic / Ctrl+clic (ou ⇧clic) : l'inverse du réglage ; laissé passer = le navigateur.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target !== '_blank' || a.hasAttribute('data-outside') || !/^https?:/i.test(a.href)) return
      const searched = !!a.closest('.search-layout')
      if (inAppRef.current(a.href, e.metaKey || e.ctrlKey || e.shiftKey, searched)) e.preventDefault()
    }
    window.addEventListener('click', onClick)
    return () => window.removeEventListener('click', onClick)
  }, [])
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__homedashNav = (dir: 'back' | 'forward', tabsOnly?: boolean) => navRef.current(dir, tabsOnly)
    const onUp = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return
      e.preventDefault()
      navRef.current(e.button === 3 ? 'back' : 'forward')
    }
    // Raccourcis clavier : dans l'appli seulement (le navigateur a les siens).
    const onKey = (e: KeyboardEvent) => {
      if (!desktop) return
      const dir = navKey(e)
      if (!dir) return
      e.preventDefault()
      navRef.current(dir)
    }
    window.addEventListener('mouseup', onUp, true)
    window.addEventListener('keydown', onKey)
    return () => {
      delete w.__homedashNav
      window.removeEventListener('mouseup', onUp, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  useEffect(
    () =>
      desktop?.onReloadTab?.(() => {
        const t = tabRef.current
        if (t.startsWith('x:')) window.dispatchEvent(new CustomEvent(RELOAD_TAB, { detail: t }))
        // Onglet natif : ses données seulement, sans remonter les sites (issue #63).
        // Une appli d'avant la 2.0 n'envoie ceci que sur ⇧⌘R : là, on recharge tout comme avant.
        else if (reloadSwap) window.dispatchEvent(new CustomEvent(REFRESH_DATA))
        else window.location.reload()
      }),
    [],
  )
  // Retour visible d'un ⌘R : la page revient en un éclair, on ne le verrait pas.
  const [reloaded, setReloaded] = useState(false)
  useEffect(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (nav?.type !== 'reload') return
    setReloaded(true)
    // après le chargement de la config, qui dit si le journal est actif
    const p = window.setTimeout(() => perfEvent('reload'), 3000)
    const t = window.setTimeout(() => setReloaded(false), 1800)
    return () => {
      window.clearTimeout(t)
      window.clearTimeout(p)
    }
  }, [])
  // Clic ou Échap dans un site (appli de bureau) : la page ne les voit pas, on
  // les rejoue pour que menus et panneaux ouverts se ferment comme ailleurs.
  useEffect(
    () =>
      desktop?.onGuestDown?.((kind) => {
        if (kind === 'escape') {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          return
        }
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      }),
    [],
  )
  // Dernier onglet natif : ⚡ de la barre de gauche y ramène.
  const lastNative = useRef<TabId>('links')
  // (Réglages n'en est pas un : il a son ⚙ dans la barre, et ⚡ doit en faire sortir.)
  if (!tab.startsWith('x:') && tab !== 'events' && tab !== 'settings') lastNative.current = tab
  // Dernière vue du dash, ses onglets ouverts par un lien compris : ⚡ y ramène.
  const lastDash = useRef<TabId>('links')
  if (spaceOf(tab) === DASH && tab !== 'events') lastDash.current = tab
  // Deux réglages séparés : taille des icônes, noms à droite (issue #103). `RAIL_KEY` ne dit
  // plus que « cachée », mais ses anciennes valeurs donnent les réglages de départ.
  const [railHidden, setRailHidden] = useState(() => readPref(RAIL_KEY) === 'hidden')
  const [railSize, setRailSize] = useState<RailSize>(() => {
    const v = readPref(RAIL_SIZE_KEY)
    if (v === 'mini' || v === 'icons' || v === 'large') return v
    return readPref(RAIL_KEY) === 'mini' ? 'mini' : 'icons'
  })
  const [railLabels, setRailLabels] = useState<RailLabels>(() => {
    const v = readPref(RAIL_LABELS_KEY)
    if (v === 'none' || v === 'right' || v === 'grid1' || v === 'grid2' || v === 'grid3' || v === 'text') return v
    return readPref(RAIL_KEY) === 'wide' ? 'right' : 'none'
  })
  const showRail = useCallback((on: boolean) => {
    // Figés avant de réécrire `RAIL_KEY`, qui ne pourra plus les donner.
    setRailSize((size) => (writePref(RAIL_SIZE_KEY, size), size))
    setRailLabels((labels) => (writePref(RAIL_LABELS_KEY, labels), labels))
    setRailHidden(!on)
    writePref(RAIL_KEY, on ? 'shown' : 'hidden')
  }, [])
  const changeRailSize = useCallback((size: RailSize) => {
    setRailSize(size)
    writePref(RAIL_SIZE_KEY, size)
  }, [])
  // Réduite : icônes seules le temps de gagner de la place, la disposition choisie est gardée.
  const [railOpen, setRailOpen] = useState(() => readPref(RAIL_OPEN_KEY) !== '0')
  const changeRailOpen = useCallback((open: boolean) => {
    setRailOpen(open)
    writePref(RAIL_OPEN_KEY, open ? '1' : '0')
  }, [])
  const changeRailLabels = useCallback(
    (labels: RailLabels) => {
      setRailLabels(labels)
      writePref(RAIL_LABELS_KEY, labels)
      changeRailOpen(true)
    },
    [changeRailOpen],
  )
  const shownLabels: RailLabels = railOpen ? railLabels : 'none'
  const [stripSize, setStripSize] = useState<StripSize>(() => {
    const v = readPref(STRIP_SIZE_KEY)
    return v === 'mini' || v === 'large' ? v : 'icons'
  })
  const changeStripSize = useCallback((size: StripSize) => {
    setStripSize(size)
    writePref(STRIP_SIZE_KEY, size)
  }, [])
  const [tabLook, setTabLook] = useState<TabLook>(() => (readPref(TAB_STYLE_KEY) === 'underline' ? 'underline' : 'pills'))
  const changeTabLook = useCallback((look: TabLook) => {
    setTabLook(look)
    writePref(TAB_STYLE_KEY, look)
  }, [])
  // Par défaut en dossier : Raccourcis, GitHub, Local… à un clic ; un choix fait reste respecté.
  const [dashInRail, setDashInRail] = useState(() => readPref(DASH_PLACE_KEY) !== 'top')
  const changeDashInRail = useCallback((on: boolean) => {
    setDashInRail(on)
    writePref(DASH_PLACE_KEY, on ? 'rail' : 'top')
  }, [])
  const [autoHide, setAutoHide] = useState(() => readPref(AUTOHIDE_KEY) === '1')
  const changeAutoHide = useCallback((on: boolean) => {
    setAutoHide(on)
    writePref(AUTOHIDE_KEY, on ? '1' : '0')
  }, [])
  const [railPicker, setRailPicker] = useState<{ clientX: number; clientY: number } | null>(null)
  /** Les choix des barres, pour le menu flottant et Réglages → Barres et onglets. */
  const bars: Bars = {
    top: railHidden,
    labels: railLabels,
    size: railSize,
    stripSize,
    tabLook,
    autoHide,
    dashInRail,
    setTop: (top) => showRail(!top),
    setLabels: changeRailLabels,
    setSize: changeRailSize,
    setStripSize: changeStripSize,
    setTabLook: changeTabLook,
    setAutoHide: changeAutoHide,
    setDashInRail: changeDashInRail,
  }
  // Ctrl+Tab : les sites, du plus récent au plus ancien, et celui qu'on vise (issue #102).
  const recentSites = useRef<string[]>([])
  const hereSite = spaceOf(tab) ?? (tab.startsWith('x:') ? tab : null)
  useEffect(() => {
    if (hereSite) recentSites.current = touchRecent(recentSites.current, hereSite)
  }, [hereSite])
  const [switcher, setSwitcherState] = useState<{ keys: string[]; index: number } | null>(null)
  // Copie immédiate : sur un appui rapide, Ctrl relâché arrive avant que la page se soit redessinée.
  const switcherNow = useRef<{ keys: string[]; index: number } | null>(null)
  const setSwitcher = (next: { keys: string[]; index: number } | null) => {
    switcherNow.current = next
    setSwitcherState(next)
  }
  // Ctrl+Tab rapide : bascule directe vers le site d'avant. La liste n'apparaît que si Ctrl reste appuyé.
  const [switcherShown, setSwitcherShown] = useState(false)
  const switcherOpen = switcher !== null
  useEffect(() => {
    if (!switcherOpen) return setSwitcherShown(false)
    const timer = window.setTimeout(() => setSwitcherShown(true), SWITCHER_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [switcherOpen])
  const switchStep = useRef<(step: 'next' | 'prev' | 'open' | 'cancel' | number) => void>(() => undefined)
  useEffect(() => desktop?.onSiteSwitch?.((step) => switchStep.current(step)), [])
  // Toujours là (sauf cachée exprès), même sans site : ⚡, ＋ et ⚙ disent par où
  // commencer (issue #45). Vide, elle invitait à rien et se cachait.
  const railOn = !railHidden
  // État de la vue scindée, déclaré ici car le mode focus (juste dessous) en dépend (#183).
  type SplitState = { viewId?: string; editing?: boolean; copies: boolean[]; ratios: Record<string, number[]>; gone: boolean[]; layout: string; slots: (string | null)[]; zoom: number | null; prefs: SplitPrefs; focus: Focus }
  const [split, setSplit] = useState<SplitState | null>(null)
  const splitRef = useRef(split)
  splitRef.current = split
  // Mode focus (issue #144) : le site affiché prend toute la fenêtre, les barres reviennent au
  // survol de leur bord. ⌘⇧F (Ctrl+Maj+F) ou ⤢ ; sur un site, ou (#183) sur une vue scindée, quel que soit
  // l'onglet dessous (même l'accueil) ; oublié en quittant le site ou en fermant la vue.
  const [focusWanted, setFocusWanted] = useState(false)
  const siteNow = tab.startsWith('x:') && allTabs.some((t) => tabKey(t) === tab && t.embed)
  const focusable = canFocus(siteNow, !!split)
  const focus = focusWanted && focusable
  const focusableRef = useRef(focusable)
  focusableRef.current = focusable
  const toggleFocus = useCallback(() => {
    if (focusableRef.current) setFocusWanted((v) => !v)
  }, [])
  useEffect(() => {
    if (!focusable) setFocusWanted(false)
  }, [focusable])
  // Fermer la vue sort du focus (case de #183), même si le focus avait été pris sur le site avant d'ouvrir la vue.
  const hadSplit = useRef(false)
  useEffect(() => {
    if (hadSplit.current && !split) setFocusWanted(false)
    hadSplit.current = !!split
  }, [split])
  useEffect(() => desktop?.onFocusToggle?.(toggleFocus), [toggleFocus])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey && !e.altKey && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && focusableRef.current) {
        e.preventDefault()
        toggleFocus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleFocus])
  // Mode focus : où revient la barre de la vue scindée, juste sous la barre du haut qui revient au survol (#183).
  // `--strip-h` ne dit pas cette hauteur (barre d'onglets seulement) ; `offsetHeight` ignore le `transform` qui la cache.
  useLayoutEffect(() => {
    if (!focus) return
    const el = document.querySelector<HTMLElement>('.topbar')
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--focus-bar-top', `${el.offsetHeight}px`)
    set()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set)
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      document.documentElement.style.removeProperty('--focus-bar-top')
    }
  }, [focus])
  // Barres masquées par le réglage, ou le temps du mode focus.
  const hideBars = autoHide || focus
  useEffect(() => {
    const w = !railOn ? '0px' : RAIL_COLUMNS[shownLabels]
        ? `${RAIL_COLUMNS[shownLabels] * RAIL_CELL[railSize] + 4}px`
        : (shownLabels === 'none' ? RAIL_WIDTH : RAIL_WIDTH_NAMED)[railSize]
    document.documentElement.style.setProperty('--rail-w', w)
    // Masquée d'elle-même : la page prend toute la largeur, la barre passe par-dessus au survol.
    document.documentElement.style.setProperty('--page-left', railOn && hideBars ? '0px' : w)
    document.documentElement.classList.toggle('rail-autohide', railOn && hideBars)
  }, [railOn, railSize, shownLabels, hideBars])
  // Onglets perso affichés dans la page : montés à la première visite puis
  // seulement masqués, pour ne pas recharger le site à chaque aller-retour.
  const [visited, setVisited] = useState<string[]>([])
  // Sites à non-lus : chargés un par un au démarrage. Tous d'un coup, ils se
  // disputent le processeur et le réseau (X : 13 s au lieu de 2).
  const [warmed, setWarmed] = useState(0)
  const warmable = desktop ? allTabs.filter((t) => t.embed && preloads(t)).map(tabKey) : []
  const warmingDone = warmed >= warmable.length
  useEffect(() => {
    if (warmingDone) return
    const id = window.setTimeout(() => setWarmed((n) => n + 1), warmed ? WARM_STEP_MS : 0)
    return () => window.clearTimeout(id)
  }, [warmed, warmingDone])
  // Anneau sur les icônes : en attente ou en cours de chargement. Un site qui
  // n'aboutit jamais ne le garde pas : tout s'arrête 20 s après le dernier lancé.
  const [warmLoaded, setWarmLoaded] = useState<string[]>([])
  const [warmOver, setWarmOver] = useState(false)
  useEffect(() => {
    if (!warmingDone || !warmed) return
    const id = window.setTimeout(() => setWarmOver(true), WARM_GIVE_UP_MS)
    return () => window.clearTimeout(id)
  }, [warmingDone, warmed])
  const warming = warmOver ? [] : warmable.filter((k) => !warmLoaded.includes(k) && !asleep.includes(k))
  // Fenêtre « Nouvel onglet » (＋ de la barre de gauche).
  const [adding, setAdding] = useState(false)
  // « Tout actualiser » en cours (⟳ de la barre du haut).
  const [syncing, setSyncing] = useState(false)
  // Non-lus de chaque onglet perso (appli de bureau seulement). Gardés dans le
  // localStorage : la pastille survit au redémarrage et à la veille, jusqu'à ce
  // que le site, rechargé, en donne une nouvelle.
  const [tabCounts, setTabCounts] = useState<Record<string, number>>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(TAB_COUNTS_KEY) ?? '{}')
      return v && typeof v === 'object' ? v : {}
    } catch {
      return {}
    }
  })
  // Onglet supprimé, éphémère fermé : sa pastille gardée s'en va (config chargée
  // seulement, sinon tout partirait au démarrage).
  useEffect(() => {
    if (!cfg) return
    const keys = new Set<string>(allTabs.map(tabKey))
    setTabCounts((c) => (Object.keys(c).every((k) => keys.has(k)) ? c : Object.fromEntries(Object.entries(c).filter(([k]) => keys.has(k)))))
  }, [cfg, allTabs])
  useEffect(() => {
    try {
      localStorage.setItem(TAB_COUNTS_KEY, JSON.stringify(tabCounts))
    } catch {
      /* stockage indisponible : pastilles en mémoire seulement */
    }
  }, [tabCounts])
  const setCount = useCallback(
    (key: string, n: number) => setTabCounts((c) => (c[key] === n ? c : { ...c, [key]: n })),
    [],
  )
  useEffect(() => {
    if (tab.startsWith('x:')) setVisited((v) => (v.includes(tab) ? v : [...v, tab]))
  }, [tab])
  const openLocal = useCallback(() => selectTab('local'), [selectTab])
  // Sonde en continu, onglet ouvert ou non : c'est ce qui alimente la pastille de
  // l'onglet et le rappel dans la barre GitHub. Le rappel de ménage lui-même est
  // devenu un événement du journal, écrit par le serveur.
  const local = useLocal(tab === 'local')
  const bc = useBasecamp(tab === 'basecamp')
  const tr = useTrello(tab === 'trello')
  const changelog = useChangelog()
  // « Quoi de neuf » : une fois après une mise à jour, puis à la demande (WHATS_NEW_EVENT).
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const cl = changelog.data
  const newsSinceUpdate = cl ? whatsNewSince(cl.upgraded_from, cl.current, on, desktop?.features ?? null) : []
  // Rouverte à la main sans mise à jour connue : les nouveautés de la dernière version qui en a.
  const newsShown = cl?.upgraded_from ? newsSinceUpdate : cl ? whatsNewSince(null, cl.current, on, desktop?.features ?? null).slice(0, 1) : []
  useEffect(() => {
    if (!cl) return
    let seen: string | null = null
    try {
      seen = localStorage.getItem(WHATS_NEW_SEEN)
    } catch {
      /* stockage indisponible : on la montre, une fois par chargement au pire */
    }
    if (!shouldShowWhatsNew(cl.upgraded_from, cl.current, seen, newsSinceUpdate)) return
    setWhatsNewOpen(true)
    try {
      localStorage.setItem(WHATS_NEW_SEEN, cl.current)
    } catch {
      /* idem */
    }
    // une seule décision par version et par chargement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cl?.current, cl?.upgraded_from])
  useEffect(() => {
    const open = () => setWhatsNewOpen(true)
    window.addEventListener(WHATS_NEW_EVENT, open)
    return () => window.removeEventListener(WHATS_NEW_EVENT, open)
  }, [])
  // « rapport prêt » : la vue Issues de l'onglet Basecamp, d'où on le publie
  const openBcIssues = useCallback(() => {
    showBcIssues()
    selectTab('basecamp')
  }, [selectTab])
  const openTrIssues = useCallback(() => {
    showTrIssues()
    selectTab('trello')
  }, [selectTab])
  const openTrTask = useCallback(
    (url: string) => {
      if (url) showTrTask(url)
      selectTab('trello')
    },
    [selectTab],
  )
  const inApp = useCallback(
    (e: HdEvent) =>
      e.source === 'local'
        ? openLocal
        : e.kind === 'bc-report'
          ? openBcIssues
          : e.kind === 'tr-report'
            ? openTrIssues
            : e.kind === 'tr-task'
              ? () => openTrTask(e.url)
              : undefined,
    [openLocal, openBcIssues, openTrIssues, openTrTask],
  )
  // Fonctionnalité coupée : ses événements quittent la cloche, l'historique et les notifications.
  const eventsOff = useMemo(() => {
    const off: ('github' | 'basecamp' | 'local' | 'trello')[] = []
    if (!featureOn(raw, 'github')) off.push('github')
    if (!featureOn(raw, 'basecamp')) off.push('basecamp')
    if (!featureOn(raw, 'local')) off.push('local')
    if (!featureOn(raw, 'trello')) off.push('trello')
    return off
  }, [raw])
  const events = useEvents(inApp, eventsOff, cfg?.ui.bellKinds)
  // Le compteur de la cloche (#204) : « À faire » seulement, notifs Basecamp / Trello non lues comprises, sans les ignorées.
  const todoIgnored = useIgnored()
  const unreadOf = (source: 'bc' | 'tr', data: { enabled: boolean; unreads?: { id: string | number; ts?: number | null }[] } | null | undefined) =>
    data?.enabled && levelOf(cfg?.ui.bellKinds, `${source}-notif`) === 'notify'
      ? (data.unreads ?? []).filter((n) => !isIgnored(unreadLine(source, n), todoIgnored.ignored)).length
      : 0
  const bellCount =
    todoCount(events.todo.filter((t) => !isIgnored(t, todoIgnored.ignored)), cfg?.ui.bellKinds) + unreadOf('bc', bc.data) + unreadOf('tr', tr.data)
  const siteMessages = useSiteMessages(allTabs, guestTab, tabSessions)
  // ⌘R sur un onglet natif (appli 2.0) : relire GitHub, le disque et Basecamp,
  // sans recharger la page ni remonter les sites (issue #63).
  const ghRefresh = gh.refresh
  const localRefresh = local.refresh
  const bcRefresh = bc.refresh
  useEffect(() => {
    const again = () => {
      ghRefresh()
      localRefresh()
      bcRefresh()
    }
    window.addEventListener(REFRESH_DATA, again)
    return () => window.removeEventListener(REFRESH_DATA, again)
  }, [ghRefresh, localRefresh, bcRefresh])
  const { collapsed, toggleGroup, effectiveTheme, switchTheme } = usePrefs(cfg?.ui.theme)
  const { copiedKey, copy } = useCopy()

  // notes côté serveur (data/notes.json), communes à tous les navigateurs
  useEffect(() => {
    void loadNotes().then(setNotes)
  }, [])

  // Le compteur de la cloche aussi dans le titre et l'icône de l'onglet du navigateur.
  const markEvents = events.markSeen
  useEffect(() => setUnread(bellCount), [bellCount])
  useEffect(() => setPerfLog(cfg?.ui.perfLog === true), [cfg?.ui.perfLog])
  useEffect(() => setIconProvider(cfg?.ui.faviconProvider), [cfg?.ui.faviconProvider])
  // Menu de l'appli (Réglages…, Aide → Nouveautés / Guide) : la bonne page de Réglages.
  useEffect(
    () =>
      desktop?.onMenu?.((target) => {
        search.setQuery('')
        if (target !== 'settings') showSettingsSection(target)
        selectTab('settings')
      }),
    [selectTab],
  )
  // Mise en veille : l'onglet quitté et l'onglet ouvert sont « vus maintenant » ;
  // ouvrir un onglet en veille le réveille (sa webview est remontée, il recharge).
  const prevTab = useRef(tab)
  useEffect(() => {
    const now = Date.now()
    lastSeen.current.set(prevTab.current, now)
    lastSeen.current.set(tab, now)
    prevTab.current = tab
    const t = allTabsRef.current.find((x) => tabKey(x) === tab)
    if (t) perfEvent('open', { tab: t.label, host: hostOf(t.url), temp: isTemp(t) })
    setAsleep((a) => {
      if (!a.includes(tab)) return a
      if (t) perfEvent('wake', { tab: t.label, host: hostOf(t.url) })
      return a.filter((k) => k !== tab)
    })
  }, [tab])
  // Toutes les 30 s : les onglets « en veille si inutilisé » restés de côté
  // plus de `tabSleepMinutes` sont déchargés. Leur pastille reste, figée jusqu'au réveil.
  const allTabsRef = useRef(allTabs)
  allTabsRef.current = allTabs
  const sleepMinutes = cfg?.ui.tabSleepMinutes ?? 5
  // Réglages → Mes sites : libérer un site maintenant (fermé proprement, comme la veille).
  useEffect(() => {
    const on = (e: Event) => {
      const key = (e as CustomEvent<string>).detail
      window.dispatchEvent(new CustomEvent<string[]>(UNLOAD_TAB, { detail: [key] }))
      window.setTimeout(() => {
        perfEvent('sleep', { tabs: allTabsRef.current.filter((t) => tabKey(t) === key).map((t) => t.label) })
        setAsleep((a) => (a.includes(key) || key === tabRef.current ? a : [...a, key]))
      }, 1500)
    }
    window.addEventListener(SLEEP_TAB, on)
    return () => window.removeEventListener(SLEEP_TAB, on)
  }, [])
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now()
      const due = allTabsRef.current
        .filter((t) => t.sleep && t.embed && tabKey(t) !== tabRef.current && !splitShownRef.current.includes(tabKey(t)))
        .map((t) => tabKey(t))
        .filter((k) => now - (lastSeen.current.get(k) ?? startedAt.current) > sleepMinutes * 60_000)
      const fresh = due.filter((k) => !asleepRef.current.includes(k))
      if (!fresh.length) return
      // Fermés proprement d'abord (Discord n'enregistre sa connexion qu'à la
      // fermeture de sa page), puis déchargés.
      window.dispatchEvent(new CustomEvent<string[]>(UNLOAD_TAB, { detail: fresh }))
      window.setTimeout(
        () =>
          setAsleep((a) => {
            const add = fresh.filter((k) => !a.includes(k) && k !== tabRef.current)
            if (add.length)
              perfEvent('sleep', {
                tabs: allTabsRef.current.filter((t) => add.includes(tabKey(t))).map((t) => t.label),
              })
            return add.length ? [...a, ...add] : a
          }),
        1500,
      )
    }, 30_000)
    return () => window.clearInterval(id)
  }, [sleepMinutes])

  // Icône du Dock (appli de bureau) : non-lus des onglets perso + ceux de la cloche.
  // (sauf les onglets aux notifications coupées)
  const tabUnread = allTabs.reduce(
    (sum, t) => sum + (t.embed && t.notify !== false ? (tabCounts[tabKey(t)] ?? 0) : 0),
    0,
  )
  // Ce qu'elle compte se règle dans Réglages → Notifications (issue #4).
  const dockCount = (cfg?.ui.badgeTabs !== false ? tabUnread : 0) + (cfg?.ui.badgeBell !== false ? bellCount : 0)
  useEffect(() => desktop?.setBadge(dockCount), [dockCount])
  useEffect(() => {
    if (tab === 'events') markEvents()
  }, [tab, markEvents, events.latest])

  // --- index à plat ---------------------------------------------------------
  const links: FlatLink[] = useMemo(() => {
    if (!cfg) return []
    return cfg.groups.flatMap((g) =>
      g.links.map((l, index) => ({
        ...l,
        id: `${g.name}/${l.name}`,
        index,
        group: g.name,
        icon: g.icon,
        color: g.color ?? cfg.ui.defaultColor,
      })),
    )
  }, [cfg])

  const { health, refresh } = useHealth(
    links,
    cfg?.ui.healthcheckInterval ?? 0,
    cfg?.ui.healthcheckTimeout ?? 4000,
  )
  const { usage, counts, pinnedTiles, usedTiles, track, resetUsage } = useUsage(
    links,
    !!cfg?.ui.showTiles,
    cfg?.ui.maxTiles ?? 0,
    raw?.pinnedOrder,
  )
  // Clic droit sur un lien : comment l'ouvrir (défini plus bas, avec les onglets).
  const openItemsRef = useRef<(url: string) => MenuItem[]>(() => [])
  const openItems = useCallback((url: string) => openItemsRef.current(url), [])
  const menus = useContextMenus(raw, persist, copy, openItems)
  const newGroup = menus.newGroup
  const linkMenuRef = useRef<(x: number, y: number, url: string) => void>(() => undefined)
  useEffect(() => {
    if (!desktop) return
    // Clic droit sur tout autre lien de la page (GitHub, Basecamp…) : le même
    // choix. Après React : un lien qui a son propre menu (raccourcis) est laissé.
    const onMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.hasAttribute('data-outside') || !/^https?:/i.test(a.href)) return
      e.preventDefault()
      linkMenuRef.current(e.clientX, e.clientY, a.href)
    }
    window.addEventListener('contextmenu', onMenu)
    return () => window.removeEventListener('contextmenu', onMenu)
  }, [])
  // Recherche façon barre d'adresse : les onglets (icônes calculées plus bas) et
  // les actions de homedash. `openTempRef` : défini plus bas, avec les éphémères.
  const iconRef = useRef<Record<string, React.ReactNode>>({})
  const openTempRef = useRef<(url: string) => void>(() => undefined)
  const openGroupRef = useRef<(urls: string[], flip: boolean) => void>(() => undefined)
  const openGroupOneRef = useRef<(url: string) => void>(() => undefined)
  useEffect(() => {
    setGroupOpener((urls, flip) => openGroupRef.current(urls, flip))
    return () => setGroupOpener(null)
  }, [])
  const siteActionsRef = useRef<Record<'mute' | 'notify' | 'clear', (t: CustomTab) => void>>({
    mute: () => undefined,
    notify: () => undefined,
    clear: () => undefined,
  })
  const refreshAllRef = useRef<() => void>(() => undefined)
  const searchTabs = useMemo(
    () => allTabs.map((t) => ({ tab: t, icon: () => iconRef.current[t.id] ?? '🌐' })),
    [allTabs],
  )
  const commands = useMemo<Command[]>(
    () => [
      { id: 'links', icon: '⚡', label: 'Raccourcis', keywords: 'accueil liens dashboard', run: () => selectTab('links') },
      ...(on.github
        ? [{ id: 'github', icon: '🐙', label: 'GitHub', keywords: 'prs branches', run: () => selectTab('github') }]
        : []),
      ...(on.local
        ? [{ id: 'local', icon: '💻', label: 'Local', keywords: 'dépôts disque branches', run: () => selectTab('local') }]
        : []),
      ...(bc.data?.configured
        ? [{ id: 'basecamp', icon: '🏕', label: 'Basecamp', keywords: 'tâches', run: () => selectTab('basecamp') }]
        : []),
      ...(on.trello && tr.data?.configured
        ? [{ id: 'trello', icon: '📋', label: 'Trello', keywords: 'cartes tableaux', run: () => selectTab('trello') }]
        : []),
      { id: 'refresh', icon: '⟳', label: 'Tout actualiser', keywords: 'recharger rafraîchir données', run: () => refreshAllRef.current() },
      { id: 'events', icon: '🔔', label: 'Activité', keywords: 'journal cloche notifications', run: () => selectTab('events') },
      { id: 'settings', icon: '⚙', label: 'Réglages', keywords: 'options préférences config paramètres', run: () => selectTab('settings') },
      // Chaque page et réglage des Réglages, avec les mots qu'on tape vraiment : on ne cherche plus où c'est rangé.
      ...settingsEntries(on).filter((e) => e.id !== 'split' || hasSplitView).map((e) => ({
        id: `set:${e.id}`,
        icon: e.icon,
        label: `Réglages › ${e.label}`,
        keywords: e.keywords,
        run: () => {
          showSettingsSection(e.section)
          selectTab('settings')
        },
      })),
      ...(desktop
        ? [
            {
              id: 'temp',
              icon: '⧉',
              label: 'Nouvel onglet temporaire',
              keywords: 'nouvel onglet',
              run: () => openTempRef.current('https://www.google.com/'),
            },
          ]
        : []),
      // Le ＋ de la barre du haut est parti (issue #6) : ici, et au clic droit d'une catégorie.
      { id: 'group', icon: '📁', label: 'Nouvelle catégorie', keywords: 'ajouter groupe liens raccourcis', run: newGroup },
      {
        id: 'theme',
        icon: effectiveTheme === 'dark' ? '☀️' : '🌙',
        label: effectiveTheme === 'dark' ? 'Thème clair' : 'Thème sombre',
        keywords: 'apparence couleurs mode',
        run: switchTheme,
      },
      {
        id: 'visits',
        icon: '🧹',
        label: 'Effacer l’historique des pages',
        keywords: 'historique vider oublier',
        hint: 'pages vues dans les onglets, mémorisées dans ce navigateur',
        run: clearVisits,
      },
    ],
    [selectTab, switchTheme, effectiveTheme, bc.data?.configured, tr.data?.configured, newGroup, on],
  )
  // Basecamp dans la recherche : mes tâches (déjà là) ; tout Basecamp, useSearch le cherche
  const bcTasks = useMemo(
    () => (bc.data?.enabled ? [...(bc.data.tasks?.priorities ?? []), ...(bc.data.tasks?.others ?? [])] : []),
    [bc.data],
  )
  // Portées de la recherche : celles des fonctionnalités coupées (ou Basecamp non connecté) n'y sont pas.
  const trCards = useMemo(() => (tr.data?.enabled ? tr.data.cards ?? [] : []), [tr.data])
  const searchScopes = SEARCH_SCOPES.filter((x) =>
    x.id === 'code'
      ? on.github || on.local
      : x.id === 'basecamp'
        ? on.basecamp && !!bc.data?.enabled
        : x.id === 'trello'
          ? on.trello && !!tr.data?.enabled
          : true,
  )
  // Actions sur chaque site, dans la recherche. Les fonctions sont définies plus bas (comme `openTempRef`).
  // Pas de site Docker ici : ces actions écrivent dans la config, où ils n'existent pas.
  const siteCommands: Command[] = allTabs
    .filter((t) => t.embed && !isLocal(t.url) && !dockerSites.includes(t))
    .flatMap((t) => {
      const key = tabKey(t)
      const name = t.label
      const mounted = !asleep.includes(key) && (visited.includes(key) || warmable.slice(0, warmed).includes(key))
      return [
        ...(mounted
          ? [{
              id: `reload:${t.id}`,
              icon: '↻',
              label: `Recharger ${name}`,
              keywords: 'actualiser rafraîchir',
              run: () => window.dispatchEvent(new CustomEvent(RELOAD_TAB, { detail: key })),
            }]
          : []),
        ...(mounted && key !== tab
          ? [{
              id: `free:${t.id}`,
              icon: '💤',
              label: `Libérer ${name}`,
              keywords: 'décharger veille mémoire',
              hint: 'décharge le site jusqu’au prochain clic',
              run: () => window.dispatchEvent(new CustomEvent(SLEEP_TAB, { detail: key })),
            }]
          : []),
        ...(desktop
          ? [
              {
                id: `mute:${t.id}`,
                icon: muted[key] ? '🔊' : '🔇',
                label: `${muted[key] ? 'Rétablir' : 'Couper'} le son de ${name}`,
                keywords: 'audio silence',
                run: () => siteActionsRef.current.mute(t),
              },
              {
                id: `notify:${t.id}`,
                icon: t.notify === false ? '🔔' : '🔕',
                label: `${t.notify === false ? 'Rétablir' : 'Couper'} les notifications de ${name}`,
                keywords: 'pastille notifs',
                run: () => siteActionsRef.current.notify(t),
              },
              {
                id: `clear:${t.id}`,
                icon: '🧹',
                label: `Effacer les données de ${name}`,
                keywords: 'cookies cache déconnecter',
                hint: 'demande confirmation',
                run: () => siteActionsRef.current.clear(t),
              },
            ]
          : []),
      ]
    })
  const search = useSearch({
    cfg,
    links,
    notes,
    gh: gh.data?.enabled ? gh.data : null,
    local: on.local ? local.data : null,
    bcTasks,
    bcSearch: !!bc.data?.enabled && !!bc.data.loaded,
    trCards,
    trSearch: !!tr.data?.enabled && !!tr.data.loaded,
    searchRef,
    paused: !!menus.draft,
    track,
    copy,
    openNote: setOpenNoteId,
    openLocal,
    open: openSearched,
    tabs: searchTabs,
    onTab: (t) => {
      search.setQuery('')
      selectTab(tabKey(t))
    },
    commands: [...commands, ...siteCommands],
  })
  const currentScope = searchScopes.find((x) => x.id === search.scope) ?? SEARCH_SCOPES[0]
  // Portée devenue indisponible (fonctionnalité coupée) : on cherche partout.
  useEffect(() => {
    if (!searchScopes.some((x) => x.id === search.scope)) search.setScope('all')
  })

  // --- rendu ---------------------------------------------------------------
  // Réglages pas chargés : serveur qui redémarre (réessai seul), fichier abîmé
  // (proposer la dernière sauvegarde), ou autre — jamais de jargon (LoadTrouble).
  // Hauteur de la barre d'onglets du haut : un site affiché en dessous prend le reste.
  // Les pastilles passent à la ligne : la hauteur change aussi quand la fenêtre change de largeur.
  // Un seul observateur, refait seulement quand l'élément change (barre affichée, cachée, en bande masquée).
  const stripWatch = useRef<{ el: HTMLElement | null; ro: ResizeObserver | null }>({ el: null, ro: null })
  useLayoutEffect(() => {
    const el = document.getElementById(STRIP_ID)
    const measure = () => {
      const h = el ? el.offsetHeight + parseFloat(getComputedStyle(el).marginBottom || '0') : 0
      document.documentElement.style.setProperty('--strip-h', `${h}px`)
    }
    measure()
    const w = stripWatch.current
    if (w.el === el || typeof ResizeObserver === 'undefined') return
    w.ro?.disconnect()
    w.el = el
    w.ro = el ? new ResizeObserver(measure) : null
    if (el) w.ro!.observe(el)
  })
  useEffect(() => () => stripWatch.current.ro?.disconnect(), [])

  // « Pour commencer » (accueil) : ce qui est branché, relu à chaque retour sur
  // l'accueil et après chaque enregistrement.
  const setupWanted = tab === 'links' && !!raw && raw.ui?.setupHidden !== true
  const [setupState, setSetupState] = useState<{ github: boolean; basecamp: boolean; local: boolean; trello?: boolean } | null>(null)
  useEffect(() => {
    if (!setupWanted) return
    fetch('api/health', { cache: 'no-store' })
      .then((r) => r.json() as Promise<{ github: boolean; basecamp: boolean; local: boolean; trello?: boolean }>)
      .then(setSetupState)
      .catch(() => undefined)
  }, [setupWanted, raw])

  // ── vue scindée (issue #160) ──────────────────────────────────────────────
  // Plusieurs sites côte à côte : les sites déjà vivants sont posés en grille par CSS (`tile`), jamais
  // rechargés. Les réglages (`ui.split`) donnent le départ ; ceux de la barre de la vue ne durent que la vue.
  const [splitRects, setSplitRects] = useState<(Rect | null)[]>([])
  const [splitNotes, setSplitNotes] = useState<(string | null)[]>([null, null, null, null])
  const [guestVer, setGuestVer] = useState(0)
  const [detectedKb, setDetectedKb] = useState<'azerty' | 'qwerty'>('azerty')
  useEffect(() => {
    // « Automatique » : la touche Q porte-t-elle un q ? (Chromium) ; sans réponse, AZERTY.
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard
    kb?.getLayoutMap?.().then((m) => setDetectedKb(detectKeyboard(m.get('KeyQ')))).catch(() => undefined)
  }, [])
  const splitDefaults = useMemo(() => normalizeSplit(cfg?.ui.split), [cfg?.ui.split])
  // Le clavier (Réglages seulement) ne change que les étiquettes : les touches sont physiques.
  const splitPreset = presetOf(normalizeKeyboard(cfg?.ui.split), detectedKb)
  const splitN = split ? layoutOf(split.layout).n : 0
  // Clé de chaque case : `copy:<case>` pour une copie, la clé du site pour le vrai site (son, pause, touches, survol).
  const paneKeyOf = (st: { slots: (string | null)[]; copies: boolean[] }, i: number) => (st.slots[i] ? (st.copies[i] ? `copy:${i}` : st.slots[i]) : null)
  const splitShown = split ? Array.from({ length: splitN }, (_, i) => paneKeyOf(split, i)).filter((k): k is string => !!k) : []
  const realShown = splitShown.filter((k) => !k.startsWith('copy:'))
  const splitShownRef = useRef<string[]>([])
  splitShownRef.current = splitShown
  const splitSoundKey = split && split.focus.sound !== null ? paneKeyOf(split, split.focus.sound) : null
  // Webview (id) d'un site : la plus récente (un rechargement en change).
  const guestIdOf = useCallback((key: string) => {
    if (key.startsWith('copy:')) return copyGuests.current.get(Number(key.slice(5))) ?? null
    let found: number | null = null
    for (const [id, tid] of guestTab.current) if (`x:${tid}` === key && (found === null || id > found)) found = id
    return found
  }, [])
  const slotOfGuest = (id: number) => {
    for (const [slot, gid] of copyGuests.current) if (gid === id) return slot
    const tid = guestTab.current.get(id)
    const st = splitRef.current
    const i = tid && st ? st.slots.findIndex((k, j) => k === `x:${tid}` && !st.copies[j]) : -1
    return i
  }
  const noteSplit = useCallback((pane: number, text: string) => {
    setSplitNotes((n) => n.map((x, i) => (i === pane ? text : x)))
    window.setTimeout(() => setSplitNotes((n) => n.map((x, i) => (i === pane && x === text ? null : x))), 2200)
  }, [])
  const closeSplit = useCallback(() => setSplit(null), [])
  // Une couche (menu, fenêtre de confirmation ou de nom, liste de choix) est ouverte au-dessus de la vue : Échap est à elle.
  const layerOpen = () => !!document.querySelector(LAYER_SELECTOR)
  // Échap tapé dans un site : la page ferme sa couche, puis le relais du site arrive (un peu après) : il ne doit pas aussi
  // fermer la vue. On l'ignore le temps qu'il arrive.
  const ignoreLeaveUntil = useRef(0)
  useEffect(
    () =>
      desktop?.onGuestDown?.((kind) => {
        if (kind === 'escape' && document.querySelector(LAYER_SELECTOR)) ignoreLeaveUntil.current = Date.now() + 300
      }),
    [],
  )
  // Ouvrir la vue depuis Réglages ou Activité : on quitte cette page (une seule chose active), sans que ce
  // changement de page ne referme la vue qu'on ouvre.
  const keepOnTab = useRef(false)
  const leavePage = () => {
    if (tab !== 'settings' && tab !== 'events') return
    keepOnTab.current = true
    selectTab(lastNative.current)
  }
  // Fermée, la grille libère les sites : plus aucun emplacement, plus de panneau sous la souris.
  useEffect(() => {
    if (!split) setSplitRects([])
    hoverPane.current = null
  }, [!!split]) // eslint-disable-line react-hooks/exhaustive-deps
  // Vues enregistrées (#169) : lues dans la config, jamais d'erreur si la clé manque.
  const savedViews = useMemo(() => normalizeViews(raw?.splitViews), [raw?.splitViews])
  const embedSites = allTabs.filter((t) => t.embed && !isTemp(t) && !t.id.startsWith('dk-'))
  const openSavedView = (v: (typeof savedViews)[number], opts: { reset?: boolean } = {}) => {
    leavePage()
    const { keys, gone, copies } = viewSlots(v, embedSites, splitDefaults.mode)
    setSplitNotes([null, null, null, null])
    const prefs = v.prefs ?? splitDefaults
    // #180 : les copies reprennent à la dernière adresse notée (celle en attente d'écriture, si c'est la même vue).
    setCopyStart(lastKeeper.open(v.id, opts))
    setSplit({ viewId: v.id, copies, gone, ratios: v.ratios ?? {}, layout: v.layout, slots: keys, zoom: null, prefs, focus: { active: 0, sound: prefs.mode === 'scroll' ? 0 : null } })
  }
  // La config la plus récente, écritures en cours comprises (`useConfigState`) : toute écriture part d'ici.
  const rawRef = latestRaw
  const [composing, setComposing] = useState(false)
  const [editWarn, setEditWarn] = useState('')
  /** Écrit la liste des vues dans la config la plus récente ; `quiet` : écriture de fond, rejouée en silence sur un conflit. */
  const writeViews = (f: (views: typeof savedViews) => typeof savedViews, opts?: { quiet?: boolean }) => {
    const now = rawRef.current
    if (!now) return
    const build = (c: typeof now) => ({ ...c, splitViews: f(normalizeViews(c.splitViews)) })
    persist(build(now), opts?.quiet ? { quiet: true, rebase: build } : undefined)
  }
  // ── dernière adresse des copies (#180) ──────────────────────────────────
  // Notée à chaque navigation d'une copie, écrite regroupée et en silence par `lastKeeper` (règles dans lastKeeper.ts).
  const writeViewsRef = useRef(writeViews)
  writeViewsRef.current = writeViews
  const lastKeeper = useMemo(
    () =>
      createLastKeeper(
        {
          stored: (id) => {
            const v = normalizeViews(latestRaw.current?.splitViews).find((x) => x.id === id)
            return v ? (v.last ?? []) : null
          },
          write: (id, last) => writeViewsRef.current((views) => views.map((v) => (v.id === id ? withLast(v, last) : v)), { quiet: true }),
        },
        { now: () => Date.now(), set: (fn, ms) => window.setTimeout(fn, ms), clear: (t) => window.clearTimeout(t) },
      ),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // Adresse de départ notée par panneau, lue par les copies à leur création seulement (jamais rechargées après).
  const [copyStart, setCopyStart] = useState<(string | null)[]>([null, null, null, null])
  const noteLast = (slot: number, url: string | null) => {
    const s = splitRef.current
    // Pendant « Modifier la vue », rien n'est noté : Annuler repart de l'enregistré, sans adresse perdue.
    if (!s?.viewId || s.editing) return
    lastKeeper.note(s.viewId, slot, url)
  }
  /** Clic droit → « Repartir du début » : la vue oublie ses adresses (la prochaine ouverture repart de l'accueil des sites). */
  const restartView = (id: string) => {
    lastKeeper.adopt(id, [])
    writeViews((views) => views.map((v) => (v.id === id ? withLast(v, []) : v)))
  }
  // La vue se ferme (ou on en ouvre une autre) : les adresses en attente sont écrites tout de suite.
  const openViewId = split?.viewId
  useEffect(() => {
    if (!openViewId) return
    return () => lastKeeper.close(openViewId)
  }, [openViewId, lastKeeper])
  // Page cachée (fenêtre fermée, qui cache l'appli) ou quittée : ce qui attend part tout de suite, au mieux.
  useEffect(() => {
    const now = () => lastKeeper.flush()
    const hidden = () => document.visibilityState === 'hidden' && now()
    window.addEventListener('pagehide', now)
    window.addEventListener('beforeunload', now)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pagehide', now)
      window.removeEventListener('beforeunload', now)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [lastKeeper])
  /** Les cases qu'une vue ne gardera pas (onglet temporaire, container Docker) : on le dit avant d'enregistrer. */
  const confirmDropped = async (slots: (string | null)[], layout: string) => {
    const dropped = droppedSlots(slots.slice(0, layoutOf(layout).n), embedSites)
    if (!dropped.length) return true
    return confirmDialog({
      title: 'Enregistrer la vue ?',
      body: [
        `${dropped.length > 1 ? 'Les panneaux' : 'Le panneau'} ${dropped.map((i) => i + 1).join(', ')} ne ${dropped.length > 1 ? 'seront' : 'sera'} pas gardé${dropped.length > 1 ? 's' : ''} : un onglet temporaire ou un container Docker n'est jamais enregistré.`,
        `${dropped.length > 1 ? 'Ils reviendront vides' : 'Il reviendra vide'} à l'ouverture de la vue.`,
      ],
      confirmLabel: 'Enregistrer quand même',
    })
  }
  /** « Ajouter une vue scindée » : crée la vue enregistrée, à la fin de la barre, et l'ouvre. */
  const createView = (v: { name: string; layout: string; slots: (string | null)[]; kind: 'flux' | 'messagerie' }) => {
    const id = newViewId(savedViews.map((x) => x.id))
    // Le mode choisi garde les cases de Réglages s'il est celui de Réglages ; sinon il prend la synchro par défaut du mode.
    const mode = v.kind === 'flux' ? 'scroll' : 'classic'
    const view = makeView(id, v.name, v.layout, v.slots, embedSites, undefined, undefined, copiesFor(mode), splitDefaults.mode === mode ? splitDefaults : withMode(splitDefaults, mode))
    // Les adresses en attente d'une autre vue partent d'abord : l'ajout s'écrit ensuite sur la config qui les contient.
    lastKeeper.flush()
    writeViews((views) => [...views, view])
    setComposing(false)
    openSavedView(view)
  }
  /** Mode édition : Enregistrer garde la disposition, les sites et les proportions de la vue ouverte. */
  const saveEdit = async () => {
    const s = splitRef.current
    const cur = s?.viewId ? savedViews.find((v) => v.id === s.viewId) : undefined
    if (!s || !cur) return
    if (s.slots.slice(0, layoutOf(s.layout).n).filter(Boolean).length < 2) {
      setEditWarn('Une vue scindée a besoin de deux sites au moins')
      window.setTimeout(() => setEditWarn(''), 5000)
      return
    }
    if (!(await confirmDropped(s.slots, s.layout))) return
    const made = makeView(cur.id, cur.name, s.layout, s.slots, embedSites, s.ratios, { before: cur.before, folder: cur.folder }, copiesFor(s.prefs.mode), s.prefs)
    // #180 : un panneau dont le site a changé perd son adresse, les autres la gardent ; passée en Messagerie, la vue les
    // oublie toutes (pas de copies).
    const last = s.prefs.mode === 'scroll' ? keepLast({ slots: cur.slots, last: lastKeeper.pendingOf(cur.id) ?? cur.last }, made.slots) : []
    lastKeeper.adopt(cur.id, last)
    const view = withLast(made, last)
    writeViews((views) => views.map((v) => (v.id === cur.id ? view : v)))
    setSplit((x) => (x ? { ...x, editing: false, gone: viewSlots(view, embedSites, splitDefaults.mode).gone } : x))
  }
  const cancelEditRef = useRef<() => void>(() => undefined)
  const cancelEdit = () => {
    const id = splitRef.current?.viewId
    const cur = id ? normalizeViews(rawRef.current?.splitViews).find((v) => v.id === id) : undefined
    // Les adresses repartent de l'enregistré (rien n'a été noté pendant l'édition).
    if (cur) openSavedView(cur, { reset: true })
  }
  cancelEditRef.current = cancelEdit
  const editView = (v: (typeof savedViews)[number]) => {
    // Ce qui attend est écrit avant l'édition : Annuler repartira de là.
    lastKeeper.flush()
    openSavedView(v)
    setSplit((x) => (x ? { ...x, editing: true } : x))
  }
  const viewMenu = (e: React.MouseEvent, v: (typeof savedViews)[number]) => {
    e.preventDefault()
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: v.name,
      items: [
        { icon: '⚙', label: 'Modifier la vue…', onSelect: () => editView(v) },
        // Vue Flux : les copies reprennent à leur dernière adresse (#180) ; ceci les fait repartir de l'accueil des sites.
        ...(viewMode(v, splitDefaults.mode) === 'scroll'
          ? [{ icon: '↺', label: 'Repartir du début', onSelect: () => restartView(v.id) }]
          : []),
        {
          icon: '✎',
          label: 'Renommer',
          onSelect: async () => {
            const r = await askNameColor({ title: 'Renommer la vue', name: v.name, okLabel: 'Renommer', noColor: true })
            const now = rawRef.current
            if (r && now) persist({ ...now, splitViews: renameView(normalizeViews(now.splitViews), v.id, r.name) })
          },
        },
        {
          icon: '🗑',
          label: 'Supprimer',
          onSelect: () =>
            void confirmDialog({
              title: `Supprimer la vue « ${v.name} » ?`,
              body: ['Seule la vue disparaît de la barre : tes sites et leurs connexions ne bougent pas.', 'Tu peux revenir en arrière depuis Réglages → Sauvegardes.'],
              confirmLabel: 'Supprimer',
              danger: true,
            }).then((ok) => {
              const now = rawRef.current
              if (!ok || !now) return
              persist({ ...now, splitViews: removeView(normalizeViews(now.splitViews), v.id) })
              if (splitRef.current?.viewId === v.id) setSplit(null)
            }),
        },
      ],
    })
  }
  // Un site de la grille est monté et réveillé ; jamais mis en veille tant qu'il est affiché.
  const splitShownKey = splitShown.join('|')
  useEffect(() => {
    if (!realShown.length) return
    setVisited((v) => (realShown.every((k) => v.includes(k)) ? v : [...v, ...realShown.filter((k) => !v.includes(k))]))
    setAsleep((a) => (a.some((k) => realShown.includes(k)) ? a.filter((k) => !realShown.includes(k)) : a))
  }, [splitShownKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // Quitter vers une autre page ou lancer une recherche ferme la vue.
  useEffect(() => {
    if (keepOnTab.current) {
      keepOnTab.current = false
      return
    }
    closeSplit()
  }, [tab, closeSplit])
  useEffect(() => {
    if (search.query.trim()) closeSplit()
  }, [search.query, closeSplit])
  // Ce que l'appli retient dans les sites : table de touches tirée du mode (vide en Messagerie).
  const splitIds = splitShown.map(guestIdOf).filter((n): n is number => n !== null)
  const splitIdsKey = splitIds.join(',')
  useEffect(() => {
    if (!desktop?.splitConfig) return
    if (!split) return desktop.splitConfig({ open: false })
    desktop.splitConfig({
      open: true,
      table: interceptTable(split.prefs, splitN),
      field: FIELD_SELECTOR,
      sync: split.prefs.sync,
      ids: splitIds,
    })
  }, [!!split, split?.prefs, splitN, splitIdsKey, guestVer]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => desktop?.splitConfig?.({ open: false }), [])

  // Pause des vidéos (#168) : suit le panneau qui a le son. À chaque chargement de page (guestVer) la pause est
  // renvoyée (un rechargement efface le script du site) ; un site dont la webview a changé ou disparu repart de zéro.
  // Fermer la vue : voir CLOSE_KEEPS_PARKED_PAUSED (seul le site affiché reprend).
  // `view` : pause voulue par la vue (#168) ; `paused` : pause totale (vue ou #175 « Pause quand je n'y suis pas »).
  const pausedNow = useRef<Record<string, { id: number; paused: boolean; view: boolean }>>({})
  const pauseVer = useRef(0)
  // Les sites de la vue qui vient de se fermer, si la pause était active : ce sont eux qu'on garde en pause.
  const leftOpen = useRef<string[]>([])
  const searchingNow = search.query.trim().length > 0
  // Le réglage de chaque site (défaut du code compris) : relance l'effet quand l'un change.
  const pauseSig = allTabs.filter((t) => t.embed).map((t) => `${t.id}:${pauseHiddenOf(t) ? 1 : 0}`).join('|')
  useEffect(() => {
    if (!desktop?.splitDo) return
    const reload = pauseVer.current !== guestVer
    pauseVer.current = guestVer
    // Ce qui était dans la vue (si la pause y était active) et ce qu'on a déjà mis en pause : choix dans `pauseWanted`.
    if (split) leftOpen.current = split.prefs.mode === 'scroll' ? splitShown : leftOpen.current.filter((k) => !splitShown.includes(k))
    // Tous les sites chargés : un site garé est en pause d'après son réglage, vue ouverte ou non.
    const loaded = [...new Set(guestTab.current.values())].map((tid) => `x:${tid}`)
    const keys = new Set([...splitShown, ...Object.keys(pausedNow.current), ...(split ? [] : leftOpen.current), ...loaded])
    const byView: Record<string, boolean> = {}
    const want: Record<string, boolean> = {}
    for (const k of keys) {
      byView[k] = pauseWanted(k, {
        open: !!split,
        mode: (split?.prefs ?? splitDefaults).mode,
        shown: splitShown,
        sound: splitSoundKey,
        tab,
        prev: pausedNow.current[k]?.view,
        parked: leftOpen.current.includes(k),
      })
      // #175 : une copie suit le site d'origine, mais n'est jamais cachée (voir hiddenPauseWanted)
      const site = allTabsRef.current.find((t) => tabKey(t) === k)
      want[k] = byView[k] || (!!site && hiddenPauseWanted(k, pauseHiddenOf(site), { open: !!split, shown: splitShown, tab, searching: searchingNow }))
    }
    // un site affiché reprend et n'est plus suivi : une fois quitté, il vit sa vie comme avant
    if (!split) leftOpen.current = leftOpen.current.filter((k) => k !== tab)
    for (const k of keys) {
      const id = guestIdOf(k)
      const prev = pausedNow.current[k]
      if (id === null) {
        delete pausedNow.current[k]
        continue
      }
      const w = !!want[k]
      // webview changée : son état d'avant ne vaut plus ; page rechargée : une pause voulue est renvoyée
      const same = prev && prev.id === id && prev.paused === w && !(reload && w)
      if (same || (!prev && !w)) {
        if (prev) prev.view = byView[k]
        continue
      }
      pausedNow.current[k] = { id, paused: w, view: byView[k] }
      void desktop.splitDo(id, w ? 'pause' : 'resume')
    }
  }, [split?.prefs.mode, splitShownKey, splitSoundKey, !!split, guestVer, tab, searchingNow, pauseSig]) // eslint-disable-line react-hooks/exhaustive-deps
  // Le panneau sous la souris (`null` : la souris est hors de la grille) : J K et les flèches le visent (#177).
  const hoverPane = useRef<number | null>(null)
  // Clic ou chiffre (#191, ou Alt+chiffre) : le panneau devient actif ; en Flux il prend le son (dernier geste, #177).
  const doPick = useCallback(
    (pane: number, focusSite = true) => {
      const s = splitRef.current
      if (!s) return
      setSplit({ ...s, focus: focusOnGesture(s.focus, pane, s.prefs.mode) })
      const k = paneKeyOf(s, pane)
      const id = k ? guestIdOf(k) : null
      if (focusSite && id !== null) void desktop?.splitDo?.(id, 'focus')
    },
    [guestIdOf],
  )
  // Survol, ou vraie molette (relayée par l'appli comme un survol) : en Flux, ce panneau prend le son et le focus.
  const doHover = useCallback(
    (pane: number) => {
      hoverPane.current = pane
      const s = splitRef.current
      if (!s || s.prefs.mode !== 'scroll' || (s.focus.active === pane && s.focus.sound === pane)) return
      setSplit({ ...s, focus: focusOnGesture(s.focus, pane, s.prefs.mode) })
      const k = paneKeyOf(s, pane)
      const id = k ? guestIdOf(k) : null
      // « soft » : le survol ne vole pas le focus d'un champ de saisie en cours dans l'autre panneau.
      if (id !== null && !layerOpen()) void desktop?.splitDo?.(id, 'focusSoft')
    },
    [guestIdOf],
  )
  // La souris sort de la grille (barre de la vue, hors d'un site) : le son reste au dernier geste.
  const doLeave = useCallback(() => {
    hoverPane.current = null
  }, [])
  const doAction = useCallback(
    (a: SplitAction) => {
      const s = splitRef.current
      if (!s) return
      const n = layoutOf(s.layout).n
      if (a.type === 'focus') return doPick(a.pane)
      if (a.type === 'leave') {
        if (layerOpen() || Date.now() < ignoreLeaveUntil.current) return
        // En édition, Échap annule : jamais de changement perdu en silence.
        if (s.editing) return cancelEditRef.current()
        return s.zoom !== null ? setSplit({ ...s, zoom: null }) : setSplit(null)
      }
      if (a.type === 'zoom') return setSplit({ ...s, zoom: s.zoom === null ? s.focus.active : null })
      const target = a.type === 'scroll' ? a.pane : 'active'
      // Maj : tous les panneaux affichés (seul l'agrandi quand il y en a un) ; J K, flèches : celui sous la souris.
      const one = typeof target === 'number' ? target : target === 'hover' ? (hoverPane.current ?? s.focus.active) : s.focus.active
      const panes = target === 'all' ? (s.zoom !== null ? [s.zoom] : Array.from({ length: n }, (_, i) => i)) : [one]
      // Une touche de mixage, J K ou une flèche est un geste sur son panneau : il prend le son (dernier geste, #177).
      if ((typeof target === 'number' || target === 'hover') && one < n && (s.focus.active !== one || s.focus.sound !== one))
        setSplit({ ...s, focus: focusOnGesture(s.focus, one, s.prefs.mode) })
      const op = a.type === 'scroll' ? (a.page ? (a.dir > 0 ? 'pageNext' : 'pagePrev') : a.dir > 0 ? 'next' : 'prev') : a.id
      for (const pane of panes) {
        if (pane >= n) continue
        const k = paneKeyOf(s, pane)
        const id = k ? guestIdOf(k) : null
        if (id === null) continue
        void desktop?.splitDo?.(id, op).then((ok) => {
          if (ok === 'busy') noteSplit(pane, 'Brouillon en cours dans ce panneau')
          else if (!ok) noteSplit(pane, 'Action indisponible sur ce site')
        })
      }
    },
    [doPick, guestIdOf, noteSplit],
  )
  // Touches retenues dans un site (relayées par l'appli) et survol ou clic dans un site.
  useEffect(() => {
    const offKey = desktop?.onSplitKey?.((k) => {
      const s = splitRef.current
      if (!s) return
      const a = resolveKey({ ...k, ctrl: false, meta: false }, s.prefs, { editing: false, panes: layoutOf(s.layout).n })
      if (a) doAction(a)
    })
    const offHover = desktop?.onSplitHover?.((id, kind) => {
      const pane = slotOfGuest(id)
      if (pane < 0) return
      if (kind === 'pick') doPick(pane, false)
      else if (kind === 'leave') doLeave()
      else doHover(pane)
    })
    return () => {
      offKey?.()
      offHover?.()
    }
  }, [doAction, doPick, doHover, doLeave]) // eslint-disable-line react-hooks/exhaustive-deps
  // Touches tapées dans la page homedash elle-même (pas dans un site).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = splitRef.current
      // Les Échap rejoués par la page pour fermer ses menus (`onGuestDown`) ne sont pas des touches : jamais pris.
      if (!s || !e.isTrusted) return
      // Échap ferme la couche du dessus, pas la vue : la capture passe avant elle, on voit donc encore la couche.
      if (e.key === 'Escape' && layerOpen()) return
      const t = e.target as HTMLElement | null
      const a = resolveKey({ key: e.key, code: e.code, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey }, s.prefs, {
        editing: isEditing(t),
        panes: layoutOf(s.layout).n,
      })
      if (!a) return
      if (a.type !== 'leave') e.preventDefault()
      doAction(a)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [doAction])

  if (error && !cfg) return <LoadTrouble error={error} onRetry={retryLoad} />

  if (!cfg) {
    return (
      <div className="app">
        <div className="loading">chargement…</div>
      </div>
    )
  }

  const { ui } = cfg
  const ctx: SectionCtx = {
    cfg,
    gh,
    local,
    links,
    health,
    usage,
    notes,
    setNotes,
    openNoteId,
    setOpenNoteId,
    collapsed,
    toggleGroup,
    track,
    resetUsage,
    openLocal,
    linkMenu: menus.linkMenu,
    groupMenu: menus.groupMenu,
    infoMenu: menus.infoMenu,
    infoGroupMenu: menus.infoGroupMenu,
    infoPanelMenu: menus.infoPanelMenu,
  }
  const searching = search.query.trim().length > 0
  const hasChecks = links.some((l) => l.check) && ui.healthcheckInterval > 0
  /**
   * ⟳ de la barre du haut : tout ce qui peut avoir du nouveau, d'un coup. Le
   * serveur relit GitHub, Basecamp, Trello et le disque ; les sites relisent leurs
   * non-lus, et ceux en veille sont réveillés (ils se rendorment ensuite comme
   * d'habitude) ; la cloche est relue à mesure que les réponses arrivent.
   */
  const refreshAll = () => {
    if (syncing) return
    setSyncing(true)
    perfEvent('refresh-all', {})
    if (hasChecks) refresh()
    gh.refresh()
    local.refresh()
    if (bc.data?.configured) bc.refresh()
    if (tr.data?.configured) tr.refresh()
    void changelog.check()
    const now = Date.now()
    setAsleep((a) => {
      for (const k of a) lastSeen.current.set(k, now)
      return a.length ? [] : a
    })
    window.dispatchEvent(new Event(RECOUNT_TABS))
    for (const ms of [2500, 6000, 12000]) window.setTimeout(() => void events.refresh(), ms)
    // les sites réveillés ont le temps de charger avant une dernière relecture
    window.setTimeout(() => window.dispatchEvent(new Event(RECOUNT_TABS)), 8000)
    window.setTimeout(() => setSyncing(false), 6000)
  }
  const bcHidden = raw?.basecamp?.hidden ?? []
  const bcLate = lateCount(bc.data, bcHidden)
  const trHidden = raw?.trello?.hidden ?? []
  const trLate = trLateCount(tr.data, trHidden)
  // GitHub et Local : le même code, en ligne et sur le disque. Côte à côte dans
  // un seul bloc (« duo »), chacun garde son clic.
  const code = { id: 'code', title: 'Ton code : en ligne (GitHub) et sur ton disque (Local)' }
  // Image ou emoji choisi, sinon l'icône du site, recadrée pour que toutes aient la même échelle.
  const dockerEntry = (t: CustomTab) => dockerState.entries.find((e) => dockerTabId(e) === t.id)
  const iconOf: Record<string, React.ReactNode> = Object.fromEntries(
    allTabs.map((t) => [
      t.id,
      dockerEntry(t) ? (
        <DockerIcon name={t.label} />
      ) : isImageIcon(t.icon) ? (
        <SiteIcon url={t.url} name={t.label} image={t.icon} />
      ) : t.icon ? (
        t.icon
      ) : isLocal(t.url) ? (
        '📄'
      ) : (
        <SiteIcon url={t.url} name={t.label} enabled={ui.favicons} />
      ),
    ]),
  )
  iconRef.current = iconOf
  /** Onglets, dossiers et comptes de la barre de gauche : une écriture de config. */
  const saveTabs = (next: typeof customTabs, folders = tabFolders, sessions = tabSessions) =>
    raw &&
    persist({
      ...raw,
      tabs: next,
      // Quoi qu'il arrive à un site, les dossiers placés devant lui restent à leur place.
      tabFolders: keepFolderPlaces(
        regularTabs.filter((t) => !folderOf(t, tabFolders)),
        next,
        folders,
        (t) => !t.kept && !folderOf(t, folders),
      ),
      tabSessions: sessions,
    })
  /** Nouveau dossier (nom + couleur demandés) contenant ces onglets, dans cet ordre. */
  const newFolder = async (ids: string[]) => {
    const r = await askNameColor({ title: 'Nouveau dossier', name: `Dossier ${tabFolders.length + 1}` })
    if (!r) return
    const id = newFolderId(tabFolders.map((f) => f.id))
    const next = ids.reduce((acc, tid) => moveTab(acc, tid, null, id), customTabs)
    const before = placeForNew(regularTabs.filter((t) => !folderOf(t, tabFolders)), ids)
    saveTabs(next, [...tabFolders, { id, name: r.name, color: r.color, ...(before ? { before } : {}) }])
  }
  /** Nouveau compte de connexion, donné à cet onglet. */
  const newSession = async (tid: string) => {
    const r = await askNameColor({
      title: 'Nouveau compte',
      name: '',
      hint: 'Ses onglets partagent leur propre connexion, à part des autres : un compte « pro » et un « perso » pour le même site.',
    })
    if (!r) return
    const id = newSessionId(tabSessions.map((x) => x.id))
    saveTabs(
      customTabs.map((t) => (t.id === tid ? { ...t, session: id } : t)),
      tabFolders,
      [...tabSessions, { id, name: r.name, color: r.color }],
    )
  }
  /** Ouvrir un onglet dans le navigateur par défaut (appli) ou un nouvel onglet (navigateur). */
  const openOutside = (url: string) =>
    desktop
      ? desktop.openExternal(new URL(srcOf(url), window.location.href).href)
      : window.open(srcOf(url), '_blank', 'noopener')
  /** Adresse de la page affichée dans l'onglet ; pas encore chargé (veille, jamais ouvert) : la sienne. */
  const copyTabLink = (t: CustomTab) =>
    void copy(`tab:${t.id}`, pageUrl.current.get(t.id) ?? new URL(srcOf(t.url), window.location.href).href)
  const copyItem = (t: CustomTab): MenuItem => ({ icon: '⧉', label: 'Copier le lien', onSelect: () => copyTabLink(t) })
  const removeTab = (t: CustomTab) =>
    void confirmDialog({
      title: `Supprimer le site « ${t.label} » ?`,
      body: [
        t.url,
        "L'onglet disparaît de la barre. La connexion au site est conservée : rajouté plus tard, il sera encore connecté.",
        'Tu peux revenir en arrière depuis Réglages → Sauvegardes.',
      ],
      confirmLabel: 'Supprimer',
      danger: true,
    }).then((ok) => {
      if (!ok) return
      saveTabs(customTabs.filter((x) => x.id !== t.id))
      if (tab === tabKey(t)) selectTab(lastNative.current)
    })
  /**
   * Clic droit sur un onglet perso (icône ou onglet du haut), rangé comme celui
   * des liens : actions, puis Ranger (dossiers en pastilles), Compte (comptes en
   * pastilles, le choisi en évidence), Onglet (son, veille, modifier).
   */
  const tabMenu = (e: React.MouseEvent, t: (typeof customTabs)[number]) => {
    const here = folderOf(t, tabFolders)
    const mine = sessionOf(t, tabSessions)
    const setSession = (session?: string) =>
      saveTabs(customTabs.map((x) => (x.id === t.id ? { ...x, session } : x)))
    const web = t.embed && !isLocal(t.url)
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: t.label,
      items: [
        { icon: '↗', label: 'Ouvrir dans le navigateur', onSelect: () => openOutside(t.url) },
        copyItem(t),
        ...(t.embed
          ? [
              {
                icon: '↻',
                label: 'Recharger',
                // ⇧⌘R recharge l'onglet affiché : le rappeler sur un autre tromperait.
                hint: desktop && view === tabKey(t) ? keys('R', !reloadSwap) : undefined,
                onSelect: () => window.dispatchEvent(new CustomEvent(RELOAD_TAB, { detail: tabKey(t) })),
              },
            ]
          : []),
        { heading: 'Ranger' },
        tabFolders.length
          ? {
              icon: '📁',
              label: 'Dossier',
              chips: [
                { label: 'aucun', on: !here, onSelect: () => here && saveTabs(moveTab(customTabs, t.id, null)) },
                ...tabFolders.map((f) => ({
                  label: f.name,
                  color: f.color ?? '#60a5fa',
                  on: f.id === here,
                  onSelect: () => f.id !== here && saveTabs(moveTab(customTabs, t.id, null, f.id)),
                })),
              ],
            }
          : { icon: '📁', label: 'Aucun dossier pour l’instant', disabled: true, onSelect: () => undefined },
        { icon: '＋', label: 'Nouveau dossier avec ce site…', onSelect: () => void newFolder([t.id]) },
        // Comptes : seulement là où ils ont un effet (appli de bureau récente).
        ...(hasSessions && web
          ? [
              { heading: 'Compte' },
              {
                icon: '◉',
                label: 'Connexion',
                chips: [
                  { label: 'principal', on: !mine, onSelect: () => mine && setSession(undefined) },
                  ...tabSessions.map((x) => ({
                    label: x.name,
                    color: x.color,
                    on: mine?.id === x.id,
                    onSelect: () => mine?.id !== x.id && setSession(x.id),
                  })),
                ],
              },
              { icon: '＋', label: 'Nouveau compte…', hint: 'connexion à part', onSelect: () => void newSession(t.id) },
            ]
          : []),
        { heading: 'Ce site' },
        ...(t.embed ? [notifyItem(t), muteItem(t), sleepItem(t), ...clearItem(t)] : []),
        { icon: '✎', label: 'Modifier…', hint: 'nom, adresse', onSelect: () => openTabSettings(t.id) },
        { icon: '✕', label: 'Supprimer le site…', danger: true, onSelect: () => removeTab(t) },
      ],
    })
  }
  const folderMenu = (e: React.MouseEvent, f: (typeof tabFolders)[number]) => {
    const inside = customTabs.filter((t) => t.folder === f.id)
    // Compte du dossier (issue #60) : appliqué à chacun de ses sites (même stockage
    // qu'un compte choisi site par site) ; ceux ajoutés ensuite le prennent aussi.
    const setFolderSession = (session?: string) =>
      saveTabs(
        customTabs.map((t) => (t.folder === f.id ? { ...t, session } : t)),
        tabFolders.map((x) => (x.id === f.id ? { ...x, session } : x)),
      )
    const shared = inside.length && inside.every((t) => (t.session ?? '') === (inside[0].session ?? ''))
      ? inside[0].session
      : null
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: `${f.icon ?? '📁'} ${f.name}`,
      items: [
        {
          icon: '✎',
          label: 'Nom et couleur…',
          onSelect: async () => {
            const r = await askNameColor({ title: 'Dossier', name: f.name, color: f.color, okLabel: 'Enregistrer' })
            if (r) saveTabs(customTabs, tabFolders.map((x) => (x.id === f.id ? { ...x, name: r.name, color: r.color } : x)))
          },
        },
        ...(desktop && hasSessions && tabSessions.length
          ? [
              {
                icon: '◉',
                label: 'Compte de tout le dossier',
                chips: [
                  { label: 'principal', on: shared === undefined, onSelect: () => setFolderSession(undefined) },
                  ...tabSessions.map((x) => ({
                    label: x.name,
                    color: x.color,
                    on: shared === x.id,
                    onSelect: () => setFolderSession(x.id),
                  })),
                ],
              } as MenuItem,
            ]
          : []),
        { sep: true },
        {
          icon: '✕',
          label: 'Supprimer le dossier',
          hint: 'ses sites restent',
          danger: true,
          onSelect: () =>
            void confirmDialog({
              title: `Supprimer le dossier « ${f.name} » ?`,
              body: `Ses ${inside.length} site${inside.length > 1 ? 's' : ''} restent dans la barre de gauche, hors dossier.`,
              confirmLabel: 'Supprimer le dossier',
            }).then(
              (ok) =>
                ok &&
                saveTabs(
                  customTabs.map((t) => (t.folder === f.id ? { ...t, folder: undefined } : t)),
                  tabFolders.filter((x) => x.id !== f.id),
                ),
            ),
        },
      ],
    })
  }
  // ── liens et clic droit dans les sites (appli de bureau) ─────────────────
  const fromGuest = (id: number) => allTabs.find((t) => t.id === guestTab.current.get(id))
  /**
   * Ouvre `url` dans l'onglet perso `t` (et l'affiche). Le lien reste en attente
   * jusqu'à ce que l'onglet le prenne : pas encore monté (jamais ouvert, en veille),
   * il le charge au montage au lieu de son adresse (issue #18).
   */
  const openInTab = (t: CustomTab, url: string) => {
    search.setQuery('')
    pendingLinks.current.set(tabKey(t), url)
    selectTab(tabKey(t))
    window.dispatchEvent(new CustomEvent<OpenInTab>(OPEN_IN_TAB, { detail: { key: tabKey(t), url } }))
  }
  /**
   * Onglet temporaire sur `url`, avec ce compte (absent = connexion commune) :
   * toujours en haut, dans l'espace où l'on est (le dash depuis Réglages). Avant,
   * certains allaient en bas de la barre de gauche : deux places pour la même
   * chose (issue #60).
   */
  const openTemp = (url: string, session?: string) => openChild(spaceOf(tab) ?? DASH, url, session)
  /**
   * Compte d'un onglet ouvert par un lien dans `space` : celui de l'onglet perso du
   * site s'il en a un (on y est connecté), sinon celui de l'onglet d'origine.
   */
  const sessionFor = (space: string, url: string, from?: CustomTab) =>
    linkTarget(url, regularTabs, from)?.session ??
    (from ?? (space === DASH ? undefined : allTabs.find((x) => tabKey(x) === space)))?.session
  /**
   * Lien ouvert « ici » : un onglet temporaire en haut de l'espace `space` (le dash
   * ou un onglet perso). Pour le garder : clic droit → Garder dans Mes sites. Le
   * réglage « onglets gardés d'office » n'existe plus (issue #60) : deux niveaux,
   * temporaire ou Mes sites, au lieu de trois.
   */
  const openChild = (space: string, url: string, session?: string) => {
    const label = hostOf(url).replace(/^www\./, '') || 'Onglet'
    perfEvent('temp-open', { host: hostOf(url), space: space === DASH ? 'dash' : 'onglet' })
    search.setQuery('')
    const id = `tmp-${newTabId(allTabs.map((t) => t.id)).slice(2)}`
    setTemps((ts) => [...ts, { id, label, url, embed: true, session, parent: space }])
    selectTab(`x:${id}`)
  }
  /**
   * Où ouvrir un lien dans homedash (issue #52) : un site = un seul endroit.
   * Une page déjà ouverte en onglet est réaffichée ; un lien vers un site de la
   * barre de gauche ouvre ce site (le compte de l'onglet d'origine d'abord) ;
   * sinon un onglet temporaire là où l'on est. Avant, chaque clic rechargeait
   * le site en double (trois Gmail pour un lien cliqué deux fois).
   */
  const openHere = (space: string, url: string, from?: CustomTab) => {
    const open = allTabs.find((t) => (t.id.startsWith('tmp-') || t.parent) && samePage(t.url, url))
    if (open) {
      search.setQuery('')
      selectTab(tabKey(open))
      return
    }
    const target = linkTarget(url, regularTabs, from)
    // Le site lui-même (Telegram « ouvrir dans un nouvel onglet ») : un onglet à part.
    if (target && target.id !== from?.id) {
      // Le site avait une page ouverte : elle est remplacée, on dit comment la
      // retrouver (issue #60) plutôt que de la perdre en silence.
      const was = pageUrl.current.get(target.id)
      if (was && !samePage(was, url)) flashNotice(`Ouvert dans ${target.label} · ${keys('[')} pour revenir à la page d’avant`)
      return openInTab(target, url)
    }
    openChild(space, url, sessionFor(space, url, from))
  }
  inAppRef.current = (url, flip = false, searched = false) => {
    if (!desktop || (ui.openLinks === 'browser') !== flip) return false
    // homedash lui-même (une autre page servie par le container) : le navigateur.
    if (new URL(url, window.location.href).host === window.location.host) return false
    const space = spaceOf(tab) ?? DASH
    // Cherché depuis un site : une nouvelle navigation, pas un lien de ce site :
    // le site visé s'il est dans la barre de gauche, sinon un onglet temporaire.
    if (searched && space !== DASH) {
      const target = linkTarget(url, regularTabs)
      if (target) openInTab(target, url)
      else openTemp(url)
      return true
    }
    openHere(space, url)
    return true
  }
  openTempRef.current = (url) => openTemp(url)
  // ↗ d'un groupe de branche (cartes GitHub, issue #127) : une page par onglet temporaire, pas le site
  // GitHub de la barre (chaque lien y remplacerait le précédent). Une page déjà ouverte n'est pas doublée.
  openGroupOneRef.current = (url) => {
    if (allTabs.some((t) => (t.id.startsWith('tmp-') || t.parent) && samePage(t.url, url))) return
    openTemp(url)
  }
  openGroupRef.current = (urls, flip) => {
    if ((ui.openLinks === 'browser') !== flip) {
      for (const url of urls) desktop?.openExternal(url)
      return
    }
    // Une ouverture par rendu : l'id d'un onglet temporaire se calcule sur les onglets déjà là, deux
    // ouvertures dans le même rendu prendraient le même.
    urls.forEach((url, i) => window.setTimeout(() => openGroupOneRef.current(url), i * 60))
  }
  /** ⧉ de la barre : un onglet éphémère vierge (Google), avec le compte choisi s'il y en a. */
  const newTemp = (e: { clientX: number; clientY: number }) => {
    const start = 'https://www.google.com/'
    if (!hasSessions || !tabSessions.length) return openTemp(start)
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: 'Onglet temporaire',
      items: [
        { label: 'Compte principal', onSelect: () => openTemp(start) },
        ...tabSessions.map((s) => ({ label: `Compte ${s.name}`, onSelect: () => openTemp(start, s.id) })),
      ],
    })
  }
  // ＋ de la barre : une fenêtre ; « Plus de réglages » = Réglages → Onglets perso.
  const addTab = () => setAdding(true)
  const addTabInSettings = () => {
    setAdding(false)
    search.setQuery('')
    presetNewTab()
    // Réglages déjà ouvert : il bascule lui-même, sans perdre un brouillon.
    if (tab === 'settings') window.dispatchEvent(new Event(NEW_TAB_EVENT))
    else selectTab('settings')
  }
  /** Clic droit sur une ligne Docker : ses autres ports, repliés ici pour ne pas encombrer la barre. */
  const dockerMenu = (e: React.MouseEvent, t: CustomTab) => {
    const ports = dockerEntry(t)?.ports ?? []
    if (ports.length < 2) return
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: t.label,
      items: ports.slice(1).map((p) => ({ icon: '🔌', label: `Ouvrir le port ${p.port}`, onSelect: () => openTemp(p.url) })),
    })
  }
  /** ⚡ : le dash, à sa dernière vue (Raccourcis si on y est déjà). */
  const goHome = () => {
    search.setQuery('')
    if (spaceOf(tab) === DASH) return selectTab('links')
    const last = lastDash.current
    selectTab(!last.startsWith('x:') || allTabs.some((t) => tabKey(t) === last) ? last : lastNative.current)
  }
  const openSite = (key: string | undefined) => {
    setSwitcher(null)
    if (key === DASH) goHome()
    else if (key && key !== hereSite) {
      search.setQuery('')
      selectTab(key as TabId)
    }
  }
  switchStep.current = (step) => {
    const switcher = switcherNow.current
    if (step === 'cancel') return setSwitcher(null)
    if (typeof step === 'number') return switcher ? openSite(switcher.keys[step]) : undefined
    if (step === 'open') return switcher ? openSite(switcher.keys[switcher.index]) : undefined
    if (switcher) setSwitcherShown(true)
    if (switcher) return setSwitcher({ ...switcher, index: stepIndex(switcher.index, switcher.keys.length, step) })
    const keys = orderSites(recentSites.current, [DASH, ...allTabs.filter((t) => t.embed && !t.parent).map(tabKey)])
    if (keys.length < 2) return
    // Hors d'un site (Réglages) : pas de site actuel à sauter, le premier visé est le plus récent.
    const start = keys.indexOf(hereSite ?? '')
    setSwitcher({ keys, index: start < 0 ? (step === 'next' ? 0 : keys.length - 1) : stepIndex(start, keys.length, step) })
  }
  /** Clic droit sur la barre de gauche (hors icône) : ce qui n'a plus de bouton. */
  const railMenu = (e: React.MouseEvent) => {
    const at = { clientX: e.clientX, clientY: e.clientY }
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: 'Barre de gauche',
      items: [
        { icon: '＋', label: 'Ajouter un site', onSelect: addTab },
        ...(hasSplitView && embedSites.length > 1 ? [{ icon: '◫', label: 'Ajouter une vue scindée', onSelect: () => setComposing(true) }] : []),
        { icon: '⧉', label: 'Nouvel onglet temporaire', onSelect: () => newTemp(at) },
        ...(temps.length
          ? [{ icon: '✕', label: 'Fermer tous les onglets temporaires', hint: `${temps.length}`, onSelect: closeAllTemps }]
          : []),
        { sep: true },
        { icon: '▦', label: 'Disposition et taille…', onSelect: () => setRailPicker(at) },
      ],
    })
  }
  /** Clic droit sur Local, Basecamp ou Trello : ce que compte le compteur, et le masquer. */
  const badgeMenu = (e: React.MouseEvent, id: TabId, label: string, n: number, what: string) => {
    const hidden = !!n && badgeHidden[id] === n
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: label,
      items: [
        ...(n ? [{ heading: what }] : [{ heading: 'Rien à signaler : pas de compteur.' }]),
        ...(n && !hidden
          ? [{ icon: '🙈', label: 'Masquer le compteur', hint: 'il revient si le nombre change', onSelect: () => hideBadge(id, n) }]
          : []),
        ...(hidden ? [{ icon: '👁', label: 'Afficher le compteur', hint: `${n}`, onSelect: () => hideBadge(id, null) }] : []),
        { sep: true },
        { icon: '→', label: `Ouvrir ${label}`, onSelect: () => selectTab(id) },
      ],
    })
  }
  /** Clic droit sur ⚡ : où mettre les onglets de homedash (en haut, ou dans un dossier ⚡). */
  const homeMenu = (e: React.MouseEvent) => {
    const at = { clientX: e.clientX, clientY: e.clientY }
    const mark = (on: boolean) => (on ? '✓' : '')
    // Le compteur bleu de ⚡ : les onglets temporaires ouverts depuis homedash (liens cliqués).
    const opened = temps.filter((t) => parentOf(t) === DASH)
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: 'homedash',
      items: [
        { heading: 'Raccourcis, GitHub, Local…' },
        { icon: mark(!dashInRail), label: 'En haut de la page', hint: 'un clic sur ⚡, puis l’onglet', onSelect: () => changeDashInRail(false) },
        { icon: mark(dashInRail), label: 'Dans la barre, sous ⚡', hint: 'un seul clic ; ⚡ se replie', onSelect: () => changeDashInRail(true) },
        ...(opened.length
          ? [
              { sep: true as const },
              {
                icon: '✕',
                label: `Fermer ${opened.length > 1 ? `les ${opened.length} onglets ouverts` : 'l’onglet ouvert'} depuis homedash`,
                hint: 'le compteur bleu',
                onSelect: () => {
                  if (opened.some((t) => tabKey(t) === tab)) selectTab(lastNative.current)
                  setTemps((all) => all.filter((t) => parentOf(t) !== DASH))
                },
              },
            ]
          : []),
        { sep: true },
        { icon: '▦', label: 'Disposition et taille…', onSelect: () => setRailPicker(at) },
      ],
    })
  }
  /** Clic droit sur la barre d'onglets du haut (barre de gauche cachée). */
  const stripMenu = (e: React.MouseEvent) => {
    const at = { clientX: e.clientX, clientY: e.clientY }
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: 'Onglets en haut',
      items: [
        // Pas de retour direct à la barre de gauche : ça passe par le choix de disposition.
        { icon: '▦', label: 'Disposition et taille…', onSelect: () => setRailPicker(at) },
      ],
    })
  }
  /** Tous les onglets temporaires (pas les gardés), et retour à l'espace d'où l'on était. */
  const closeAllTemps = () => {
    const shownTemp = temps.find((t) => tabKey(t) === tab)
    perfEvent('temp-close', { count: temps.length, all: true })
    setTemps([])
    if (shownTemp) selectTab(shownTemp.parent && shownTemp.parent !== DASH ? (shownTemp.parent as TabId) : lastNative.current)
  }
  const closeTemp = (t: CustomTab) => {
    perfEvent('temp-close', { host: hostOf(t.url), kept: !!t.kept })
    if (t.kept) saveTabs(customTabs.filter((x) => x.id !== t.id))
    else setTemps((ts) => ts.filter((x) => x.id !== t.id))
    if (tab !== tabKey(t)) return
    // onglet d'un espace : son voisin, sinon l'espace lui-même (comme un navigateur)
    const space = parentOf(t)
    const sibs = space ? childrenOf(space) : []
    const i = sibs.findIndex((x) => x.id === t.id)
    const next = sibs[i + 1] ?? sibs[i - 1]
    selectTab(next ? tabKey(next) : space && space !== DASH ? (space as TabId) : lastNative.current)
  }
  /** Éphémère → un autre statut, sur la page où il est : gardé, ou onglet perso. */
  const promoteTemp = (t: CustomTab, kept: boolean) => {
    const url = tempUrl.current.get(t.id) ?? t.url
    const label = t.kept ? t.label : hostOf(url).replace(/^www\./, '') || t.label
    if (t.kept) {
      // déjà dans la config : on change juste son statut (et sa page)
      saveTabs(customTabs.map((x) => (x.id === t.id ? { ...x, url, kept: kept || undefined } : x)))
      return
    }
    const id = newTabId(allTabs.map((x) => x.id))
    // gardé : reste dans son espace ; ajouté à mes onglets : un onglet perso à part entière
    saveTabs([...customTabs, { ...t, id, url, label, parent: kept ? t.parent : undefined, ...(kept ? { kept: true } : {}) }])
    setTemps((ts) => ts.filter((x) => x.id !== t.id))
    if (tab === tabKey(t)) selectTab(`x:${id}`)
  }
  /** Gardé → éphémère simple (il disparaîtra au redémarrage). */
  const unkeep = (t: CustomTab) => {
    const id = `tmp-${newTabId(allTabs.map((x) => x.id)).slice(2)}`
    setTemps((ts) => [...ts, { ...t, id, kept: undefined, url: tempUrl.current.get(t.id) ?? t.url }])
    saveTabs(customTabs.filter((x) => x.id !== t.id))
    if (tab === tabKey(t)) selectTab(`x:${id}`)
  }
  const toggleSleep = (t: CustomTab) => {
    const sleep = t.sleep ? undefined : true
    if (t.id.startsWith('tmp-')) setTemps((ts) => ts.map((x) => (x.id === t.id ? { ...x, sleep } : x)))
    else saveTabs(customTabs.map((x) => (x.id === t.id ? { ...x, sleep } : x)))
  }
  /** Notifications de l'onglet : pastille et notifications du site (`notify`). */
  const toggleNotify = (t: CustomTab) => {
    const notify = t.notify === false ? undefined : false
    if (t.id.startsWith('tmp-')) setTemps((ts) => ts.map((x) => (x.id === t.id ? { ...x, notify } : x)))
    else saveTabs(customTabs.map((x) => (x.id === t.id ? { ...x, notify } : x)))
  }
  const notifyItem = (t: CustomTab): MenuItem => ({
    icon: t.notify === false ? '🔔' : '🔕',
    label: t.notify === false ? 'Rétablir les notifications' : 'Couper les notifications',
    hint: t.notify === false ? 'compteur et notifs' : 'ni compteur ni notifs',
    onSelect: () => toggleNotify(t),
  })
  const toggleMute = (t: CustomTab) => {
    const key = tabKey(t)
    setMuted((m) => ({ ...m, [key]: !m[key] }))
  }
  const muteItem = (t: CustomTab): MenuItem => ({
    icon: muted[tabKey(t)] ? '🔊' : '🔇',
    label: muted[tabKey(t)] ? 'Rétablir le son' : 'Couper le son',
    onSelect: () => toggleMute(t),
  })
  /** Clic droit → Effacer les données de ce site : cookies, stockage, cache, dans le compte de l'onglet. */
  const clearItem = (t: CustomTab): MenuItem[] => {
    const host = hostOf(tempUrl.current.get(t.id) ?? t.url)
    if (!desktop?.clearData || !host) return []
    const account = sessionOf(t, tabSessions)
    const base = host.replace(/^www\./, '')
    return [
      {
        icon: '🧹',
        label: 'Effacer les données de ce site',
        hint: account ? `compte ${account.name}` : 'compte principal',
        onSelect: () =>
          void confirmDialog({
            title: `Effacer les données de ${base} ?`,
            body: [
              `Cookies, données enregistrées et cache de ${base}${account ? ` dans le compte ${account.name}` : ''} sont effacés : tu en seras déconnecté.`,
              'Utile quand un site boude (captcha refusé, page qui tourne en boucle). Les autres sites et comptes ne bougent pas.',
            ],
            confirmLabel: 'Effacer',
            danger: true,
          }).then((ok) => {
            if (!ok) return
            void desktop
              ?.clearData?.(partitionOf(account?.id), host)
              .then(() => window.dispatchEvent(new CustomEvent(RELOAD_TAB, { detail: tabKey(t) })))
          }),
      },
    ]
  }
  siteActionsRef.current = {
    mute: toggleMute,
    notify: toggleNotify,
    clear: (t) => {
      const item = clearItem(t)[0]
      if (item && 'onSelect' in item) item.onSelect?.()
    },
  }
  refreshAllRef.current = refreshAll
  const sleepItem = (t: CustomTab): MenuItem => ({
    icon: '💤',
    label: t.sleep ? 'Ne plus mettre en veille' : 'Mettre en veille si inutilisé',
    hint: `${ui.tabSleepMinutes} min`,
    onSelect: () => toggleSleep(t),
  })
  const tempMenu = (e: React.MouseEvent, t: CustomTab) =>
    menus.openMenu({
      x: e.clientX,
      y: e.clientY,
      title: `${t.label} · onglet temporaire${t.kept ? ', gardé' : ''}`,
      items: [
        { icon: '↗', label: 'Ouvrir dans le navigateur', onSelect: () => openOutside(tempUrl.current.get(t.id) ?? t.url) },
        copyItem(t),
        { sep: true },
        { icon: '📌', label: 'Garder dans Mes sites', hint: 'dans la barre de gauche', onSelect: () => promoteTemp(t, false) },
        // Gardé avec l'ancien réglage : on peut encore le rendre temporaire.
        ...(t.kept ? [{ icon: '◌', label: 'Ne plus garder', hint: 'fermé au redémarrage', onSelect: () => unkeep(t) }] : []),
        { heading: 'Cet onglet' },
        notifyItem(t),
        muteItem(t),
        sleepItem(t),
        ...clearItem(t),
        { sep: true },
        { icon: '✕', label: 'Fermer', danger: !!t.kept, onSelect: () => closeTemp(t) },
        ...(allTemps.filter((x) => !x.kept).length > 1
          ? [{ icon: '✕', label: 'Fermer tous les onglets temporaires', hint: `${allTemps.filter((x) => !x.kept).length}`, onSelect: closeAllTemps }]
          : []),
      ],
    })
  /** Lien « nouvel onglet » d'un site (main.js) : un onglet perso de ce site, sinon false → navigateur. */
  const route = (url: string, fromId: number, flip = false): boolean => {
    // Réglage des liens (et ⌘clic, l'inverse) : comme ceux de la page (issue #32).
    if ((ui.openLinks === 'browser') !== flip) return false
    const from = fromGuest(fromId)
    // Depuis un site : son site s'il est dans la barre de gauche, sinon un onglet
    // temporaire dans l'espace d'origine (openHere).
    const space = from ? spaceOf(tabKey(from)) : null
    if (space) {
      openHere(space, url, from ?? undefined)
      return true
    }
    // Éphémère seul (barre de gauche) : comme avant.
    const target = linkTarget(url, regularTabs, from)
    if (!target) return false
    // Un site qui demande un nouvel onglet vers lui-même (Telegram « Open in new
    // tab », un lien target=_blank du même site) : un éphémère du même compte,
    // pas l'onglet d'origine rechargé sur cette adresse (issue #1).
    if (from && target.id === from.id) openTemp(url, from.session)
    else openInTab(target, url)
    return true
  }
  /** Comment ouvrir `url` : les onglets de ce site (avec leur compte), un éphémère (par compte), le navigateur. */
  /**
   * `clicks` : lien de homedash (pas d'un site), dont le clic suit `ui.openLinks` :
   * le choix du clic en tête, chacun avec sa touche (issue #32).
   */
  const openChoices = (url: string, clicks = false): MenuItem[] => {
    const here = spaceOf(tab) ?? DASH
    const outside = clicks && ui.openLinks === 'browser'
    const hint = (mine: boolean) => (clicks ? (mine ? 'clic' : keys('clic')) : undefined)
    const browser: MenuItem = {
      icon: '↗',
      label: 'Dans le navigateur',
      hint: hint(outside),
      onSelect: () => desktop?.openExternal(url),
    }
    // Ce que fait le clic (openHere) en tête : le site qui a cette adresse, sinon
    // un onglet temporaire. Les autres sites du même domaine (un autre compte) suivent.
    const sites = regularTabs.filter((x) => capturesLink(x, url))
    const first = linkTarget(url, regularTabs)
    const items: MenuItem[] = outside ? [browser] : []
    items.push(...[...sites].sort((a, b) => Number(b.id === first?.id) - Number(a.id === first?.id)).map((t) => {
      const s = sessionOf(t, tabSessions)
      return {
        icon: iconOf[t.id],
        label: `Dans ${t.label}`,
        ...(s ? { dot: s.color } : {}),
        hint: t.id === first?.id ? hint(!outside) : s?.name,
        onSelect: () => openInTab(t, url),
      }
    }))
    const temp = (session?: string) => openChild(here, url, session)
    items.push(
      hasSessions && tabSessions.length
        ? {
            icon: '◌',
            label: 'Nouvel onglet temporaire',
            chips: [
              { label: 'compte principal', onSelect: () => temp() },
              ...tabSessions.map((s) => ({ label: s.name, color: s.color, onSelect: () => temp(s.id) })),
            ],
          }
        : {
            icon: '◌',
            label: 'Nouvel onglet temporaire',
            hint: first ? undefined : hint(!outside),
            onSelect: () => temp(),
          },
    )
    if (!outside) items.push(browser)
    return items
  }
  openItemsRef.current = (url) => (desktop ? openChoices(url, true) : [])
  linkMenuRef.current = (x, y, url) =>
    menus.openMenu({
      x,
      y,
      title: shortLink(url),
      items: [
        { heading: 'Ouvrir' },
        ...openChoices(url, true),
        { sep: true },
        { icon: '⧉', label: 'Copier le lien', onSelect: () => void copy(`ctx:${url}`, url) },
      ],
    })
  /** Fenêtre « nouvelle issue » d'une tâche (repo, titre, besoin) ; faux si aucun repo suivi. */
  /** Clone local d'un repo (`~/dev/api`) d'après l'onglet Local : Claude Code s'y lance. */
  const cloneOf = (repo: string): string | null => {
    const [own, name] = repo.toLowerCase().split('/')
    const r = local.data?.repos?.find((x) => x.org?.toLowerCase() === own && x.repo?.toLowerCase() === name)
    return r?.display ?? null
  }
  const openTask = (task: IssueTask, start: 'read' | 'issue', comment?: number) => {
    const key = bcKey(task.url)
    askIssue({
      repos: bc.data?.github?.repos ?? [],
      task,
      start,
      onOpenSource: () => openLink(task.url),
      comment,
      existing: (key && issuesByTask(bc.data?.github?.issues ?? []).get(key)) || [],
      cloneOf,
      onOpen: openLink,
      onOpenOutside: desktop ? openOutside : undefined,
      onMade: bc.reload,
      linkable: bc.data?.github?.linked ?? [],
    })
  }
  const newIssue = (task: IssueTask, comment?: number): boolean => {
    if (!bc.data?.github?.repos?.length) return false
    openTask(task, 'issue', comment)
    return true
  }
  const openCard = (card: IssueCard, start: 'read' | 'issue', comment?: string) => {
    const key = trKey(card.url)
    askTrIssue({
      repos: tr.data?.github?.repos ?? [],
      card,
      start,
      onOpenSource: () => openLink(card.url),
      comment,
      existing: (key && issuesByCard(tr.data?.github?.issues ?? []).get(key)) || [],
      cloneOf,
      onOpen: openLink,
      onOpenOutside: desktop ? openOutside : undefined,
      onMade: tr.reload,
      linkable: tr.data?.github?.linked ?? [],
    })
  }
  const newTrIssue = (card: IssueCard, comment?: string): boolean => {
    if (!tr.data?.github?.repos?.length) return false
    openCard(card, 'issue', comment)
    return true
  }
  const trCardOf = (c: TrCard): IssueCard => ({ url: c.url, title: c.title, where: trWhere(c), board: c.board_id })
  const viewTrCard = (card: IssueCard, comment?: string) => openCard(card, 'read', comment)
  const bcTaskOf = (t: BcTask): IssueTask => ({ url: t.url, title: t.title, where: whereOf(t), project: t.project })
  /** Fiche d'une tâche (description, échanges), ouverte sur un échange s'il est donné. */
  const viewTask = (task: IssueTask, comment?: number) => openTask(task, 'read', comment)
  /** Résultat de recherche Basecamp → sa tâche (un commentaire mène à la sienne) et l'échange visé. */
  const foundTask = (item: BcFound): [IssueTask, number | undefined] => {
    const comment = /#__recording_(\d+)/.exec(item.url)
    return [
      {
        url: item.url.split('#')[0],
        title: item.type === 'Comment' ? item.title.replace(/^Re:\s*/, '') : item.title,
        where: [item.project, item.parent].filter(Boolean).join(' › '),
        project: item.project,
      },
      comment ? Number(comment[1]) : undefined,
    ]
  }
  /** « Créer une issue GitHub… » dans un menu, s'il y a un repo où la créer. */
  const issueItems = (task: IssueTask): MenuItem[] =>
    bc.data?.github?.repos?.length
      ? [{ icon: '🐙', label: 'Créer une issue GitHub…', onSelect: () => void newIssue(task) }]
      : []
  /** Clic droit sur une tâche de l'onglet Basecamp. */
  const bcTaskMenu = (e: React.MouseEvent, t: BcTask) => {
    e.preventDefault()
    const issue = issueItems(bcTaskOf(t))
    const items: MenuItem[] = desktop ? [{ heading: 'Ouvrir' }, ...openChoices(t.url), { sep: true }] : []
    items.push({ icon: '💬', label: 'Voir la tâche et ses échanges', onSelect: () => viewTask(bcTaskOf(t)) })
    items.push({ icon: '⧉', label: 'Copier le lien', onSelect: () => void copy(`ctx:${t.url}`, t.url) })
    if (issue.length) items.push({ sep: true }, ...issue)
    menus.openMenu({ x: e.clientX, y: e.clientY, title: t.title, items })
  }
  /** Clic droit dans un site (main.js) : le menu de homedash, selon ce qui est sous la souris. */
  const guestMenu = (m: GuestMenu): boolean => {
    const act = desktop?.guestAction
    if (!act) return false
    const items: MenuItem[] = []
    const section = (heading: string) => {
      if (items.length) items.push({ sep: true })
      items.push({ heading })
    }
    if (m.link) {
      section('Ouvrir')
      items.push(...openChoices(m.link))
      items.push({ sep: true })
      items.push({ icon: '⧉', label: 'Copier le lien', onSelect: () => act(m.id, 'copyText', { text: m.link }) })
      // Lien vers une tâche Basecamp (dans le site Basecamp) : en faire une issue.
      const key = bcKey(m.link)
      if (key) {
        const url = m.link.split(/[?#]/)[0]
        const t = [...(bc.data?.tasks.priorities ?? []), ...(bc.data?.tasks.others ?? [])].find((x) => bcKey(x.url) === key)
        const issue = issueItems(t ? { ...bcTaskOf(t), url } : { url, title: m.text.trim().slice(0, 200) })
        if (issue.length) items.push({ sep: true }, ...issue)
      }
      const trk = trKey(m.link)
      if (trk) {
        const url = m.link.split(/[?#]/)[0]
        const c = (tr.data?.cards ?? []).find((x) => x.short_link === trk)
        const card: IssueCard = c ? { ...trCardOf(c), url } : { url, title: m.text.trim().slice(0, 200) }
        if (tr.data?.github?.repos?.length) {
          items.push({ sep: true }, { icon: '🐙', label: 'Créer une issue GitHub…', onSelect: () => void newTrIssue(card) })
        }
      }
    }
    if (m.image) {
      section('Image')
      items.push({ icon: '⧉', label: "Copier l'image", onSelect: () => act(m.id, 'copyImage', { x: m.x, y: m.y }) })
      items.push({ icon: '↗', label: 'Ouvrir dans le navigateur', onSelect: () => desktop?.openExternal(m.image) })
    }
    if (m.editable) {
      section('Édition')
      items.push({ icon: '✂', label: 'Couper', hint: keys('X'), disabled: !m.text, onSelect: () => act(m.id, 'cut') })
      items.push({ icon: '⧉', label: 'Copier', hint: keys('C'), disabled: !m.text, onSelect: () => act(m.id, 'copy') })
      items.push({ icon: '📋', label: 'Coller', hint: keys('V'), onSelect: () => act(m.id, 'paste') })
      items.push({ icon: '▭', label: 'Tout sélectionner', hint: keys('A'), onSelect: () => act(m.id, 'selectAll') })
    } else if (m.text) {
      const q = m.text.trim().slice(0, 200)
      section('Texte')
      items.push({ icon: '⧉', label: 'Copier', hint: keys('C'), onSelect: () => act(m.id, 'copy') })
      items.push({
        icon: '⌕',
        label: `Rechercher « ${q.length > 24 ? q.slice(0, 24) + '…' : q} »`,
        onSelect: () => {
          // en onglet dans l'espace du site (éphémère seul : comme avant)
          const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`
          const from = fromGuest(m.id)
          const here = from ? spaceOf(tabKey(from)) : null
          if (here) openChild(here, url, sessionFor(here, url, from))
          else openTemp(url)
        },
      })
    }
    if (!items.length) {
      items.push({ icon: '←', label: 'Précédent', disabled: !m.canBack, onSelect: () => act(m.id, 'back') })
      items.push({ icon: '→', label: 'Suivant', disabled: !m.canForward, onSelect: () => act(m.id, 'forward') })
      items.push({ icon: '↻', label: 'Recharger', hint: keys('R', !reloadSwap), onSelect: () => act(m.id, 'reload') })
    }
    if (m.extensions?.length) {
      section('Extensions')
      for (const x of m.extensions)
        items.push({
          label: `${'\u2003'.repeat(x.depth)}${x.label}`,
          disabled: !x.enabled,
          onSelect: () => void desktop?.extensions?.({ action: 'menu', key: x.key }),
        })
    }
    const from = fromGuest(m.id)
    // x / y d'Electron : déjà dans la fenêtre (pas dans la webview).
    menus.openMenu({
      x: m.x,
      y: m.y,
      // Le lien visé (site + début du chemin), sinon l'onglet.
      title: m.link ? shortLink(m.link) : from?.label,
      items,
    })
    return true
  }
  routeRef.current = route
  menuRef.current = guestMenu

  const tabs: Tab[] = [
    { id: 'links', icon: '⚡', label: 'Raccourcis' },
    // L'onglet existe dès qu'un compte est branché, même si le compte affiché ne l'est pas.
    ...(on.github && (gh.data?.enabled || gh.data?.accounts?.some((a) => a.enabled))
      ? [{ id: 'github' as TabId, icon: '🐙', label: 'GitHub', group: code }]
      : []),
    // Toujours présent : le hook ne sonde que l'onglet ouvert, donc `local.data`
    // est nul tant qu'on n'a pas cliqué. La page explique elle-même son absence
    // de configuration, ce qu'un onglet manquant ne saurait pas faire.
    ...(on.local
      ? [
          {
            id: 'local' as TabId,
            icon: '💻',
            label: 'Local',
            badge: counted('local', local.todo),
            badgeTitle: `${local.todo} branche(s) locale(s) déjà fusionnée(s), encore sur le disque — clic droit : masquer`,
            onContext: (e: React.MouseEvent) =>
              badgeMenu(e, 'local', 'Local', local.todo, `${local.todo} branche(s) locale(s) déjà fusionnée(s), encore sur ton disque : l’onglet donne la commande pour les supprimer.`),
            group: code,
          },
        ]
      : []),
    // Dès que l'appli Basecamp est renseignée : connecté ou pas, l'onglet dit quoi faire.
    ...(on.basecamp && bc.data?.configured
      ? [
          {
            id: 'basecamp' as TabId,
            icon: '🏕',
            label: 'Basecamp',
            badge: counted('basecamp', bcLate),
            badgeTitle: `${bcLate} tâche(s) Basecamp en retard — clic droit : masquer`,
            onContext: (e: React.MouseEvent) =>
              badgeMenu(e, 'basecamp', 'Basecamp', bcLate, `${bcLate} tâche(s) qui te sont assignées, échéance passée. Les projets masqués dans l’onglet ne comptent pas.`),
          },
        ]
      : []),
    ...(on.trello && tr.data?.configured
      ? [
          {
            id: 'trello' as TabId,
            icon: '📋',
            label: 'Trello',
            badge: counted('trello', trLate),
            badgeTitle: `${trLate} carte(s) Trello en retard — clic droit : masquer`,
            onContext: (e: React.MouseEvent) =>
              badgeMenu(e, 'trello', 'Trello', trLate, `${trLate} carte(s) qui te sont assignées, échéance passée. Les tableaux masqués dans l’onglet ne comptent pas.`),
          },
        ]
      : []),
  ]
  /** Un onglet perso (ou éphémère) dans une barre d'onglets. */
  const entry = (t: CustomTab): Tab => ({
    id: tabKey(t),
    icon: iconOf[t.id],
    // onglet d'un espace : le titre de sa page, comme un navigateur
    label: parentOf(t) && childTitles[t.id] ? childTitles[t.id] : t.label,
    title: t.url,
    ...(t.embed ? {} : { href: srcOf(t.url) }),
    badge: t.embed && t.notify !== false ? tabCounts[tabKey(t)] : 0,
    badgeTitle: `${tabCounts[tabKey(t)] ?? 0} non lu(s) d'après la page`,
    badgeAlert: true,
    session: t.embed ? sessionOf(t, tabSessions) : undefined,
    // Comme son icône dans la barre de gauche : clic droit, ✕ des éphémères, glisser.
    ...(isTemp(t)
      ? { onContext: (e: React.MouseEvent) => tempMenu(e, t), onClose: () => closeTemp(t) }
      : { onContext: (e: React.MouseEvent) => tabMenu(e, t), movable: true }),
    asleep: asleep.includes(tabKey(t)),
    // 🔊 qui joue / 🔇 coupé, cliquable comme dans un navigateur
    ...(audible[tabKey(t)] || muted[tabKey(t)]
      ? { audio: muted[tabKey(t)] ? ('muted' as const) : ('on' as const), onToggleMute: () => toggleMute(t) }
      : {}),
  })
  const childEntries = (space: string) => childrenOf(space).map(entry)
  // Onglet perso supprimé (ou mémorisé d'une autre config) : retour aux raccourcis.
  const openCustom = allTabs.find((t) => tabKey(t) === tab && t.embed)
  const shown: TabId = tab.startsWith('x:') && !openCustom ? 'links' : tab
  /**
   * Barre d'onglets du haut. Avec la barre de gauche : le dash et ses onglets ouverts
   * par un lien, ou l'onglet perso affiché et les siens (rien s'il n'en a pas : une
   * rangée de moins). Sans elle : tout, chaque onglet ouvert par un lien après son espace.
   */
  const space = spaceOf(shown)
  const parentTab = space && space !== DASH ? regularTabs.find((t) => tabKey(t) === space) : undefined
  const strip: Tab[] | null = !railOn
    ? [
        ...tabs,
        ...childEntries(DASH),
        // Même ordre que la barre de gauche : un dossier est une pastille qui déplie ses sites.
        ...railEntries(
          regularTabs.filter((t) => !folderOf(t, tabFolders)),
          tabFolders,
        ).flatMap((e): Tab[] => {
          if ('tab' in e) return [entry(e.tab), ...childEntries(tabKey(e.tab))]
          const f = e.folder
          return [
            {
              // id d'affichage seulement (clé, menu) : un dossier n'est jamais passé à `selectTab`
              id: `f:${f.id}` as TabId,
              icon: f.icon ?? <span className="tab-folder-dot" style={{ background: f.color ?? '#60a5fa' }} />,
              label: f.name,
              color: f.color,
              onContext: (ev: React.MouseEvent) => folderMenu(ev, f),
              kids: regularTabs
                .filter((t) => folderOf(t, tabFolders) === f.id)
                .flatMap((t) => [entry(t), ...childEntries(tabKey(t))]),
            },
          ]
        }),
        ...allTemps.filter((t) => !parentOf(t)).map(entry),
        // Onglets en haut : les vues scindées s'ouvrent d'ici, comme dans la barre de gauche.
        ...savedViews.map((v): Tab => ({
          id: `f:view-${v.id}` as TabId,
          icon: '◫',
          label: v.name,
          badge: viewCounter(v, tabCounts, embedSites, splitDefaults.mode),
          badgeAlert: true,
          onOpen: () => openSavedView(v),
          onContext: (ev: React.MouseEvent) => viewMenu(ev, v),
        })),
        ...(dockerSites.length
          ? [{ id: 'f:docker' as TabId, icon: '🐳', label: 'Docker', kids: dockerSites.map(entry) }]
          : []),
        { id: 'settings' as TabId, icon: '⚙', label: 'Réglages' },
      ]
    : space === DASH
      ? // ⚡ en dossier : ses onglets sont dans la barre de gauche, en haut ne restent que ceux ouverts par un lien
        dashInRail
        ? childEntries(DASH).length
          ? childEntries(DASH)
          : null
        : [...tabs, ...childEntries(DASH)]
      : parentTab && childrenOf(space!).length
        ? [entry(parentTab), ...childEntries(space!)]
        : null
  // Barre de gauche : l'icône de l'espace affiché (⚡ pour le dash) est la sélection.
  const railActive = shown === 'settings' ? 'settings' : space === DASH ? null : (space ?? (shown.startsWith('x:') ? shown : null))
  // La recherche court-circuite les onglets : ses résultats valent partout.
  const view: TabId | 'search' = searching ? 'search' : shown
  // Vue scindée : l'emplacement de la case de ce site (`null` = pas dans la grille, ou grille agrandie sur un autre).
  const tileOf = (key: string): Rect | null => {
    if (!split) return null
    const i = split.slots.findIndex((k, j) => k === key && !split.copies[j])
    return i >= 0 && i < splitN ? (splitRects[i] ?? null) : null
  }
  const splitSites: PaneSite[] = allTabs.filter((t) => t.embed).map((t) => ({ key: tabKey(t), label: t.label, icon: iconOf[t.id], color: sessionOf(t, tabSessions)?.color, url: new URL(srcOf(t.url), window.location.href).href, partition: partitionOf(sessionOf(t, tabSessions)?.id) }))
  const setupOn = view === 'links' && setupWanted
  const openSection = (id: string) => {
    search.setQuery('')
    presetSettingsSection(id)
    selectTab('settings')
  }
  const setupSteps: SetupStep[] = [
    {
      id: 'sites',
      icon: '🗂',
      title: 'Ajoute tes sites',
      hint: 'Gmail, Chat, Claude… dans la barre de gauche, avec leurs non-lus.',
      done: customTabs.length > 0,
      action: 'Ajouter un site',
      run: addTab,
    },
    ...(on.github
      ? [{
          id: 'github',
          icon: '🐙',
          title: 'Connecte GitHub',
          hint: 'Tes branches, PRs et CI. Il faut un jeton GitHub : la page explique comment le créer.',
          done: setupState?.github,
          action: 'Connecter',
          run: () => openSection('set-github'),
        }]
      : []),
    ...(on.local
      ? [{
          id: 'local',
          icon: '💻',
          title: 'Choisis tes dossiers de code',
          hint: 'Les dossiers où sont tes clones git : homedash dit quelles branches tu peux supprimer.',
          done: setupState?.local,
          action: 'Choisir',
          run: () => openSection('set-local'),
        }]
      : []),
    ...(on.basecamp
      ? [{
          id: 'basecamp',
          icon: '🏕',
          title: 'Connecte Basecamp',
          hint: 'Tes tâches et tes notifications, en lecture seule.',
          done: setupState?.basecamp,
          action: 'Connecter',
          run: () => openSection('set-basecamp'),
        }]
      : []),
    ...(on.trello
      ? [{
          id: 'trello',
          icon: '📋',
          title: 'Connecte Trello',
          hint: 'Tes cartes et tes notifications, en lecture seule.',
          done: setupState?.trello,
          action: 'Connecter',
          run: () => openSection('set-trello'),
        }]
      : []),
    // Défauts = écran 49" : sur un écran plus petit, le texte paraît minuscule.
    ...(window.innerWidth < 4000
      ? [{
          id: 'display',
          icon: '🖥',
          title: 'Adapte l’affichage à ton écran',
          hint: 'Page trop large ou trop serrée ? Choisis sa largeur : toute la largeur sur un portable, centrée sur un grand écran.',
          done: raw?.ui?.pageWidth !== undefined,
          action: 'Choisir',
          run: () => openSection('set-display'),
        }]
      : []),
  ]
  const hiddenGroups = (raw?.groups ?? []).filter((g) => g.hidden)
  const hideSetup = () => raw && persist({ ...raw, ui: { ...(raw.ui ?? {}), setupHidden: true } })

  /** Réglages → Onglets perso ; avec un id, l'éditeur de cet onglet déplié. */
  const openTabSettings = (id?: string) => {
    search.setQuery('')
    if (id) presetEditTab(id)
    else presetSettingsSection('set-tabs')
    selectTab('settings')
  }

  return (
    <div
      // Site affiché : en-tête remonté dans la barre du haut et cadre bord à bord, que la barre de
      // gauche soit visible ou non (issue #129 : barres masquées, c'était le rendu le plus gaspilleur).
      className={`app${shown.startsWith('x:') ? ' is-site' : ''}${strip ? ' has-strip' : ''}${focus ? ' is-focus' : ''}`}
      style={layoutVars(ui)}
    >
      {focus ? <div className="topbar-hot" aria-hidden="true" /> : null}
      <TopBar
        site={view.startsWith('x:')}
        extensions={
          <ExtensionBar
            view={view.startsWith('x:') && !split ? view : null}
            guests={guestTab}
            onManage={() => {
              search.setQuery('')
              showSettingsSection('set-tabs:extensions')
              selectTab('settings')
            }}
          />
        }
        focus={view.startsWith('x:') || !!split ? { on: focus, toggle: toggleFocus } : undefined}
        unread={(() => {
          // Barres masquées : les compteurs des sites ne se voient plus nulle part (issue #130).
          // Rien à lire = rien d'affiché ; pas de réglage.
          if (!hideBars) return null
          const list = unreadSites(allTabs, tabCounts, tabKey, view.startsWith('x:') ? view : null)
          if (!list.length) return null
          const open = (key: string) => {
            search.setQuery('')
            selectTab(key as TabId)
          }
          const label = (s: (typeof list)[number]) =>
            `${s.tab.label} : ${s.n} non lu${s.n > 1 ? 's' : ''}${asleep.includes(s.key) ? ' (avant la mise en veille)' : ''}`
          const rest = list.slice(UNREAD_SHOWN)
          return (
            <div className="unread-sites" aria-label="Sites à lire">
              {list.slice(0, UNREAD_SHOWN).map((s) => (
                <button
                  key={s.key}
                  className={`icon-btn unread-site${asleep.includes(s.key) ? ' is-asleep' : ''}`}
                  title={label(s)}
                  aria-label={label(s)}
                  onClick={() => open(s.key)}
                >
                  <span className="unread-site-icon">{iconOf[s.tab.id]}</span>
                  <span className="unread-site-count">{s.n > 99 ? '99+' : s.n}</span>
                </button>
              ))}
              {rest.length ? (
                <button
                  className="icon-btn unread-more"
                  title={`Encore ${rest.length} site${rest.length > 1 ? 's' : ''} à lire`}
                  onClick={(e) => {
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                    menus.openMenu({
                      x: r.left,
                      y: r.bottom + 6,
                      title: 'Sites à lire',
                      items: rest.map((s) => ({ icon: iconOf[s.tab.id], label: label(s), onSelect: () => open(s.key) })),
                    })
                  }}
                >
                  +{rest.length}
                </button>
              ) : null}
            </div>
          )
        })()}
        query={search.query}
        onQuery={search.setQuery}
        placeholder={ui.searchPlaceholder}
        showClock={ui.showClock}
        theme={effectiveTheme}
        onTheme={switchTheme}
        onHelp={() => {
          showSettingsSection('help-guide')
          selectTab('settings')
        }}
        searchRef={searchRef}
        resultCount={searching ? search.hits.length : null}
        scope={{
          icon: currentScope.icon,
          label: search.scope === 'all' ? null : currentScope.label,
          onPick: (e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
            menus.openMenu({
              x: r.left,
              y: r.bottom + 6,
              title: 'Chercher dans',
              items: searchScopes.map((x) => ({
                icon: x.icon,
                label: x.label,
                hint: x.id === search.scope ? '✓' : undefined,
                onSelect: () => {
                  search.setScope(x.id)
                  searchRef.current?.focus()
                },
              })),
            })
          },
        }}
        onRefresh={refreshAll}
        refreshing={syncing}
        version={
          <VersionMenu data={changelog.data} busy={changelog.busy} onCheck={() => void changelog.check()} />
        }
        bell={
          // Le journal n'est plus un onglet : une cloche qu'on consulte sans
          // quitter ce qu'on fait. « Tout voir » ouvre l'historique complet.
          // Basecamp a la sienne : ses non-lus sont ceux de Basecamp, pas du journal.
          <>
            <EventBell
              events={events.events}
              todo={events.todo}
              todoErrors={events.todoErrors}
              ignored={todoIgnored.ignored}
              onIgnore={todoIgnored.ignore}
              onRestore={todoIgnored.restore}
              count={bellCount}
              latest={events.latest}
              prefs={cfg?.ui.bellKinds}
              messages={siteMessages.messages}
              onOpenMessage={(m) => {
                siteMessages.drop(m.key)
                search.setQuery('')
                selectTab(tabKey(m.tab))
              }}
              onClearMessages={siteMessages.clear}
              seen={events.seen}
              error={events.error}
              onOpen={events.markSeen}
              onShowAll={() => {
                search.setQuery('')
                selectTab('events')
              }}
              onClear={events.clear}
              inApp={inApp}
              basecamp={bc.data}
              onOpenBasecamp={() => selectTab('basecamp')}
              trello={tr.data}
              onOpenTrello={() => selectTab('trello')}
            />
          </>
        }
      />

      {railOn && hideBars ? <div className="rail-hot" aria-hidden="true" /> : null}
      {railOn ? (
        <Rail
          tabs={regularTabs}
          temps={allTemps.filter((t) => !parentOf(t))}
          kids={Object.fromEntries(
            [DASH, ...regularTabs.map(tabKey)].map((k) => [k === DASH ? 'links' : k, childrenOf(k).length]),
          )}
          asleep={asleep}
          warming={warming}
          audible={audible}
          muted={muted}
          onToggleMute={toggleMute}
          onTempMenu={tempMenu}
          onTempClose={closeTemp}
          folders={tabFolders}
          sessions={tabSessions}
          // une vue ouverte : aucun site ni ⚡ n'est « actif » (seule la vue l'est), d'où une valeur qui ne vise rien
          active={split ? 'vue-scindee' : railActive}
          size={railSize}
          labels={shownLabels}
          collapse={railLabels === 'none' ? undefined : { open: railOpen, onToggle: () => changeRailOpen(!railOpen) }}
          dockerSites={dockerSites}
          dockerOff={dockerOff.map((e) => ({ id: e.id, label: e.label, icon: <DockerIcon name={e.label} /> }))}
          onDockerMenu={dockerMenu}
          icons={iconOf}
          counts={tabCounts}
          onHome={goHome}
          onSettings={() => {
            search.setQuery('')
            selectTab('settings')
          }}
          onSelect={(key) => {
            search.setQuery('')
            selectTab(key)
          }}
          onAdd={addTab}
          onViewMove={(id, to) => writeViews((vs) => moveView(vs, id, to))}
          views={savedViews.map((v) => ({
            id: v.id,
            name: v.name,
            folder: v.folder,
            before: v.before,
            counter: viewCounter(v, tabCounts, embedSites, splitDefaults.mode),
            open: split?.viewId === v.id,
            onOpen: () => openSavedView(v),
            onContext: (e) => viewMenu(e, v),
          }))}
          onMenu={railMenu}
          onTabs={(next) => saveTabs([...next, ...keptTabs])}
          onFolders={(next) => saveTabs(customTabs, next)}
          onMerge={(dragged, target) => void newFolder([target.id, dragged.id])}
          onTabMenu={tabMenu}
          onFolderMenu={folderMenu}
          home={
            dashInRail
              ? tabs.map((t) => ({
                  id: t.id,
                  // ⚡ est déjà le dossier : Raccourcis y prend 🔗 (son icône dans les Réglages)
                  icon: t.id === 'links' ? '🔗' : t.icon,
                  label: t.label,
                  badge: t.badge,
                  badgeAlert: t.badgeAlert,
                  badgeTitle: t.badgeTitle,
                  onContext: t.onContext,
                  active: !split && shown === t.id,
                }))
              : undefined
          }
          onHomeMenu={homeMenu}
          onHomeTab={(id) => {
            search.setQuery('')
            selectTab(id as TabId)
          }}
        />
      ) : null}

      {/* Barre de gauche affichée : un site ou Réglages a la page pour lui, comme un
          serveur Discord ; la barre d'onglets de homedash revient avec ⚡. */}
      {!strip ? null : (
        <Tabs
          id={STRIP_ID}
          tabs={strip}
          active={split ? ('f:vue-scindee' as TabId) : shown}
          onSelect={selectTab}
          onMenu={railOn ? undefined : stripMenu}
          size={stripSize}
          autoHide={!railOn && hideBars}
          look={tabLook}
          onAdd={railOn ? undefined : addTab}
          onNewTemp={railOn || !desktop ? undefined : newTemp}
          onMove={(id, before) => {
            const d = customTabs.find((t) => tabKey(t) === id)
            const b = customTabs.find((t) => tabKey(t) === before)
            if (d && b) saveTabs(moveTab(customTabs, d.id, b.id, d.folder))
          }}
        />
      )}

      {allTabs
        // Dans l'appli, chargés un par un dès le départ : leurs pastilles arrivent sans les ouvrir.
        // En veille : démontés (mémoire rendue), remontés au clic.
        // Montés : ceux déjà ouverts, et dans l'appli ceux dont on suit les non-lus
        // (`preloads`) ; chaque site chargé coûte 100 à 400 Mo de mémoire.
        .filter(
          (t) =>
            t.embed &&
            (visited.includes(tabKey(t)) || warmable.slice(0, warmed).includes(tabKey(t))) &&
            !asleep.includes(tabKey(t)),
        )
        .map((t) => (
          <CustomTabView
            // une webview ne change pas de session : autre compte = nouvelle webview
            // (éphémère : son adresse suit la navigation, sans recréer la webview)
            key={`${t.id}:${isTemp(t) ? '' : t.url}:${sessionOf(t, tabSessions)?.id ?? ''}`}
            // compte supprimé = connexion commune
            tab={{ ...t, session: sessionOf(t, tabSessions)?.id }}
            session={sessionOf(t, tabSessions)}
            hidden={split ? !tileOf(tabKey(t)) : view !== tabKey(t)}
            tile={tileOf(tabKey(t))}
            onSettings={() => {
              if (!dockerSites.includes(t)) return openTabSettings(t.id)
              presetSettingsSection('set-docker')
              selectTab('settings')
            }}
            onCopyLink={() => copyTabLink(t)}
            copied={copiedKey === `tab:${t.id}`}
            onGuest={(id) => {
              guestTab.current.set(id, t.id)
              setGuestVer((v) => v + 1)
            }}
            takeLink={() => takeLink(tabKey(t))}
            icon={iconOf[t.id]}
            onNavigate={
              isTemp(t)
                ? (url) => {
                    tempUrl.current.set(t.id, url)
                    // éphémère simple : son nom suit le site ; gardé : rien n'est écrit
                    // (une écriture de config relance la lecture de GitHub)
                    if (!t.kept)
                      setTemps((ts) =>
                        ts.map((x) => (x.id === t.id ? { ...x, url, label: hostOf(url).replace(/^www\./, '') || x.label } : x)),
                      )
                  }
                : undefined
            }
            onVisit={(url, title) => {
              pageUrl.current.set(t.id, url)
              recordVisit(url, t.label, title)
              // onglet d'un espace : son nom suit le titre de la page
              if (title && parentOf(t)) {
                const name = title.length > 32 ? `${title.slice(0, 31)}…` : title
                setChildTitles((m) => (m[t.id] === name ? m : { ...m, [t.id]: name }))
              }
            }}
            onCount={(n) => setCount(tabKey(t), n)}
            onLoaded={(ms) => {
              perfEvent('load', { tab: t.label, host: hostOf(t.url), ms })
              setWarmLoaded((l) => (l.includes(tabKey(t)) ? l : [...l, tabKey(t)]))
            }}
            muted={effectiveMuted(tabKey(t), !!muted[tabKey(t)], {
              open: !!split,
              mode: split?.prefs.mode ?? 'classic',
              shown: splitShown,
              sound: splitSoundKey,
            })}
            merged={view === tabKey(t) && !split}
          />
        ))}

      {split ? (
        <SplitView
          layout={split.layout}
          onLayout={(id) => {
            const n = layoutOf(id).n
            const embeds = allTabs.filter((t) => t.embed).map(tabKey)
            setSplit({
              ...split,
              layout: id,
              ratios: {},
              zoom: null,
              slots: assignSites(split.slots, n, orderSites(recentSites.current, embeds)),
              focus: { ...split.focus, active: Math.min(split.focus.active, n - 1), sound: split.focus.sound !== null && split.focus.sound >= n ? 0 : split.focus.sound },
            })
          }}
          slots={split.slots}
          sites={splitSites}
          names={Object.fromEntries(Object.entries(siteNames(embedSites, tabSessions)).map(([id, n]) => [`x:${id}`, n]))}
          editing={!!split.editing}
          onSaveEdit={() => void saveEdit()}
          editWarning={editWarn}
          onCancelEdit={cancelEdit}
          ratios={split.ratios}
          onRatios={(next, commit) => {
            setSplit((x) => (x ? { ...x, ratios: next } : x))
            // Les proportions d'une vue enregistrée se gardent au lâcher du séparateur (en édition : à Enregistrer).
            const cur = split.viewId ? savedViews.find((v) => v.id === split.viewId) : undefined
            if (commit && cur && !split.editing) writeViews((vs) => vs.map((v) => (v.id === cur.id ? { ...v, ratios: next } : v)))
          }}
          gone={split.gone}
          copies={split.copies}
          copyStart={copyStart}
          onCopyNav={noteLast}
          onCopyGuest={(slot, id) => {
            if (id === null) {
              copyGuests.current.delete(slot)
              setAudible((a) => (a[`copy:${slot}`] ? { ...a, [`copy:${slot}`]: false } : a))
            } else copyGuests.current.set(slot, id)
            setGuestVer((v) => v + 1)
          }}
          copyMuted={Array.from({ length: 4 }, (_, i) => effectiveMuted(`copy:${i}`, false, { open: true, mode: split.prefs.mode, shown: splitShown, sound: splitSoundKey }))}
          onSite={(slot, key) => {
            const slots = [...split.slots]
            const from = key ? slots.indexOf(key) : -1
            // Un site n'est que dans une case : celui qu'on prend à une autre case y laisse la place à l'ancien.
            if (from >= 0 && from !== slot) slots[from] = slots[slot]
            slots[slot] = key
            // #180 : un autre site dans ce panneau repart de son accueil (l'adresse notée est celle de l'ancien site).
            setCopyStart((c) => c.map((u, i) => (i === slot || (from >= 0 && i === from) ? null : u)))
            // « Site retiré » ne s'affiche que tant qu'on n'a pas touché la case.
            setSplit({ ...split, slots, gone: split.gone.map((g, i) => (i === slot ? false : g)) })
          }}
          prefs={split.prefs}
          preset={splitPreset}
          onProfile={(id) =>
            // Le type décide copie ou vrai site (#179) : Messagerie → Flux ouvre des copies tout de suite, et l'inverse.
            setSplit({
              ...split,
              prefs: withMode(split.prefs, id),
              copies: copiesFor(id),
              focus: id === 'scroll' ? { active: split.focus.active, sound: split.focus.active } : { ...split.focus, sound: null },
            })
          }
          onPrefs={(patch) => setSplit({ ...split, prefs: { ...split.prefs, ...patch } })}
          active={split.focus.active}
          sound={split.focus.sound}
          muted={muted}
          audible={audible}
          zoom={split.zoom}
          onZoom={(slot) => setSplit({ ...split, zoom: slot, focus: slot === null ? split.focus : focusOnGesture(split.focus, slot, split.prefs.mode) })}
          onHover={doHover}
          onLeave={doLeave}
          onPick={(slot) => doPick(slot, false)}
          onClose={closeSplit}
          onRects={setSplitRects}
          notes={splitNotes}
        />
      ) : null}

      {view === 'search' ? (
        <SearchResults
          hits={search.hits}
          activeIndex={search.activeIndex}
          favicons={ui.favicons}
          faviconProvider={ui.faviconProvider}
          health={health}
          revealSecrets={false}
          copiedKey={copiedKey}
          infoColor={cfg.infos?.color ?? '#38bdf8'}
          noteColor={cfg.notes.color ?? '#facc15'}
          noteIcon={cfg.notes.icon ?? '📝'}
          emptyHint="Aucun résultat."
          counts={counts}
          gh={gh.data?.enabled ? gh.data : null}
          repos={cfg.repos}
          local={local.data}
          onOpenLocal={() => {
            search.setQuery('')
            openLocal()
          }}
          copy={copy}
          onActivate={search.activate}
          onHover={search.setActiveIndex}
          onBcIssue={
            bc.data?.github?.repos?.length
              ? (item) => {
                  search.setQuery('')
                  void newIssue(...foundTask(item))
                }
              : undefined
          }
          onBcView={(item) => {
            search.setQuery('')
            viewTask(...foundTask(item))
          }}
          onBcShow={(item) => {
            search.setQuery('')
            showBcTask(item.url)
            selectTab('basecamp')
          }}
          onTrIssue={
            tr.data?.github?.repos?.length
              ? (item) => {
                  search.setQuery('')
                  void newTrIssue({
                    url: item.url.split(/[?#]/)[0],
                    title: item.title,
                    where: [item.board, item.parent].filter(Boolean).join(' › '),
                    board: (tr.data?.cards ?? []).find((c) => c.url.split(/[?#]/)[0] === item.url.split(/[?#]/)[0])?.board_id,
                  }, item.comment_id ?? undefined)
                }
              : undefined
          }
          onTrView={(item) => {
            search.setQuery('')
            viewTrCard(
              {
                url: item.url.split(/[?#]/)[0],
                title: item.title,
                where: [item.board, item.parent].filter(Boolean).join(' › '),
              },
              item.comment_id ?? undefined,
            )
          }}
          onTrShow={(item) => {
            search.setQuery('')
            showTrTask(item.url)
            selectTab('trello')
          }}
        />
      ) : view === 'events' ? (
        <EventFeed
          events={events.events}
          error={events.error}
          seen={events.seen}
          onClear={events.clear}
          inApp={inApp}
          onClose={goBack}
          off={eventsOff}
        />
      ) : view === 'basecamp' ? (
        <BasecampView
          data={bc.data}
          error={bc.error}
          hidden={bcHidden}
          onHidden={(hidden) => raw && persist({ ...raw, basecamp: { ...raw.basecamp, hidden } })}
          onRefresh={bc.refresh}
          onTaskMenu={bcTaskMenu}
          onNewIssue={bc.data?.github?.repos?.length ? (t) => void newIssue(bcTaskOf(t)) : undefined}
          onShowTask={(t) => viewTask(bcTaskOf(t))}
          cloneOf={cloneOf}
          onSettings={() => {
            presetSettingsSection('set-basecamp')
            selectTab('settings')
          }}
        />
      ) : view === 'trello' ? (
        <TrelloView
          data={tr.data}
          error={tr.error}
          hidden={trHidden}
          onHidden={(hidden) => raw && persist({ ...raw, trello: { ...raw.trello, hidden } })}
          onRefresh={tr.refresh}
          onTaskMenu={(e, c) => {
            e.preventDefault()
            const card = trCardOf(c)
            const items: MenuItem[] = desktop ? [{ heading: 'Ouvrir' }, ...openChoices(c.url), { sep: true }] : []
            items.push({ icon: '💬', label: 'Voir la carte et ses échanges', onSelect: () => viewTrCard(card) })
            items.push({ icon: '⧉', label: 'Copier le lien', onSelect: () => void copy(`ctx:${c.url}`, c.url) })
            if (tr.data?.github?.repos?.length) {
              items.push({ sep: true }, { icon: '🐙', label: 'Créer une issue GitHub…', onSelect: () => void newTrIssue(card) })
            }
            menus.openMenu({ x: e.clientX, y: e.clientY, title: c.title, items })
          }}
          onShowCard={(c) => viewTrCard(trCardOf(c))}
          cloneOf={cloneOf}
          onSettings={() => {
            presetSettingsSection('set-trello')
            selectTab('settings')
          }}
        />
      ) : view === 'local' ? (
        <LocalRepos
          data={local.data}
          error={local.error}
          busy={local.busy}
          onRefresh={local.refresh}
          columns={ui.cardColumns}
          cardWidth={ui.cardWidth}
          onSettings={() => {
            presetSettingsSection('set-local')
            selectTab('settings')
          }}
        />
      ) : view === 'settings' ? (
        <SettingsPage
          config={raw}
          onSave={persist}
          onReload={reload}
          saving={saveState.kind === 'saving'}
          changelog={changelog}
          bars={bars}
        />
      ) : view === 'github' ? (
        <GithubView
          ctx={ctx}
          onSettings={() => {
            presetSettingsSection('set-github')
            selectTab('settings')
          }}
        />
      ) : view.startsWith('x:') ? null : (
        <>
          {setupOn ? (
            <SetupCard steps={setupSteps} onHide={hideSetup} onFeatures={() => openSection('set-features')} />
          ) : null}
          <QuickTiles
            title={ui.pinnedTitle}
            variant="pinned"
            links={pinnedTiles}
            onReorder={(pinnedOrder) => raw && persist({ ...raw, pinnedOrder })}
            counts={counts}
            health={health}
            favicons={ui.favicons}
            faviconProvider={ui.faviconProvider}
            onOpen={(l) => track(l.id)}
            onContext={menus.linkMenu}
          />

          <QuickTiles
            title={ui.tilesTitle}
            variant="used"
            links={usedTiles}
            counts={counts}
            health={health}
            favicons={ui.favicons}
            faviconProvider={ui.faviconProvider}
            onOpen={(l) => track(l.id)}
            onContext={menus.linkMenu}
          />

          {cfg.sidebar.length > 0 ? (
            <div className="side-row" style={{ ['--side-w' as string]: `${ui.sidebarWidth}px` }}>
              {cfg.sidebar.map((s) => (
                <Section key={s.key} section={s} ctx={ctx} />
              ))}
            </div>
          ) : null}

          <div className="board" style={{ ['--cat-w' as string]: `${ui.railWidth}px` }}>
            {cfg.sections.map((s) => (
              <Section key={s.key} section={s} ctx={ctx} />
            ))}
            {cfg.sections.length ? null : (
              <button className="btn board-empty" onClick={newGroup}>
                ＋ Créer une catégorie de liens
              </button>
            )}
          </div>
          {/* Catégories masquées (clic droit → Masquer) : sans ce rappel, elles
              étaient perdues de vue pour de bon (issue #57). */}
          {hiddenGroups.length ? (
            <button
              className="board-hidden"
              onClick={(e) =>
                menus.openMenu({
                  x: e.clientX,
                  y: e.clientY,
                  title: 'Catégories masquées',
                  items: [
                    ...hiddenGroups.map((g) => ({
                      icon: g.icon || '👁',
                      label: `Afficher « ${g.name} »`,
                      hint: `${g.links.length} lien${g.links.length > 1 ? 's' : ''}`,
                      onSelect: () => raw && persist(updateGroup(raw, g.name, { hidden: undefined })),
                    })),
                    ...(hiddenGroups.length > 1
                      ? [{
                          icon: '👁',
                          label: 'Tout afficher',
                          onSelect: () =>
                            raw && persist(hiddenGroups.reduce((c, g) => updateGroup(c, g.name, { hidden: undefined }), raw)),
                        }]
                      : []),
                  ],
                })
              }
            >
              {hiddenGroups.length} catégorie{hiddenGroups.length > 1 ? 's' : ''} masquée{hiddenGroups.length > 1 ? 's' : ''} — afficher
            </button>
          ) : null}
        </>
      )}

      {/* Les raccourcis qu'il rappelle (recherche, clic droit sur un lien) ne valent
          que sur Raccourcis : sous un site ou dans Local, il trompait (issue #58). */}
      {ui.showFooter && view === 'links' ? <Footer count={links.length} /> : null}

      <ContextMenu state={menus.menu} onClose={menus.closeMenu} />
      {railPicker ? (
        <RailLayoutPicker
          x={railPicker.clientX}
          y={railPicker.clientY}
          bars={bars}
          onClose={() => setRailPicker(null)}
        />
      ) : null}
      {switcher && switcherShown ? (
        <SiteSwitcher
          index={switcher.index}
          onHover={(index) => setSwitcher({ ...switcher, index })}
          onPick={(index) => openSite(switcher.keys[index])}
          sites={switcher.keys.map((key) => {
            const t = allTabs.find((x) => tabKey(x) === key)
            if (!t) return { key, label: 'homedash', icon: '⚡', host: 'Raccourcis, GitHub, Local…' }
            return {
              key,
              label: t.label,
              icon: iconOf[t.id],
              host: t.url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
              unread: t.notify !== false ? (tabCounts[key] ?? 0) : 0,
              asleep: asleep.includes(key),
              session: sessionOf(t, tabSessions),
            }
          })}
        />
      ) : null}
      {whatsNewOpen && newsShown.length ? (
        <WhatsNew
          versions={newsShown}
          from={cl?.upgraded_from ?? null}
          onClose={() => setWhatsNewOpen(false)}
          onGo={(go) => {
            setWhatsNewOpen(false)
            if ('tab' in go) {
              search.setQuery('')
              selectTab(go.tab)
            } else openSection(go.section)
          }}
        />
      ) : null}
      <ConfirmHost />
      <NameColorHost />
      <IssueHost />
      <TrIssueHost />
      {composing ? (
        <SplitViewComposer
          sites={splitSites.filter((x) => embedSites.some((t) => tabKey(t) === x.key))}
          names={Object.fromEntries(Object.entries(siteNames(embedSites, tabSessions)).map(([id, n]) => [`x:${id}`, n]))}
          recent={recentSites.current}
          onCreate={createView}
          onClose={() => setComposing(false)}
        />
      ) : null}
      {adding ? (
        <AddTabDialog
          folders={tabFolders}
          sessions={desktop && hasSessions ? tabSessions : []}
          onClose={() => setAdding(false)}
          onSplit={hasSplitView && embedSites.length > 1 ? () => {
            setAdding(false)
            setComposing(true)
          } : undefined}
          onMore={(t) => {
            if (!t) return addTabInSettings()
            const id = newTabId(allTabs.map((x) => x.id))
            saveTabs([...customTabs, { ...t, id }])
            setAdding(false)
            openTabSettings(id)
          }}
          onAdd={(t) => {
            const id = newTabId(allTabs.map((x) => x.id))
            const folderSession = tabFolders.find((f) => f.id === t.folder)?.session
            saveTabs([...customTabs, { ...t, id, ...(t.session || !folderSession ? {} : { session: folderSession }) }])
            setAdding(false)
            search.setQuery('')
            if (t.embed) selectTab(`x:${id}`)
          }}
        />
      ) : null}
      {reloaded ? <div className="toast toast-saved">↻ homedash rechargé</div> : null}
      {notice ? <div className="toast toast-saved">{notice}</div> : null}
      {copiedKey?.startsWith('tab:') ? <div className="toast toast-saved">⧉ Lien copié</div> : null}
      <UpdateProgress />
      {/* Sur l'accueil seulement : par-dessus un site, elle cachait la page (issue #44). */}
      {view === 'links' ? <DockHint /> : null}
      {menus.draft ? (
        <EditDialog
          draft={menus.draft}
          groups={cfg.groups}
          infoGroups={cfg.infos?.groups ?? []}
          onSave={menus.saveDraft} onClose={menus.closeDraft} />
      ) : null}

      <SaveToast state={saveState} onClose={() => setSaveState({ kind: 'idle' })} />
    </div>
  )
}

/** Témoin d'enregistrement des réglages, en bas à droite. */
function SaveToast({ state, onClose }: { state: SaveState; onClose: () => void }) {
  if (state.kind === 'error') {
    return (
      <div className="toast toast-error">
        ⚠ {state.message}
        <button className="toast-close" onClick={onClose}>
          ×
        </button>
      </div>
    )
  }
  if (state.kind === 'idle') return null
  return (
    <div className={`toast toast-${state.kind}`}>
      {state.kind === 'saving' ? 'enregistrement…' : '✓ Enregistré'}
    </div>
  )
}

/**
 * Réglages de mise en page (Réglages → Affichage) traduits en variables CSS.
 * Largeur en % de l'écran ; colonnes à 0 = automatiques.
 */
function layoutVars(ui: UiConfig): React.CSSProperties {
  const auto = `repeat(auto-fill, minmax(min(${ui.cardWidth}px, 100%), 1fr))`
  return {
    ['--link-w' as string]: `${ui.linkWidth}px`,
    ['--page-max' as string]: `${ui.pageWidth}%`,
    ['--cards-cols' as string]: ui.cardColumns > 0 ? `repeat(${ui.cardColumns}, minmax(0, 1fr))` : auto,
  }
}
