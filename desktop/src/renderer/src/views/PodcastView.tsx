import { useEffect, useMemo, useRef, useState } from 'react'
import { Play, Search as SearchIcon, X } from 'lucide-react'
import { ma, playMedia, selectedQueue, setPrefs, useStore } from '../store'
import type { EpisodeOrder } from '../nav'
import { episodeTime, sortEpisodes } from '../ma/episodes'
import { filterByName } from '../ma/rank'
import { pickImage } from '../ma/media'
import type { MediaItem, Podcast, PodcastEpisode } from '../ma/types'
import { NO_LIMIT } from '../ma/client'
import { errorText } from '../ma/errors'
import { Art, useMenu } from '../components/common'
import { EpisodeRow, episodeMenu } from '../components/episodes'
import { SkeletonRows, SourceChips } from '../components/media'

export function PodcastView({ item }: { item: MediaItem }) {
  const top = useRef<HTMLDivElement>(null)
  const status = useStore((s) => s.status)
  useStore((s) => s.queues)
  const [podcast, setPodcast] = useState<Podcast | null>(null)
  const [episodes, setEpisodes] = useState<PodcastEpisode[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const order = useStore((s) => s.prefs.episodeOrder)
  const menu = useMenu()
  const currentUri = selectedQueue()?.current_item?.media_item?.uri

  useEffect(() => {
    const v = top.current?.closest('.view')
    if (v) v.scrollTop = 0
  }, [item])

  useEffect(() => {
    const c = ma()
    if (!c || status !== 'connected') return
    let cancelled = false
    setEpisodes(null)
    setError(null)
    const ref = { item_id: item.item_id, provider_instance_id_or_domain: item.provider }
    Promise.all([
      c.call<Podcast>('music/podcasts/get', ref).catch(() => item as Podcast),
      c.call<PodcastEpisode[]>('music/podcasts/podcast_episodes', { ...ref, limit: NO_LIMIT }, 120000)
    ])
      .then(([p, eps]) => {
        if (cancelled) return
        setPodcast(p ?? (item as Podcast))
        setEpisodes(sortEpisodes(eps ?? [], 'newest'))
      })
      .catch((e: unknown) => !cancelled && setError(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [item, status])

  const shown = podcast ?? (item as Podcast)
  const latest = episodes?.[0]
  const list = useMemo(() => filterByName(sortEpisodes(episodes ?? [], order), query), [episodes, order, query])
  // without release dates there is nothing to sort by: MA's order stays
  const dated = !!latest && episodeTime(latest) !== null
  const unplayed = episodes?.filter((e) => !e.fully_played).length

  return (
    <div className="view-enter" ref={top}>
      <div className="detail-head">
        <Art image={pickImage(shown)} size={512} kind="podcast" />
        <div style={{ minWidth: 0 }}>
          <div className="detail-kind">Podcast</div>
          <div className="detail-title">{shown.name}</div>
          <div className="detail-sub">
            {[shown.publisher, episodes ? `${episodes.length} episodes` : shown.total_episodes ? `${shown.total_episodes} episodes` : null, unplayed != null ? `${unplayed} unplayed` : null]
              .filter(Boolean)
              .join(' · ')}
            <SourceChips item={shown} />
          </div>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => void playMedia(shown.uri, 'play')} title="Next unplayed episode, from where you stopped">
              <Play size={17} fill="currentColor" strokeWidth={0} /> Continue
            </button>
            <button className="btn" disabled={!latest} onClick={() => latest && void playMedia(latest.uri, 'play')}>
              Play latest
            </button>
          </div>
        </div>
      </div>

      {error && <div className="error-box">The episodes didn't load. {error}</div>}
      {!episodes && !error && <SkeletonRows n={8} />}
      {episodes && episodes.length === 0 && <div className="empty">No episodes.</div>}

      {episodes && episodes.length > 1 && (
        <div className="lib-tools ep-tools">
          <div className="mini-search">
            <SearchIcon size={16} style={{ opacity: 0.5 }} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQuery('')} placeholder="Search episodes" aria-label="Search episodes" spellCheck={false} />
            {query && (
              <button className="icon-btn" onClick={() => setQuery('')} title="Clear">
                <X size={14} />
              </button>
            )}
          </div>
          {dated && (
            <select className="select" value={order} onChange={(e) => setPrefs({ episodeOrder: e.target.value as EpisodeOrder })} aria-label="Sort episodes">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          )}
        </div>
      )}
      {!!episodes?.length && !list.length && <div className="empty">No episode matches “{query.trim()}”.</div>}

      <div className="rows">
        {list.map((e) => (
          <EpisodeRow key={e.uri} e={e} current={e.uri === currentUri} onMenu={(ev) => menu.open(ev, episodeMenu(e))} />
        ))}
      </div>
      {menu.node}
    </div>
  )
}
