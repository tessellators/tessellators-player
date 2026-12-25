import { Check, ListEnd, ListPlus, MoreHorizontal, Play } from 'lucide-react'
import { playMedia } from '../store'
import { fmtTime, pickImage } from '../ma/media'
import type { PodcastEpisode } from '../ma/types'
import { Art, Eq, type MenuItem } from './common'

export function episodeDate(e: PodcastEpisode): Date | null {
  const raw = (e.metadata as { release_date?: string | null } | null | undefined)?.release_date ?? null
  if (!raw) return null
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

const DATE_FMT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function episodeMenu(e: PodcastEpisode): MenuItem[] {
  return [
    { label: 'Play now', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => void playMedia(e.uri, 'play') },
    { label: 'Play next', icon: <ListPlus size={15} />, onClick: () => void playMedia(e.uri, 'next') },
    { label: 'Add to queue', icon: <ListEnd size={15} />, onClick: () => void playMedia(e.uri, 'add') }
  ]
}

/**
 * One episode. `showShow` adds the cover and the show's name, for lists that mix
 * podcasts (Up Next, New Releases, ...); on a podcast's own page both are redundant.
 */
export function EpisodeRow({
  e,
  current,
  showShow = false,
  onMenu
}: {
  e: PodcastEpisode
  current: boolean
  showShow?: boolean
  onMenu: (ev: React.MouseEvent) => void
}) {
  const d = episodeDate(e)
  const pos = (e.resume_position_ms ?? 0) / 1000
  const pct = e.duration && pos > 0 && !e.fully_played ? Math.min(100, (pos / e.duration) * 100) : 0
  const sub = [showShow ? e.podcast?.name : null, d ? DATE_FMT.format(d) : null].filter(Boolean).join(' · ')
  return (
    <div
      className={`row episode${current ? ' current' : ''}`}
      style={{ gridTemplateColumns: showShow ? '44px minmax(0,1fr) 120px 110px' : 'minmax(0,1fr) 120px 110px' }}
      onDoubleClick={() => void playMedia(e.uri, 'play')}
      onContextMenu={onMenu}
    >
      {showShow && (
        <div style={{ width: 44 }}>
          <Art image={pickImage(e)} size={80} kind="podcast" />
        </div>
      )}
      <div className="row-main">
        <div className="row-title" title={e.name} style={{ color: e.fully_played ? 'var(--text-3)' : undefined }}>
          {current && (
            <span style={{ marginRight: 8 }}>
              <Eq playing />
            </span>
          )}
          {e.name}
        </div>
        <div className="row-sub">
          {sub}
          {e.fully_played && (
            <span style={{ marginLeft: 8, color: 'var(--ok)' }}>
              <Check size={12} style={{ verticalAlign: -1 }} /> Played
            </span>
          )}
        </div>
        {pct > 0 && (
          <div className="ep-progress" title={`${fmtTime(pos)} of ${fmtTime(e.duration)}`}>
            <div style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <div className="row-dur">{pct > 0 && e.duration ? `${fmtTime(e.duration - pos)} left` : fmtTime(e.duration)}</div>
      <div className="row-actions">
        <button className="icon-btn" title={pct > 0 ? 'Resume' : 'Play'} onClick={() => void playMedia(e.uri, 'play')}>
          <Play size={16} fill="currentColor" />
        </button>
        <button className="icon-btn" title="Play next" onClick={() => void playMedia(e.uri, 'next')}>
          <ListPlus size={17} />
        </button>
        <button className="icon-btn" title="More" onClick={onMenu}>
          <MoreHorizontal size={17} />
        </button>
      </div>
    </div>
  )
}
