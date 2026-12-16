import { useEffect, useMemo, useRef, useState } from 'react'
import { Heart, RefreshCw, Search as SearchIcon, X } from 'lucide-react'
import { localProviderIds, ma, playMedia, rescanLocal, selectedQueue, useStore } from '../store'
import type { MediaItem, PodcastEpisode, Track } from '../ma/types'
import { Segmented, Spinner, useDebounced, useMenu } from '../components/common'
import { MediaCard, SkeletonGrid, SkeletonRows, TrackRow, containerMenu, trackMenu } from '../components/media'
import { EpisodeRow, episodeMenu } from '../components/episodes'
import { DetailPage } from './DetailView'
import { ForYou, RecentlyPlayed } from '../components/shelf'

type Tab = 'foryou' | 'playlists' | 'albums' | 'artists' | 'tracks' | 'podcasts'
const TABS: Array<[Tab, string]> = [
  ['foryou', 'For you'],
  ['playlists', 'Playlists'],
  ['albums', 'Albums'],
  ['artists', 'Artists'],
  ['tracks', 'Tracks'],
  ['podcasts', 'Podcasts']
]
const ORDERS: Array<[string, string]> = [
  ['sort_name', 'Name A–Z'],
  ['sort_name_desc', 'Name Z–A'],
  ['timestamp_added_desc', 'Recently added'],
  ['last_played_desc', 'Recently played'],
  ['play_count_desc', 'Most played']
]

/** Where music lives: on this network (MA's filesystem providers) or a streaming service. */
type Scope = 'all' | 'local' | 'online'
const SCOPES: Array<[Scope, string]> = [
  ['all', 'All'],
  ['local', 'Local'],
  ['online', 'Online']
]

/** Podcasts are online only, so their tab swaps Local/Online for Pocket Casts' own lists. */
type PodList = 'shows' | 'up_next' | 'new_releases' | 'in_progress' | 'starred' | 'history'
const POD_LISTS: Array<[PodList, string]> = [
  ['shows', 'Shows'],
  ['up_next', 'Up Next'],
  ['new_releases', 'New Releases'],
  ['in_progress', 'In Progress'],
  ['starred', 'Starred'],
  ['history', 'History']
]

const PAGE = 60

