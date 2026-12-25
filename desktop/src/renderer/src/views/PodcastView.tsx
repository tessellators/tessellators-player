import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Play } from 'lucide-react'
import { closeDetail, ma, playMedia, selectedQueue, useStore, type BrowseView } from '../store'
import { pickImage } from '../ma/media'
import type { MediaItem, Podcast, PodcastEpisode } from '../ma/types'
import { errorText } from '../ma/errors'
import { Art, useMenu } from '../components/common'
import { EpisodeRow, episodeDate, episodeMenu } from '../components/episodes'
import { SkeletonRows, SourceChips } from '../components/media'

export function PodcastView({ where, item }: { where: BrowseView; item: MediaItem }) {
  const top = useRef<HTMLDivElement>(null)
  const status = useStore((s) => s.status)
  useStore((s) => s.queues)
  const [podcast, setPodcast] = useState<Podcast | null>(null)
  const [episodes, setEpisodes] = useState<PodcastEpisode[] | null>(null)
  const [error, setError] = useState<string | null>(null)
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
      c.call<PodcastEpisode[]>('music/podcasts/podcast_episodes', ref, 120000)
    ])
      .then(([p, eps]) => {
        if (cancelled) return
        setPodcast(p ?? (item as Podcast))
        // newest first when release dates are known, otherwise MA's order
        const list = [...(eps ?? [])]
        if (list.some((e) => episodeDate(e))) list.sort((a, b) => (episodeDate(b)?.getTime() ?? 0) - (episodeDate(a)?.getTime() ?? 0))
        setEpisodes(list)
      })
      .catch((e: unknown) => !cancelled && setError(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [item, status])

  const shown = podcast ?? (item as Podcast)
  const latest = episodes?.[0]
  const unplayed = episodes?.filter((e) => !e.fully_played).length

  return (
    <div className="view-enter" ref={top}>
      <button className="back-btn" onClick={() => closeDetail(where)}>
        <ArrowLeft size={16} /> Back
      </button>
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

      <div className="rows">
        {episodes?.map((e) => (
          <EpisodeRow key={e.uri} e={e} current={e.uri === currentUri} onMenu={(ev) => menu.open(ev, episodeMenu(e))} />
        ))}
      </div>
      {menu.node}
    </div>
  )
}
