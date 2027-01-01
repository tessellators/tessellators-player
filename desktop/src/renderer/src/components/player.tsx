import { useEffect, useRef, useState } from 'react'
import { ArrowRightToLine, Check, ChevronDown, Heart, Plus, Pause, Play, Power, Repeat, Repeat1, RotateCcw, RotateCw, Shuffle, SkipBack, SkipForward, Speaker, Volume1, Volume2, VolumeX } from 'lucide-react'
import { isFav, ma, playback, selectPlayer, selectedPlayer, selectedQueue, toggleFavorite, useStore, visiblePlayers } from '../store'
import { fmtTime, itemSubtitle, hasFeature, pickImage, qualityLabel, qualityParts, isHiRes } from '../ma/media'
import type { Album, AudioFormat, MediaItem, MediaItemImage, Player, PlayerQueue, QueueItem, Track } from '../ma/types'
import { Slider, useTicker, useMenuKeys } from './common'

export interface NowPlaying {
  player: Player | null
  queue: PlayerQueue | null
  item: QueueItem | null
  track: Track | null
  title: string | null
  artist: string | null
  album: string | null
  albumItem: MediaItem | null
  image: MediaItemImage | null
  imageUrl: string | null
  duration: number
  elapsed: number
  playing: boolean
  quality: string | null
  qualityParts: string[]
  format: AudioFormat | null
  hires: boolean
  isEpisode: boolean
  isBook: boolean
  /** a podcast episode or an audiobook: something to jump back and forward in */
  spoken: boolean
  canSeek: boolean
}

export function useNowPlaying(): NowPlaying {
  // subscribe to the slices that matter
  useStore((s) => s.players)
  useStore((s) => s.queues)
  useStore((s) => s.selectedPlayerId)
  const player = selectedPlayer()
  const queue = selectedQueue()
  const playing = (queue?.active ? queue.state : player?.playback_state) === 'playing'
  useTicker(playing, 250)

  const useQueue = !!queue && (queue.active || !player?.current_media)
  const item = useQueue ? (queue?.current_item ?? null) : null
  const track = (item?.media_item as Track | undefined) ?? null
  const media = player?.current_media ?? null

  const isEpisode = track?.media_type === 'podcast_episode'
  const isBook = track?.media_type === 'audiobook'
  const title = track?.name ?? item?.name ?? media?.title ?? null
  const artist = itemSubtitle(track) || media?.artist || null
  const albumItem = isEpisode || isBook ? null : ((track?.album as Album | undefined) ?? null)
  const album = albumItem?.name ?? (isEpisode || isBook ? null : media?.album) ?? null
  const image = item ? pickImage(item) : null
  const client = ma()
  const imageUrl = (image && client?.imageUrl(image, 1024)) || client?.absolute(media?.image_url) || null
  const duration = item?.duration ?? track?.duration ?? media?.duration ?? 0

  let elapsed = 0
  const now = client?.serverNow() ?? Date.now() / 1000
  if (useQueue && queue) {
    elapsed = queue.elapsed_time + (playing ? Math.max(0, now - queue.elapsed_time_last_updated) : 0)
  } else if (player?.elapsed_time != null) {
    elapsed = player.elapsed_time + (playing ? Math.max(0, now - (player.elapsed_time_last_updated ?? now)) : 0)
  }
  if (duration > 0) elapsed = Math.min(elapsed, duration)

  const fmt = item?.streamdetails?.audio_format ?? track?.provider_mappings?.find((m) => m.available)?.audio_format ?? null
  return {
    player,
    queue,
    item,
    track,
    title,
    artist,
    album,
    albumItem,
    image,
    imageUrl,
    duration,
    elapsed,
    playing,
    quality: qualityLabel(fmt),
    qualityParts: qualityParts(fmt),
    format: fmt,
    hires: isHiRes(fmt),
    isEpisode,
    isBook,
    spoken: isEpisode || isBook,
    canSeek: duration > 0 && (useQueue || hasFeature(player, 'seek'))
  }
}

// ---------- transport ----------

export const SKIP_SECONDS = 15

/** 15 s back or forward, for podcast episodes and audiobooks only. */
export function SkipButton({ np, dir, size }: { np: NowPlaying; dir: 'back' | 'forward'; size: number }) {
  if (!np.spoken) return null
  const Icon = dir === 'back' ? RotateCcw : RotateCw
  const label = dir === 'back' ? 'Back 15 seconds' : 'Forward 15 seconds'
  return (
    <button className="t-btn" onClick={() => playback.seekBy(dir === 'back' ? -SKIP_SECONDS : SKIP_SECONDS)} disabled={!np.player?.available || !np.canSeek} title={label} aria-label={label}>
      <Icon size={size}>
        {/* "15", the same drawing as in android/scripts/icons.mjs */}
        <path d="M8.2 9.6 10 8.4v7.2" strokeWidth={1.5} />
        <path d="M15.8 8.4h-2.9l-.3 3.1c.5-.3 1-.4 1.5-.4a2.25 2.25 0 0 1 0 4.5c-.8 0-1.4-.3-1.8-.8" strokeWidth={1.5} />
      </Icon>
    </button>
  )
}

