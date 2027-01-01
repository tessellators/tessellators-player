import { useEffect, useRef, useState } from 'react'
import { ListEnd, ListPlus, Pause, Play } from 'lucide-react'
import { ma, playback, playMedia, useStore } from '../store'
import { chapterAt, sortChapters } from '../ma/chapters'
import { fmtTime, peopleNames, pickImage } from '../ma/media'
import type { Audiobook, MediaItem } from '../ma/types'
import { errorText } from '../ma/errors'
import { Art } from '../components/common'
import { ChapterRows } from '../components/chapters'
import { SkeletonRows, SourceChips } from '../components/media'
import { useNowPlaying } from '../components/player'

export function AudiobookView({ item }: { item: MediaItem }) {
  const top = useRef<HTMLDivElement>(null)
  const status = useStore((s) => s.status)
  const np = useNowPlaying()
  const [book, setBook] = useState<Audiobook | null>(null)
  const [error, setError] = useState<string | null>(null)
  // once another book plays, the server knows where this one stopped
  const on = np.isBook && np.track?.uri === item.uri

  useEffect(() => {
    const v = top.current?.closest('.view')
    if (v) v.scrollTop = 0
  }, [item])

  useEffect(() => {
    const c = ma()
    if (!c || status !== 'connected') return
    let cancelled = false
    setError(null)
    c.call<Audiobook>('music/audiobooks/get', { item_id: item.item_id, provider_instance_id_or_domain: item.provider })
      .then((b) => !cancelled && setBook(b ?? (item as Audiobook)))
      .catch((e: unknown) => !cancelled && setError(errorText(e)))
    return () => {
      cancelled = true
    }
  }, [item, status, on])

  const shown = book ?? (item as Audiobook)
  // stopped or finished, it has to be started again
  const live = on && np.queue?.state !== 'idle'
  const duration = shown.duration ?? 0
  const chapters = sortChapters(book?.metadata?.chapters)
  // while the book plays its own position counts, else where the server says you stopped
  const at = on ? np.elapsed : shown.fully_played ? 0 : (shown.resume_position_ms ?? 0) / 1000
  const narrators = peopleNames(shown.narrators)

  return (
    <div className="view-enter" ref={top}>
      <div className="detail-head">
        <Art image={pickImage(shown)} size={512} kind="audiobook" />
        <div style={{ minWidth: 0 }}>
          <div className="detail-kind">Audiobook</div>
          <div className="detail-title">{shown.name}</div>
          <div className="detail-sub">
            {[
              peopleNames(shown.authors),
              narrators && `Read by ${narrators}`,
              duration > 0 && fmtTime(duration),
              at > 0 && duration > at ? `${fmtTime(duration - at)} left` : shown.fully_played && !on && 'Played'
            ]
              .filter(Boolean)
              .join(' · ')}
            <SourceChips item={shown} />
          </div>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => (live ? playback.playPause() : void playMedia(shown.uri, 'replace'))}>
              {live && np.playing ? <Pause size={17} fill="currentColor" strokeWidth={0} /> : <Play size={17} fill="currentColor" strokeWidth={0} />}
              {live && np.playing ? 'Pause' : at > 0 ? 'Continue' : 'Play'}
            </button>
            <button className="icon-btn" title="Play next" onClick={() => void playMedia(shown.uri, 'next')}>
              <ListPlus size={19} />
            </button>
            <button className="icon-btn" title="Add to queue" onClick={() => void playMedia(shown.uri, 'add')}>
              <ListEnd size={19} />
            </button>
          </div>
        </div>
      </div>

      {error && <div className="error-box">The chapters didn't load. {error}</div>}
      {!book && !error && <SkeletonRows n={8} />}
      {book && chapters.length === 0 && <div className="empty">This audiobook has no chapters.</div>}
      <ChapterRows book={shown} chapters={chapters} duration={duration} current={on ? chapterAt(chapters, at) : -1} heard={shown.fully_played && !on ? Infinity : at} playing={np.playing} />
    </div>
  )
}
