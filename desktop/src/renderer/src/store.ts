import { create } from 'zustand'
import type { AppConfig } from '../../shared/ipc'
import { MAClient, type ConnectionStatus } from './ma/client'
import { activeQueue, isUserPlayer, pickImage } from './ma/media'
import { START, loadNav, saveNav, step, stepBack, type BrowseView, type Detail, type LibTab, type ListPrefs, type Nav, type View } from './nav'
import { errorText } from './ma/errors'
import type {
  Chapter,
  MAEvent,
  MediaItem,
  MediaItemPalette,
  Player,
  PlayerQueue,
  ProviderInstance,
  QueueItem,
  QueueOption,
  RepeatMode,
  SearchResults,
  ServerInfo
} from './ma/types'

export type { BrowseView, Detail, DetailKind, View } from './nav'
export type SearchKind = 'all' | 'track' | 'album' | 'artist' | 'playlist' | 'podcast' | 'audiobook'

/** The search stays as it was until the app closes (also across the mini player round trip). */
export interface SearchState {
  q: string
  kind: SearchKind
  source: string
  res: SearchResults | null
  /** query, kind and source the results belong to */
  key: string
}

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
}

type RGB = [number, number, number]
const DEFAULT_ACCENT: RGB = [139, 108, 255]

interface State extends Nav {
  config: AppConfig | null
  status: ConnectionStatus
  statusDetail: string | null
  serverInfo: ServerInfo | null
  /** ID of a server that answers in place of the known one, until the user confirms it */
  otherServer: string | null
  players: Record<string, Player>
  queues: Record<string, PlayerQueue>
  providers: Record<string, ProviderInstance>
  /** the first full load is done, so a missing provider really is missing */
  loaded: boolean
  selectedPlayerId: string | null
  queueItems: QueueItem[]
  queueItemsFor: string | null
  accent: RGB
  toasts: Toast[]
  /** bumped when MA reports library changes, so open lists reload */
  libraryVersion: number
  /** a local rescan we asked for is still running */
  syncing: boolean
  search: SearchState
  /** last searches, newest first, kept on this device only */
  recent: string[]
  /** favourite changes seen in this session, by uri: lists loaded earlier still carry the old flag */
  favs: Record<string, boolean>
}

const RECENT_KEY = 'recentSearches'
function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 8) : []
  } catch {
    return []
  }
}

let client: MAClient | null = null
export const ma = (): MAClient | null => client

export const useStore = create<State>(() => ({
  config: null,
  status: 'idle',
  statusDetail: null,
  serverInfo: null,
  otherServer: null,
  players: {},
  queues: {},
  providers: {},
  loaded: false,
  selectedPlayerId: null,
  queueItems: [],
  queueItemsFor: null,
  ...START,
  accent: DEFAULT_ACCENT,
  toasts: [],
  libraryVersion: 0,
  syncing: false,
  search: { q: '', kind: 'all', source: 'all', res: null, key: '' },
  recent: loadRecent(),
  favs: {}
}))

const set = useStore.setState
const get = useStore.getState

// ---------- selectors ----------

export function selectedPlayer(s: State = get()): Player | null {
  return s.selectedPlayerId ? (s.players[s.selectedPlayerId] ?? null) : null
}

export function selectedQueue(s: State = get()): PlayerQueue | null {
  return activeQueue(selectedPlayer(s), s.queues)
}

export function visiblePlayers(s: State = get()): Player[] {
  return Object.values(s.players)
    .filter(isUserPlayer)
    .sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name))
}

// ---------- toasts ----------

let toastId = 1
export function toast(text: string, tone: Toast['tone'] = 'info'): void {
  const id = toastId++
  set((s) => ({ toasts: [...s.toasts, { id, text, tone }].slice(-4) }))
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === 'error' ? 6000 : 3200)
}

function reportError(e: unknown): void {
  console.warn('command failed:', e)
  toast(errorText(e), 'error')
}