export function Transport({ np, size = 'full' }: { np: NowPlaying; size?: 'full' | 'bar' | 'mini' }) {
  const { player, queue } = np
  const disabled = !player || !player.available
  const iconSize = size === 'full' ? 22 : 18
  const showModes = size !== 'mini'
  const repeat = queue?.repeat_mode ?? 'off'
  return (
    <div className="transport">
      {showModes && (
        <button
          className={`t-btn${queue?.shuffle_enabled ? ' on' : ''}`}
          onClick={playback.toggleShuffle}
          disabled={disabled || !queue}
          title={queue?.shuffle_enabled ? 'Shuffle on' : 'Shuffle off'}
          aria-pressed={!!queue?.shuffle_enabled}
        >
          <Shuffle size={iconSize - 3} />
        </button>
      )}
      <button className="t-btn" onClick={playback.previous} disabled={disabled} title="Previous (Ctrl+←)">
        <SkipBack size={iconSize} fill="currentColor" />
      </button>
      <SkipButton np={np} dir="back" size={iconSize + 4} />
      <button className="t-play" onClick={playback.playPause} disabled={disabled} title="Play/Pause (Space)">
        {np.playing ? (
          <Pause size={size === 'full' ? 28 : 18} fill="currentColor" strokeWidth={0} />
        ) : (
          <Play size={size === 'full' ? 28 : 18} fill="currentColor" strokeWidth={0} style={{ marginLeft: 3 }} />
        )}
      </button>
      <SkipButton np={np} dir="forward" size={iconSize + 4} />
      <button className="t-btn" onClick={playback.next} disabled={disabled} title="Next (Ctrl+→)">
        <SkipForward size={iconSize} fill="currentColor" />
      </button>
      {showModes && (
        <button
          className={`t-btn${repeat !== 'off' && repeat !== 'unknown' ? ' on' : ''}`}
          onClick={playback.cycleRepeat}
          disabled={disabled || !queue}
          title={`Repeat ${repeat}`}
        >
          {repeat === 'one' ? <Repeat1 size={iconSize - 3} /> : <Repeat size={iconSize - 3} />}
        </button>
      )}
    </div>
  )
}

/** Heart for the current track. Episodes have their own Starred list in Pocket Casts. */
export function LikeButton({ item, size = 20 }: { item: MediaItem | null; size?: number }) {
  const favs = useStore((s) => s.favs)
  if (!item?.uri || item.media_type === 'podcast_episode') return null
  const on = isFav(item, favs)
  return (
    <button className={`icon-btn like${on ? ' on' : ''}`} aria-pressed={on} title={on ? 'Remove from favourites' : 'Add to favourites'} onClick={() => void toggleFavorite(item)}>
      <Heart size={size} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}

export function SeekBar({ np }: { np: NowPlaying }) {
  const [preview, setPreview] = useState<number | null>(null)
  const shown = preview ?? np.elapsed
  return (
    <div className="seek">
      <span className="time right">{fmtTime(shown)}</span>
      <Slider
        ariaLabel="Seek"
        value={np.elapsed}
        max={np.duration}
        disabled={!np.canSeek}
        onPreview={setPreview}
        onCommit={(v) => playback.seek(v)}
        format={fmtTime}
      />
      <span className="time">{np.duration ? fmtTime(np.duration) : '--:--'}</span>
    </div>
  )
}

export function VolumeControl({ player }: { player: Player | null }) {
  const isGroup = (player?.group_members?.length ?? 0) > 1
  const level = (isGroup ? player?.group_volume : player?.volume_level) ?? 0
  const [pending, setPending] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => setPending(null), [level])
  const can = !!player && player.available && (hasFeature(player, 'volume_set') || isGroup)
  const muted = !!player?.volume_muted
  const shown = pending ?? level
  const Icon = muted || shown === 0 ? VolumeX : shown < 50 ? Volume1 : Volume2

  const commit = (v: number) => {
    setPending(v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => playback.setVolume(v), 80)
  }

  return (
    <div className="volume" title={can ? undefined : 'This player has fixed volume (bit-perfect output)'}>
      <button className="icon-btn" onClick={playback.toggleMute} disabled={!can || !hasFeature(player, 'volume_mute')} title={muted ? 'Unmute' : 'Mute'}>
        <Icon size={18} />
      </button>
      <Slider ariaLabel="Volume" value={shown} max={100} disabled={!can} onCommit={commit} onPreview={(v) => v != null && commit(v)} format={(v) => String(Math.round(v))} />
      <span className="vol-num">{can ? Math.round(shown) : '–'}</span>
    </div>
  )
}

// ---------- player picker ----------

