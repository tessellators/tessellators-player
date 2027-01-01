// Mock Music Assistant server for UI testing. All names are invented.
// Usage: node mock/ma-mock.mjs [port]   (default 8099, token "mock-token")
import http from 'node:http'
import { createHash } from 'node:crypto'
import { WebSocketServer } from 'ws'

const PORT = Number(process.argv[2] ?? 8099)
const TOKEN = 'mock-token'
const BASE = `http://127.0.0.1:${PORT}`
const hex = (s) => createHash('sha256').update(s).digest('hex')
const now = () => Date.now() / 1000

const PALETTE = [
  [255, 94, 98], [255, 179, 71], [94, 224, 160], [80, 170, 255], [190, 120, 255], [255, 120, 200], [120, 230, 230], [240, 220, 90]
]
// MOCK_COVER=#rrggbb: every cover in one colour, for scripts/contrast.mjs
const FLAT = /^#[0-9a-f]{6}$/i.test(process.env.MOCK_COVER ?? '') ? [1, 3, 5].map((i) => parseInt(process.env.MOCK_COVER.slice(i, i + 2), 16)) : null
const images = new Map() // proxy id -> [colorA, colorB, label]
function img(key, i) {
  const id = hex(key)
  images.set(id, FLAT ? [FLAT, FLAT, key] : [PALETTE[i % 8], PALETTE[(i + 3) % 8], key])
  return { type: 'thumb', path: key, provider: 'mock', remotely_accessible: false, proxy_id: id }
}

const WORDS = ['Neon', 'Velvet', 'Paper', 'Silver', 'Quiet', 'Electric', 'Hollow', 'Golden', 'Midnight', 'Glass', 'Northern', 'Wild']
const NOUNS = ['Harbor', 'Satellites', 'Gardens', 'Echoes', 'Rivers', 'Machines', 'Lanterns', 'Horizons', 'Tides', 'Signals', 'Mirrors', 'Orchards']
const artists = Array.from({ length: 8 }, (_, i) => ({
  item_id: `ar${i}`, provider: 'library', name: `The ${WORDS[i]} ${NOUNS[(i + 2) % 12]}`, uri: `library://artist/ar${i}`,
  media_type: 'artist', is_playable: true, provider_mappings: [{ item_id: `ar${i}`, provider_domain: i % 2 ? 'qobuz' : 'filesystem_smb', provider_instance: i % 2 ? 'qobuz--x' : 'filesystem_smb--y', available: true }],
  metadata: { images: [img(`artist-${i}`, i + 2)] }
}))
const fmtHi = { content_type: 'flac', sample_rate: 96000, bit_depth: 24 }
const fmtCd = { content_type: 'flac', sample_rate: 44100, bit_depth: 16 }
const albums = []
const tracks = []
for (let a = 0; a < 12; a++) {
  const artist = artists[a % 8]
  const streaming = a % 3 === 1
  const al = {
    item_id: `al${a}`, provider: 'library', name: `${WORDS[(a + 5) % 12]} ${NOUNS[a % 12]}`, uri: `library://album/al${a}`, media_type: 'album',
    year: 1998 + a * 2, album_type: a % 4 === 3 ? 'ep' : 'album', artists: [artist], is_playable: true,
    provider_mappings: [{ item_id: `al${a}`, provider_domain: streaming ? 'qobuz' : 'filesystem_smb', provider_instance: streaming ? 'qobuz--x' : 'filesystem_smb--y', available: true }],
    metadata: { images: [img(`album-${a}`, a)] }
  }
  albums.push(al)
  for (let t = 0; t < 9; t++) {
    const id = `tr${a}_${t}`
    tracks.push({
      item_id: id, provider: 'library', name: `${['Track', 'Song', 'Piece', 'Theme'][t % 4]} ${String.fromCharCode(65 + t)}${a}`, uri: `library://track/${id}`,
      media_type: 'track', duration: 150 + ((a * 37 + t * 23) % 200), track_number: t + 1, disc_number: 1, artists: [artist],
      album: { item_id: al.item_id, provider: 'library', name: al.name, uri: al.uri, media_type: 'album', image: al.metadata.images[0], year: al.year },
      is_playable: true, provider_mappings: [{ ...al.provider_mappings[0], item_id: id, audio_format: a % 2 ? fmtCd : fmtHi }]
    })
  }
}
const playlists = Array.from({ length: 5 }, (_, i) => ({
  item_id: `pl${i}`, provider: 'library', name: ['Morning Coffee', 'Deep Focus', 'Late Drive', 'Office Mix', 'Weekend'][i], uri: `library://playlist/pl${i}`,
  media_type: 'playlist', owner: 'demo', is_editable: true, is_playable: true,
  provider_mappings: [{ item_id: `pl${i}`, provider_domain: i % 2 ? 'qobuz' : 'library', provider_instance: i % 2 ? 'qobuz--x' : 'library', available: true }],
  metadata: { images: [img(`playlist-${i}`, i + 4)] },
  _tracks: tracks.filter((_, k) => (k + i) % (3 + i) === 0)
}))

