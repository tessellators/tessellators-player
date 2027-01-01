import { useEffect, useRef, useState } from 'react'
import { ListEnd, ListPlus, Play, Radio, Shuffle } from 'lucide-react'
import { ma, playMedia, selectedQueue, useStore, type Detail } from '../store'
import { artistNames, fmtTime, pickImage } from '../ma/media'
import type { Album, MediaItem, Track } from '../ma/types'
import { NO_LIMIT } from '../ma/client'
import { errorText } from '../ma/errors'
import { Art, useMenu } from '../components/common'
import { AudiobookView } from './AudiobookView'
import { PodcastView } from './PodcastView'
import { MediaCard, SkeletonGrid, SkeletonRows, SourceChips, TrackRow, containerMenu, trackMenu } from '../components/media'

interface Loaded {
  item: MediaItem
  tracks: Track[]
  albums: Album[]
}

export function DetailView({ detail }: { detail: Detail }) {
  const top = useRef<HTMLDivElement>(null)
  const status = useStore((s) => s.status)
  useStore((s) => s.queues)
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const menu = useMenu()
  const { kind, item } = detail
  const currentUri = selectedQueue()?.current_item?.media_item?.uri

  // every new page starts at the top
  useEffect(() => {
    const v = top.current?.closest('.view')
    if (v) v.scrollTop = 0
  }, [item])

  useEffect(() => {
    const c = ma()
    if (!c || status !== 'connected') return
    let cancelled = false
    setData(null)
    setError(null)
    const ref = { item_id: item.item_id, provider_instance_id_or_domain: item.provider }
    const all = { ...ref, limit: NO_LIMIT }
    const load = async (): Promise<Loaded> => {
      if (kind === 'album') {
        const [full, tracks] = await Promise.all([
          c.call<Album>('music/albums/get', ref).catch(() => item as Album),
          c.call<Track[]>('music/albums/album_tracks', all, 60000)
        ])
        return { item: full ?? item, tracks: tracks ?? [], albums: [] }
      }
      if (kind === 'playlist') {
        const [full, tracks] = await Promise.all([
          c.call<MediaItem>('music/playlists/get', ref).catch(() => item),
          c.call<Track[]>('music/playlists/playlist_tracks', all, 120000)
        ])
        return { item: full ?? item, tracks: tracks ?? [], albums: [] }
      }
      const [full, tracks, albums] = await Promise.all([
        c.call<MediaItem>('music/artists/get', ref).catch(() => item),
        c.call<Track[]>('music/artists/top_tracks', ref, 60000).catch(() => [] as Track[]),
        c.call<Album[]>('music/artists/artist_albums', all, 60000).catch(() => [] as Album[])
      ])
      return { item: full ?? item, tracks: (tracks ?? []).slice(0, 10), albums: albums ?? [] }
    }
    load()
      .then((d) => !cancelled && setData(d))
      .catch((e: unknown) => !cancelled && setError(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [kind, item, status])

  const shown = data?.item ?? item
  const tracks = data?.tracks ?? []
  const totalSecs = tracks.reduce((n, t) => n + (t.duration ?? 0), 0)
  const kindLabel: string = kind === 'album' ? ((shown as Album).album_type && (shown as Album).album_type !== 'unknown' ? (shown as Album).album_type! : 'Album') : kind === 'playlist' ? 'Playlist' : 'Artist'
  const subParts =
    kind === 'artist'
      ? []
      : [kind === 'album' ? artistNames(shown as Album) : (shown as { owner?: string }).owner, (shown as Album).year, tracks.length ? `${tracks.length} tracks` : null, totalSecs ? fmtTime(totalSecs) : null].filter(Boolean)

  const playTrack = (t: Track) => {
    if (kind === 'artist') void playMedia(t.uri, 'play')
    else void playMedia(shown.uri, 'replace', { start_item: t.uri })
  }

  return (
    <div className="view-enter" ref={top}>
      <div className={`detail-head${kind === 'artist' ? ' round' : ''}`}>
        <Art image={pickImage(shown)} size={512} kind={kind} />
        <div style={{ minWidth: 0 }}>
          <div className="detail-kind">{kindLabel.charAt(0).toUpperCase() + kindLabel.slice(1)}</div>
          <div className="detail-title">{shown.name}</div>
          <div className="detail-sub">
            {subParts.join(' · ')}
            <SourceChips item={shown} />
          </div>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => void playMedia(shown.uri, 'replace')}>
              <Play size={17} fill="currentColor" strokeWidth={0} /> Play
            </button>
            <button className="btn" onClick={() => void playMedia(shown.uri, 'replace', { shuffle: true })}>
              <Shuffle size={16} /> Shuffle
            </button>
            <button className="icon-btn" title="Play next" onClick={() => void playMedia(shown.uri, 'next')}>
              <ListPlus size={19} />
            </button>
            <button className="icon-btn" title="Add to queue" onClick={() => void playMedia(shown.uri, 'add')}>
              <ListEnd size={19} />
            </button>
            <button className="icon-btn" title="Start radio" onClick={() => void playMedia(shown.uri, 'replace', { radio_mode: true })}>
              <Radio size={19} />
            </button>
          </div>
        </div>
      </div>

      {error && <div className="error-box">This didn't load. {error}</div>}
      {!data && !error && <SkeletonRows n={10} />}

      {data && kind === 'artist' && tracks.length > 0 && <h2 className="section">Popular</h2>}
      {data && (
        <div className="rows">
          {tracks.map((t, i) => (
            <TrackRow
              key={`${t.uri}-${i}`}
              t={t}
              index={kind === 'album' ? (t.track_number ? t.track_number - 1 : i) : i}
              showArt={kind !== 'album'}
              showAlbum={kind === 'playlist'}
              showSource={kind !== 'album'}
              current={t.uri === currentUri}
              onPlay={() => playTrack(t)}
              onMenu={(e) => menu.open(e, trackMenu(t, { container: shown }))}
            />
          ))}
        </div>
      )}
      {data && kind !== 'artist' && tracks.length === 0 && <div className="empty">No tracks.</div>}

      {kind === 'artist' && !data && !error && <SkeletonGrid n={6} />}
      {data && kind === 'artist' && data.albums.length > 0 && (
        <>
          <h2 className="section">
            Albums <span className="count">{data.albums.length}</span>
          </h2>
          <div className="grid">
            {data.albums.map((a) => (
              <MediaCard key={a.uri} item={a} sub={[a.year, a.album_type && a.album_type !== 'unknown' ? a.album_type : null].filter(Boolean).join(' · ')} onMenu={(e) => menu.open(e, containerMenu(a))} />
            ))}
          </div>
        </>
      )}
      {menu.node}
    </div>
  )
}

/** Album, playlist and artist pages share one layout; podcasts list episodes, audiobooks chapters. */
export function DetailPage({ detail }: { detail: Detail }) {
  if (detail.kind === 'podcast') return <PodcastView key={detail.item.uri} item={detail.item} />
  if (detail.kind === 'audiobook') return <AudiobookView key={detail.item.uri} item={detail.item} />
  return <DetailView key={detail.item.uri} detail={detail} />
}
