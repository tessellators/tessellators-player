import { useEffect, useMemo, useRef, useState } from 'react'
import { History, Play, Search as SearchIcon, X } from 'lucide-react'
import { ma, openDetail, playMedia, rememberSearch, saveRecent, setSearch, useStore, type DetailKind, type SearchKind } from '../store'
import { itemSubtitle, pickImage, sourceOptions } from '../ma/media'
import { pickTop, rankResults } from '../ma/rank'
import type { MediaItem, SearchResults, Track } from '../ma/types'
import { errorText } from '../ma/errors'
import { Art, Spinner, useDebounced, useMenu } from '../components/common'
import { MediaCard, MoreButton, SkeletonGrid, SkeletonRows, TrackRow, containerMenu, trackMenu } from '../components/media'
import { DetailPage } from './DetailView'

const KINDS: Array<[SearchKind, string]> = [
  ['all', 'All'],
  ['track', 'Tracks'],
  ['album', 'Albums'],
  ['artist', 'Artists'],
  ['playlist', 'Playlists'],
  ['podcast', 'Podcasts'],
  ['audiobook', 'Audiobooks']
]

export function SearchView({ active }: { active: boolean }) {
  const details = useStore((s) => s.details.search)
  const status = useStore((s) => s.status)
  const providers = useStore((s) => s.providers)
  const hasRecent = useStore((s) => s.recent.length > 0)
  // kept in the store so the search survives view changes and the mini player
  const { q, kind, source, res } = useStore((s) => s.search)
  const setQ = (v: string) => setSearch({ q: v })
  const setKind = (v: SearchKind) => setSearch({ kind: v })
  const setSource = (v: string) => setSearch({ source: v })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const query = useDebounced(q.trim(), 250)
  const input = useRef<HTMLInputElement>(null)
  const seq = useRef(0)
  const menu = useMenu()

  const musicProviders = useMemo(() => sourceOptions(providers, true), [providers])

  useEffect(() => {
    if (active && details.length === 0) setTimeout(() => input.current?.focus(), 30)
  }, [active, details.length])

  useEffect(() => {
    const focus = () => input.current?.focus()
    window.addEventListener('player:focus-search', focus)
    return () => window.removeEventListener('player:focus-search', focus)
  }, [])

  useEffect(() => {
    const c = ma()
    const key = `${kind}|${source}|${query}`
    if (!query || !c || status !== 'connected') {
      if (!query) setSearch({ res: null, key: '' })
      setLoading(false)
      setError(null)
      return
    }
    // back from another view or the mini player: the results are still here
    if (key === useStore.getState().search.key) return
    const my = ++seq.current
    setLoading(true)
    setError(null)
    const args: Record<string, unknown> = {
      search_query: query,
      media_types: kind === 'all' ? ['artist', 'album', 'track', 'playlist', 'podcast', 'audiobook'] : [kind],
      limit: kind === 'all' ? 25 : 50
    }
    if (source === 'library') args.library_only = true
    else if (source !== 'all') args.providers = [source]
    c.call<SearchResults>('music/search', args, 45000)
      .then((r) => {
        // the last results stay on screen until these replace them
        if (my === seq.current) setSearch({ res: r ? rankResults(r, query) : null, key })
      })
      .catch((e: Error) => {
        if (my === seq.current) setError(errorText(e))
      })
      .finally(() => {
        if (my === seq.current) setLoading(false)
      })
  }, [query, kind, source, status])

  if (details.length) {
    return <DetailPage detail={details[details.length - 1]} />
  }

  const tracks = res?.tracks ?? []
  const albums = res?.albums ?? []
  const artists = res?.artists ?? []
  const playlists = res?.playlists ?? []
  const podcasts = res?.podcasts ?? []
  const audiobooks = res?.audiobooks ?? []
  const total = tracks.length + albums.length + artists.length + playlists.length + podcasts.length + audiobooks.length
  const top = pickTop(res, query)

  return (
    <div className="view-inner">
      <div className="search-head">
        <div className="search-box">
          <SearchIcon size={20} style={{ opacity: 0.6 }} />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQ('')
              else if (e.key === 'Enter') rememberSearch()
            }}
            placeholder="Search tracks, albums, artists and playlists"
            spellCheck={false}
          />
          {loading && <Spinner />}
          {q && !loading && (
            <button className="icon-btn" onClick={() => setQ('')} title="Clear">
              <X size={18} />
            </button>
          )}
          {!q && <span className="kbd">Ctrl K</span>}
        </div>
        <div className="chips">
          {KINDS.map(([k, label]) => (
            <button key={k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
          <span className="sep" />
          <button className={`chip${source === 'all' ? ' on' : ''}`} onClick={() => setSource('all')}>
            All sources
          </button>
          <button className={`chip${source === 'library' ? ' on' : ''}`} onClick={() => setSource('library')}>
            My library
          </button>
          {musicProviders.map((p) => (
            <button key={p.id} className={`chip${source === p.id ? ' on' : ''}`} onClick={() => setSource(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="error-box">The search didn't work. {error}</div>}

      {!query && <RecentSearches onPick={(r) => { setQ(r); input.current?.focus() }} />}

      {!query && !hasRecent && (
        <div className="empty">
          <SearchIcon size={56} />
          <div className="big">Search everything</div>
          <div>Every source in your Music Assistant, in one search.</div>
        </div>
      )}

      {query && loading && !res && (
        <>
          <SkeletonRows n={5} />
          <div style={{ height: 30 }} />
          <SkeletonGrid n={6} />
        </>
      )}

      {query && res && total === 0 && !loading && (
        <div className="empty">
          <div className="big">No results</div>
          <div>Try another spelling or a different source.</div>
        </div>
      )}

      {res && total > 0 && kind === 'all' && (
        <>
          <h2 className="section">Top results</h2>
          <div className="top-results">
            {top.map((it) => (
              <TopCard key={it.uri} item={it} onMenu={(e) => menu.open(e, it.media_type === 'track' ? trackMenu(it as Track) : containerMenu(it))} />
            ))}
          </div>
          {tracks.length > 0 && (
            <>
              <h2 className="section">Tracks</h2>
              <div className="rows">
                {tracks.slice(0, 5).map((t) => (
                  <TrackRow key={t.uri} t={t} showAlbum={false} onPlay={() => void playMedia(t.uri, 'play')} onMenu={(e) => menu.open(e, trackMenu(t))} />
                ))}
              </div>
            </>
          )}
          <Section title="Artists" items={artists.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Albums" items={albums.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Playlists" items={playlists.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Podcasts" items={podcasts.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Audiobooks" items={audiobooks.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
        </>
      )}

      {res && kind === 'track' && tracks.length > 0 && (
        <div className="rows" style={{ marginTop: 12 }}>
          {tracks.map((t, i) => (
            <TrackRow key={t.uri} t={t} index={i} onPlay={() => void playMedia(t.uri, 'play')} onMenu={(e) => menu.open(e, trackMenu(t))} />
          ))}
        </div>
      )}
      {res && kind === 'album' && <Section title="" items={albums} onMenu={(e, it) => menu.open(e, containerMenu(it))} />}
      {res && kind === 'artist' && <Section title="" items={artists} onMenu={(e, it) => menu.open(e, containerMenu(it))} />}
      {res && kind === 'playlist' && <Section title="" items={playlists} onMenu={(e, it) => menu.open(e, containerMenu(it))} />}
      {res && kind === 'podcast' && <Section title="" items={podcasts} onMenu={(e, it) => menu.open(e, containerMenu(it))} />}
      {res && kind === 'audiobook' && <Section title="" items={audiobooks} onMenu={(e, it) => menu.open(e, containerMenu(it))} />}
      {menu.node}
    </div>
  )
}

function Section({ title, items, onMenu }: { title: string; items: MediaItem[]; onMenu: (e: React.MouseEvent, it: MediaItem) => void }) {
  if (!items.length) return null
  return (
    <>
      {title ? <h2 className="section">{title}</h2> : <div style={{ height: 18 }} />}
      <div className="grid">
        {items.map((it) => (
          <MediaCard key={it.uri} item={it} onMenu={(e) => onMenu(e, it)} />
        ))}
      </div>
    </>
  )
}

function TopCard({ item, onMenu }: { item: MediaItem; onMenu: (e: React.MouseEvent) => void }) {
  const isTrack = item.media_type === 'track'
  const kindLabel =
    {
      artist: 'Artist',
      album: 'Album',
      playlist: 'Playlist',
      track: 'Track',
      podcast: 'Podcast',
      audiobook: 'Audiobook'
    }[item.media_type] ?? ''
  const sub = isTrack || item.media_type === 'album' || item.media_type === 'audiobook' ? itemSubtitle(item) : ''
  const open = () => {
    if (isTrack) void playMedia(item.uri, 'play')
    else openDetail({ kind: item.media_type as DetailKind, item })
  }
  return (
    <div className={`top-card${item.media_type === 'artist' ? ' round' : ''}`} onContextMenu={onMenu}>
      <Art image={pickImage(item)} size={256} kind={item.media_type} />
      <button className="card-open t1" title={item.name} onClick={open}>
        {item.name}
      </button>
      <div className="t2">
        <span className="badge" style={{ marginRight: 8 }}>
          {kindLabel}
        </span>
        {sub}
      </div>
      <button
        className="card-play"
        style={{ right: 16, bottom: 16 }}
        title="Play"
        aria-label={`Play ${item.name}`}
        onClick={() => void playMedia(item.uri, isTrack ? 'play' : 'replace')}
      >
        <Play size={20} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
      </button>
      <MoreButton name={item.name} onMenu={onMenu} />
    </div>
  )
}

/** The last searches under the empty field, only on this device. */
function RecentSearches({ onPick }: { onPick: (q: string) => void }) {
  const recent = useStore((s) => s.recent)
  if (!recent.length) return null
  return (
    <section className="recent-searches" aria-label="Recent searches">
      <div className="head">
        <h2 className="section">Recent searches</h2>
        <button className="link" onClick={() => saveRecent([])}>
          Clear all
        </button>
      </div>
      {recent.map((r) => (
        <div key={r} className="recent-q">
          <button onClick={() => onPick(r)}>
            <History size={16} style={{ opacity: 0.6, flex: 'none' }} />
            {r}
          </button>
          <button className="icon-btn" title={`Remove “${r}”`} onClick={() => saveRecent(recent.filter((x) => x !== r))}>
            <X size={16} />
          </button>
        </div>
      ))}
    </section>
  )
}