/** Run an MA command; failures become a toast instead of an unhandled rejection. */
export async function run<T = unknown>(command: string, args?: Record<string, unknown>): Promise<T | undefined> {
  const c = client
  if (!c) return undefined
  try {
    return await c.call<T>(command, args)
  } catch (e) {
    reportError(e)
    return undefined
  }
}

// ---------- connection ----------

export async function boot(): Promise<void> {
  const config = await window.desk.getConfig()
  navServer = config.settings.serverUrl
  set({ config, selectedPlayerId: config.settings.selectedPlayerId, ...(config.hasToken ? loadNav(localStorage.getItem(NAV_KEY), navServer) : {}) })
  if (config.hasToken) await connect()
}

export async function connect(): Promise<void> {
  const config = await window.desk.getConfig()
  const token = await window.desk.getToken()
  // open pages belong to the server they came from
  if (navServer && navServer !== config.settings.serverUrl) forgetPlaces()
  navServer = config.settings.serverUrl
  set({ config, otherServer: null })
  client?.stop()
  client = null
  if (!token) {
    set({ status: 'auth_failed', statusDetail: 'No token stored.' })
    return
  }
  // a .local name can resolve to an address that never answers: main picks one that does
  const url = await window.desk.resolveServer(config.settings.serverUrl).catch(() => config.settings.serverUrl)
  const c = new MAClient(url, token, config.settings.serverId, {
    onStatus: (status, detail) => set({ status, statusDetail: detail ?? null }),
    onServerInfo: (serverInfo) => set({ serverInfo }),
    onAuthenticated: (id) => {
      if (id && id !== get().config?.settings.serverId) void window.desk.setServerId(id).then((config) => set({ config }))
      void loadInitial()
    },
    onOtherServer: (otherServer) => set({ otherServer }),
    onEvent: handleEvent
  })
  client = c
  c.start()
}

/** The user says that the other server at this address is theirs: it may have the token. */
export async function confirmServer(id: string): Promise<void> {
  await window.desk.setServerId(id)
  await connect()
}

export function disconnect(): void {
  client?.stop()
  client = null
  set({ status: 'idle', players: {}, queues: {}, queueItems: [], queueItemsFor: null })
}

/** Providers by id, without the music providers MA hides from this user. */
function providerMap(list: ProviderInstance[] | null | undefined): Record<string, ProviderInstance> {
  const allowed = client?.providerFilter
  const prov: Record<string, ProviderInstance> = {}
  for (const p of list ?? []) if (!allowed || p.type !== 'music' || allowed.includes(p.instance_id)) prov[p.instance_id] = p
  return prov
}

async function loadInitial(): Promise<void> {
  const c = client
  if (!c) return
  try {
    const [players, queues, providers] = await Promise.all([
      c.call<Player[]>('players/all'),
      c.call<PlayerQueue[]>('player_queues/all'),
      c.call<ProviderInstance[]>('providers').catch(() => [] as ProviderInstance[])
    ])
    const pmap: Record<string, Player> = {}
    for (const p of players) pmap[p.player_id] = p
    const qmap: Record<string, PlayerQueue> = {}
    for (const q of queues) qmap[q.queue_id] = q
    set({ players: pmap, queues: qmap, providers: providerMap(providers), loaded: true })
    ensureSelection()
    void refreshQueueItems()
    void refreshAccent()
  } catch (e) {
    reportError(e)
  }
}

function ensureSelection(): void {
  const s = get()
  if (s.selectedPlayerId && s.players[s.selectedPlayerId]) return
  const list = visiblePlayers(s)
  const pick =
    list.find((p) => p.playback_state === 'playing') ??
    list.find((p) => p.available) ??
    list[0]
  if (pick) selectPlayer(pick.player_id, false)
}

export function selectPlayer(id: string, persist = true): void {
  set({ selectedPlayerId: id, queueItems: [], queueItemsFor: null })
  if (persist) void window.desk.updateSettings({ selectedPlayerId: id })
  void refreshQueueItems()
  void refreshAccent()
}

// ---------- events ----------

