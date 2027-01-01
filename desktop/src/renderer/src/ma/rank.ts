import type { MediaItem, SearchResults } from './types'

/**
 * Search ranking. Music Assistant merges library and providers round robin and only lifts
 * exact full-name matches, so a partial query rarely puts the wanted item on top. This re-ranks
 * each list on the client: every typed word should start a word of the name, artist or album, in
 * any order. MA's own order stays the tie breaker, so a provider's popularity still counts.
 * The Android app (`ui/SearchRank.kt`) uses the same rules and weights.
 */

const DEMOTE = /\b(karaoke|tribute|made famous|in the style of|originally performed|cover version|backing track)\b/

export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function words(s: string): string[] {
  return fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

function names(list: unknown): string {
  return Array.isArray(list) ? list.map((a) => (typeof a === 'string' ? a : ((a as MediaItem)?.name ?? ''))).join(' ') : ''
}

export function score(item: MediaItem, query: string): number {
  const q = fold(query).trim()
  const qw = words(query)
  if (!qw.length) return 0
  const it = item as MediaItem & { artists?: unknown; authors?: unknown; narrators?: unknown; album?: { name?: string } | null; owner?: string; publisher?: string }
  const name = fold(item.name ?? '')
  const nameWords = words(item.name ?? '')
  const other = words(`${names(it.artists)} ${names(it.authors)} ${names(it.narrators)} ${it.album?.name ?? ''} ${it.publisher ?? ''}`)
  const all = nameWords.concat(other)
  const hits = qw.filter((w) => all.some((h) => h.startsWith(w))).length
  let s = (hits / qw.length) * 100
  if (qw.every((w) => nameWords.some((h) => h.startsWith(w)))) s += 30
  if (name === q) s += 60
  else if (name.startsWith(q)) s += 35
  if (item.provider === 'library') s += 8
  if (item.favorite) s += 6
  const text = `${name} ${fold(it.album?.name ?? '')} ${fold(names(it.artists))}`
  if (DEMOTE.test(text) && !DEMOTE.test(q)) s -= 60
  return s
}

/** Items whose name contains every typed word, in the order they came. */
export function filterByName<T extends MediaItem>(list: T[], query: string): T[] {
  const qw = words(query)
  return qw.length ? list.filter((it) => qw.every((w) => fold(it.name ?? '').includes(w))) : list
}

/** Best first; equal scores keep MA's order. */
export function rank<T extends MediaItem>(list: T[] | undefined, query: string): T[] {
  if (!list?.length) return []
  return list
    .map((item, i) => ({ item, i, s: score(item, query) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.item)
}

export function rankResults(res: SearchResults, query: string): SearchResults {
  return {
    ...res,
    artists: rank(res.artists, query),
    albums: rank(res.albums, query),
    tracks: rank(res.tracks, query),
    playlists: rank(res.playlists, query),
    podcasts: rank(res.podcasts, query),
    audiobooks: rank(res.audiobooks, query)
  }
}

/** The best few across types, with a slight lean to artist, then track, album, playlist.
 *  Each type offers its two best, the second a little lower, so one type rarely fills all places. */
export function pickTop(res: SearchResults | null, query: string, n = 3): MediaItem[] {
  if (!res) return []
  const lean: Array<[MediaItem[] | undefined, number]> = [
    [res.artists, 4],
    [res.tracks, 3],
    [res.albums, 2],
    [res.playlists, 1],
    [res.podcasts, 0],
    [res.audiobooks, 0]
  ]
  const all: Array<{ item: MediaItem; s: number }> = []
  for (const [list, bonus] of lean) (list ?? []).slice(0, 2).forEach((item, i) => all.push({ item, s: score(item, query) + bonus - i * 12 }))
  return all
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.item)
}
