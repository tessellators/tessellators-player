import type { AudioFormat, MediaItem, MediaItemImage, PlayerQueue, Player, ProviderInstance, QueueItem, Track } from './types'

/** Best thumbnail for any MA item, falling back to the album's art for tracks. */
export function pickImage(item: MediaItem | QueueItem | null | undefined): MediaItemImage | null {
  if (!item) return null
  const anyItem = item as MediaItem & QueueItem
  if (anyItem.image) return anyItem.image
  const imgs = anyItem.metadata?.images
  if (imgs && imgs.length) return imgs.find((i) => i.type === 'thumb') ?? imgs[0]
  if (anyItem.media_item) return pickImage(anyItem.media_item)
  const album = (anyItem as Track).album
  if (album) return pickImage(album as MediaItem)
  return null
}

export function artistNames(item: { artists?: Array<{ name: string }> } | null | undefined): string {
  return (item?.artists ?? []).map((a) => a.name).filter(Boolean).join(', ')
}

type People = Array<{ name: string } | string>

/** Authors or narrators in one line. */
export function peopleNames(list: People | null | undefined): string {
  return (list ?? []).map((p) => (typeof p === 'string' ? p : p?.name)).filter(Boolean).join(', ')
}

/** Second line under a title: artists for music, the show for podcast episodes, the authors of a book. */
export function itemSubtitle(item: { artists?: Array<{ name: string }>; authors?: People; podcast?: { name: string } | null; media_type?: string } | null | undefined): string {
  if (!item) return ''
  if (item.media_type === 'podcast_episode') return item.podcast?.name ?? ''
  if (item.media_type === 'audiobook') return peopleNames(item.authors)
  return artistNames(item)
}

export function fmtTime(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

const DOMAIN_LABELS: Record<string, string> = {
  library: 'Library',
  deezer: 'Deezer',
  filesystem_local: 'Local',
  filesystem_smb: 'Local',
  filesystem_nfs: 'Local',
  spotify: 'Spotify',
  tidal: 'Tidal',
  qobuz: 'Qobuz',
  ytmusic: 'YouTube Music',
  tunein: 'TuneIn',
  pocketcasts: 'Pocket Casts',
  podcastfeed: 'Podcast feed',
  itunes_podcasts: 'Podcasts',
  gpodder: 'gPodder',
  audiobookshelf: 'Audiobookshelf',
  radiobrowser: 'Radio',
  builtin: 'Built-in'
}

export function domainLabel(domain: string | undefined, providers?: Record<string, ProviderInstance>): string {
  if (!domain) return ''
  if (DOMAIN_LABELS[domain]) return DOMAIN_LABELS[domain]
  const inst = providers?.[domain]
  if (inst) return DOMAIN_LABELS[inst.domain] ?? inst.name
  if (domain.startsWith('filesystem')) return 'Local'
  return domain.charAt(0).toUpperCase() + domain.slice(1).replace(/_/g, ' ')
}

/** Where an item really comes from: its first provider mapping, else its own provider. */
export function sourceDomains(item: MediaItem, providers?: Record<string, ProviderInstance>): string[] {
  const out = new Set<string>()
  for (const m of item.provider_mappings ?? []) out.add(domainLabel(m.provider_domain, providers))
  if (!out.size && item.provider) out.add(domainLabel(item.provider, providers))
  return [...out].filter(Boolean)
}

const LOSSY = ['MP3', 'AAC', 'OGG', 'OPUS', 'M4A', 'MP4', 'VORBIS']

/** Short form for badges, e.g. "FLAC 24/96" or "MP3 128 kbps". */
export function qualityLabel(fmt: AudioFormat | null | undefined): string | null {
  if (!fmt?.content_type) return null
  const ct = fmt.content_type.toUpperCase()
  if (LOSSY.includes(ct)) return fmt.bit_rate ? `${ct} ${Math.round(fmt.bit_rate)} kbps` : ct
  const sr = fmt.sample_rate ? `${+(fmt.sample_rate / 1000).toFixed(1)}` : null
  if (fmt.bit_depth && sr) return `${ct} ${fmt.bit_depth}/${sr}`
  return ct
}

/** Spelled-out parts, e.g. ["FLAC", "24-bit", "96 kHz"] or ["MP3", "44.1 kHz", "128 kbps"]. */
export function qualityParts(fmt: AudioFormat | null | undefined): string[] {
  if (!fmt?.content_type) return []
  const ct = fmt.content_type.toUpperCase()
  const out = [ct]
  const lossy = LOSSY.includes(ct)
  if (!lossy && fmt.bit_depth) out.push(`${fmt.bit_depth}-bit`)
  if (fmt.sample_rate) out.push(`${+(fmt.sample_rate / 1000).toFixed(1)} kHz`)
  if (lossy && fmt.bit_rate) out.push(`${Math.round(fmt.bit_rate)} kbps`)
  return out
}

export function isHiRes(fmt: AudioFormat | null | undefined): boolean {
  return !!fmt && ((fmt.bit_depth ?? 0) > 16 || (fmt.sample_rate ?? 0) > 48000)
}

/** The queue that drives a player: its active source when that is a queue, else its own. */
export function activeQueue(player: Player | null | undefined, queues: Record<string, PlayerQueue>): PlayerQueue | null {
  if (!player) return null
  if (player.active_source && queues[player.active_source]) return queues[player.active_source]
  return queues[player.player_id] ?? null
}

/** Music providers to offer as a source filter, labelled for people. */
export function sourceOptions(providers: Record<string, ProviderInstance>, searchableOnly = false): Array<{ id: string; label: string }> {
  const list = Object.values(providers).filter(
    (p) =>
      p.type === 'music' &&
      p.domain !== 'builtin' &&
      p.available !== false &&
      (!searchableOnly || !p.supported_features || p.supported_features.includes('search'))
  )
  return list
    .map((p) => ({
      id: p.instance_id,
      label: list.filter((x) => x.domain === p.domain).length > 1 ? p.name : domainLabel(p.domain)
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

export function isUserPlayer(p: Player): boolean {
  return p.enabled !== false && !p.hide_in_ui && p.type !== 'protocol'
}

export function hasFeature(p: Player | null | undefined, f: string): boolean {
  return !!p?.supported_features?.includes(f)
}
