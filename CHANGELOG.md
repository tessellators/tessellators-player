# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2027-01-01

First stable release. Player is a light, unofficial player and remote for Music Assistant on Windows, macOS and Android. Browse music, podcasts and audiobooks, pick a speaker and control what plays there. On desktop a mini player stays on top of your work.

### Fixed
- Music Assistant 2.11: playlists, albums and podcasts with more than 500 entries show all of them again. Desktop and Android.
- Music Assistant 2.11: a favourite set in another app shows at once. Desktop and Android.
- Music Assistant 2.11: a music source that someone shares with you shows without a restart. Desktop and Android.
- Android with Music Assistant 2.11: the heart no longer goes out by itself.
- Desktop: the filters in the Library no longer run out of the window. They move to a second line when there is no room.

## [0.12.0-beta] - 2027-01-01

### Added
- Audiobooks: a section in the Library and results in Search, from any source that brings audiobooks to Music Assistant. Desktop and Android.
- Audiobooks: a page for each book with its authors, narrators, the time left and its chapters. Continue goes on where you stopped, and a chapter starts when you pick it. Desktop and Android.
- Audiobooks: Now playing names the chapter. On desktop it also lists all chapters.
- Audiobooks: the buttons to jump 15 seconds back and forward, in the same places as for podcasts.

### Security
- Updated three packages that are only used to build and test the desktop app (ws, minimatch, tar).

## [0.11.0-beta] - 2026-12-31

### Added
- Android: Settings is one tap away on every screen, always in the top right corner, also on album, artist and podcast pages. A dot there says that an update is available.
- Android: the mini player has a Next button, and shows the position around the play button.
- Android: Now playing shows the cover next to the controls when you turn the phone.

### Changed
- Android: new look for all screens. Larger titles, tighter text, more room for covers, and one line where all content starts.
- Android: Library has its sections as buttons. Favourites, Local, Online and sorting sit above the list and scroll away with it. Recently played shows once, where the library starts.
- Android: album, artist, playlist and podcast pages take their background from their own cover. Their other actions are next to Play and Shuffle.
- Android: Settings is in groups. Rescan local music moved there from the Library menu, and Forget token asks in a dialog.
- Android: the queue opens at the track that plays.

### Fixed
- Android: Back returns to the same place in a list, without loading it again.
- Android: a long wait for the server is shown above the navigation bar, and a tap on it opens Settings. The short moment at every start is no longer shown.
- The README and the release notes name macOS 13 as the oldest version that works. Before, they said macOS 12.

## [0.10.0-beta] - 2026-12-31

### Added
- Podcasts: buttons to jump 15 seconds back and forward, in Now playing, the player bar and the mini player. On Windows also on the taskbar thumbnail, on Android also in the notification, on the lock screen and in Quick Settings, and in the desktop app's tray or menu bar menu.

## [0.9.0-beta] - 2026-12-28

### Security
- On plain `http://` the app remembers which server accepted your token. If another Music Assistant server answers at the same address, it asks you before it sends the token. Desktop and Android.
- Desktop: the interface can only read its own files and only reach your Music Assistant server.

### Changed
- Setup recommends an `https://` address when your server offers one. Desktop and Android.
- Setup: servers found on your network are only offered at addresses inside it, and you always pick the server yourself. Desktop and Android.

### Fixed
- Desktop and Android: an `https://` address with a `.local` name keeps its name, so its certificate matches.

## [0.8.0-beta] - 2026-12-28

