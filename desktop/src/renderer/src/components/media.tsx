import { BookAudio, Heart, ListEnd, ListPlus, MoreHorizontal, Play, Radio, Disc3, Mic2 } from 'lucide-react'
import { isFav, openDetail, playMedia, toggleFavorite, useStore, type DetailKind } from '../store'
import { artistNames, fmtTime, itemSubtitle, pickImage, sourceDomains } from '../ma/media'
import type { Album, MediaItem, Podcast, Track } from '../ma/types'
import { Art, Eq, type MenuItem } from './common'

function favItem(item: MediaItem): MenuItem {
  const on = isFav(item)
  return { label: on ? 'Remove from favourites' : 'Add to favourites', icon: <Heart size={15} fill={on ? 'currentColor' : 'none'} />, onClick: () => void toggleFavorite(item) }
}

export function trackMenu(t: Track, ctx?: { container?: MediaItem }): MenuItem[] {
  const items: MenuItem[] = [
    { label: 'Play now', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => void playMedia(t.uri, 'play') },
    { label: 'Play next', icon: <ListPlus size={15} />, onClick: () => void playMedia(t.uri, 'next') },
    { label: 'Add to queue', icon: <ListEnd size={15} />, onClick: () => void playMedia(t.uri, 'add') },
    { label: 'Start radio', icon: <Radio size={15} />, onClick: () => void playMedia(t.uri, 'replace', { radio_mode: true }), divider: true },
    favItem(t)
  ]
  const album = t.album as Album | undefined
  if (album?.uri && ctx?.container?.uri !== album.uri) {
    items.push({ label: 'Go to album', icon: <Disc3 size={15} />, onClick: () => openDetail({ kind: 'album', item: album }), divider: true })
  }
  const artist = t.artists?.[0]
  if (artist?.uri) {
    items.push({ label: 'Go to artist', icon: <Mic2 size={15} />, onClick: () => openDetail({ kind: 'artist', item: artist as MediaItem }), divider: !(album?.uri && ctx?.container?.uri !== album.uri) })
  }
  return items
}

export function containerMenu(item: MediaItem): MenuItem[] {
  if (item.media_type === 'podcast') {
    return [
      { label: 'Continue listening', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => void playMedia(item.uri, 'play') },
      { label: 'Open episodes', icon: <ListEnd size={15} />, onClick: () => openDetail({ kind: 'podcast', item }) },
      { ...favItem(item), divider: true }
    ]
  }
  if (item.media_type === 'audiobook') {
    return [
      { label: 'Continue listening', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => void playMedia(item.uri, 'replace') },
      { label: 'Open chapters', icon: <BookAudio size={15} />, onClick: () => openDetail({ kind: 'audiobook', item }) },
      { label: 'Play next', icon: <ListPlus size={15} />, onClick: () => void playMedia(item.uri, 'next') },
      { label: 'Add to queue', icon: <ListEnd size={15} />, onClick: () => void playMedia(item.uri, 'add') },
      { ...favItem(item), divider: true }
    ]
  }
  return [
    { label: 'Play now', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => void playMedia(item.uri, 'replace') },
    { label: 'Play next', icon: <ListPlus size={15} />, onClick: () => void playMedia(item.uri, 'next') },
    { label: 'Add to queue', icon: <ListEnd size={15} />, onClick: () => void playMedia(item.uri, 'add') },
    { label: 'Start radio', icon: <Radio size={15} />, onClick: () => void playMedia(item.uri, 'replace', { radio_mode: true }), divider: true },
    favItem(item)
  ]
}

/** The menu for whatever a mixed row holds. */
export function itemMenu(item: MediaItem): MenuItem[] {
  if (item.media_type === 'track') return trackMenu(item as Track)
  if (item.media_type === 'radio') return [{ label: 'Play now', icon: <Play size={15} fill="currentColor" strokeWidth={0} />, onClick: () => void playMedia(item.uri, 'play') }, favItem(item)]
  return containerMenu(item)
}

/** The visible way to a card's menu; right-click opens the same one. */
export function MoreButton({ name, onMenu }: { name: string; onMenu: (e: React.MouseEvent) => void }) {
  return (
    <button className="icon-btn card-more" title="More" aria-label={`More for ${name}`} onClick={onMenu}>
      <MoreHorizontal size={17} />
    </button>
  )
}

export function SourceChips({ item }: { item: MediaItem }) {
  const providers = useStore((s) => s.providers)
  const list = sourceDomains(item, providers)
  return (
    <>
      {list.slice(0, 2).map((l) => (
        <span key={l} className="src-chip">
          {l}
        </span>
      ))}
    </>
  )
}

