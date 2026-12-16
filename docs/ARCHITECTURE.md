# Architecture

## Talking to Music Assistant

Both apps use Music Assistant's WebSocket API (`ws(s)://<server>/ws`), the same API as Music Assistant's own frontend.

1. The server sends its *server info* first (version, schema). Schemas below 28 (Music Assistant before 2.7) are refused.
2. The client sends `{"message_id", "command": "auth", "args": {"token"}}` with a long-lived token.
3. Requests are `{message_id, command, args}`; responses are `{message_id, result}` or `{message_id, error_code, details}`. Long lists arrive as several `partial: true` chunks, which the client joins.
4. After `auth`, the server pushes events (`player_updated`, `queue_updated`, `queue_time_updated`, `media_item_added`, `music_sync_completed`, …). The apps keep players and queues in memory and update them from these events.
5. Moving playback uses `player_queues/transfer` (`source_queue_id`, `target_queue_id`; MA keeps position, shuffle, repeat and the play state, and clears the source). Extra speakers join with `players/cmd/set_members` (`target_player`, `player_ids_to_add`, `player_ids_to_remove`), offered only for ids in the player's `can_group_with`. The apps never create or edit group players.
6. Error codes 20, 21 and 23 (authentication required, failed, invalid token) stop reconnecting and send the user back to the setup screen. Other disconnects reconnect with exponential backoff.

Artwork always comes from `/imageproxy/<proxy_id>?size=…` (sizes 80, 160, 256, 512, 1024), which needs no token; the apps never load images from a source's own image host, and `absolute()` only accepts addresses on the MA server.

The full command list of a server is at `http://<server>/api-docs/commands`.

### Finding the server

Music Assistant announces itself as `_mass._tcp` over mDNS, with `server_id`, `name` and `base_url` in the TXT record.

- Desktop: `desktop/src/main/discovery.ts` asks on every LAN adapter (a PC with VPN or virtual-machine adapters would otherwise ask on the wrong one).
- Android: `android/.../data/Discovery.kt` uses the system `NsdManager`.

### Network policy

`desktop/src/shared/netpolicy.ts` and `android/.../ma/NetworkPolicy.kt` implement the same rule: `http://` only to private, link-local, CGNAT/VPN (100.64/10, `.ts.net`) and `.local`/`.lan`/`.home.arpa`/`.internal` hosts; `https://` for everything else.

## Desktop (`desktop/`)

```
src/main/        Electron main process: window, tray, mini player, media keys, settings,
                 encrypted token store, server discovery, IPC
src/preload/     contextBridge API (the renderer has no Node access; sandboxed)
src/shared/      types and the network policy shared by main and renderer
src/renderer/    React UI
  ma/client.ts   WebSocket client
  store.ts       zustand store: players, queues, providers, playback commands, events
  macNowPlaying.ts  macOS media keys: media session (Now Playing) kept alive by a silent loop
  views/         Now playing, Search, Library, Detail, Queue, Settings, Setup
mock/            demo Music Assistant server for development and screenshots
scripts/         icon rendering, Playwright UI test
```

Media keys: Windows registers them with `globalShortcut` in main. macOS would need the Accessibility permission for that, so the renderer runs a media session there instead (`navigator.mediaSession` plus a looping silent WAV, since Chromium only offers Now Playing while a media element plays); the keys, headphone buttons and Control Center then reach the app. Only one of the two is active per platform, so a key press never acts twice.

Update check (`src/main/update.ts`, opt-in): `updateCheck` is `ask` until the user answers the card after setup. When `on`, main fetches `https://api.github.com/repos/tessellators/tessellators-player/releases/latest` with `net.fetch` at most once per 24 h (first a few minutes after start), with `If-None-Match`; 404 means no release info. It ignores drafts and pre-releases, compares strict semver with `app.getVersion()`, keeps the release URL only under this repository's releases page and turns the notes into a few plain-text lines. IPC: `update:status` (both ways), `update:check` (Check now, also when off), `update:skip` (only the offered version). Development builds read `PLAYER_UPDATE_URL` for the UI test's local stub.

Android does the same in `data/Updates.kt` with its own OkHttp client (no redirects, 15 s call timeout, 256 kB cap) and a separate DataStore (`updates`). It checks only while the app is in the foreground (`MainActivity.onStart`/`onStop`), never in the background, and compares with `BuildConfig.VERSION_NAME`. Consent and update cards: `ui/Updates.kt`; the dot sits on the Library menu and its Settings item.

Security choices: `contextIsolation`, `sandbox`, no `nodeIntegration`, a strict Content Security Policy in production, navigation blocked, external links opened in the system browser.

## Android (`android/`)

```
app/src/main/java/io/github/tessellators/player/
  ma/            WebSocket client (OkHttp), models (kotlinx.serialization), repository
                 (state as StateFlow, commands, events), network policy
  data/          Keystore-encrypted token store, settings (DataStore), server discovery
  playback/      MaRemotePlayer: a Media3 SimpleBasePlayer that mirrors the selected
                 Music Assistant speaker; PlaybackService hosts the MediaSession, which
                 drives the notification, lock screen and Quick Settings player and maps
                 the volume buttons to the speaker's volume (remote playback)
  ui/            Compose screens (Material 3 expressive), theme from the current cover
sendspin-kmp/    vendored Sendspin client (Apache-2.0) for the upcoming phone player
```

The media session presents a three-item window (previous, current, next) so that "next" and "previous" are always offered; picking either is sent to Music Assistant as next or previous.
