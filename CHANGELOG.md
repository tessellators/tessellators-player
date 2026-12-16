# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- The app is labelled Beta in the README, with a Give feedback issue form for first impressions.

## [0.2.0] - 2026-12-15

### Added
- Android: the same opt-in update check as on the desktop. Asked once after setup, only while the app is open, with an update card (Download, Later, Skip this version), a dot on the menu and Settings > Check now.
- Android: Move here and Also play on in the Play on sheet, as on the desktop: move what is playing to another speaker in one tap (a speaker with its own music asks once), or tick speakers that can sync to play along.
- Android: light theme. Settings > Theme offers System (default), Light and Dark, like the desktop; colours still come from the cover, and the status bar icons follow.
- Desktop: opt-in update check. After setup the app asks once whether it may check GitHub daily for a new version; a card then shows what's new with Download and Skip this version. Settings has the switch, Check now and the status. Nothing is downloaded or installed.
- Desktop: Move here in the speaker picker moves what is playing (queue, position, shuffle, repeat) to another speaker in one click; a speaker with its own music asks once before it is replaced. Also play on lets speakers that can sync with the current one join or leave with a checkbox.
- Desktop: light theme. Settings > Theme offers System (default, follows the OS live), Light and Dark. Light keeps the cover backdrop, glass and cover accent, with the accent darkened where it would be too pale.
- Desktop: the mini player has a Hide to tray button (Hide to menu bar on macOS). A click on the tray icon brings it back as the mini player, where it was.
- Desktop: the keep-on-top pin shows its state clearly: a tilted outline pin when off, an upright filled pin on an accent background when on.

### Fixed
- macOS: media keys now control the selected player, without the Accessibility permission. The app now shows up in Control Center's Now Playing with track, artist and artwork, and headphone buttons work too.

### Build
- Desktop dependencies are pinned to exact versions; CI reports `npm audit` findings without failing.
- Android no longer builds the unused vendored Sendspin module.
- Desktop: smaller download. The interface code is minified (735 kB to 309 kB) and only the English and German Chromium language files ship.
- Desktop: the playback position stops updating while the window is hidden.
- Size budgets checked in CI and in the release build.
- CI builds and lints the Android app on every push.
- The release workflow builds a signed Android APK next to the desktop installers, checks its signature, includes it in `SHA256SUMS.txt` and prints the signing certificate SHA-256 in the release notes. Android takes its version from `desktop/package.json`.

### Android (first release)
- Native Kotlin, Jetpack Compose and Media3; Material 3 expressive design with a colour scheme from the current cover.
- Same browsing and playback features as the desktop app.
- System media controls for the selected Music Assistant speaker: notification, lock screen, Quick Settings, volume buttons.
- Server discovery through Android's mDNS service.
- Android Auto is intentionally not supported; the README recommends the official Music Assistant mobile app for it.

## [0.1.2] - 2026-12-14

### Desktop
- When the connection drops, the banner now says why: server not reachable (with the network error), port refused, timed out, or the server closed the connection (with its close code).
- macOS: the app declares its Local Network use, and if macOS blocks the server the banner offers a button to System Settings > Local Network.
- The setup screen no longer mentions Windows secure storage on macOS.
- README: what to do when macOS blocks the app from the local network.

## [0.1.1] - 2026-12-14

### Desktop
- Fixed: on macOS the app crashed at start with "bind EADDRINUSE …:5353" while looking for servers, because macOS's own mDNS service holds that port. Discovery now shares the port, falls back to a direct query and never crashes the app; if nothing is found, enter the server address by hand.
- README: how to start the app on macOS when Gatekeeper keeps blocking it.

## [0.1.0] - 2026-12-13

First public version, spun out of a private prototype.

### Desktop (Windows and macOS)
- Windows installer and macOS disk images for Apple silicon and Intel. On macOS: app menu, menu bar icon, Cmd shortcuts, "Open at login".
- Frameless player for Music Assistant: now playing with cover-coloured design, seek, shuffle, repeat, format line.
- Speaker picker with volume (or a note for fixed-volume, bit-perfect players).
- Search across all Music Assistant sources; library with All / Local / Online and favourites; album, playlist, artist and podcast pages; queue editing.
- Podcast lists from Music Assistant's Pocket Casts provider.
- "Rescan local music" and live library refresh.
- Mini player (400 × 96), tray icon, media keys, taskbar buttons, separate keep-on-top for main window and mini player, optional minimize to mini player.
- Server discovery on the local network (mDNS, every network adapter).

### Security
- Token stored encrypted with the OS keystore (DPAPI on Windows, Keychain on macOS).
- Plain http only to private-network and VPN addresses.
