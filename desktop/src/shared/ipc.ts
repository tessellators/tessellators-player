/** Types shared by the main process, the preload bridge and the renderer. */

export type Theme = 'system' | 'light' | 'dark'
export const THEMES: readonly Theme[] = ['system', 'light', 'dark']

export interface AppSettings {
  serverUrl: string
  /** the server that last accepted the token; on plain http another one must be confirmed first */
  serverId: string | null
  startWithWindows: boolean
  mediaKeys: boolean
  closeToTray: boolean
  /** legacy (v0.1/0.2): one pin for both modes; read once into pinFull */
  alwaysOnTop: boolean
  /** keep the full window on top */
  pinFull: boolean
  /** keep the mini player on top */
  pinMini: boolean
  /** minimizing switches to the mini player instead of the taskbar */
  minimizeToMini: boolean
  selectedPlayerId: string | null
  /** colour theme; 'system' follows the OS */
  theme: Theme
  /** where the mini player was last left, in screen coordinates */
  miniPos?: { x: number; y: number } | null
  /** opt-in daily update check: 'ask' until the user answers the card */
  updateCheck: 'ask' | 'on' | 'off'
  updateLastCheck: number | null
  updateEtag: string | null
  /** what the last successful check found (shown without a new request) */
  updateLatest: UpdateInfo | null
  /** a version the user chose to skip */
  updateSkipped: string | null
  /** what the page keeps was moved from file:// (up to 0.8.0) to app:// */
  storageMoved: boolean
}

export interface UpdateInfo {
  version: string
  /** release page, always under github.com/tessellators/tessellators-player/releases/ */
  url: string
  /** a few plain-text lines from the release notes (untrusted: never rendered as HTML) */
  summary: string[]
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'current' | 'available' | 'error'
  checkedAt?: number
  latest?: UpdateInfo | null
  error?: string
}

export interface AppConfig {
  settings: AppSettings
  hasToken: boolean
  encryptionAvailable: boolean
  version: string
  platform: string
}

export interface WindowState {
  maximized: boolean
  mini: boolean
  pinned: boolean
  focused: boolean
}

export type MediaAction = 'play_pause' | 'next' | 'previous' | 'back_15' | 'forward_15' | 'show_mini' | 'show_full'

export interface NowPlayingInfo {
  title: string | null
  artist: string | null
  playing: boolean
  hasPlayer: boolean
  /** a podcast episode or an audiobook that can jump back and forward 15 s */
  canSkip: boolean
}

export interface MediaKeyStatus {
  enabled: boolean
  registered: string[]
  failed: string[]
}

export interface DeskApi {
  getConfig(): Promise<AppConfig>
  getToken(): Promise<string | null>
  setConnection(serverUrl: string, token: string): Promise<AppConfig>
  /** the server that accepted the token, or that the user confirmed */
  setServerId(id: string): Promise<AppConfig>
  discoverServers(): Promise<Array<{ id: string; name: string; url: string }>>
  clearToken(): Promise<AppConfig>
  /** token, server address, settings, recent searches and cache; the page then reloads */
  deleteAllData(): Promise<void>
  updateSettings(patch: Partial<AppSettings>): Promise<AppConfig>
  mediaKeyStatus(): Promise<MediaKeyStatus>
  /** TCP reachability of the server: null when it answers, else the error code (EHOSTUNREACH, …) */
  probeServer(serverUrl: string): Promise<string | null>
  /** Music Assistant's version at an address, '' if something else answers, null if nothing does */
  serverVersion(serverUrl: string): Promise<string | null>
  /** The address to connect to: a `.local` name becomes the IPv4 address that answers */
  resolveServer(serverUrl: string): Promise<string>
  /** macOS: System Settings > Privacy & Security > Local Network */
  openLocalNetworkSettings(): Promise<void>

  minimize(): void
  toggleMaximize(): void
  close(): void
  setMini(mini: boolean): void
  setPinned(pinned: boolean): void
  getWindowState(): Promise<WindowState>
  reportNowPlaying(info: NowPlayingInfo): void

  onWindowState(cb: (s: WindowState) => void): () => void
  onMediaAction(cb: (a: MediaAction) => void): () => void
  getUpdateStatus(): Promise<UpdateStatus>
  /** one check now, also when automatic checks are off (user-started) */
  checkForUpdate(): Promise<UpdateStatus>
  skipUpdate(version: string): Promise<AppConfig>
  onUpdateStatus(cb: (s: UpdateStatus) => void): () => void
}