// For you: Deezer-like rows of virtual playlists (Flow, mood and genre Flows), served like MA 2.10:
// the list without items, then each row's items on request
const flow = (id, name, i) => ({
  item_id: id, provider: 'deezer--d', name, uri: `deezer--d://playlist/${id}`, media_type: 'playlist', owner: 'Deezer', is_playable: true,
  provider_mappings: [{ item_id: id, provider_domain: 'deezer', provider_instance: 'deezer--d', available: true }],
  metadata: { images: [img(`flow-${id}`, i)] }, _tracks: tracks.filter((_, k) => (k + i) % 5 === 0).slice(0, 20)
})
const forYou = {
  made_for_you: ['Made for you', [flow('flow', 'Flow', 0), flow('daily_1', 'Daily mix 1', 1), flow('daily_2', 'Daily mix 2', 2)]],
  mood_flows: ['Deezer Mood Flows', ['Chill', 'Focus', 'Party', 'Melancholy', 'Motivation', 'You & me', 'Workout', 'Sleep', 'Happy', 'Rainy day'].map((m, i) => flow(`flow_config_${m.toLowerCase().replace(/\W+/g, '')}`, m, i + 3))],
  genre_flows: ['Deezer Genre Flows', ['Rock', 'Jazz', 'Electro', 'Hip hop'].map((g, i) => flow(`flow_config_${g.toLowerCase().replace(/\W+/g, '')}`, g, i + 5))]
}
const flows = Object.values(forYou).flatMap(([, l]) => l)

// streaming-only tracks for the search ranking test, in the provider's order: decoys first
const searchOnly = [
  ['Rain', 'Cloud Office', ''],
  ['Waiting For The Rain (Karaoke Version)', 'Sing Along Stars', 'Karaoke Hits 7'],
  ['The Rain Is Waiting', 'Velvet Club', ''],
  ['Waiting Rooms', 'Hollow Signals', ''],
  ['Waiting For The Rain', 'The Paper Lanterns', 'Weather Songs']
].map(([name, artist, album], i) => ({
  item_id: `st${i}`, provider: 'qobuz--x', name, version: '', uri: `qobuz--x://track/st${i}`, media_type: 'track', duration: 200 + i * 10,
  artists: [{ item_id: `sa${i}`, provider: 'qobuz--x', name: artist, uri: `qobuz--x://artist/sa${i}`, media_type: 'artist' }],
  album: album ? { item_id: `sb${i}`, provider: 'qobuz--x', name: album, uri: `qobuz--x://album/sb${i}`, media_type: 'album' } : null,
  is_playable: true, provider_mappings: [{ item_id: `st${i}`, provider_domain: 'qobuz', provider_instance: 'qobuz--x', available: true, audio_format: fmtCd }]
}))

const podcasts = Array.from({ length: 4 }, (_, i) => ({
  item_id: `pc${i}`, provider: 'library', name: ['Signal and Noise', 'The Long Table', 'Small Machines', 'Field Notes Weekly'][i], uri: `library://podcast/pc${i}`,
  media_type: 'podcast', publisher: ['North Studio', 'Kitchen Radio', 'Workbench Media', 'Outdoor Co'][i], total_episodes: 6, is_playable: true,
  provider_mappings: [{ item_id: `pc${i}`, provider_domain: 'pocketcasts', provider_instance: 'pocketcasts--p', available: true }],
  metadata: { images: [img(`podcast-${i}`, i + 1)] }
}))
const episodes = {}
for (const p of podcasts) {
  episodes[p.item_id] = Array.from({ length: 6 }, (_, k) => ({
    item_id: `${p.item_id}e${k}`, provider: 'pocketcasts--p', name: `Episode ${60 - k}: ${['Starting over', 'On tools', 'Late trains', 'Rain days', 'Old maps', 'Quiet rooms'][k]}`,
    uri: `pocketcasts--p://podcast_episode/${p.item_id}e${k}`, media_type: 'podcast_episode', duration: 1800 + k * 300, position: 60 - k,
    podcast: { item_id: p.item_id, provider: 'library', name: p.name, uri: p.uri, media_type: 'podcast', image: p.metadata.images[0] },
    fully_played: k >= 3, resume_position_ms: k === 1 ? 600000 : 0, is_playable: true,
    metadata: { images: [p.metadata.images[0]], release_date: new Date(Date.UTC(2026, 11, 12 - k * 7)).toISOString() },
    provider_mappings: [{ item_id: `${p.item_id}e${k}`, provider_domain: 'pocketcasts', provider_instance: 'pocketcasts--p', available: true, audio_format: { content_type: 'mp3', sample_rate: 44100, bit_rate: 128 } }]
  }))
}

