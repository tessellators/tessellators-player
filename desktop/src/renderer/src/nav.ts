import type { MediaItem, MediaItemImage } from './ma/types'

/**
 * Where you are in the app, the way back, and what the next start remembers.
 * Every change of place puts the old one on the history, so Back undoes exactly one step.
 * The Android app (`ui/Nav.kt`) follows the same rules.
 */

export type View = 'now' | 'search' | 'library' | 'queue' | 'settings'
export type DetailKind = 'album' | 'playlist' | 'artist' | 'podcast' | 'audiobook'
export type Detail = { kind: DetailKind; item: MediaItem }
export type BrowseView = 'search' | 'library'
export type LibTab = 'foryou' | 'playlists' | 'albums' | 'artists' | 'tracks' | 'podcasts' | 'audiobooks'
/** Where music lives: on this network (MA's filesystem providers) or a streaming service. */
export type Scope = 'all' | 'local' | 'online'
/** Podcasts are online only, so their tab swaps Local/Online for Pocket Casts' own lists. */
export type PodList = 'shows' | 'up_next' | 'new_releases' | 'in_progress' | 'starred' | 'history'
export type EpisodeOrder = 'newest' | 'oldest'

export interface Place {
  view: View
  details: Record<BrowseView, Detail[]>
  libTab: LibTab
}

/** How lists are shown: remembered, but not a step for Back. */
export interface ListPrefs {
  scope: Scope
  podList: PodList
  order: string
  fav: boolean
  episodeOrder: EpisodeOrder
}

export interface Nav extends Place {
  history: Place[]
  prefs: ListPrefs
}

export const START: Nav = {
  view: 'now',
  details: { search: [], library: [] },
  libTab: 'foryou',
  history: [],
  prefs: { scope: 'all', podList: 'shows', order: 'sort_name', fav: false, episodeOrder: 'newest' }
}

const MAX_STEPS = 50

/** Go somewhere; the place you leave becomes the next step back. */
export function step(from: Place & { history: Place[] }, to: Partial<Place>): Partial<Nav> {
  const { view, details, libTab } = from
  const next = { view, details, libTab, ...to }
  if (next.view === view && next.libTab === libTab && next.details === details) return {}
  return { ...next, history: [...from.history, { view, details, libTab }].slice(-MAX_STEPS) }
}

/** One step back, or null when there is none. A page kept from the last start goes back to its list. */
export function stepBack(s: Place & { history: Place[] }): Partial<Nav> | null {
  const last = s.history[s.history.length - 1]
  if (last) return { ...last, history: s.history.slice(0, -1) }
  if ((s.view === 'search' || s.view === 'library') && s.details[s.view].length) {
    return { details: { ...s.details, [s.view]: s.details[s.view].slice(0, -1) } }
  }
  return null
}

// ---------- the last place, kept for the next start ----------

const VIEWS: View[] = ['now', 'search', 'library', 'queue']
const KINDS: DetailKind[] = ['album', 'playlist', 'artist', 'podcast', 'audiobook']
const TABS: LibTab[] = ['foryou', 'playlists', 'albums', 'artists', 'tracks', 'podcasts', 'audiobooks']
const SCOPES: Scope[] = ['all', 'local', 'online']
const POD_LISTS: PodList[] = ['shows', 'up_next', 'new_releases', 'in_progress', 'starred', 'history']
export const ORDERS: Array<[string, string]> = [
  ['sort_name', 'Name A–Z'],
  ['sort_name_desc', 'Name Z–A'],
  ['timestamp_added_desc', 'Recently added'],
  ['last_played_desc', 'Recently played'],
  ['play_count_desc', 'Most played']
]

/** Only what a page needs to open again; it loads the rest from the server. */
function slim(d: Detail, image: (item: MediaItem) => MediaItemImage | null | undefined): Detail {
  const { item_id, provider, name, uri, media_type } = d.item
  return { kind: d.kind, item: { item_id, provider, name, uri, media_type, image: image(d.item) ?? null } }
}

/** `server`: open pages belong to one server and are dropped when another one is set up. */
export function saveNav(s: Omit<Nav, 'history'>, server: string, image: (item: MediaItem) => MediaItemImage | null | undefined): string {
  const pages = (l: Detail[]): Detail[] => l.map((d) => slim(d, image))
  return JSON.stringify({
    server,
    view: s.view,
    details: { search: pages(s.details.search), library: pages(s.details.library) },
    libTab: s.libTab,
    prefs: s.prefs
  })
}

export function loadNav(raw: string | null, server: string): Nav {
  let v: Record<string, unknown>
  try {
    v = JSON.parse(raw ?? '{}') ?? {}
  } catch {
    v = {}
  }
  const one = <T>(list: readonly T[], x: unknown, fallback: T): T => (list.includes(x as T) ? (x as T) : fallback)
  const pages = (l: unknown): Detail[] =>
    v.server === server && Array.isArray(l)
      ? (l as Detail[]).filter((d) => KINDS.includes(d?.kind) && [d.item?.item_id, d.item?.provider, d.item?.name, d.item?.uri].every((x) => typeof x === 'string')).slice(-MAX_STEPS)
      : []
  const details = v.details as Record<string, unknown> | undefined
  const p = (v.prefs ?? {}) as Record<string, unknown>
  return {
    view: one(VIEWS, v.view, START.view),
    details: { search: pages(details?.search), library: pages(details?.library) },
    libTab: one(TABS, v.libTab, START.libTab),
    history: [],
    prefs: {
      scope: one(SCOPES, p.scope, 'all'),
      podList: one(POD_LISTS, p.podList, 'shows'),
      order: one(ORDERS.map(([k]) => k), p.order, 'sort_name'),
      fav: p.fav === true,
      episodeOrder: one<EpisodeOrder>(['newest', 'oldest'], p.episodeOrder, 'newest')
    }
  }
}
