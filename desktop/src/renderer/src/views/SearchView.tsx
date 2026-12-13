import { useEffect, useMemo, useRef, useState } from 'react'
import { Play, Search as SearchIcon, X } from 'lucide-react'
import { ma, openDetail, playMedia, useStore, type DetailKind } from '../store'
import { artistNames, pickImage, sourceOptions } from '../ma/media'
import type { MediaItem, SearchResults, Track } from '../ma/types'
import { Art, Spinner, useDebounced, useMenu } from '../components/common'
import { MediaCard, SkeletonGrid, SkeletonRows, TrackRow, containerMenu, trackMenu } from '../components/media'
import { DetailPage } from './DetailView'

type Kind = 'all' | 'track' | 'album' | 'artist' | 'playlist' | 'podcast'
const KINDS: Array<[Kind, string]> = [
  ['all', 'All'],
  ['track', 'Tracks'],
  ['album', 'Albums'],
  ['artist', 'Artists'],
  ['playlist', 'Playlists'],
  ['podcast', 'Podcasts']
]

export function SearchView({ active }: { active: boolean }) {
  const details = useStore((s) => s.details.search)
  const status = useStore((s) => s.status)
  const providers = useStore((s) => s.providers)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [source, setSource] = useState<string>('all')
  const [res, setRes] = useState<SearchResults | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const query = useDebounced(q.trim(), 350)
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
    if (!query || !c || status !== 'connected') {
      setRes(null)
      setLoading(false)
      setError(null)
      return
    }
    const my = ++seq.current
    setLoading(true)
    setError(null)
    const args: Record<string, unknown> = {
      search_query: query,
      media_types: kind === 'all' ? ['artist', 'album', 'track', 'playlist', 'podcast'] : [kind],
      limit: kind === 'all' ? 25 : 60
    }
    if (source === 'library') args.library_only = true
    else if (source !== 'all') args.providers = [source]
    c.call<SearchResults>('music/search', args, 45000)
      .then((r) => {
        if (my === seq.current) setRes(r)
      })
      .catch((e: Error) => {
        if (my === seq.current) setError(e.message)
      })
      .finally(() => {
        if (my === seq.current) setLoading(false)
      })
  }, [query, kind, source, status])

  if (details.length) {
    return <DetailPage where="search" detail={details[details.length - 1]} />
  }

  const tracks = res?.tracks ?? []
  const albums = res?.albums ?? []
  const artists = res?.artists ?? []
  const playlists = res?.playlists ?? []
  const podcasts = res?.podcasts ?? []
  const total = tracks.length + albums.length + artists.length + playlists.length + podcasts.length
  const top = pickTop(query, res)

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

      {error && <div className="error-box">Search failed: {error}</div>}

      {!query && (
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
          <div className="top-result" style={{ marginTop: 12 }}>
            <div>
              <h2 className="section" style={{ marginTop: 0 }}>Top result</h2>
              {top && <TopCard item={top} onMenu={(e) => menu.open(e, top.media_type === 'track' ? trackMenu(top as Track) : containerMenu(top))} />}
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 className="section" style={{ marginTop: 0 }}>Tracks</h2>
              <div className="rows">
                {tracks.slice(0, 5).map((t) => (
                  <TrackRow key={t.uri} t={t} showAlbum={false} onPlay={() => void playMedia(t.uri, 'play')} onMenu={(e) => menu.open(e, trackMenu(t))} />
                ))}
              </div>
            </div>
          </div>
          <Section title="Artists" items={artists.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Albums" items={albums.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Playlists" items={playlists.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
          <Section title="Podcasts" items={podcasts.slice(0, 12)} onMenu={(e, it) => menu.open(e, containerMenu(it))} />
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

function pickTop(query: string, res: SearchResults | null): MediaItem | null {
  if (!res) return null
  const q = query.toLowerCase()
  const exact = (list: MediaItem[]) => list.find((i) => i.name.toLowerCase() === q)
  return (
    exact(res.artists ?? []) ??
    exact(res.albums ?? []) ??
    exact(res.playlists ?? []) ??
    exact(res.podcasts ?? []) ??
    exact(res.tracks ?? []) ??
    res.artists?.[0] ??
    res.tracks?.[0] ??
    res.albums?.[0] ??
    res.playlists?.[0] ??
    null
  )
}

function TopCard({ item, onMenu }: { item: MediaItem; onMenu: (e: React.MouseEvent) => void }) {
  const isTrack = item.media_type === 'track'
  const kindLabel = { artist: 'Artist', album: 'Album', playlist: 'Playlist', track: 'Track', podcast: 'Podcast' }[item.media_type] ?? ''
  const sub = isTrack || item.media_type === 'album' ? artistNames(item as Track) : ''
  const open = () => {
    if (isTrack) void playMedia(item.uri, 'play')
    else openDetail({ kind: item.media_type as DetailKind, item })
  }
  return (
    <div
      className={`top-card${item.media_type === 'artist' ? ' round' : ''}`}
      role="button"
      tabIndex={0}
      style={{ cursor: 'pointer' }}
      onClick={open}
      onKeyDown={(e) => e.key === 'Enter' && open()}
      onContextMenu={onMenu}
    >
      <Art image={pickImage(item)} size={256} kind={item.media_type} />
      <div className="t1" title={item.name}>
        {item.name}
      </div>
      <div className="t2">
        <span className="badge" style={{ marginRight: 8 }}>
          {kindLabel}
        </span>
        {sub}
      </div>
      <button
        className="card-play"
        style={{ right: 22, bottom: 22 }}
        title="Play"
        onClick={(e) => {
          e.stopPropagation()
          void playMedia(item.uri, isTrack ? 'play' : 'replace')
        }}
      >
        <Play size={20} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
      </button>
    </div>
  )
}