// audiobooks: authors as plain names or as artists, like MA; lists and the queue leave out the chapters
const books = [
  ["The Lighthouse Keeper's Almanac", ['Ada Merrow'], ['Tom Hale'], ['The lamp', 'Salt and rope', 'The long winter', 'A visitor', 'Morning light'], 1500],
  ['A Short History of Fog', [{ name: 'Ines Calder', media_type: 'artist', item_id: 'au1', provider: 'library' }], [{ name: 'Mara Quill', media_type: 'artist', item_id: 'na1', provider: 'library' }], ['Before the weather', 'Harbours', 'What we could not see'], 0],
  ['Letters from the Night Ferry', ['Jon Arden', 'Lea Voss'], [], [], 0]
].map(([name, authors, narrators, chapters, resume], i) => ({
  item_id: `bk${i}`, provider: 'library', name, uri: `library://audiobook/bk${i}`, media_type: 'audiobook', authors, narrators, publisher: 'Demo Books', is_playable: true,
  duration: (chapters.length || 4) * 900, fully_played: false, resume_position_ms: resume * 1000,
  provider_mappings: [{ item_id: `bk${i}`, provider_domain: 'audiobookshelf', provider_instance: 'audiobookshelf--a', available: true, audio_format: { content_type: 'mp3', sample_rate: 44100, bit_rate: 64 } }],
  metadata: { images: [img(`book-${i}`, i + 5)] },
  _chapters: chapters.map((c, k) => ({ position: k + 1, name: c, start: k * 900, end: k + 1 === chapters.length ? null : (k + 1) * 900 }))
}))
const bookDetails = (b) => { const { _chapters, ...rest } = b; return { ...rest, metadata: { ...b.metadata, chapters: _chapters } } }
const bookRow = (b) => { const { _chapters, ...rest } = b; return rest }

function qitem(queue_id, t, i) {
  return {
    queue_id, queue_item_id: `${queue_id}-qi-${i}-${t.item_id}`, name: `${t.artists?.[0]?.name ?? t.podcast?.name ?? 'Audiobook'} - ${t.name}`, duration: t.duration, sort_index: i, index: i,
    media_item: t, image: t.album?.image ?? t.podcast?.image ?? t.metadata?.images?.[0], available: true, streamdetails: { audio_format: t.provider_mappings[0].audio_format }
  }
}

const players = {
  pcp: { player_id: 'pcp', provider: 'squeezelite', type: 'player', name: 'Studio (fixed volume)', available: true, enabled: true, powered: true, playback_state: 'playing', volume_level: 100, volume_muted: false, group_members: [], active_source: 'pcp', supported_features: ['pause', 'seek', 'next_previous', 'power', 'enqueue', 'play_media'], current_media: null },
  kitchen: { player_id: 'kitchen', provider: 'sonos', type: 'player', name: 'Living Room', available: true, enabled: true, powered: true, playback_state: 'paused', volume_level: 35, volume_muted: false, group_members: [], active_source: 'kitchen', supported_features: ['pause', 'seek', 'next_previous', 'volume_set', 'volume_mute', 'enqueue', 'play_media'], current_media: null },
  garden: { player_id: 'garden', provider: 'sonos', type: 'player', name: 'Garden', available: false, enabled: true, powered: false, playback_state: 'idle', volume_level: 20, group_members: [], supported_features: ['volume_set'], current_media: null },
  office: { player_id: 'office', provider: 'sonos', type: 'player', name: 'Office', available: true, enabled: true, powered: true, playback_state: 'idle', volume_level: 25, volume_muted: false, group_members: [], active_source: 'office', supported_features: ['pause', 'seek', 'next_previous', 'volume_set', 'volume_mute', 'enqueue', 'play_media'], current_media: null }
}
const queueData = {}
function makeQueue(id, list, idx, state) {
  queueData[id] = list.map((t, i) => qitem(id, t, i))
  return { queue_id: id, active: true, display_name: players[id].name, available: true, items: list.length, shuffle_enabled: false, repeat_mode: 'off', current_index: idx, elapsed_time: 42, elapsed_time_last_updated: now(), state, current_item: queueData[id][idx], next_item: queueData[id][idx + 1] ?? null, autoplay_enabled: false, dont_stop_the_music_enabled: false }
}
const queues = {
  pcp: makeQueue('pcp', tracks.slice(0, 14), 2, 'playing'),
  kitchen: makeQueue('kitchen', tracks.slice(40, 52), 0, 'paused'),
  garden: { queue_id: 'garden', active: false, display_name: 'Garden', available: false, items: 0, shuffle_enabled: false, repeat_mode: 'off', current_index: null, elapsed_time: 0, elapsed_time_last_updated: now(), state: 'idle', current_item: null, next_item: null, autoplay_enabled: false, dont_stop_the_music_enabled: false }
}
queueData.garden = []
queues.office = { ...queues.garden, queue_id: 'office', display_name: 'Office', available: true }
queueData.office = []
// players of one provider can sync with each other
for (const p of Object.values(players)) p.can_group_with = Object.values(players).filter((o) => o !== p && o.provider === p.provider).map((o) => o.player_id)

