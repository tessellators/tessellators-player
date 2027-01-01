<div align="center">

# Player for Music Assistant

**A light, unofficial player and remote for [Music Assistant](https://music-assistant.io), by Tessellators.**
Browse music, podcasts and audiobooks fluidly, pick a player, and keep a mini player on top of your work.

**Beta** · Windows, macOS and Android · Free and open source (Apache-2.0)

[**Download**](../../releases/latest) · [Give feedback](../../issues/new?template=beta_feedback.yml) · [Report a bug](../../issues/new?template=bug_report.yml) · [Suggest a feature](../../issues/new?template=feature_request.yml)

<img src="docs/screenshots/desktop-now-playing.webp" alt="Desktop app: now playing" width="780">

<img src="docs/screenshots/desktop-mini-player.webp" alt="Desktop app: mini player" width="420">

<img src="docs/screenshots/android-now-playing.webp" alt="Android: now playing" width="200"> <img src="docs/screenshots/android-play-on.webp" alt="Android: Play on, with Move here" width="200"> <img src="docs/screenshots/android-now-playing-light.webp" alt="Android: now playing, light theme" width="200">

<sub>Unofficial. Not affiliated with or endorsed by Music Assistant, Home Assistant or the Open Home Foundation. "Music Assistant" and "Home Assistant" are names of projects of the Open Home Foundation and are used here only to describe what this app works with.</sub>

</div>

> [!NOTE]
> **Beta.** The app works day to day, but it is new and has only been used on a few setups so far. Expect rough edges, and please tell us what you notice: [give feedback](../../issues/new?template=beta_feedback.yml), even if it is just a first impression.

> [!IMPORTANT]
> **Built with agentic AI. No guarantee.** Agentic AI was used to build this project, including code, tests and documents. It can contain errors and security problems that nobody has noticed yet. Review and verify the code yourself before you rely on it. See [Disclaimer](#disclaimer).

## What it does

### Why this app

Music Assistant brings all your music, radio and podcasts together and plays them on every player in your home. Its web interface does everything: providers, players, settings, the whole library.

Player does less, on purpose. It is the app you leave open while you work: a calm window for choosing what to hear and where, and a mini player that stays on top while you do something else.

- **Light.** One small window, no settings maze. It opens fast and stays out of the way.
- **Intentional.** Every control has to earn its place on screen. If a feature does not help you listen, it is not there.
- **Fluid.** Move from an artist to an album to a podcast episode and back without losing your place. Search reaches every source your server knows.
- **Always at hand.** Shrink to a 400 × 96 mini player that can stay on top of other windows, or control playback from the tray, media keys and taskbar buttons.
- **Yours.** It finds your server on the network and learns everything else from it at runtime. No accounts, no telemetry, nothing about your setup built in.

### How it differs from the official Music Assistant apps

The Music Assistant project offers a [desktop companion app](https://music-assistant.io/companion-app/) (currently in early alpha) that wraps the full Music Assistant web interface and can also play audio on the computer itself. It is the right choice when you want everything Music Assistant can do in one window.

Player is a focused alternative for everyday listening:

| | Official companion app | Player |
|---|---|---|
| Interface | The complete Music Assistant web interface | Its own compact interface for listening only |
| Server setup and settings | Yes | No; manage your server in Music Assistant |
| Plays audio on the computer itself | Yes (Sendspin) | Not yet; it controls your Music Assistant players |
| Mini player that stays on top | No | Yes, with its own position and keep-on-top setting |
| Podcast lists (Up Next, New, In progress, Starred, History) | Through the web interface | Dedicated podcast view |
| Platforms | Windows, macOS, Linux | Windows, macOS, Android |

The two work side by side against the same server, so you can use both.

**Android Auto is intentionally not supported.** The Android app is a remote for your Music Assistant players. For Android Auto, use the [official Music Assistant mobile app](https://github.com/music-assistant/mobile-app).

### Features

**Listening**
- Now playing with a cover-coloured design, seek, shuffle and repeat.
- Podcasts and audiobooks: jump 15 seconds back and forward, in every player and in the system's controls (not in Control Center on macOS).
- A format line with codec, bit depth and sample rate; hi-res is shown in gold.
- Choose the player and set its volume, or see that it is fixed for bit-perfect playback.
- Move what is playing to another player in one click, at the same track and position, or group more players to play along in sync.
- Like the current track with the heart, or any album, playlist, artist or track from its menu.
- Queue: play now, play next, move, remove, clear, and Keep the music going: when the queue ends, Music Assistant adds similar tracks.
- Light, dark or follow the system, on desktop and Android.
- Optional daily check for new versions; nothing is downloaded or installed ([details](#update-check-opt-in)).

**Browsing**
- Search across all your Music Assistant sources at once, with your recent searches under the empty field (kept only on your device; Clear all removes them).
- Library of albums, playlists, artists, tracks, podcasts and audiobooks, filtered by All, Local or Online, with favourites and a Recently played row at the top.
- For you: the mixes your music services offer through Music Assistant, such as Deezer's Flow with its mood and genre Flows, or the mixes of Tidal, YouTube Music and Apple Music. Spotify offers none to apps like this one.
- Album, playlist, artist and show pages that link into each other.
- Podcast lists from Music Assistant's Pocket Casts provider: Up Next, New, In progress, Starred and History. Inside a show, search its episodes and sort them by date.
- Audiobooks with their chapters: continue where you stopped, or start at any chapter.
- Back goes one step at a time, and the app opens where you left off.
- Rescan your local music on demand instead of waiting for Music Assistant's schedule.

**Desktop**
- Mini player (400 × 96) with its own keep-on-top setting; optionally minimise straight into it.
- Tray or menu bar icon, media keys, and play/pause/next buttons on the Windows taskbar thumbnail.
- macOS: media keys, headphone buttons and Control Center's Now Playing control the selected player, with no extra permission.
- Keyboard: Space to play or pause, ← and → to seek 10 seconds, ↑ and ↓ for volume, N and P for next and previous, M to mute, Ctrl (Cmd on macOS) + arrows to skip, Ctrl/Cmd + K or F to search, Ctrl/Cmd + M for the mini player; ? shows the list.
- Server discovery on the local network (mDNS).

### Screenshots

All screenshots are real, taken from the bundled demo server with invented names and generated covers. Scroll sideways for more.

**Desktop**

<table><tr>
<td><img src="docs/screenshots/desktop-play-on.webp" alt="Desktop: choosing a player" width="520"><br><sub>Play on, Move here</sub></td>
<td><img src="docs/screenshots/desktop-library.webp" alt="Desktop: library" width="520"><br><sub>Library</sub></td>
<td><img src="docs/screenshots/desktop-album.webp" alt="Desktop: album page" width="520"><br><sub>Album</sub></td>
<td><img src="docs/screenshots/desktop-podcasts.webp" alt="Desktop: podcasts" width="520"><br><sub>Podcasts</sub></td>
<td><img src="docs/screenshots/desktop-queue.webp" alt="Desktop: queue" width="520"><br><sub>Queue</sub></td>
<td><img src="docs/screenshots/desktop-now-playing-light.webp" alt="Desktop: now playing, light theme" width="520"><br><sub>Light theme</sub></td>
<td><img src="docs/screenshots/desktop-library-light.webp" alt="Desktop: library, light theme" width="520"><br><sub>Library, light</sub></td>
<td><img src="docs/screenshots/desktop-mini-player-light.webp" alt="Desktop: mini player, light theme" width="420"><br><sub>Mini player, light</sub></td>
<td><img src="docs/screenshots/desktop-setup.webp" alt="Desktop: first run" width="520"><br><sub>First run</sub></td>
</tr></table>

**Android**

The Android app is a lean remote with the same design and most features, and adds system media controls: notification, lock screen, Quick Settings and the volume buttons control the selected player, also outside the app. For Android Auto or playing on the phone itself, use the official Music Assistant app.

<table><tr>
<td><img src="docs/screenshots/android-now-playing.webp" alt="Android: now playing" width="220"><br><sub>Now playing</sub></td>
<td><img src="docs/screenshots/android-play-on.webp" alt="Android: Play on with Move here" width="220"><br><sub>Play on, Move here</sub></td>
<td><img src="docs/screenshots/android-library.webp" alt="Android: library" width="220"><br><sub>Library</sub></td>
<td><img src="docs/screenshots/android-album.webp" alt="Android: album page" width="220"><br><sub>Album</sub></td>
<td><img src="docs/screenshots/android-now-playing-light.webp" alt="Android: now playing, light theme" width="220"><br><sub>Light theme</sub></td>
<td><img src="docs/screenshots/android-settings-light.webp" alt="Android: settings" width="220"><br><sub>Settings</sub></td>
</tr></table>

`desktop/scripts/screenshots.mjs` and `android/scripts/screenshots.mjs` make them again.

## Install

### Requirements

- **Music Assistant 2.7 or newer** (checked against 2.11). The app connects to Music Assistant's own API; it does not need Home Assistant, but works fine with Music Assistant running as a Home Assistant app.
- A **long-lived access token** from your Music Assistant profile.
- Windows 10 or 11 (64-bit), macOS 13 or newer (Apple silicon or Intel), or Android 13 or newer.

### Download

Get the newest version from the **[latest release](../../releases/latest)**. Pick the file for your system:

| App | System | File |
|---|---|---|
| Desktop | Windows 10 and 11 (64-bit) | `Tessellators-Player-Setup-<version>.exe` |
| Desktop | macOS 13+, Apple silicon (M1 and newer) | `Tessellators-Player-<version>-arm64.dmg` |
| Desktop | macOS 13+, Intel | `Tessellators-Player-<version>-x64.dmg` |
| Android | Android 13+ | `Tessellators-Player-<version>.apk` |

Older versions are on the [Releases](../../releases) page.

### Set up on your system

**Windows:** download `Tessellators-Player-Setup-<version>.exe` and run it. The installer is not code-signed, so Windows SmartScreen may warn you: choose *More info*, then *Run anyway*, only if you trust the download.

**macOS:** download `Tessellators-Player-<version>-arm64.dmg` (Apple silicon) or `-x64.dmg` (Intel), open it and drag the app to Applications. The app is not notarised by Apple yet, so macOS blocks the first start: open it once, then go to *System Settings > Privacy & Security* and choose *Open Anyway*, only if you trust the download. If *Open Anyway* keeps coming back or macOS says the app "is damaged", remove the download quarantine flag in Terminal, then start the app again:

```
xattr -cr "/Applications/Player.app"
```

If the app keeps showing "Connection lost, reconnecting" on macOS 15 or newer while Safari opens your Music Assistant page, macOS is blocking the app from the local network. Go to *System Settings > Privacy & Security > Local Network*, turn Player off and on again (even if it is already on), then quit the app with Cmd+Q and open it again.

**Updating from 0.6.0 or older on macOS:** the app was called "Tessellators Player for Music Assistant" then, so the new Player.app does not replace it. Delete the old app from Applications after the update. Your settings stay.

Each release lists SHA-256 checksums in `SHA256SUMS.txt`.

**Android:** download `Tessellators-Player-<version>.apk` on the phone and open it. Android asks once to allow your browser or file manager to install unknown apps; allow it for this install. Later versions install over the previous one. The APK is signed with the project's own key; its certificate SHA-256 fingerprint is

```
C1:1C:BC:20:50:BA:49:9E:62:CB:97:BC:3D:96:CD:03:5A:72:5C:67:EF:3C:93:6B:EE:C0:DC:E0:7E:19:1F:21
```

and appears in every release's notes. To check it, use [AppVerifier](https://github.com/soupslurpr/AppVerifier) on the phone or `apksigner verify --print-certs` on a computer.

### First run

1. Open the app. It looks for Music Assistant on your network and lists what it finds. Pick yours, or type its address (for example `http://homeassistant.local:8095`).
2. In Music Assistant, open your **profile** and create a **long-lived access token**.
3. Paste the token into the app and connect.

On Android 17 and newer the app asks for permission to reach devices on your local network; it only ever talks to your Music Assistant server.

**Away from home**, connect your phone or PC to your home network through a VPN (for example Tailscale or WireGuard). The app deliberately refuses plain `http://` to public internet addresses; see [Privacy and security](#privacy-and-security).

## Privacy and security

Security comes first in this project. What the app stores and sends is in the [privacy policy](PRIVACY.md). In short:

- **The token is only stored encrypted.** Desktop: encrypted with the operating system's keystore through Electron `safeStorage` (DPAPI on Windows, Keychain on macOS). Android: AES-256-GCM with a key in the Android Keystore (hardware-backed where available), and app data is excluded from cloud backup and device transfer.
- **The token is sent to the server at the address you chose.** On plain `http://` nothing proves that this is really your server, and the connection is not encrypted: a hostile device on your network could receive the token. The app asks you before it sends the token to a server with another ID than before, which helps when another device takes over the address, but not against someone who can read or change the traffic. Use `https://` or a VPN if you don't trust every device on the network.
- **Limit what the token can do.** Music Assistant has no tokens with fewer rights or a shorter life for apps like this one: a long-lived token has the rights of the user who created it and is valid for a year. You can create it as a separate user without administrator rights, and revoke it in the profile at any time.
- **Plain http only on private networks.** Music Assistant usually runs without TLS at home. The app allows `http://` only to private, link-local, VPN (CGNAT, `.ts.net`) and `.local`/`.lan` addresses and requires `https://` for everything else.
- **No telemetry, no analytics, no third-party servers.** The app talks to your Music Assistant server and, only if you allow it, to GitHub once a day to check for updates (cover art always comes through your server's image proxy, never straight from a streaming service's image host).
- The token field uses a password keyboard on Android, so it does not end up in keyboard suggestions.
- Android: only the app itself, the system (notification, lock screen, Quick Settings, Bluetooth) and apps you gave notification access can see what plays or control the player; other installed apps are turned away.

### Update check (opt-in)

If you allow it, the app (desktop and Android) asks GitHub (api.github.com) once a day whether a newer release exists. GitHub sees your IP address and the app version, as with any visit to github.com ([GitHub privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)). Nothing about your Music Assistant server, players or library is sent, and nothing is downloaded or installed: the app shows what's new and links to the release page. The app asks once after setup; change it any time in Settings, where Check now also works with the daily check off. On Android it checks only while the app is open, never in the background.

v0.2.0 and older don't recognise beta versions and report "up to date". If you still run one of them, download the latest release once by hand; from v0.3.0-beta on the check finds betas.

Found a problem? Please report it privately, see [SECURITY.md](SECURITY.md).

## Build from source

See [docs/BUILDING.md](docs/BUILDING.md) for the full guide. In short:

```powershell
# Desktop (Node.js 22+)
cd desktop
npm ci
npm run dev            # run with hot reload
npm run dist:win       # build the Windows installer
npm run dist:mac       # build the macOS app (on a Mac)

# Desktop tests, against the bundled demo server
npm run build
npm run mock           # leave it running, then in a second terminal:
npm run test:ui

# Android (JDK 21, Android SDK with platform 37.1)
cd android
.\gradlew.bat :app:assembleDebug
```

`scripts/check.ps1` runs every check on Windows. Checks and releases run on the maintainer's PC, not on GitHub; only the macOS disk images are built there.

A demo Music Assistant server with invented data is included for development and screenshots (`desktop/mock`), so you can work on the app without touching a real library.

### How it works

Both apps speak Music Assistant's WebSocket API directly. The desktop app is Electron + Preact (React-compatible) + TypeScript; the Android app is native Kotlin + Jetpack Compose + Media3. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the design principles in [docs/DESIGN.md](docs/DESIGN.md).

### Roadmap

- Signed Windows installer and notarised macOS app.
- Lyrics.
- Home Assistant controls, maybe, if they can be added without clutter.

## Feedback and issues

This is a young project and your feedback shapes it. Please open an issue when something breaks, feels wrong or is missing:

- [Give beta feedback](../../issues/new?template=beta_feedback.yml): first impressions, what you like, what confused you. No bug needed.
- [Report a bug](../../issues/new?template=bug_report.yml): what you did, what you expected, your OS and Music Assistant version.
- [Suggest a feature](../../issues/new?template=feature_request.yml): describe the moment where you missed it. Ideas that keep the app light are the most likely to land.
- Security problems: please report them privately, see [SECURITY.md](SECURITY.md).

Never post tokens, server addresses or screenshots of your own library in an issue.

## Contributing

Open source. Free for everyone. Issues, ideas and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) first. Report security problems privately, see [SECURITY.md](SECURITY.md).

## Licence

[Apache License 2.0](LICENSE): use it, change it and share it. See [NOTICE](NOTICE). Third-party components keep their own licences, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Disclaimer

Agentic AI was used to build Player, directed by a person. This includes code, tests and documents. Testing does not prove that it is free of errors, security problems or behaviour that differs from the description.

Review and verify the code yourself before you install it, build on it or trust it with your data. You use it at your own risk.

The software is provided "as is", without guarantee or warranty of any kind, express or implied. The authors and contributors are not liable for any claim, damage or loss that comes from the software or its use, as far as the law allows. Sections 7 and 8 of the [licence](LICENSE) apply.
