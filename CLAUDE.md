# Working on this repository (guide for AI coding assistants and humans)

Tessellators Player for Music Assistant: an unofficial, intentional player and remote for Music Assistant (MA). Desktop (Electron, Windows and macOS) and Android (Kotlin, Compose, Media3) in one repository. Public on GitHub, so everything here is public.

Read first: `README.md`, `docs/DESIGN.md`, `docs/ARCHITECTURE.md`, `docs/BUILDING.md`, `SECURITY.md`.

## Status

Licence: **Apache-2.0** (`LICENSE`, `NOTICE`), the same as Music Assistant and Home Assistant. Name: **Tessellators Player for Music Assistant** (unofficial; never present it as an official Music Assistant app).

Repository: `tessellators/tessellators-player` on GitHub. App IDs: desktop `io.github.tessellators.player.desktop` (`desktop/electron-builder.yml` `appId` and `setAppUserModelId` in `desktop/src/main/index.ts`, keep both equal), Android `io.github.tessellators.player`. Desktop v0.1.0 (Windows, macOS) is released; Android is in development.

Commits use the maintainer's GitHub no-reply address; never commit with a personal email address.

## Principles

1. **No personal data, ever.** No real server addresses, hostnames, player names, provider accounts, tokens, library contents or screenshots of a real library in code, tests, docs, commits or issues. The app learns all of that at runtime from the user's MA. Use the demo server (`desktop/mock`, token `mock-token`) for development, tests and screenshots.
2. **Security first.** Tokens only encrypted at rest (OS keystore / Android Keystore), never logged or printed. Plain http only to private-network/VPN hosts (`netpolicy.ts`, `NetworkPolicy.kt`); keep both in step. No telemetry, no third-party services. Signing keys and `keystore.properties` never enter the repo.
3. **Intentional design.** Every element must earn its place on its screen; when in doubt, cut. Native on each platform (Material 3 expressive on Android). See `docs/DESIGN.md`.
4. **Never restart or reconfigure a user's Music Assistant or Home Assistant** from the app or from development scripts. The app only sends player, queue and library commands (and `music/sync` when the user asks for a rescan).
5. **Transparency.** The README states that the project is built with agentic coding assistance and comes without warranty. Keep that notice. Commits and pull requests are authored by the maintainer, without assistant co-author or attribution lines.

## Working rules

- Verify Music Assistant API details against a server's `/api-docs/commands.json` (any MA 2.10 server; the demo server implements only what the apps use) or the MA source, not from memory. Extend the demo server when you use a new command.
- Before you change UI, show the change with screenshots from the demo server.
- Keep desktop and Android behaviour aligned where a feature exists in both.
- Update `CHANGELOG.md` (Unreleased) with every user-visible change.
- Pin dependency versions; check licences of anything new against the project licence and add it to `THIRD_PARTY_NOTICES.md`.

## Build and test

Desktop (`desktop/`): `npm install`, `npm run dev`, `npm run typecheck`, `npm run build`, `npm run mock` + `npm run test:ui` (25 Playwright steps, run once per fresh mock start), `npm run dist:win`.

Android (`android/`): JDK 21, SDK platform 37.1, build-tools 37. `.\gradlew.bat :app:assembleDebug :app:assembleRelease`. Emulator tests: start the mock, use `http://10.0.2.2:8099` in the app. mDNS discovery in the emulator can see real servers on the host's network: never capture the setup screen there for screenshots.

## Release

Desktop only for now (Windows and macOS); Android is not released yet.

1. Update the version in `desktop/package.json` (and `package-lock.json`: `npm version X.Y.Z --no-git-tag-version` in `desktop/`).
2. Move CHANGELOG entries from Unreleased to the new version (`## [X.Y.Z] - YYYY-MM-DD`); the release notes are taken from that section.
3. Push the tag `vX.Y.Z`. `.github/workflows/release.yml` checks the tag against `package.json`, builds `Tessellators-Player-Setup-X.Y.Z.exe` (Windows) and `Tessellators-Player-X.Y.Z-arm64.dmg` / `-x64.dmg` (macOS, ad-hoc signed, not notarised), writes `SHA256SUMS.txt` and opens a **draft** release.
4. Check the draft, then publish it.

## Roadmap (in order)

1. **Android release as a lean remote** (issue #9): signed APK in the release workflow, plus hot switch (#4) in the Android player picker.
2. **Lyrics** (MA has `metadata/get_track_lyrics`).
3. **Home Assistant controls**, only if they fit the design principles.
4. Code signing for Windows and notarisation for macOS.
5. **Android: play on this phone**, undecided. Wire the vendored `sendspin-kmp` (Sendspin spec 1.0-rc2 for MA 2.10.14+, endpoint `<server>/sendspin` with the MA token, pairing via `sendspin/pair_web_player`; see how MA's official mobile app does it).

Non-goal: **Android Auto.** Intentionally not supported; the README points to the official Music Assistant mobile app for it. Do not add a `MediaLibraryService` browse tree for cars.

## Known limits

- Headset/Bluetooth buttons on Android only reach apps that play audio on the phone; remote speakers are controlled through the notification, lock screen, Quick Settings and volume buttons.
- Android's Quick Settings player labels the output "This phone" for remote speakers.
- Windows installers are unsigned (SmartScreen warning); macOS apps are not notarised (Gatekeeper asks once).
- macOS uses the same frameless window and window buttons as Windows.