const clients = new Set()
const emit = (event, object_id, data) => {
  const msg = JSON.stringify({ event, object_id, data })
  for (const c of clients) if (c.authed) c.send(msg)
}
function syncQueue(q, itemsChanged = false) {
  const items = queueData[q.queue_id]
  q.items = items.length
  q.current_item = q.current_index != null ? (items[q.current_index] ?? null) : null
  q.next_item = q.current_index != null ? (items[q.current_index + 1] ?? null) : null
  const p = players[q.queue_id]
  p.playback_state = q.state
  emit('queue_updated', q.queue_id, q)
  emit('player_updated', p.player_id, p)
  if (itemsChanged) emit('queue_items_updated', q.queue_id, q)
}
function elapsedNow(q) {
  return q.state === 'playing' ? q.elapsed_time + (now() - q.elapsed_time_last_updated) : q.elapsed_time
}
function setIndex(q, i) {
  const n = queueData[q.queue_id].length
  if (!n) return
  q.current_index = Math.max(0, Math.min(n - 1, i))
  q.elapsed_time = 0
  q.elapsed_time_last_updated = now()
  q.state = 'playing'
  syncQueue(q)
}
// like a real speaker that still buffers: MA reports the new track, the old one once more, then the new one
function skip(q, i) {
  const old = q.current_item
  setIndex(q, i)
  if (!old || old === q.current_item) return
  setTimeout(() => emit('queue_updated', q.queue_id, { ...q, current_item: old }), 120)
  setTimeout(() => syncQueue(q), 400)
}
// advance playing queues when a track ends; send time updates every 5 s
setInterval(() => {
  for (const q of Object.values(queues)) {
    if (q.state !== 'playing' || !q.current_item) continue
    const e = elapsedNow(q)
    if (e >= q.current_item.duration) {
      if (q.repeat_mode === 'one') setIndex(q, q.current_index)
      else if (q.current_index + 1 < queueData[q.queue_id].length) setIndex(q, q.current_index + 1)
      else if (q.repeat_mode === 'all') setIndex(q, 0)
      else { q.state = 'idle'; q.elapsed_time = 0; syncQueue(q) }
    } else {
      emit('queue_time_updated', q.queue_id, Math.floor(e))
    }
  }
}, 5000)

const allEpisodes = () => Object.values(episodes).flat()
const byUri = (uri) => [...artists, ...albums, ...tracks, ...playlists, ...flows, ...podcasts, ...books, ...allEpisodes()].find((x) => x.uri === uri)
const strip = (p) => { const { _tracks, ...rest } = p; return rest }
function resolveTracks(media) {
  const list = Array.isArray(media) ? media : [media]
  const out = []
  for (const m of list) {
    const uri = typeof m === 'string' ? m : m.uri
    const it = byUri(uri)
    if (!it) continue
    if (it.media_type === 'track') out.push(it)
    else if (it.media_type === 'album') out.push(...tracks.filter((t) => t.album.uri === uri))
    else if (it.media_type === 'playlist') out.push(...it._tracks)
    else if (it.media_type === 'artist') out.push(...tracks.filter((t) => t.artists[0].uri === uri).slice(0, 10))
    else if (it.media_type === 'podcast_episode') out.push(it)
    else if (it.media_type === 'audiobook') out.push(bookRow(it))
    else if (it.media_type === 'podcast') out.push(episodes[it.item_id].find((e) => !e.fully_played) ?? episodes[it.item_id][0])
  }
  return out
}
function page(list, a) {
  let l = list
  if (a.provider) { const want = [].concat(a.provider); l = l.filter((x) => x.provider_mappings?.some((m) => want.includes(m.provider_instance))) }
  if (a.favorite) l = l.filter((x) => x.favorite)
  if (a.search) l = l.filter((x) => x.name.toLowerCase().includes(String(a.search).toLowerCase()))
  if (a.order_by === 'sort_name_desc') l = [...l].sort((x, y) => y.name.localeCompare(x.name))
  else if (a.order_by === 'sort_name') l = [...l].sort((x, y) => x.name.localeCompare(y.name))
  const off = a.offset ?? 0
  return l.slice(off, off + (a.limit ?? 50))
}

