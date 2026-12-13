# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Desktop
- macOS build (Apple silicon and Intel): app menu for Cmd+Q and copy/paste, monochrome menu bar icon, "Open at login".
- Release workflow: pushing a `v*` tag builds the Windows installer and macOS disk images and opens a draft GitHub release with SHA-256 checksums.

## [0.1.0] - unreleased

First public version, spun out of a private prototype.

### Desktop (Windows)
- Frameless player for Music Assistant: now playing with cover-coloured design, seek, shuffle, repeat, format line.
- Speaker picker with volume (or a note for fixed-volume, bit-perfect players).
- Search across all Music Assistant sources; library with All / Local / Online and favourites; album, playlist, artist and podcast pages; queue editing.
- Podcast lists from Music Assistant's Pocket Casts provider.
- "Rescan local music" and live library refresh.
- Mini player (400 × 96), tray icon, media keys, taskbar buttons, separate keep-on-top for main window and mini player, optional minimize to mini player.
- Server discovery on the local network (mDNS, every network adapter).

### Android (not released yet)
- Native Kotlin, Jetpack Compose and Media3; Material 3 expressive design with a colour scheme from the current cover.
- Same browsing and playback features as the desktop app.
- System media controls for the selected Music Assistant speaker: notification, lock screen, Quick Settings, volume buttons.
- Server discovery through Android's mDNS service.

### Security
- Token stored encrypted (OS keystore / Android Keystore); app data excluded from Android backups.
- Plain http only to private-network and VPN addresses.