let itemsTimer: ReturnType<typeof setTimeout> | null = null
function refreshQueueItemsSoon(): void {
  if (itemsTimer) clearTimeout(itemsTimer)
  itemsTimer = setTimeout(() => {
    itemsTimer = null
    void refreshQueueItems()
  }, 250)
}

function handleEvent(ev: MAEvent): void {
  const s = get()
  switch (ev.event) {
    case 'player_added':
    case 'player_updated': {
      const p = withPending(ev.data as Player, (ev.data as Player)?.player_id)
      if (!p?.player_id) return
      const prevQueue = selectedQueue(s)?.queue_id
      set({ players: { ...s.players, [p.player_id]: p } })
      if (p.player_id === s.selectedPlayerId) {
        if (selectedQueue()?.queue_id !== prevQueue) refreshQueueItemsSoon()
        void refreshAccent()
      }
      if (!s.selectedPlayerId) ensureSelection()
      return
    }
    case 'player_removed': {
      const id = ev.object_id
      if (!id) return
      const players = { ...s.players }
      delete players[id]
      set({ players })
      if (id === s.selectedPlayerId) {
        set({ selectedPlayerId: null })
        ensureSelection()
      }
      return
    }
    case 'queue_added':
    case 'queue_updated': {
      const prev = s.queues[(ev.data as PlayerQueue)?.queue_id]
      const q = holdSkip(withPending(ev.data as PlayerQueue, (ev.data as PlayerQueue)?.queue_id), prev)
      if (!q?.queue_id) return
      set({ queues: { ...s.queues, [q.queue_id]: q } })
      if (q.queue_id === selectedQueue()?.queue_id) {
        if (prev?.current_item?.queue_item_id !== q.current_item?.queue_item_id) void refreshAccent()
        if (prev?.items !== q.items) refreshQueueItemsSoon()
      }
      return
    }
    case 'queue_items_updated': {
      const id = ev.object_id ?? (ev.data as PlayerQueue | undefined)?.queue_id
      if (id && id === selectedQueue()?.queue_id) refreshQueueItemsSoon()
      return
    }
    case 'queue_time_updated': {
      const id = ev.object_id
      const secs = Number(ev.data)
      const q = id ? s.queues[id] : undefined
      if (!q || !Number.isFinite(secs)) return
      set({
        queues: {
          ...s.queues,
          [q.queue_id]: { ...q, elapsed_time: secs, elapsed_time_last_updated: client?.serverNow() ?? Date.now() / 1000 }
        }
      })
      return
    }
    case 'media_item_updated': {
      // a favourite set here or in another Music Assistant app
      const it = ev.data as MediaItem | undefined
      if (it?.uri && typeof it.favorite === 'boolean' && s.favs[it.uri] !== it.favorite) set({ favs: { ...s.favs, [it.uri]: it.favorite } })
      return
    }
    case 'favorite_updated': {
      // the same from MA 2.11 on, where every user has their own favourites
      const f = ev.data as { uri?: string; favorite?: boolean | null } | undefined
      if (f?.uri) set({ favs: { ...s.favs, [f.uri]: f.favorite === true } })
      return
    }
    case 'media_item_added':
    case 'media_item_deleted':
      bumpLibrarySoon()
      return
    case 'music_sync_completed': {
      if (get().syncing) toast('Local music rescanned')
      set({ syncing: false })
      bumpLibrarySoon(200)
      return
    }
    case 'providers_updated': {
      void client
        ?.call<ProviderInstance[]>('providers')
        .then((list) => set({ providers: providerMap(list) }))
        .catch(() => undefined)
      return
    }
    default:
      return
  }
}

// ---------- instant controls and steady track changes ----------

/** Local values shown before MA confirms them: `${id}:${field}` -> value and expiry. */
const pending = new Map<string, { value: unknown; until: number }>()
const PENDING_MS = 3000

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n')
  return a === b
}