// three local albums that only appear after a rescan (music/sync)
let hiddenLocal = Array.from({ length: 3 }, (_, i) => {
  const a = 12 + i
  const artist = artists[i]
  return {
    item_id: `al${a}`, provider: 'library', name: `Fresh ${NOUNS[(a + 3) % 12]}`, uri: `library://album/al${a}`, media_type: 'album',
    year: 2026, album_type: 'album', artists: [artist], is_playable: true,
    provider_mappings: [{ item_id: `al${a}`, provider_domain: 'filesystem_smb', provider_instance: 'filesystem_smb--y', available: true }],
    metadata: { images: [img(`album-${a}`, a)] }
  }
})
const smartLists = {
  up_next: () => [episodes.pc0[1], episodes.pc2[0], episodes.pc1[0]],
  new_releases: () => podcasts.map((p) => episodes[p.item_id][0]),
  in_progress: () => [episodes.pc0[1]],
  starred: () => [episodes.pc3[2]],
  history: () => Object.values(episodes).flatMap((l) => l.filter((e) => e.fully_played)).slice(0, 8)
}

// what was started lately (MA's play log, user-initiated entries), newest first
let played = [albums[2], playlists[1], artists[3], tracks[30]]
const mapping = (x) => ({ item_id: x.item_id, provider: x.provider, media_type: x.media_type, name: x.name, uri: x.uri, image: x.image ?? x.metadata?.images?.[0] ?? x.album?.image ?? null, available: true })
const libraryItem = (type, id) => [...artists, ...albums, ...tracks, ...playlists, ...podcasts, ...books].find((x) => x.media_type === type && x.item_id === String(id) && x.provider === 'library')
function setFavorite(it, on) {
  it.favorite = on
  // since MA 2.11 every user has their own favourites: the item comes without one
  emit('media_item_updated', it.uri, { ...strip(it), favorite: null })
  emit('favorite_updated', it.uri, { uri: it.uri, media_type: it.media_type, item_id: it.item_id, favorite: on || null, user_id: 'mock' })
}

// MA 2.11 cuts these lists at 500 entries unless the app asks for all (limit 0); here at 3, so that the tests notice
const cut = (list, a) => list.slice(a.offset ?? 0, (a.limit ?? 3) ? (a.offset ?? 0) + (a.limit ?? 3) : undefined)