function playerSub(p: Player, queues: Record<string, PlayerQueue>): string {
  if (!p.available) return 'Unavailable'
  if (p.powered === false) return 'Off'
  const q = queues[p.active_source ?? ''] ?? queues[p.player_id]
  const t = q?.current_item?.name ?? p.current_media?.title
  const state = p.playback_state === 'playing' ? 'Playing' : p.playback_state === 'paused' ? 'Paused' : 'Idle'
  return t && p.playback_state !== 'idle' ? `${state} · ${t}` : state
}

export function dotClass(p: Player | null): string {
  if (!p || !p.available || p.powered === false) return 'dot off'
  return `dot ${p.playback_state === 'playing' ? 'playing' : p.playback_state === 'paused' ? 'paused' : ''}`
}

export function PlayerPicker() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const players = useStore((s) => s.players)
  const queues = useStore((s) => s.queues)
  const selectedId = useStore((s) => s.selectedPlayerId)
  const status = useStore((s) => s.status)
  const list = visiblePlayers()
  const current = selectedId ? players[selectedId] : null
  const [confirm, setConfirm] = useState<string | null>(null)
  const sourceQueue = selectedQueue()
  const canMoveFrom = !!sourceQueue && sourceQueue.items > 0 && sourceQueue.current_item != null
  // only players MA says can sync with this one, and that are reachable (same rule as MA's own UI)
  const canJoin = (p: Player) => p.player_id !== selectedId && p.available && !!current?.can_group_with?.includes(p.player_id)
  useMenuKeys(ref, open, '.player-option', () => setOpen(false))
  useEffect(() => {
    if (!open) setConfirm(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('focusin', close)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('focusin', close)
    }
  }, [open])

  return (
    <div className="no-drag" ref={ref} style={{ position: 'relative' }}>
      <button className="picker-pill" onClick={() => setOpen((o) => !o)} disabled={status !== 'connected'} aria-haspopup="listbox" aria-expanded={open}>
        <span className={dotClass(current)} />
        <Speaker size={15} style={{ opacity: 0.7 }} />
        <span className="name">{current?.name ?? (status === 'connected' ? 'Choose a player' : 'Not connected')}</span>
        <ChevronDown size={15} style={{ opacity: 0.6 }} />
      </button>
      {open && (
        <div className="popover play-on" style={{ top: 38, left: '50%', transform: 'translateX(-50%)' }} role="listbox">
          <div className="popover-title">Play on</div>
          {list.length === 0 && <div style={{ padding: 14, color: 'var(--text-3)' }}>No players found.</div>}
          {list.map((p) => {
            const busy = p.playback_state === 'playing' || p.playback_state === 'paused'
            const joined = !!current?.group_members?.includes(p.player_id)
            const canMove = canMoveFrom && p.player_id !== selectedId && p.available && !joined
            return (
              <div key={p.player_id} className="picker-row">
                <button
                  role="option"
                  aria-selected={p.player_id === selectedId}
                  className={`player-option${p.player_id === selectedId ? ' selected' : ''}${p.available ? '' : ' unavailable'}`}
                  onClick={() => {
                    selectPlayer(p.player_id)
                    setOpen(false)
                  }}
                >
                  <span className={dotClass(p)} />
                  <div className="meta">
                    <div className="pname">{p.name}</div>
                    <div className="psub">{playerSub(p, queues)}</div>
                  </div>
                  {p.group_members?.length > 1 && <span className="badge">Group</span>}
                </button>
                <div className="picker-actions">
                  {/* Group left, Move here / Replace always at the right edge, as on Android */}
                  {canJoin(p) && (
                    <button
                      className={`pill-btn group-btn${joined ? ' on' : ''}`}
                      aria-pressed={joined}
                      title={joined ? `Stop playing on ${p.name}` : `Also play on ${p.name}, in sync. Mixed player types can drift.`}
                      onClick={() => playback.setMember(p.player_id, !joined)}
                    >
                      {joined ? <Check size={14} /> : <Plus size={14} />}
                      {joined ? 'Grouped' : 'Group'}
                    </button>
                  )}
                  {canMove && (
                    <button
                      className={`pill-btn move-btn${confirm === p.player_id ? ' confirm' : ''}`}
                      title={busy ? `Replace what ${p.name} plays with this` : `Move playback to ${p.name}`}
                      onClick={() => {
                        // a player with its own music asks once before it is replaced
                        if (busy && confirm !== p.player_id) return setConfirm(p.player_id)
                        setOpen(false)
                        void playback.transfer(p.player_id)
                      }}
                    >
                      <ArrowRightToLine size={14} />
                      {confirm === p.player_id ? 'Replace?' : busy ? 'Replace' : 'Move here'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function PowerButton({ player }: { player: Player | null }) {
  if (!player || !hasFeature(player, 'power')) return null
  const on = player.powered !== false
  return (
    <button className={`icon-btn${on ? ' accent' : ''}`} title={on ? 'Turn player off' : 'Turn player on'} onClick={() => playback.power(!on)}>
      <Power size={17} />
    </button>
  )
}
