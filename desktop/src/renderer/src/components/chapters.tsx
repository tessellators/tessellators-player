import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import { ma, playback, useStore } from '../store'
import { chapterEnd, sortChapters } from '../ma/chapters'
import { fmtTime } from '../ma/media'
import type { Audiobook, Chapter, MediaItem } from '../ma/types'
import { Eq } from './common'

/** The chapters of the book that plays. Older servers leave them out of the queue, so they are looked up once. */
export function useChapters(book: MediaItem | null): Chapter[] {
  const status = useStore((s) => s.status)
  const sent = book?.metadata?.chapters
  const [found, setFound] = useState<{ uri: string; list: Chapter[] } | null>(null)
  const missing = !!book && !sent?.length && found?.uri !== book.uri
  useEffect(() => {
    const c = ma()
    if (!missing || !book || !c || status !== 'connected') return
    let cancelled = false
    c.call<Audiobook>('music/audiobooks/get', { item_id: book.item_id, provider_instance_id_or_domain: book.provider })
      .then((b) => !cancelled && setFound({ uri: book.uri, list: b?.metadata?.chapters ?? [] }))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [missing, book?.uri, status])
  if (!book) return []
  return sortChapters(sent?.length ? sent : found?.uri === book.uri ? found.list : [])
}

/** One row per chapter; `current` is the one that plays, those before `heard` seconds are done. */
export function ChapterRows({ book, chapters, duration, current, heard, playing }: { book: MediaItem; chapters: Chapter[]; duration: number; current: number; heard: number; playing: boolean }) {
  return (
    <div className="rows">
      {chapters.map((c, i) => {
        const end = chapterEnd(chapters, i, duration)
        const play = (): void => playback.playChapter(book, c)
        return (
          <div
            key={`${c.position}-${c.start}`}
            className={`row chapter${i === current ? ' current' : ''}${i !== current && end > 0 && end <= heard ? ' played' : ''}`}
            onDoubleClick={play}
            title="Double-click to play"
          >
            <div className="row-idx">{i === current ? <Eq playing={playing} /> : i + 1}</div>
            <div className="row-title">{c.name || `Chapter ${i + 1}`}</div>
            <div className="row-dur">{end > c.start ? fmtTime(end - c.start) : ''}</div>
            <div className="row-actions">
              <button className="icon-btn" title="Play from here" aria-label={`Play from ${c.name || `chapter ${i + 1}`}`} onClick={play}>
                <Play size={16} fill="currentColor" />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