export function TrackRow({
  t,
  index,
  onPlay,
  onMenu,
  showAlbum = true,
  current,
  showArt = true,
  showSource = true
}: {
  t: Track
  index?: number
  onPlay: () => void
  onMenu: (e: React.MouseEvent) => void
  showAlbum?: boolean
  current?: boolean
  showArt?: boolean
  showSource?: boolean
}) {
  const unavailable = t.available === false || t.is_playable === false
  const showIdx = index != null
  const cols = [showIdx && '28px', showArt && '44px', 'minmax(0,1fr)', showAlbum && 'minmax(0,0.8fr)', '64px', '110px'].filter(Boolean).join(' ')
  return (
    <div
      className={`row${current ? ' current' : ''}${unavailable ? ' unavailable' : ''}`}
      style={{ opacity: unavailable ? 0.45 : 1, gridTemplateColumns: cols }}
      onDoubleClick={onPlay}
      onContextMenu={onMenu}
    >
      {showIdx && <div className="row-idx">{current ? <Eq playing /> : index + 1}</div>}
      {showArt && (
        <div style={{ width: 44 }}>
          <Art image={pickImage(t)} size={80} />
        </div>
      )}
      <div className="row-main">
        <div className="row-title" title={t.name}>
          {t.name}
          {t.version?.trim() ? <span style={{ color: 'var(--text-3)' }}> ({t.version.trim()})</span> : null}
          {showSource && <SourceChips item={t} />}
        </div>
        <div className="row-sub">{artistNames(t)}</div>
      </div>
      {showAlbum && <div className="row-col album">{(t.album as Album | undefined)?.name ?? ''}</div>}
      <div className="row-dur">{t.duration ? fmtTime(t.duration) : ''}</div>
      <div className="row-actions">
        <button className="icon-btn" title="Play" onClick={onPlay}>
          <Play size={16} fill="currentColor" />
        </button>
        <button className="icon-btn" title="Play next" onClick={() => void playMedia(t.uri, 'next')}>
          <ListPlus size={17} />
        </button>
        <button className="icon-btn" title="More" onClick={onMenu}>
          <MoreHorizontal size={17} />
        </button>
      </div>
    </div>
  )
}

export function MediaCard({ item, onMenu, sub, showSource = true }: { item: MediaItem; onMenu: (e: React.MouseEvent) => void; sub?: string; showSource?: boolean }) {
  const kind = item.media_type as DetailKind
  const subtitle =
    sub ??
    (kind === 'album'
      ? [artistNames(item as Album), item.year].filter(Boolean).join(' · ')
      : kind === 'playlist'
        ? ((item as { owner?: string }).owner ?? 'Playlist')
        : kind === 'podcast'
          ? ((item as Podcast).publisher ?? 'Podcast')
          : kind === 'audiobook'
            ? itemSubtitle(item) || 'Audiobook'
            : kind === 'artist'
              ? 'Artist'
              : '')
  const open = () => openDetail({ kind, item })
  return (
    <div className={`card${kind === 'artist' ? ' round' : ''}`} onContextMenu={onMenu}>
      <div className="card-art">
        <Art image={pickImage(item)} size={512} kind={kind} />
        {showSource && (
          <div className="card-src">
            <SourceChips item={item} />
          </div>
        )}
        <button
          className="card-play"
          title="Play"
          aria-label={`Play ${item.name}`}
          onClick={() => void playMedia(item.uri, kind === 'podcast' ? 'play' : 'replace')}
        >
          <Play size={20} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
        </button>
      </div>
      <div className="card-text">
        <button className="card-open" title={item.name} onClick={open}>
          <span className="card-title">{item.name}</span>
          <span className="card-sub">{subtitle}</span>
        </button>
        <MoreButton name={item.name} onMenu={onMenu} />
      </div>
    </div>
  )
}

export function SkeletonGrid({ n = 12 }: { n?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: n }, (_, i) => (
        <div key={i}>
          <div className="skeleton" style={{ aspectRatio: '1' }} />
          <div className="skeleton" style={{ height: 14, marginTop: 12, width: '80%' }} />
          <div className="skeleton" style={{ height: 11, marginTop: 8, width: '50%' }} />
        </div>
      ))}
    </div>
  )
}

export function SkeletonRows({ n = 8 }: { n?: number }) {
  return (
    <div className="rows">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: 44, margin: '6px 0' }} />
      ))}
    </div>
  )
}
