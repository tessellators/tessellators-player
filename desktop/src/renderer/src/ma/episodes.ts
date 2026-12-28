import type { MediaItem } from './types'

/** Release date in ms, null when the server knows none. */
export function episodeTime(e: MediaItem): number | null {
  const raw = (e.metadata as { release_date?: string | null } | null | undefined)?.release_date
  const t = raw ? new Date(raw).getTime() : NaN
  return Number.isNaN(t) ? null : t
}

/** By release date; episodes without one come last, in MA's order. */
export function sortEpisodes<T extends MediaItem>(list: T[], order: 'newest' | 'oldest'): T[] {
  const dir = order === 'oldest' ? 1 : -1
  return list
    .map((e) => ({ e, t: episodeTime(e) }))
    .sort((a, b) => (a.t === null || b.t === null ? Number(a.t === null) - Number(b.t === null) : dir * (a.t - b.t)))
    .map((x) => x.e)
}