const handlers = {
  // MA lists only the user's providers; a library row and another account's row test the app's own filter
  'music/recommendations': () => [
    ...Object.entries(forYou).map(([id, [name]]) => ({ item_id: id, provider: 'deezer--d', name, media_type: 'folder', items: [], enabled_by_default: true })),
    { item_id: 'recently_played', provider: 'deezer--d', name: 'Recently played', media_type: 'folder', items: [] },
    { item_id: 'random_albums', provider: 'library', name: 'Random albums', media_type: 'folder', items: [], enabled_by_default: false },
    { item_id: 'made_for_you', provider: 'deezer--b', name: 'Made for you (other account)', media_type: 'folder', items: [] }
  ],
  'music/recommendations/items': (a) => (a.provider === 'deezer--d' ? (forYou[a.item_id]?.[1] ?? []).map(strip) : []),
  'music/recently_played_items': (a) => played.filter((x) => (a.media_types ?? [x.media_type]).includes(x.media_type)).slice(0, a.limit ?? 10).map(mapping),
  // a provider item becomes a library item when it is favourited (like MA)
  'music/favorites/add_item': (a) => {
    const it = byUri(typeof a.item === 'string' ? a.item : a.item?.uri) ?? searchOnly.find((x) => x.uri === a.item)
    if (!it) throw new Error('Mock: item not found')
    setFavorite(it, true)
    return null
  },
  'music/favorites/remove_item': (a) => {
    const it = libraryItem(a.media_type, a.library_item_id) ?? searchOnly.find((x) => x.media_type === a.media_type && x.item_id === String(a.library_item_id))
    if (!it) throw new Error('Mock: library item not found')
    setFavorite(it, false)
    return null
  },
  'music/get_library_item': (a) => searchOnly.find((x) => x.item_id === a.item_id && x.favorite) ?? libraryItem(a.media_type, a.item_id) ?? null,
  'player_queues/autoplay': (a) => {
    const q = queues[a.queue_id]
    if (a.autoplay_enabled && q.repeat_mode !== 'off') throw new Error('Cannot enable autoplay while repeat is on')
    q.autoplay_enabled = q.dont_stop_the_music_enabled = !!a.autoplay_enabled
    syncQueue(q)
    return null
  },
  'music/browse': (a) => {
    const [inst, folder] = String(a.path ?? '').split('://')
    if (inst !== 'pocketcasts--p' || !smartLists[folder]) throw new Error('Mock: unknown browse path')
    return smartLists[folder]()
  },
  'music/sync': () => {
    const add = hiddenLocal
    hiddenLocal = []
    setTimeout(() => {
      for (const al of add) { albums.push(al); emit('media_item_added', al.uri, al) }
      setTimeout(() => emit('music_sync_completed', null, null), 400)
    }, 1500)
    return null
  },
  time: () => now(),
  'players/all': () => Object.values(players),
  'player_queues/all': () => Object.values(queues),
  providers: () => [
    { instance_id: 'qobuz--x', domain: 'qobuz', name: 'Qobuz', type: 'music', available: true, supported_features: ['search'] },
    { instance_id: 'filesystem_smb--y', domain: 'filesystem_smb', name: 'Music share', type: 'music', available: true, supported_features: ['library_tracks'] },
    { instance_id: 'pocketcasts--p', domain: 'pocketcasts', name: 'Pocket Casts', type: 'music', available: true, supported_features: ['search', 'library_podcasts'] },
    { instance_id: 'audiobookshelf--a', domain: 'audiobookshelf', name: 'Audiobookshelf', type: 'music', available: true, supported_features: ['library_audiobooks'] },
    { instance_id: 'deezer--d', domain: 'deezer', name: 'Deezer', type: 'music', available: true, supported_features: ['search', 'recommendations'] },
    // another household member's account: MA's user settings hide it from this user
    { instance_id: 'squeezelite', domain: 'squeezelite', name: 'Squeezelite', type: 'player', available: true }
  ],
  'player_queues/items': (a) => queueData[a.queue_id]?.slice(a.offset ?? 0, (a.offset ?? 0) + (a.limit ?? 500)) ?? [],
  'metadata/get_image_palette': (a) => { const v = images.get(a.image_id); return v ? { primary: v[0], accent: v[1] } : null },
  'music/search': (a) => {
    // like MA: library items whose words start with the typed words, plus provider results in the
    // provider's own order, merged round robin (decoys first, so the app's ranking has to work)
    const q = String(a.search_query).toLowerCase()
    const qw = q.split(/[^a-z0-9]+/).filter(Boolean)
    const types = a.media_types ?? ['artist', 'album', 'track', 'playlist']
    const lim = a.limit ?? 25
    const hay = (x) => `${x.name} ${x.artists?.map((r) => r.name).join(' ') ?? ''} ${x.album?.name ?? ''}`.toLowerCase().split(/[^a-z0-9]+/)
    const match = (x) => x.name.toLowerCase().includes(q) || (qw.length > 0 && qw.every((w) => hay(x).some((h) => h.startsWith(w))))
    const f = (l) => l.filter(match).slice(0, lim)
    const streamTracks = searchOnly.filter((x) => qw.some((w) => hay(x).some((h) => h.startsWith(w))))
    const merged = []
    const lib = f(tracks)
    for (let i = 0; i < Math.max(lib.length, streamTracks.length); i++) {
      if (streamTracks[i]) merged.push(streamTracks[i])
      if (lib[i]) merged.push(lib[i])
    }
    return {
      artists: types.includes('artist') ? f(artists) : [], albums: types.includes('album') ? f(albums) : [],
      tracks: types.includes('track') ? merged.slice(0, lim) : [], playlists: types.includes('playlist') ? f(playlists).map(strip) : [],
      genres: [], radio: [], audiobooks: types.includes('audiobook') ? f(books).map(bookRow) : [], podcasts: types.includes('podcast') ? f(podcasts) : [], sound_effects: []
    }
  },
  'music/playlists/library_items': (a) => page(playlists, a).map(strip),
  'music/albums/library_items': (a) => page(albums, a),
  'music/artists/library_items': (a) => page(artists, a),
  'music/tracks/library_items': (a) => page(tracks, a),
  'music/podcasts/library_items': (a) => page(podcasts, a),
  'music/audiobooks/library_items': (a) => page(books, a).map(bookRow),
  'music/audiobooks/get': (a) => bookDetails(books.find((x) => x.item_id === a.item_id)),
  'music/podcasts/get': (a) => podcasts.find((x) => x.item_id === a.item_id),
  'music/podcasts/podcast_episodes': (a) => ({ __partial: cut(episodes[a.item_id] ?? [], a) }),
  'music/albums/get': (a) => albums.find((x) => x.item_id === a.item_id),
  'music/albums/album_tracks': (a) => cut(tracks.filter((t) => t.album.item_id === a.item_id), a),
  'music/playlists/get': (a) => strip([...playlists, ...flows].find((x) => x.item_id === a.item_id)),
  'music/playlists/playlist_tracks': (a) => ({ __partial: cut([...playlists, ...flows].find((x) => x.item_id === a.item_id)?._tracks ?? [], a) }),
  'music/artists/get': (a) => artists.find((x) => x.item_id === a.item_id),
  'music/artists/top_tracks': (a) => tracks.filter((t) => t.artists[0].item_id === a.item_id).slice(0, 10),
  'music/artists/artist_albums': (a) => cut(albums.filter((x) => x.artists[0].item_id === a.item_id), a),
  'players/cmd/play_pause': (a) => { const q = queues[a.player_id]; q.elapsed_time = elapsedNow(q); q.elapsed_time_last_updated = now(); q.state = q.state === 'playing' ? 'paused' : 'playing'; syncQueue(q); return null },
  'players/cmd/play': (a) => { const q = queues[a.player_id]; if (q.state !== 'playing') { q.elapsed_time = elapsedNow(q); q.elapsed_time_last_updated = now(); q.state = 'playing'; syncQueue(q) } return null },
  'players/cmd/pause': (a) => { const q = queues[a.player_id]; if (q.state === 'playing') { q.elapsed_time = elapsedNow(q); q.elapsed_time_last_updated = now(); q.state = 'paused'; syncQueue(q) } return null },
  'players/cmd/next': (a) => { const q = queues[a.player_id]; skip(q, q.current_index + 1); return null },
  'players/cmd/previous': (a) => { const q = queues[a.player_id]; if (elapsedNow(q) > 5) setIndex(q, q.current_index); else skip(q, q.current_index - 1); return null },
  'players/cmd/volume_set': (a) => { const p = players[a.player_id]; p.volume_level = a.volume_level; emit('player_updated', p.player_id, p); return null },
  'players/cmd/volume_mute': (a) => { const p = players[a.player_id]; p.volume_muted = a.muted; emit('player_updated', p.player_id, p); return null },
  'players/cmd/power': (a) => { const p = players[a.player_id]; p.powered = a.powered; emit('player_updated', p.player_id, p); return null },
  'player_queues/seek': (a) => { const q = queues[a.queue_id]; q.elapsed_time = a.position; q.elapsed_time_last_updated = now(); syncQueue(q); return null },
  'player_queues/shuffle': (a) => { const q = queues[a.queue_id]; q.shuffle_enabled = a.shuffle_enabled; syncQueue(q); return null },
  'player_queues/repeat': (a) => { const q = queues[a.queue_id]; q.repeat_mode = a.repeat_mode; syncQueue(q); return null },
  'player_queues/play_index': (a) => { const q = queues[a.queue_id]; const i = typeof a.index === 'number' ? a.index : queueData[a.queue_id].findIndex((x) => x.queue_item_id === a.index); setIndex(q, i); return null },
  'player_queues/delete_item': (a) => { const l = queueData[a.queue_id]; const i = l.findIndex((x) => x.queue_item_id === a.item_id_or_index); if (i >= 0) { l.splice(i, 1); const q = queues[a.queue_id]; if (i < q.current_index) q.current_index--; syncQueue(q, true) } return null },
  'player_queues/move_item': (a) => {
    const q = queues[a.queue_id]; const l = queueData[a.queue_id]; const i = l.findIndex((x) => x.queue_item_id === a.queue_item_id)
    if (i <= q.current_index) throw Object.assign(new Error(`${i} is already played/buffered`), { code: 999 })
    const to = a.pos_shift === 0 ? q.current_index + 1 : i + a.pos_shift
    if (to <= q.current_index || to >= l.length) return null
    l.splice(to, 0, l.splice(i, 1)[0]); l.forEach((x, k) => { x.index = k; x.sort_index = k }); syncQueue(q, true); return null
  },
  'player_queues/transfer': (a) => {
    const src = queues[a.source_queue_id], dst = queues[a.target_queue_id]
    if (!src || !dst) throw new Error('Queue is not available')
    if (!queueData[src.queue_id].length) throw new Error('QueueEmpty: source queue is empty')
    const autoPlay = a.auto_play ?? src.state === 'playing'
    queueData[dst.queue_id] = queueData[src.queue_id].map((it) => ({ ...it, queue_id: dst.queue_id }))
    Object.assign(dst, { current_index: src.current_index, elapsed_time: elapsedNow(src), elapsed_time_last_updated: now(), shuffle_enabled: src.shuffle_enabled, repeat_mode: src.repeat_mode, state: autoPlay ? 'playing' : 'paused', active: true })
    queueData[src.queue_id] = []
    Object.assign(src, { current_index: null, state: 'idle' })
    syncQueue(dst, true)
    syncQueue(src, true)
    return null
  },
  'players/cmd/set_members': (a) => {
    const leader = players[a.target_player]
    const members = new Set(leader.group_members.length ? leader.group_members : [leader.player_id])
    for (const id of a.player_ids_to_add ?? []) { members.add(id); players[id].synced_to = leader.player_id }
    for (const id of a.player_ids_to_remove ?? []) { members.delete(id); players[id].synced_to = null }
    leader.group_members = members.size > 1 ? [...members] : []
    for (const id of [leader.player_id, ...(a.player_ids_to_add ?? []), ...(a.player_ids_to_remove ?? [])]) emit('player_updated', id, players[id])
    return null
  },
  'player_queues/clear': (a) => { const q = queues[a.queue_id]; queueData[a.queue_id] = []; q.current_index = null; q.state = 'idle'; syncQueue(q, true); return null },
  'player_queues/play_media': (a) => {
    const q = queues[a.queue_id]; const l = queueData[a.queue_id]
    let add = resolveTracks(a.media)
    if (a.shuffle) add = [...add].sort(() => Math.random() - 0.5)
    const mk = (list, base) => list.map((t, k) => qitem(a.queue_id, t, base + k + Math.floor(Math.random() * 1e6)))
    const opt = a.option ?? 'play'
    const started = byUri(Array.isArray(a.media) ? a.media[0] : a.media)
    if (started && (opt === 'play' || opt === 'replace')) played = [started, ...played.filter((x) => x !== started)]
    if (opt === 'replace') {
      queueData[a.queue_id] = mk(add, 0)
      let start = 0
      if (a.start_item) start = Math.max(0, add.findIndex((t) => t.uri === a.start_item))
      q.current_index = null; setIndex(q, start)
    } else if (opt === 'add') {
      l.push(...mk(add, l.length))
    } else {
      const at = (q.current_index ?? -1) + 1
      l.splice(at, 0, ...mk(add, at))
      if (opt === 'play') setIndex(q, at)
    }
    // a book starts at the chapter asked for (by its number, like MA), else where it was left
    if (started?.media_type === 'audiobook' && (opt === 'play' || opt === 'replace')) {
      const chapter = a.start_item == null ? null : started._chapters.find((c) => c.position === Number(a.start_item))
      if (a.start_item != null && !chapter) throw new Error('Mock: no such chapter')
      q.elapsed_time = chapter ? chapter.start : started.resume_position_ms / 1000
    }
    queueData[a.queue_id].forEach((x, k) => { x.index = k; x.sort_index = k })
    syncQueue(q, true)
    return null
  }
}

