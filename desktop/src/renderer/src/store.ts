import { create } from 'zustand'
import type { AppConfig } from '../../shared/ipc'
import { MAClient, type ConnectionStatus } from './ma/client'
import { activeQueue, isUserPlayer } from './ma/media'
import type {
  MAEvent,
  MediaItem,
  MediaItemPalette,
  Player,
  PlayerQueue,
  ProviderInstance,
  QueueItem,
  QueueOption,
  RepeatMode,
  ServerInfo
} from './ma/types'

export type View = 'now' | 'search' | 'library' | 'queue' | 'settings'
export type DetailKind = 'album' | 'playlist' | 'artist' | 'podcast'
export type Detail = { kind: DetailKind; item: MediaItem }
export type BrowseView = 'search' | 'library'

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
}

type RGB = [number, number, number]
const DEFAULT_ACCENT: RGB = [139, 108, 255]

interface State {
  config: AppConfig | null
  status: ConnectionStatus
  statusDetail: string | null
  serverInfo: ServerInfo | null
  players: Record<string, Player>
  queues: Record<string, PlayerQueue>
  providers: Record<string, ProviderInstance>
  selectedPlayerId: string | null
  queueItems: QueueItem[]
  queueItemsFor: string | null
  view: View
  details: Record<BrowseView, Detail[]>
  accent: RGB
  toasts: Toast[]
  /** bumped when MA reports library changes, so open lists reload */
  libraryVersion: number
  /** a local rescan we asked for is still running */
  syncing: boolean
}

let client: MAClient | null = null
export const ma = (): MAClient | null => client

export const useStore = create<State>(() => ({
  config: null,
  status: 'idle',
  statusDetail: null,
  serverInfo: null,
  players: {},
  queues: {},
  providers: {},
  selectedPlayerId: null,
  queueItems: [],
  queueItemsFor: null,
  view: 'now',
  details: { search: [], library: [] },
  accent: DEFAULT_ACCENT,
  toasts: [],
  libraryVersion: 0,
  syncing: false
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
  const msg = e instanceof Error ? e.message : String(e)
  toast(msg.length > 160 ? msg.slice(0, 159) + '…' : msg, 'error')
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
  set({ config, selectedPlayerId: config.settings.selectedPlayerId })
  if (config.hasToken) await connect()
}

export async function connect(): Promise<void> {
  const config = await window.desk.getConfig()
  const token = await window.desk.getToken()
  set({ config })
  client?.stop()
  client = null
  if (!token) {
    set({ status: 'auth_failed', statusDetail: 'No token stored.' })
    return
  }
  const c = new MAClient(config.settings.serverUrl, token, {
    onStatus: (status, detail) => set({ status, statusDetail: detail ?? null }),
    onServerInfo: (serverInfo) => set({ serverInfo }),
    onAuthenticated: () => void loadInitial(),
    onEvent: handleEvent
  })
  client = c
  c.start()
}

export function disconnect(): void {
  client?.stop()
  client = null
  set({ status: 'idle', players: {}, queues: {}, queueItems: [], queueItemsFor: null })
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
    const prov: Record<string, ProviderInstance> = {}
    for (const p of providers ?? []) prov[p.instance_id] = p
    set({ players: pmap, queues: qmap, providers: prov })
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
      const p = ev.data as Player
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
      const q = ev.data as PlayerQueue
      if (!q?.queue_id) return
      const prev = s.queues[q.queue_id]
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
        .then((list) => {
          const prov: Record<string, ProviderInstance> = {}
          for (const p of list ?? []) prov[p.instance_id] = p
          set({ providers: prov })
        })
        .catch(() => undefined)
      return
    }
    default:
      return
  }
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
    const id = pid()
    if (id) void run('players/cmd/play_pause', { player_id: id })
  },
  next: () => {
    const id = pid()
    if (id) void run('players/cmd/next', { player_id: id })
  },
  previous: () => {
    const id = pid()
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
  setVolume: (level: number) => {
    const p = selectedPlayer()
    if (!p) return
    const v = Math.max(0, Math.min(100, Math.round(level)))
    if (p.group_members?.length > 1) void run('players/cmd/group_volume', { player_id: p.player_id, volume_level: v })
    else void run('players/cmd/volume_set', { player_id: p.player_id, volume_level: v })
  },
  toggleMute: () => {
    const p = selectedPlayer()
    if (p) void run('players/cmd/volume_mute', { player_id: p.player_id, muted: !p.volume_muted })
  },
  toggleShuffle: () => {
    const q = selectedQueue()
    if (q) void run('player_queues/shuffle', { queue_id: q.queue_id, shuffle_enabled: !q.shuffle_enabled })
  },
  cycleRepeat: () => {
    const q = selectedQueue()
    if (!q) return
    const order: RepeatMode[] = ['off', 'all', 'one']
    const next = order[(order.indexOf(q.repeat_mode) + 1) % order.length]
    void run('player_queues/repeat', { queue_id: q.queue_id, repeat_mode: next })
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
    const id = pid()
    if (!id) return
    void run('players/cmd/set_members', { target_player: id, player_ids_to_add: join ? [playerId] : [], player_ids_to_remove: join ? [] : [playerId] })
  }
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
  const res = await run('player_queues/play_media', { queue_id: queueId, media, option, ...extra })
  // run() gives undefined only on failure (and has shown the error); success is null
  if (res !== undefined) toast(`${OPTION_TEXT[option]} on ${p.name}`)
}

export const queueOps = {
  playIndex: (index: number | string) => {
    const q = selectedQueue()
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

// ---------- navigation ----------

/** Switch view; picking the view you are already on goes back to its top level. */
export function go(view: View): void {
  const s = get()
  if (s.view === view && (view === 'search' || view === 'library')) {
    set({ details: { ...s.details, [view]: [] } })
    return
  }
  set({ view })
}

/** Open an album, playlist or artist page in the given browse view (default: the current one). */
export function openDetail(d: Detail, where?: BrowseView): void {
  const s = get()
  const v: BrowseView = where ?? (s.view === 'search' ? 'search' : 'library')
  const stack = s.details[v]
  const top = stack[stack.length - 1]
  if (top && top.kind === d.kind && top.item.uri === d.item.uri) {
    set({ view: v })
    return
  }
  set({ view: v, details: { ...s.details, [v]: [...stack, d] } })
}

export function closeDetail(v: BrowseView): void {
  const s = get()
  set({ details: { ...s.details, [v]: s.details[v].slice(0, -1) } })
}