/** Keeps a toggled value until MA reports the same value, or until it expires. */
function withPending<T extends object>(obj: T, id: string | undefined): T {
  if (!obj || !id || !pending.size) return obj
  let out = obj
  const now = Date.now()
  for (const [key, p] of pending) {
    const cut = key.lastIndexOf(':')
    if (key.slice(0, cut) !== id) continue
    const field = key.slice(cut + 1) as keyof T
    if (now > p.until || same(obj[field], p.value)) pending.delete(key)
    else out = { ...out, [field]: p.value }
  }
  return out
}

type Patch = { player?: string; queue?: string; vals: Record<string, unknown> }

/** Change player or queue fields at once, send the command, and roll back if MA refuses. */
async function optimistic(patches: Patch[], command: string, args: Record<string, unknown>): Promise<void> {
  const before = get()
  const undo: Patch[] = []
  for (const pt of patches) {
    const id = (pt.player ?? pt.queue)!
    const obj = (pt.player ? before.players[id] : before.queues[id]) as unknown as Record<string, unknown> | undefined
    if (!obj) return
    const prev: Record<string, unknown> = {}
    for (const k of Object.keys(pt.vals)) {
      prev[k] = obj[k]
      pending.set(`${id}:${k}`, { value: pt.vals[k], until: Date.now() + PENDING_MS })
    }
    undo.push({ ...pt, vals: prev })
  }
  const apply = (list: Patch[]): void =>
    set((s) => {
      const players = { ...s.players }
      const queues = { ...s.queues }
      for (const pt of list) {
        if (pt.player && players[pt.player]) players[pt.player] = { ...players[pt.player], ...pt.vals } as Player
        if (pt.queue && queues[pt.queue]) queues[pt.queue] = { ...queues[pt.queue], ...pt.vals } as PlayerQueue
      }
      return { players, queues }
    })
  apply(patches)
  const res = await run(command, args)
  if (res === undefined) {
    for (const pt of patches) for (const k of Object.keys(pt.vals)) pending.delete(`${pt.player ?? pt.queue}:${k}`)
    apply(undo)
  }
}

/**
 * While a player buffers the next track, MA can report the old track once more before the new one
 * settles (new -> old -> new). After a track change, an update that points back to the track just
 * replaced is ignored for a few seconds. A skip or jump by the user starts fresh.
 */
let skipGuard: { queueId: string; replaced: string; until: number } | null = null
const SKIP_HOLD_MS = 5000

function holdSkip(q: PlayerQueue, prev: PlayerQueue | undefined): PlayerQueue {
  if (!q?.queue_id || !prev) return q
  const was = prev.current_item?.queue_item_id
  const now = q.current_item?.queue_item_id
  if (!was || !now || was === now) return q
  const g = skipGuard
  if (g && g.queueId === q.queue_id && g.replaced === now && Date.now() < g.until) {
    // keep the new track and its position; take everything else from the event
    return {
      ...q,
      current_item: prev.current_item,
      current_index: prev.current_index,
      next_item: prev.next_item,
      elapsed_time: prev.elapsed_time,
      elapsed_time_last_updated: prev.elapsed_time_last_updated
    }
  }
  skipGuard = { queueId: q.queue_id, replaced: was, until: Date.now() + SKIP_HOLD_MS }
  return q
}

// ---------- library changes ----------

let libTimer: ReturnType<typeof setTimeout> | null = null
/** A scan adds items one by one: wait for a quiet moment, then reload once. */
function bumpLibrarySoon(ms = 2000): void {
  if (libTimer) clearTimeout(libTimer)
  libTimer = setTimeout(() => {
    libTimer = null
    set((s) => ({ libraryVersion: s.libraryVersion + 1 }))
  }, ms)
}

export function localProviderIds(s: State = get()): string[] {
  return Object.values(s.providers)
    .filter((p) => p.type === 'music' && p.domain.startsWith('filesystem'))
    .map((p) => p.instance_id)
}

