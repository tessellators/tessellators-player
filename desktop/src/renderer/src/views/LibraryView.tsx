import { useEffect, useMemo, useRef, useState } from 'react'
import { Heart, RefreshCw, Search as SearchIcon, X } from 'lucide-react'
import { localProviderIds, ma, openTab, playMedia, rescanLocal, selectedQueue, setPrefs, useStore } from '../store'
import { ORDERS, type LibTab, type PodList, type Scope } from '../nav'
import type { MediaItem, PodcastEpisode, Track } from '../ma/types'
import { NO_LIMIT } from '../ma/client'
import { errorText } from '../ma/errors'
import { Segmented, Spinner, useDebounced, useMenu } from '../components/common'
import { MediaCard, SkeletonGrid, SkeletonRows, TrackRow, containerMenu, trackMenu } from '../components/media'
import { EpisodeRow, episodeMenu } from '../components/episodes'
import { DetailPage } from './DetailView'
import { ForYou, RecentlyPlayed } from '../components/shelf'

const TABS: Array<[LibTab, string]> = [
  ['foryou', 'For you'],
  ['playlists', 'Playlists'],
  ['albums', 'Albums'],
  ['artists', 'Artists'],
  ['tracks', 'Tracks'],
  ['podcasts', 'Podcasts'],
  ['audiobooks', 'Audiobooks']
]
const SCOPES: Array<[Scope, string]> = [
  ['all', 'All'],
  ['local', 'Local'],
  ['online', 'Online']
]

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

  // For you only when a streaming provider offers rows (Deezer Flow, Tidal mixes, …)
  const hasForYou = useMemo(() => Object.values(providers).some((p) => p.type === 'music' && p.domain !== 'builtin' && !!p.supported_features?.includes('recommendations')), [providers])
  const loaded = useStore((s) => s.loaded)
  const libTab = useStore((s) => s.libTab)
  const tab: LibTab = libTab === 'foryou' && loaded && !hasForYou ? 'playlists' : libTab
  const { scope, podList, order, fav } = useStore((s) => s.prefs)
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
  // a self-hosted audiobook server is neither local files nor a streaming service
  const showScope = tab !== 'podcasts' && tab !== 'audiobooks' && !forYou && localIds.length > 0 && onlineIds.length > 0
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
        if (!pocketCasts) {
          setError("Pocket Casts isn't set up in Music Assistant. Add it there to see these lists.")
          return
        }
        page = (await c.call<MediaItem[]>('music/browse', { path: `${pocketCasts.instance_id}://${podList}`, limit: NO_LIMIT }, 60000)) ?? []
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
      if (my === seq.current) setError(`${smartList ? 'This list' : 'The library'} didn't load. ${errorText(e)}`)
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

  if (details.length) return <DetailPage detail={details[details.length - 1]} />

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
      {/* what you look at, then how: filter, where it lives, favourites, order; two lines unless the window is wide */}
      <div className="lib-bar">
        <div className="tabs" role="tablist">
          {TABS.filter(([t]) => t !== 'foryou' || hasForYou || tab === 'foryou').map(([t, label]) => (
            <button key={t} role="tab" aria-selected={tab === t} className={`tab${tab === t ? ' on' : ''}`} onClick={() => openTab(t)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'podcasts' && pocketCasts && <Segmented label="Podcast list" value={podList} options={POD_LISTS} onChange={(v) => setPrefs({ podList: v })} />}
        {!smartList && !forYou && (
          <div className="lib-tools">
            <div className="mini-search">
              <SearchIcon size={16} style={{ opacity: 0.5 }} />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Filter ${tab}`} spellCheck={false} />
              {filter && (
                <button className="icon-btn" onClick={() => setFilter('')} title="Clear filter">
                  <X size={14} />
                </button>
              )}
            </div>
            {showScope && <Segmented label="Where the music lives" value={scope} options={SCOPES} onChange={(v) => setPrefs({ scope: v })} />}
            <button className={`chip toggle${fav ? ' on' : ''}`} aria-pressed={fav} title="Favourites only" onClick={() => setPrefs({ fav: !fav })}>
              <Heart size={14} fill={fav ? 'currentColor' : 'none'} /> Favourites
            </button>
            <select className="select" value={order} onChange={(e) => setPrefs({ order: e.target.value })} aria-label="Sort">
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
          {error && <div className="error-box">{error}</div>}

          {!items.length && loading && (tab === 'tracks' || smartList ? <SkeletonRows n={12} /> : <SkeletonGrid n={18} />)}
          {!items.length && !loading && !error && started && (
            <div className="empty">
              {smartList ? 'This list is empty in Pocket Casts.' : `Nothing here${filtersActive ? ' with these filters' : ''}.`}
              {tab === 'podcasts' && !pocketCasts && <div>Add the Pocket Casts provider in Music Assistant to see your shows here.</div>}
              {tab === 'audiobooks' && !filtersActive && <div>Add a source with audiobooks in Music Assistant, such as Audiobookshelf or a folder of audiobooks, to see them here.</div>}
              {scope === 'local' && showScope && !filtersActive && <div>New files show up after Music Assistant rescans. Use “Rescan local music” above.</div>}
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
