# Decisions

Choices that are not obvious from the code, one line each, with where to look.

- **Plain http only to private hosts.** Music Assistant at home usually has no TLS, so http is allowed to private, link-local, VPN and local-name hosts and refused everywhere else (`netpolicy.ts`, `NetworkPolicy.kt`).
- **The Android rule is enforced in code.** Android's network security configuration cannot limit plain http to private address ranges (`network_security_config.xml`).
- **Cover art only through the Music Assistant server.** The apps never load images from a music service's own host, so that service does not see the device (`client.ts`, `MaClient.kt`).
- **The update check is opt-in and never installs.** It sends one request to GitHub, and the user downloads the new version by hand (`update.ts`, `Updates.kt`).
- **From 1.0.0 on a beta is a pre-release, and stable users are not offered betas.** The update check and the download link skip pre-releases. The 0.x betas were not marked, or the update check would have reached nobody (`scripts/release.ps1`).
- **One version for all apps.** Android reads it from `desktop/package.json`, and a beta gets a lower version code than its stable release (`build.gradle.kts`).
- **React components, Preact at runtime.** This keeps the interface code near 130 kB instead of 330 kB (`electron.vite.config.ts`).
- **macOS media keys run through a silent media session.** Global shortcuts would need the Accessibility permission (`macNowPlaying.ts`).
- **Main resolves `.local` names to an IPv4 address that answers.** Such a name can also point to addresses that never answer (`main/index.ts`).
- **Server discovery asks on every network adapter.** A PC with VPN or virtual adapters would otherwise ask on the wrong one (`discovery.ts`).
- **The desktop page has its own origin, `app://player`.** A `file://` page would need extra rights to files. What 0.8.0 kept for the old origin is moved once at the first start (`page.ts`).
- **Main decides what the page may reach, not the content security policy alone.** The server address changes while the page is open, and a policy is fixed when the page loads. So main refuses every request of the page except to the configured server (`page.ts`).
- **Another server at a plain http address must be confirmed before it gets the token.** This stops a device that happens to take over the address, not someone who can read or change the traffic; only https or a VPN does (`client.ts`, `MaClient.kt`).
- **A found server is only offered at a private address.** Any device on the network can announce a server with any `base_url` (`netpolicy.ts`, `NetworkPolicy.kt`).
- **The media session shows three items.** Previous, current and next are always there, so the system always offers both skip buttons (`MaRemotePlayer.kt`).
- **macOS Control Center has no 15-second buttons.** Chromium switches the system's skip commands off, so the app cannot offer them there; the menu bar menu has them (`main/index.ts`, `macNowPlaying.ts`).
- **Only trusted controllers reach the media session.** Other installed apps can neither see what plays nor control it (`PlaybackService.kt`).
- **Checks and releases run on the maintainer's PC, except the macOS disk images, which need a Mac.** CircleCI builds those, because GitHub often had no free Mac; the one GitHub workflow is the fallback. Both start by hand only (`scripts/`, `.circleci/config.yml`, `macos.yml`; `DEV-25`, `DEV-30`).
- **Dependencies are scanned and updated by hand** before each release, at least once a month (`docs/BUILDING.md`; `DEV-15`, `SEC-22`).
- **macOS builds run on an Apple silicon Mac.** Two runs for 0.7.0-beta got no Intel Mac from GitHub. The Intel app is built there too, but not tested on an Intel Mac (`.circleci/config.yml`, `macos.yml`).
- **The release build uses no dependency cache.** It installs from the lockfile only, so a changed cache cannot reach a release (`scripts/release.ps1`, `macos.yml`).
- **Android Auto is not supported.** The app is a remote, and Music Assistant's own mobile app covers the car (`README.md`).
- **An installer may have up to 115 MB.** Electron alone is over 105 MB of it, the app's own code is below 1 MB, and unused languages are already left out (`check-size.mjs`).
- **The Android APK may have up to 50 MB.** More needs the maintainer's OK and a valid reason (`check-size.mjs`; `DEV-16`).
- **The Windows installer stays on NSIS 3.04 for now.** electron-builder still labels its newer NSIS 3.12 toolset a beta, and with it the installer does not build here (26.18.1: `makensis.cmd` fails on the command line). Try `toolsets: nsis` again with every electron-builder update (`electron-builder.yml`).
- **No code signing before 1.0.0.** The Windows installer is unsigned, the macOS apps are ad-hoc signed without hardened runtime and not notarised. Certificates cost money and need a key to look after, so signing is planned after 1.0.0. Until then `SHA256SUMS.txt` is how users check a download (`SECURITY.md`).
- **The Gradle download is pinned by checksum, the Android libraries are not.** Gradle's dependency verification needs a new list with every update, so it is put off until after 1.0.0. Versions are pinned and scanned before each release (`gradle-wrapper.properties`).
- **The app is called Player, but `productName` in `desktop/package.json` keeps the old name.** Electron takes the settings folder and the macOS Keychain entry from it, so a new name there would lose the settings and sign people out (`main/index.ts`, `check-name.mjs`).
- **The Windows app stays in its old install folder.** A folder called just "Player" could belong to another app, and the installer closes programs and deletes files in it (`installer.nsh`).
- **The update check asks for the repository by its ID.** It refuses redirects, so the address by name would fail in every installed app after a rename of the repository (`update.ts`, `Updates.kt`).
- **Library sections are steps for Back, filters and sort orders are not.** Back should lead to the screen you came from, and a filter is no screen (`nav.ts`, `Nav.kt`).
- **The app opens on the last screen, except Settings.** For you is where the library starts when nothing is stored, and choosing Library again leads there. The history and the search text are not stored (`nav.ts`, `Nav.kt`).
- **Audiobooks have no Local and Online filter.** A self-hosted audiobook server is neither local files nor a streaming service (`LibraryView.tsx`, `Browse.kt`).
- **Chapters are looked up once for the book that plays.** Music Assistant leaves them out of lists, and older servers also out of the queue (`chapters.tsx`, `Chapters.kt`).
- **Rescan local music is in Settings on Android, but on the Library page on desktop.** The phone has no room for a rarely used button there; an empty Local list offers it too (`Setup.kt`, `Browse.kt`).
- **The desktop texts are written in the code.** Android keeps them in resource files. The app is English only, so moving them would add code without a use (`LAN-13`).
