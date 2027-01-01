import { useEffect, useRef } from 'react'
import { ListMusic, Music4, Play } from 'lucide-react'
import { go, openDetail, queueOps, useStore } from '../store'
import { fmtTime, itemSubtitle, pickImage } from '../ma/media'
import { chapterAt } from '../ma/chapters'
import type { MediaItem } from '../ma/types'
import { Art } from '../components/common'
import { LikeButton, PowerButton, SeekBar, Transport, VolumeControl, useNowPlaying } from '../components/player'
import { ChapterRows, useChapters } from '../components/chapters'
import { SourceChips } from '../components/media'

export function NowPlayingView() {
  const np = useNowPlaying()
  const queueItems = useStore((s) => s.queueItems)
  const status = useStore((s) => s.status)
  const curIdx = np.item ? queueItems.findIndex((i) => i.queue_item_id === np.item!.queue_item_id) : -1
  const upNext = curIdx >= 0 ? queueItems.slice(curIdx + 1, curIdx + 30) : queueItems.slice(0, 30)
  const book = np.isBook ? (np.track as MediaItem) : null
  const chapters = useChapters(book)
  const chapter = chapterAt(chapters, np.elapsed)
  const panel = useRef<HTMLDivElement>(null)
  // the chapter that plays stays in sight
  useEffect(() => {
    panel.current?.querySelector('.row.chapter.current')?.scrollIntoView({ block: 'nearest' })
  }, [book?.uri, chapter, chapters.length])
  const firstArtist = np.spoken ? undefined : (np.track?.artists?.[0] as MediaItem | undefined)
  const podcastItem = np.isEpisode ? ((np.track as unknown as { podcast?: MediaItem | null })?.podcast ?? null) : null

  if (!np.player) {
    return (
      <div className="empty" style={{ height: '100%' }}>
        <Music4 size={56} />
        <div className="big">{status === 'connected' ? 'No player selected' : 'Connecting to Music Assistant…'}</div>
        <div>{status === 'connected' ? 'Pick one from the menu at the top.' : ''}</div>
      </div>
    )
  }

  return (
    <div className="now view-enter">
      <div className="now-left">
        <div className={`now-art${np.playing ? '' : ' paused'}`}>
          <Art url={np.imageUrl} />
        </div>
        <div className="now-meta">
          <div className="now-title-row">
            <div className="now-title" title={np.title ?? ''}>
              {np.title ?? 'Nothing playing'}
            </div>
            <LikeButton item={np.track} />
          </div>
          <div className="now-artist">
            {podcastItem?.uri ? (
              <button onClick={() => openDetail({ kind: 'podcast', item: podcastItem }, 'library')}>{np.artist}</button>
            ) : firstArtist?.uri ? (
              <button onClick={() => openDetail({ kind: 'artist', item: firstArtist }, 'library')}>{np.artist}</button>
            ) : (
              np.artist ?? (np.title ? '' : `on ${np.player.name}`)
            )}
          </div>
          {book && (
            <div className="now-album">
              <button onClick={() => openDetail({ kind: 'audiobook', item: book }, 'library')}>{chapters[chapter]?.name || 'Open audiobook'}</button>
            </div>
          )}
          {np.album && (
            <div className="now-album">
              {np.albumItem?.uri ? (
                <button onClick={() => openDetail({ kind: 'album', item: np.albumItem! }, 'library')}>{np.album}</button>
              ) : (
                np.album
              )}
              {np.albumItem?.year ? ` · ${np.albumItem.year}` : ''}
            </div>
          )}
          <div className="badges">
            {np.hires && <span className="badge hires">Hi-Res</span>}
            {np.qualityParts.length > 0 && <span className="badge">{np.qualityParts.join(' · ')}</span>}
            {np.track && <SourceChips item={np.track} />}
          </div>
        </div>
        <div className="transport-wrap">
          <SeekBar np={np} />
          <Transport np={np} size="full" />
        </div>
      </div>

      <aside className="now-right">
        <div className="panel-head">
          <h3>{chapters.length ? 'Chapters' : 'Up next'}</h3>
          <button className="link" onClick={() => go('queue')}>
            Open queue
          </button>
        </div>
        <div className="panel-body" ref={panel}>
          {book && chapters.length > 0 && <ChapterRows book={book} chapters={chapters} duration={np.duration} current={chapter} heard={np.elapsed} playing={np.playing} />}
          {!chapters.length && upNext.length === 0 && (
            <div className="empty" style={{ padding: '40px 10px' }}>
              <ListMusic size={36} />
              <div>The queue is empty after this{np.isBook ? ' audiobook' : ' track'}.</div>
            </div>
          )}
          <div className="rows">
            {!chapters.length && upNext.map((qi) => (
              <div key={qi.queue_item_id} className="row compact" onDoubleClick={() => queueOps.playIndex(qi.queue_item_id)} title="Double-click to play">
                <div style={{ width: 40, position: 'relative' }}>
                  <Art image={pickImage(qi)} size={80} />
                  <button className="art-play" title="Play" aria-label={`Play ${qi.media_item?.name ?? qi.name}`} onClick={() => queueOps.playIndex(qi.queue_item_id)}>
                    <Play size={16} fill="currentColor" strokeWidth={0} />
                  </button>
                </div>
                <div className="row-main">
                  <div className="row-title">{qi.media_item?.name ?? qi.name}</div>
                  <div className="row-sub">{qi.media_item ? itemSubtitle(qi.media_item) : ''}</div>
                </div>
                <div className="row-dur">{fmtTime(qi.duration)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="player-row">
          <VolumeControl player={np.player} />
          <PowerButton player={np.player} />
        </div>
      </aside>
    </div>
  )
}