/** Ask MA to rescan the local folders now instead of waiting for its 12-hour schedule. */
export async function rescanLocal(): Promise<void> {
  const ids = localProviderIds()
  if (!ids.length || get().syncing) return
  set({ syncing: true })
  const res = await run('music/sync', { providers: ids })
  if (res === undefined) {
    set({ syncing: false })
    return
  }
  toast('Music Assistant is rescanning your local music')
  // safety net in case the completion event never arrives
  setTimeout(() => set({ syncing: false }), 15 * 60 * 1000)
}

// ---------- queue ----------

export async function refreshQueueItems(): Promise<void> {
  const c = client
  const q = selectedQueue()
  if (!c || c.status !== 'connected' || !q) {
    set({ queueItems: [], queueItemsFor: q?.queue_id ?? null })
    return
  }
  try {
    const limit = 500
    const offset = Math.max(0, (q.current_index ?? 0) - 50)
    const items = await c.call<QueueItem[]>('player_queues/items', { queue_id: q.queue_id, limit, offset })
    if (selectedQueue()?.queue_id === q.queue_id) set({ queueItems: items ?? [], queueItemsFor: q.queue_id })
  } catch (e) {
    reportError(e)
  }
}

// ---------- accent colour ----------

const paletteCache = new Map<string, RGB>()

