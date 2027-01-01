/**
 * The subset of Music Assistant 2.10 models (schema 65) that this app uses.
 * Checked against the server's /api-docs/openapi.json on 2026-12-13.
 */

export type MediaType =
  | 'artist' | 'album' | 'track' | 'playlist' | 'radio' | 'audiobook' | 'podcast'
  | 'podcast_episode' | 'folder' | 'collection' | 'genre' | 'unknown' | string

export type PlaybackState = 'idle' | 'paused' | 'playing' | 'unknown'
export type RepeatMode = 'off' | 'one' | 'all' | 'unknown'
export type QueueOption = 'play' | 'replace' | 'next' | 'replace_next' | 'add'

export interface ServerInfo {
  server_id: string
  server_version: string
  schema_version: number
  min_supported_schema_version: number
  base_url: string
  name?: string
}

export interface MediaItemImage {
  type: string
  path: string
  provider: string
  remotely_accessible: boolean
  proxy_id?: string | null
}

export interface ProviderMapping {
  item_id: string
  provider_domain: string
  provider_instance: string
  available: boolean
  in_library?: boolean
  audio_format?: AudioFormat | null
}

export interface AudioFormat {
  content_type?: string
  sample_rate?: number
  bit_depth?: number
  bit_rate?: number
  channels?: number
}

export interface MediaItemMetadata {
  images?: MediaItemImage[] | null
  explicit?: boolean | null
  genres?: string[] | null
  /** sorted by position; only in the full details of an item, never in lists */
  chapters?: Chapter[] | null
}

export interface Chapter {
  /** the chapter's number, which play_media takes as start_item */
  position: number
  name: string
  /** seconds from the start of the book */
  start: number
  end?: number | null
}

/** Shared base of Artist, Album, Track, Playlist, ItemMapping and BrowseFolder. */
export interface MediaItem {
  item_id: string
  provider: string
  name: string
  version?: string
  uri: string
  media_type: MediaType
  is_playable?: boolean
  available?: boolean
  image?: MediaItemImage | null
  metadata?: MediaItemMetadata | null
  provider_mappings?: ProviderMapping[]
  favorite?: boolean
  year?: number | null
}

export interface Artist extends MediaItem {}

export interface Album extends MediaItem {
  artists?: Array<Artist | MediaItem>
  album_type?: string
}

export interface Track extends MediaItem {
  duration?: number
  artists?: Array<Artist | MediaItem>
  album?: Album | MediaItem | null
  track_number?: number
  disc_number?: number
  position?: number
}

export interface Podcast extends MediaItem {
  publisher?: string | null
  total_episodes?: number | null
}

export interface PodcastEpisode extends MediaItem {
  duration?: number
  podcast?: Podcast | MediaItem | null
  fully_played?: boolean | null
  resume_position_ms?: number | null
  position?: number
  date_added?: string | null
}

/** Authors and narrators are artists when MA knows them, else plain names. */
export interface Audiobook extends MediaItem {
  duration?: number
  publisher?: string | null
  authors?: Array<{ name: string } | string>
  narrators?: Array<{ name: string } | string>
  fully_played?: boolean | null
  resume_position_ms?: number | null
}

export interface Playlist extends MediaItem {
  owner?: string
  is_editable?: boolean
}

export interface PlayerMedia {
  uri?: string
  media_type?: MediaType
  title?: string | null
  artist?: string | null
  album?: string | null
  image_url?: string | null
  duration?: number | null
  queue_item_id?: string | null
  source_id?: string | null
}

export interface Player {
  player_id: string
  provider: string
  type: string
  name: string
  available: boolean
  enabled: boolean
  hide_in_ui?: boolean
  powered?: boolean | null
  playback_state: PlaybackState
  elapsed_time?: number | null
  elapsed_time_last_updated?: number | null
  volume_level?: number | null
  volume_muted?: boolean | null
  group_members: string[]
  /** players this one can sync with (MA computes it per provider) */
  can_group_with?: string[]
  synced_to?: string | null
  active_source?: string | null
  active_group?: string | null
  current_media?: PlayerMedia | null
  supported_features: string[]
  group_volume?: number | null
  volume_control?: string | null
  icon?: string | null
  device_info?: { model?: string; manufacturer?: string } | null
}

export interface StreamDetails {
  audio_format?: AudioFormat | null
  provider?: string
}

export interface QueueItem {
  queue_id: string
  queue_item_id: string
  name: string
  duration?: number | null
  sort_index?: number
  media_item?: Track | null
  image?: MediaItemImage | null
  index?: number
  available?: boolean
  streamdetails?: StreamDetails | null
}

export interface PlayerQueue {
  queue_id: string
  active: boolean
  display_name: string
  available: boolean
  items: number
  shuffle_enabled: boolean
  repeat_mode: RepeatMode
  current_index?: number | null
  elapsed_time: number
  elapsed_time_last_updated: number
  state: PlaybackState
  current_item?: QueueItem | null
  next_item?: QueueItem | null
  /** MA autoplay, "don't stop the music"; older servers only send the second name */
  autoplay_enabled?: boolean
  dont_stop_the_music_enabled?: boolean
}

export interface SearchResults {
  artists: Artist[]
  albums: Album[]
  tracks: Track[]
  playlists: Playlist[]
  podcasts?: Podcast[]
  audiobooks?: Audiobook[]
  radio?: MediaItem[]
}

export interface MediaItemPalette {
  background_dark?: number[]
  background_light?: number[]
  primary?: number[]
  accent?: number[]
  on_dark?: number[]
}

export interface ProviderInstance {
  instance_id: string
  domain: string
  name: string
  type: string
  available?: boolean
  supported_features?: string[]
}

export interface MAEvent {
  event: string
  object_id?: string | null
  data?: unknown
}