function svg(id) {
  const v = images.get(id)
  if (!v) return null
  const [a, b] = v
  const c = (x) => `rgb(${x.join(',')})`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c(a)}"/><stop offset="1" stop-color="${c(b)}"/></linearGradient><radialGradient id="r" cx=".3" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="512" height="512" fill="url(#g)"/><rect width="512" height="512" fill="url(#r)"/><circle cx="380" cy="380" r="150" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="24"/><circle cx="380" cy="380" r="70" fill="#000" fill-opacity=".18"/></svg>`
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, BASE)
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (url.pathname === '/info') {
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ server_id: 'mock', server_version: '2.11.3-mock', schema_version: 133, min_supported_schema_version: 28, base_url: BASE }))
  }
  if (url.pathname.startsWith('/imageproxy/')) {
    const s = svg(url.pathname.slice(12))
    if (!s) { res.statusCode = 404; return res.end() }
    res.setHeader('Content-Type', 'image/svg+xml')
    return res.end(s)
  }
  res.statusCode = 404
  res.end()
})

const wss = new WebSocketServer({ server, path: '/ws' })
wss.on('connection', (ws) => {
  clients.add(ws)
  ws.on('close', () => clients.delete(ws))
  ws.send(JSON.stringify({ server_id: 'mock', server_version: '2.11.3-mock', schema_version: 133, min_supported_schema_version: 28, base_url: BASE }))
  ws.on('message', (raw) => {
    let m
    try { m = JSON.parse(String(raw)) } catch { return }
    const reply = (o) => ws.send(JSON.stringify({ message_id: m.message_id, ...o }))
    if (m.command === 'auth') {
      if (m.args?.token === TOKEN) { ws.authed = true; return reply({ result: { authenticated: true, user: { username: 'mock', provider_filter: ['qobuz--x', 'filesystem_smb--y', 'pocketcasts--p', 'deezer--d'] } } }) }
      return reply({ error_code: 23, details: 'Invalid or expired token' })
    }
    if (!ws.authed) return reply({ error_code: 20, details: 'Authentication required' })
    const h = handlers[m.command]
    if (!h) return reply({ error_code: 999, details: `Mock: unknown command ${m.command}` })
    setTimeout(() => {
      try {
        const r = h(m.args ?? {})
        if (r && r.__partial) {
          const l = r.__partial
          for (let i = 0; i < l.length; i += 5) ws.send(JSON.stringify({ message_id: m.message_id, partial: true, result: l.slice(i, i + 5) }))
          return reply({ result: [] })
        }
        reply({ result: r ?? null })
      } catch (e) {
        reply({ error_code: e.code ?? 999, details: e.message })
      }
    }, (/^players\/cmd\/|^player_queues\/(shuffle|repeat|autoplay)$/.test(m.command) ? 500 : 40) + Math.random() * 120)
  })
})
server.listen(PORT, '127.0.0.1', () => console.log(`mock MA on ${BASE} (token: ${TOKEN})`))