function toRgb(v: unknown): RGB | null {
  if (Array.isArray(v) && v.length >= 3 && v.every((n) => typeof n === 'number')) {
    const [r, g, b] = v as number[]
    const scale = Math.max(r, g, b) <= 1 ? 255 : 1
    return [r * scale, g * scale, b * scale].map((n) => Math.round(Math.min(255, Math.max(0, n)))) as RGB
  }
  if (typeof v === 'string') {
    const m = /^#?([0-9a-f]{6})$/i.exec(v.trim())
    if (m) {
      const n = parseInt(m[1], 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
  }
  return null
}

/** Lift very dark or very grey colours so the accent stays visible on the dark UI. */
function vivid([r, g, b]: RGB): RGB {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max - min < 24) return DEFAULT_ACCENT
  if (l < 110) {
    const k = 110 / Math.max(l, 1)
    return [r, g, b].map((n) => Math.min(255, Math.round(n * k))) as RGB
  }
  return [r, g, b]
}

export async function refreshAccent(): Promise<void> {
  const q = selectedQueue()
  const img = q?.current_item?.image ?? q?.current_item?.media_item?.image ?? null
  const id = img?.proxy_id
  if (!id || !client || client.status !== 'connected') return
  const cached = paletteCache.get(id)
  if (cached) {
    set({ accent: cached })
    return
  }
  try {
    const pal = await client.call<MediaItemPalette | null>('metadata/get_image_palette', { image_id: id })
    const c = toRgb(pal?.accent) ?? toRgb(pal?.primary)
    const rgb = c ? vivid(c) : DEFAULT_ACCENT
    paletteCache.set(id, rgb)
    const now = selectedQueue()?.current_item
    if ((now?.image ?? now?.media_item?.image ?? null)?.proxy_id === id) set({ accent: rgb })
  } catch {
    /* palette is decoration only */
  }
}

// ---------- playback commands ----------

function pid(): string | null {
  return get().selectedPlayerId
}

export const playback = {
  playPause: () => {
    const p = selectedPlayer()
    if (!p) return
    const q = selectedQueue()
    const playing = (q?.active ? q.state : p.playback_state) === 'playing'
    const state = playing ? 'paused' : 'playing'
    // flip the button at once; the queue (when active) is what Now Playing reads
    const patches: Patch[] = [{ player: p.player_id, vals: { playback_state: state } }]
    if (q?.active) patches.push({ queue: q.queue_id, vals: { state } })
    void optimistic(patches, 'players/cmd/play_pause', { player_id: p.player_id })
  },
  next: () => {
    const id = pid()
    skipGuard = null
    if (id) void run('players/cmd/next', { player_id: id })
  },
  previous: () => {
    const id = pid()
    skipGuard = null
    if (id) void run('players/cmd/previous', { player_id: id })
  },
  seek: (position: number) => {
    const q = selectedQueue()
    const id = pid()
    const pos = Math.max(0, Math.round(position))
    // optimistic: move the bar at once
    if (q) {
      const s = get()
      set({
        queues: {
          ...s.queues,
          [q.queue_id]: { ...q, elapsed_time: pos, elapsed_time_last_updated: client?.serverNow() ?? Date.now() / 1000 }
        }
      })
      void run('player_queues/seek', { queue_id: q.queue_id, position: pos })
    } else if (id) void run('players/cmd/seek', { player_id: id, position: pos })
  },
  /** Jump forward or back within the current track. */
  seekBy: (delta: number) => {
    const q = selectedQueue()
    // an idle queue counts only while nothing else plays on the player, as in useNowPlaying
    if (!q?.current_item || (!q.active && selectedPlayer()?.current_media)) return
    const now = client?.serverNow() ?? Date.now() / 1000
    const at = q.elapsed_time + (q.state === 'playing' ? Math.max(0, now - q.elapsed_time_last_updated) : 0)
    const max = q.current_item.duration ?? 0
    playback.seek(max > 0 ? Math.min(max - 1, at + delta) : at + delta)
  },
  /** Start a book at one of its chapters: a jump when it is already on, else a new start. */
  playChapter: (book: MediaItem, chapter: Chapter) => {
    const q = selectedQueue()
    const on = q?.active && q.state !== 'idle' && q.current_item?.media_item?.uri === book.uri
    // MA seeks in whole seconds: rounded up, so the chapter before is not heard again
    if (on) playback.seek(Math.ceil(chapter.start))
    else void playMedia(book.uri, 'replace', { start_item: String(chapter.position) })
  },
  volumeBy: (delta: number) => {
    const p = selectedPlayer()
    if (!p) return
    const level = (p.group_members?.length > 1 ? p.group_volume : p.volume_level) ?? 0
    playback.setVolume(level + delta)
  },
  setVolume: (level: number) => {
    const p = selectedPlayer()
    if (!p) return
    const v = Math.max(0, Math.min(100, Math.round(level)))
    if (p.group_members?.length > 1)
      void optimistic([{ player: p.player_id, vals: { group_volume: v } }], 'players/cmd/group_volume', { player_id: p.player_id, volume_level: v })
    else void optimistic([{ player: p.player_id, vals: { volume_level: v } }], 'players/cmd/volume_set', { player_id: p.player_id, volume_level: v })
  },
  toggleMute: () => {
    const p = selectedPlayer()
    if (p) void optimistic([{ player: p.player_id, vals: { volume_muted: !p.volume_muted } }], 'players/cmd/volume_mute', { player_id: p.player_id, muted: !p.volume_muted })
  },
  toggleShuffle: () => {
    const q = selectedQueue()
    if (q) void optimistic([{ queue: q.queue_id, vals: { shuffle_enabled: !q.shuffle_enabled } }], 'player_queues/shuffle', { queue_id: q.queue_id, shuffle_enabled: !q.shuffle_enabled })
  },
  /** MA's autoplay ("don't stop the music"): adds similar tracks when the queue runs out. */
  toggleKeepGoing: () => {
    const q = selectedQueue()
    if (!q) return
    const on = !keepGoing(q)
    void optimistic([{ queue: q.queue_id, vals: { autoplay_enabled: on, dont_stop_the_music_enabled: on } }], 'player_queues/autoplay', { queue_id: q.queue_id, autoplay_enabled: on })
  },
  cycleRepeat: () => {
    const q = selectedQueue()
    if (!q) return
    const order: RepeatMode[] = ['off', 'all', 'one']
    const next = order[(order.indexOf(q.repeat_mode) + 1) % order.length]
    void optimistic([{ queue: q.queue_id, vals: { repeat_mode: next } }], 'player_queues/repeat', { queue_id: q.queue_id, repeat_mode: next })
  },
  power: (on: boolean) => {
    const p = selectedPlayer()
    if (p) void run('players/cmd/power', { player_id: p.player_id, powered: on })
  },
  /** Move what is playing (queue, position, shuffle, repeat) to another player, then select it.
   *  MA keeps the play state: a paused source arrives paused. */
  transfer: async (targetId: string) => {
    const q = selectedQueue()
    const c = client
    if (!q || !c) return
    try {
      await c.call('player_queues/transfer', { source_queue_id: q.queue_id, target_queue_id: targetId })
      selectPlayer(targetId)
    } catch (e) {
      reportError(e)
    }
  },
  /** Let another player join the selected one (sync group), or leave it. */
  setMember: (playerId: string, join: boolean) => {
    const p = selectedPlayer()
    if (!p) return
    const members = (p.group_members?.length ? p.group_members : [p.player_id]).filter((m) => m !== playerId)
    if (join) members.push(playerId)
    void optimistic([{ player: p.player_id, vals: { group_members: members.length > 1 ? members : [] } }], 'players/cmd/set_members', {
      target_player: p.player_id,
      player_ids_to_add: join ? [playerId] : [],
      player_ids_to_remove: join ? [] : [playerId]
    })
  }
}

/** Newer servers send autoplay_enabled, older ones dont_stop_the_music_enabled (MA mirrors both). */
export function keepGoing(q: PlayerQueue | null | undefined): boolean {
  return !!(q?.autoplay_enabled ?? q?.dont_stop_the_music_enabled)
}

const OPTION_TEXT: Record<QueueOption, string> = {
  play: 'Playing now',
  replace: 'Playing now',
  next: 'Plays next',
  replace_next: 'Plays next',
  add: 'Added to queue'
}

export async function playMedia(
  media: string | string[],
  option: QueueOption = 'play',
  extra: { start_item?: string; shuffle?: boolean; radio_mode?: boolean } = {}
): Promise<void> {
  const p = selectedPlayer()
  if (!p) {
    toast('Pick a player first.', 'error')
    return
  }
  const queueId = selectedQueue()?.queue_id ?? p.player_id
  rememberSearch()
  const res = await run('player_queues/play_media', { queue_id: queueId, media, option, ...extra })
  // run() gives undefined only on failure (and has shown the error); success is null
  if (res !== undefined) toast(`${OPTION_TEXT[option]} on ${p.name}`)
}

export const queueOps = {
  playIndex: (index: number | string) => {
    const q = selectedQueue()
    skipGuard = null
    if (q) void run('player_queues/play_index', { queue_id: q.queue_id, index })
  },
  remove: (queueItemId: string) => {
    const q = selectedQueue()
    if (!q) return
    set((s) => ({ queueItems: s.queueItems.filter((i) => i.queue_item_id !== queueItemId) }))
    void run('player_queues/delete_item', { queue_id: q.queue_id, item_id_or_index: queueItemId })
  },
  move: (queueItemId: string, shift: number) => {
    const q = selectedQueue()
    if (!q || !shift) return
    // optimistic reorder
    set((s) => {
      const items = [...s.queueItems]
      const from = items.findIndex((i) => i.queue_item_id === queueItemId)
      if (from < 0) return {}
      const to = Math.max(0, Math.min(items.length - 1, from + shift))
      const [it] = items.splice(from, 1)
      items.splice(to, 0, it)
      return { queueItems: items }
    })
    // MA ignores moves into the played/buffered part of the queue, so re-read it afterwards
    void run('player_queues/move_item', { queue_id: q.queue_id, queue_item_id: queueItemId, pos_shift: shift }).then(() =>
      setTimeout(() => void refreshQueueItems(), 600)
    )
  },
  /** Move an upcoming item to play right after the current one (MA: pos_shift 0). */
  playNext: (queueItemId: string) => {
    const q = selectedQueue()
    if (!q) return
    void run('player_queues/move_item', { queue_id: q.queue_id, queue_item_id: queueItemId, pos_shift: 0 }).then(() =>
      setTimeout(() => void refreshQueueItems(), 300)
    )
  },
  clear: () => {
    const q = selectedQueue()
    if (q) void run('player_queues/clear', { queue_id: q.queue_id })
  }
}

// ---------- search ----------

export function setSearch(patch: Partial<SearchState>): void {
  set((s) => ({ search: { ...s.search, ...patch } }))
}

/** Keep the query once the user acts on a result (play, open) or presses Enter; never while typing. */
export function rememberSearch(): void {
  const s = get()
  const q = s.search.q.trim()
  if (s.view !== 'search' || !q) return
  saveRecent([q, ...s.recent.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, 8))
}

export function saveRecent(recent: string[]): void {
  set({ recent })
  try {
    if (recent.length) localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
    else localStorage.removeItem(RECENT_KEY)
  } catch {
    /* storage full or blocked: recents stay for this session */
  }
}

// ---------- favourites ----------

export function isFav(item: MediaItem | null | undefined, favs: Record<string, boolean> = get().favs): boolean {
  return !!item && (favs[item.uri] ?? !!item.favorite)
}

/** Heart on or off. MA removes favourites by library id, so a provider item is looked up first. */
export async function toggleFavorite(item: MediaItem): Promise<void> {
  const on = !isFav(item)
  const mark = (v: boolean) => set((s) => ({ favs: { ...s.favs, [item.uri]: v } }))
  mark(on)
  let ok: unknown
  if (on) ok = await run('music/favorites/add_item', { item: item.uri })
  else {
    const lib =
      item.provider === 'library'
        ? item
        : await run<MediaItem | null>('music/get_library_item', { media_type: item.media_type, item_id: item.item_id, provider_instance_id_or_domain: item.provider })
    if (lib?.item_id) ok = await run('music/favorites/remove_item', { media_type: item.media_type, library_item_id: lib.item_id })
  }
  if (ok === undefined) mark(!on)
  else toast(on ? 'Added to favourites' : 'Removed from favourites')
}

// ---------- navigation ----------

const NAV_KEY = 'lastPlace'
/** the server the open pages came from */
let navServer = ''

/** Switch view; picking the view you are on goes to its top level, in Library then on to For you. */
export function go(view: View): void {
  const s = get()
  if (s.view !== view) set(step(s, { view }))
  else if ((view === 'search' || view === 'library') && s.details[view].length) set(step(s, { details: { ...s.details, [view]: [] } }))
  else if (view === 'library') openTab(START.libTab)
}

/** Show a section of the library. */
export function openTab(libTab: LibTab): void {
  set(step(get(), { libTab }))
}

/** Open an album, playlist, artist, podcast or audiobook page in the given browse view (default: the current one). */
export function openDetail(d: Detail, where?: BrowseView): void {
  rememberSearch()
  const s = get()
  const v: BrowseView = where ?? (s.view === 'search' ? 'search' : 'library')
  const stack = s.details[v]
  const top = stack[stack.length - 1]
  const open = top && top.kind === d.kind && top.item.uri === d.item.uri
  set(step(s, open ? { view: v } : { view: v, details: { ...s.details, [v]: [...stack, d] } }))
}

export const canGoBack = (s: State): boolean => stepBack(s) !== null

/** Back to the screen before this one, one step at a time. */
export function goBack(): void {
  const to = stepBack(get())
  if (to) set(to)
}

export function setPrefs(patch: Partial<ListPrefs>): void {
  set((s) => ({ prefs: { ...s.prefs, ...patch } }))
}

/** Close every open page and forget the way back: another server, or no token any more. */
export function forgetPlaces(): void {
  set({ details: START.details, history: [] })
}

// the next start opens where you left off; Settings is a side trip and not remembered
let lastView: View = START.view
useStore.subscribe((s, before) => {
  if (s.view !== 'settings') lastView = s.view
  if (!s.config?.hasToken || (s.view === before.view && s.details === before.details && s.libTab === before.libTab && s.prefs === before.prefs)) return
  try {
    localStorage.setItem(NAV_KEY, saveNav({ ...s, view: lastView }, navServer, pickImage))
  } catch {
    /* storage full or blocked: the place stays for this session */
  }
})