export function LibraryView({ active }: { active: boolean }) {
  const details = useStore((s) => s.details.library)
  const status = useStore((s) => s.status)
  const providers = useStore((s) => s.providers)
  const libraryVersion = useStore((s) => s.libraryVersion)
  const syncing = useStore((s) => s.syncing)
  useStore((s) => s.queues)

  const localIds = useMemo(() => localProviderIds(), [providers])
  const onlineIds = useMemo(
    () =>
      Object.values(providers)
        .filter((p) => p.type === 'music' && p.domain !== 'builtin' && !p.domain.startsWith('filesystem'))
        .map((p) => p.instance_id),
    [providers]
  )
  const pocketCasts = useMemo(() => Object.values(providers).find((p) => p.domain === 'pocketcasts' && p.available !== false) ?? null, [providers])

  // For you only when a streaming provider offers rows (Deezer Flow, Tidal mixes, …), #62
  const hasForYou = useMemo(() => Object.values(providers).some((p) => p.type === 'music' && p.domain !== 'builtin' && !!p.supported_features?.includes('recommendations')), [providers])
  const [tab, setTab] = useState<Tab>('playlists')
  const [scope, setScope] = useState<Scope>('all')
  const [podList, setPodList] = useState<PodList>('shows')
  const [order, setOrder] = useState('sort_name')
  const [fav, setFav] = useState(false)
  const [filter, setFilter] = useState('')
  const search = useDebounced(filter.trim(), 300)
  const [items, setItems] = useState<MediaItem[]>([])
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [started, setStarted] = useState(false)
  const seq = useRef(0)
  const sentinel = useRef<HTMLDivElement>(null)
  const menu = useMenu()

  const forYou = tab === 'foryou'
  const smartList = tab === 'podcasts' && podList !== 'shows'
  const showScope = tab !== 'podcasts' && !forYou && localIds.length > 0 && onlineIds.length > 0
  const currentUri = selectedQueue()?.current_item?.media_item?.uri

  // load lazily: only once the Library view is first opened
  useEffect(() => {
    if (active) setStarted(true)
  }, [active])

  /** reset: reload from the top; keep: reload as many items as are shown now (library changed) */
  const load = async (mode: 'reset' | 'more' | 'keep') => {
    const c = ma()
    if (!c || status !== 'connected' || forYou) return
    const my = mode === 'more' ? seq.current : ++seq.current
    setLoading(true)
    setError(null)
    try {
      let page: MediaItem[]
      let limit = PAGE
      if (smartList) {
        if (!pocketCasts) throw new Error('The Pocket Casts provider is not set up in Music Assistant.')
        page = (await c.call<MediaItem[]>('music/browse', { path: `${pocketCasts.instance_id}://${podList}` }, 60000)) ?? []
        if (my !== seq.current) return
        setItems(page)
        setDone(true)
        return
      }
      const offset = mode === 'more' ? items.length : 0
      if (mode === 'keep') limit = Math.max(PAGE, items.length)
      const args: Record<string, unknown> = { limit, offset, order_by: order }
      if (search) args.search = search
      if (fav) args.favorite = true
      if (showScope && scope === 'local') args.provider = localIds
      if (showScope && scope === 'online') args.provider = onlineIds
      page = (await c.call<MediaItem[]>(`music/${tab}/library_items`, args, 60000)) ?? []
      if (my !== seq.current) return
      setItems((prev) => (mode === 'more' ? [...prev, ...page] : page))
      setDone(page.length < limit)
    } catch (e) {
      if (my === seq.current) setError((e as Error).message)
    } finally {
      if (my === seq.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (!started) return
    setItems([])
    setDone(false)
    void load('reset')
  }, [started, tab, order, fav, search, status, scope, podList, showScope, pocketCasts?.instance_id])

  // MA added or removed items (a rescan, a new favourite elsewhere): refresh in place
  useEffect(() => {
    if (started && libraryVersion > 0 && !smartList) void load('keep')
  }, [libraryVersion])

  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loading && !done && items.length) void load('more')
      },
      { rootMargin: '600px' }
    )
    io.observe(el)
    return () => io.disconnect()
  })

  if (details.length) return <DetailPage where="library" detail={details[details.length - 1]} />

  const filtersActive = !!search || fav || (showScope && scope !== 'all')

  return (
    <div className="view-inner">
      <div className="lib-head">
        <h1 className="view-title">Library</h1>
        {localIds.length > 0 && tab !== 'podcasts' && (
          <button
            className="btn ghost"
            onClick={() => void rescanLocal()}
            disabled={syncing}
            title="Music Assistant rescans your local folders every 12 hours. This asks it to do it now."
          >
            <RefreshCw size={15} className={syncing ? 'spin' : ''} /> {syncing ? 'Rescanning local music…' : 'Rescan local music'}
          </button>
        )}
      </div>
      <RecentlyPlayed active={active} />
      {/* one line (#61): what you look at, then how: filter, where it lives, favourites, order */}
      <div className="lib-bar">
        <div className="tabs" role="tablist">
          {TABS.filter(([t]) => t !== 'foryou' || hasForYou).map(([t, label]) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`tab${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'podcasts' && pocketCasts && <Segmented label="Podcast list" value={podList} options={POD_LISTS} onChange={setPodList} />}
        {!smartList && !forYou && (
          <div className="lib-tools">
            <div className="mini-search">
              <SearchIcon size={16} style={{ opacity: 0.5 }} />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter ${tab}`} spellCheck={false} />
              {filter && (
                <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setFilter('')} title="Clear filter">
                  <X size={14} />
                </button>
              )}
            </div>
            {showScope && <Segmented label="Where the music lives" value={scope} options={SCOPES} onChange={setScope} />}
            <button className={`chip toggle${fav ? ' on' : ''}`} aria-pressed={fav} title="Favourites only" onClick={() => setFav((f) => !f)}>
              <Heart size={14} fill={fav ? 'currentColor' : 'none'} /> Favourites
            </button>
            <select className="select" value={order} onChange={(e) => setOrder(e.target.value)} aria-label="Sort">
              {ORDERS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            {loading && <Spinner />}
          </div>
        )}
      </div>
      {forYou && <ForYou active={active} />}

      {!forYou && (
        <>
          {error && <div className="error-box">{smartList ? error : `Could not load the library: ${error}`}</div>}

          {!items.length && loading && (tab === 'tracks' || smartList ? <SkeletonRows n={12} /> : <SkeletonGrid n={18} />)}
          {!items.length && !loading && !error && started && (
            <div className="empty">
              {smartList ? 'This list is empty in Pocket Casts.' : `Nothing here${filtersActive ? ' with these filters' : ''}.`}
              {tab === 'podcasts' && !pocketCasts && <div style={{ fontSize: 13 }}>Add the Pocket Casts provider in Music Assistant to see your shows here.</div>}
              {scope === 'local' && showScope && !filtersActive && <div style={{ fontSize: 13 }}>New files show up after Music Assistant rescans. Use “Rescan local music” above.</div>}
            </div>
          )}

          {smartList ? (
            <div className="rows">
              {(items as PodcastEpisode[]).map((e) => (
                <EpisodeRow key={e.uri} e={e} showShow current={e.uri === currentUri} onMenu={(ev) => menu.open(ev, episodeMenu(e))} />
              ))}
            </div>
          ) : tab === 'tracks' ? (
            <div className="rows">
              {(items as Track[]).map((t, i) => (
                <TrackRow key={t.uri} t={t} index={i} onPlay={() => void playMedia(t.uri, 'play')} onMenu={(e) => menu.open(e, trackMenu(t))} />
              ))}
            </div>
          ) : (
            <div className="grid">
              {items.map((it) => (
                // the source badge says nothing once Local or Online is chosen, and podcasts are all Pocket Casts
                <MediaCard key={it.uri} item={it} showSource={tab !== 'podcasts' && (!showScope || scope === 'all')} onMenu={(e) => menu.open(e, containerMenu(it))} />
              ))}
            </div>
          )}
        </>
      )}
      <div ref={sentinel} style={{ height: 1 }} />
      {menu.node}
    </div>
  )
}