### Added
- Podcasts: search the episodes of a show, and sort them by date, newest or oldest first. Desktop and Android.
- The app opens where you left off: the last screen with its open page, the library section, and how lists are filtered and sorted. Desktop and Android.
- Desktop: Back also works with Alt+Left (⌘[ on macOS) and the back button of a mouse.

### Changed
- Back goes one step at a time to the screen before, also between Search, Library and Now playing. Before, it could end up in a list you had not come from. Desktop and Android.
- Library opens on For you when a music service offers it. Choosing Library again closes the open page, once more goes to For you. Desktop and Android.
- Desktop: Back sits in the title bar, on every screen that has a way back.
- "Delete all app data" also removes the last screen, and "Forget token" closes the open pages.

## [0.7.0-beta] - 2026-12-27

### Changed
- The app is now called Player. Your settings and data stay.
- macOS: the new Player.app does not replace the old app file. After the update, delete "Tessellators Player for Music Assistant" from Applications. Your settings stay.
- The update check keeps working if the project's page on GitHub is ever renamed.

### Security
- Desktop: Electron 45.8.2 with the security fixes of newer Chromium versions.

## [0.6.0-beta] - 2026-12-25

### Added
- Android: Library can be sorted by name, recently added, recently played or most played, next to All, Local and Online as on desktop.

### Changed
- Both apps use the same names: Now playing, Play now, Start radio, On your network. Android no longer offers a rescan of local music under Podcasts, as on desktop.
- Corners, text weights and motion follow one set of values on desktop and Android. Movements are shorter, and colours change at once.
- Error messages say what happened and what to do, in plain words and the same on desktop and Android. No more codes or raw server text.
- Labels such as "Playing from album", "Album" or "Local" are no longer written in capitals.
- Both apps use the same icons, drawn with the same line width. Filled icons are only for the playing controls and for something that is on.

### Fixed
- Android: when the system or a connected device asks for a repeat mode, the app sets exactly that mode. Before, it went to the next one.
- Android: the app stops its regular position refresh while nothing plays or while it is in the background, which saves battery.
- Android: a queue, album or playlist with one track says "1 track", not "1 tracks".

## [0.5.0-beta] - 2026-12-25

### Added
- Settings ends with an About section: version, Check now, and links to the source code, release notes, privacy policy, licence and issue form. Desktop and Android.
- Settings has "Delete all app data": it removes the token, the server address, recent searches and all settings, names them and asks first. Desktop and Android.

### Security
- Desktop: the setup screen checks an address before it contacts it, so plain http never goes to a public address, not even while you type.
- The address rule no longer mistakes a few unusual IP addresses for private ones. Desktop and Android.
- Android: Google's Guava library, which comes with the media library, is updated because of a known weakness. The app didn't use the affected part.
- Desktop: pointing at a web link, or reaching it with the keyboard, shows its full address before you open it.
- Desktop: the update check stops a download that is larger than 256 kB while it runs, not after it.
- Every change is checked for known weaknesses in the libraries the apps ship. A serious one stops the build.

### Accessibility
- Desktop: everything works from the keyboard. Menus and the player list take the focus, move with the arrow keys, close with Escape and give the focus back; cards open with Enter and Space; Up next has a play button on each cover; every focused control shows a ring.
- Android: cards show a "more" button for the actions that were only on a long press.
- Desktop: cards show a "more" button for the menu that was only on right-click, also in Recently played and For you.
- Text is larger: at least 12 px on desktop (14 px for body text) and 14 sp on Android.
- Desktop: every button and control has a click target of at least 32 px, also in the mini player.
- Desktop: text reaches a contrast of at least 4.5:1, icons, field outlines and focus rings 3:1, in both themes and with any cover colour. The accent colour from the cover is adjusted by measured contrast.
- Desktop: error messages and the sort menu are readable in the light theme.

### Changed
- The app is called Tessellators Player everywhere: under the icon on the phone, in the desktop title bar, the window title and the tray.
- The app mark uses deeper colours on light backgrounds, so the yellow tile no longer washes out: in the desktop title bar and setup, and in the Android icon.
- Android: the setup screen shows the current app mark.
- Desktop: Forget token asks first, as on Android.
- New [privacy policy](PRIVACY.md) in one place: what the app stores, what it sends and to whom, and how to delete it.

### Fixed
- Desktop: the cover's shadow no longer dims the title below it on Now Playing in the dark theme.

## [0.4.1-beta] - 2026-12-19

### Fixed

- Android: no more "Failed to parse literal '303.0'" error when a server sends a track length or volume as a decimal number. These values are now rounded.

## [0.4.0-beta] - 2026-12-17

### Added
- For you in Library: the mixes your music services offer through Music Assistant, one row each, such as Deezer's Flow, mood Flows and genre Flows, or the mixes of Tidal, YouTube Music and Apple Music. Only your own services. Desktop and Android.
- Search shows the top 3 results across types instead of one. Desktop and Android.

### Changed
- Grouping says Group and Grouped instead of Join, and the app says player instead of speaker, as Music Assistant does.
- Play on: Group sits left of Move here (or Replace), both in one button style and always visible. On desktop the buttons only showed while hovering a row. Desktop and Android.
- Desktop: Library's type tabs, filter, All/Local/Online, Favourites and sort sit in one line.
- Desktop: Recently played and the For you rows scroll without a scroll bar; soft edges and arrow buttons show there is more.
- Check now says what it found: "You have the latest version", or why GitHub couldn't be reached.
- Desktop: the interface runs on Preact instead of React DOM, with the same components. The app's interface code shrinks from 330 kB to 130 kB.

### Fixed
- Desktop: the player pill and the connection banner share the window's centre, and the empty Queue view keeps its icon and text together.
- Search sources and Library no longer list music providers that Music Assistant hides from your user (provider filter in MA's user settings). Desktop and Android.
- v0.2.0 and older ignored beta releases in the update check and said "up to date". v0.3.0-beta and later find them; older versions need one manual download.

## [0.3.0-beta] - 2026-12-16

### Added
- Search ranks what you mean while you type: every word counts as the start of a word in the title, artist or album, in any order. Exact titles still come first; karaoke, tribute and cover versions drop below the original unless you ask for them. Desktop and Android, with a Top result on Android too.
- Desktop: keyboard shortcuts. ← and → seek 10 seconds, ↑ and ↓ change the volume, N and P skip, M mutes, and ? lists them all.
- Like what is playing: a heart next to the title on Now Playing, and Add to favourites / Remove from favourites in the menu of tracks, albums, playlists, artists and podcasts. Desktop and Android.
- Keep the music going in the queue (Music Assistant's autoplay): when the queue runs out, Music Assistant adds similar tracks. Off while repeat is on. Desktop and Android.
- Recently played at the top of Library: what you started lately, one tap away. Desktop and Android.
- Recent searches under the empty search field, with Clear all and a remove button for each. A search is kept when you press Enter or play or open a result, never while typing, and stays on your device. Desktop and Android.
- The app is labelled Beta in the README, with a Give feedback issue form for first impressions.

### Changed
- New app icon, Prism Play: the play button cut into four tiles in the app's violet, pink and gold. Used for the desktop app, tray, title bar and setup screen, and on Android as an adaptive icon that is light in light mode, dark in dark mode and supports themed icons.
- Desktop installers: the macOS disk image opens a designed drag-to-Applications window, and Windows gets a short setup with welcome and finish pages instead of the silent one-click install. The Windows uninstaller can also delete your settings and saved sign-in if you tick the box (off by default; your Music Assistant server is never touched).
- Join a speaker right on its row in Play on (Join / Joined), next to Move here, instead of in an Also play on list at the end that a long speaker list pushed out of sight. Desktop and Android.
- Buttons react at once: play/pause, shuffle, repeat, mute, volume and Join change immediately and roll back with a message if Music Assistant refuses. Desktop buttons show a pressed state without delay.
- Search keeps its text, filter and results until the app closes, also across tabs and the desktop mini player.
- Desktop: the mini player's button minimises it to the taskbar (Dock on macOS) like any window, instead of hiding it to the tray. The tray icon and its menu stay.
- Desktop: the keep-on-top pin keeps a plain button background; only the pin itself turns to the accent colour.
- Android: Settings > About says "Open source · Free for everyone".
- Cover art always comes through your Music Assistant server, never straight from a streaming service's image host.
- Release titles are just the version (v0.3.0-beta), and the Android version code now orders betas before their stable release.

### Fixed
- Next and previous no longer flash back to the old track before the new one settles (desktop and Android).
- A server address on a `.local` name (such as homeassistant.local) that timed out: the desktop app now connects to the IPv4 address that answers, discovery prefers that address, and both apps suggest entering the IP address when a `.local` name stays unreachable.
- Android: search results no longer end in empty brackets "()".
- Desktop: the source and format badges on Now Playing sit in the middle of their box.
- macOS: Settings says "Open at login" instead of "Start with Windows".

### Security
- Desktop: Electron fuses on (no Node mode, no NODE_OPTIONS or --inspect, only the integrity-checked app archive). Test hooks only work in development builds, every IPC message must come from the app's own page, the server probe only accepts allowed server addresses, and web permission requests are denied.
- Android: release builds write nothing to the system log.
- Android: only trusted controllers (the app, the system and apps with notification access) may read what plays or control the speaker through the media session.
- CI and release: GitHub Actions pinned to commit SHAs, Dependabot for Actions, npm and Gradle, and the release build installs dependencies without a cache.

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
