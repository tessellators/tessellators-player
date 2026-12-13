# Working on this repository (guide for AI coding assistants and humans)

Tessellators Player for Music Assistant: an unofficial, intentional player and remote for Music Assistant (MA). Desktop (Electron, Windows first, macOS planned) and Android (Kotlin, Compose, Media3) in one repository. Public on GitHub, so everything here is public.

Read first: `README.md`, `docs/DESIGN.md`, `docs/ARCHITECTURE.md`, `docs/BUILDING.md`, `SECURITY.md`.

## Status and next steps (as handed over on 2026-12-13)

Licence: **Apache-2.0** (`LICENSE`, `NOTICE`), the same as Music Assistant and Home Assistant. Name: **Tessellators Player for Music Assistant** (unofficial; never present it as an official Music Assistant app).

The files are in a fresh git repository with everything **staged but not committed**, and nothing is on GitHub yet. Before the first publish, in this order:

1. **GitHub owner.** Decide the GitHub user or organisation, then replace the placeholder app IDs everywhere they are marked `PLACEHOLDER`:
   - `android/app/build.gradle.kts` → `applicationId` (also rename the Kotlin package `io.github.tessellators.player` if you want them to match; the namespace may stay as is),
   - `desktop/electron-builder.yml` → `appId`, and `desktop/src/main/index.ts` → `setAppUserModelId` (keep both equal).
   Set `git config user.name` / `user.email` (a GitHub no-reply address keeps your email private), then make the first commit.
2. **Reviews.** Code review (correctness and security), a privacy pass (no personal data anywhere, including image metadata), a licence check of every dependency against Apache-2.0, and a read of the README as a stranger would read it.
3. **Releases.** Create your own Android signing key (`docs/BUILDING.md`), build `dist:win` and `assembleRelease`, write SHA-256 checksums.
4. **Publish.** Create the GitHub repository, push, enable private vulnerability reporting and Dependabot, check that CI passes, then create the `v0.1.0` release with both files.



1. **No personal data, ever.** No real server addresses, hostnames, player names, provider accounts, tokens, library contents or screenshots of a real library in code, tests, docs, commits or issues. The app learns all of that at runtime from the user's MA. Use the demo server (`desktop/mock`, token `mock-token`) for development, tests and screenshots.
2. **Security first.** Tokens only encrypted at rest (OS keystore / Android Keystore), never logged or printed. Plain http only to private-network/VPN hosts (`netpolicy.ts`, `NetworkPolicy.kt`); keep both in step. No telemetry, no third-party services. Signing keys and `keystore.properties` never enter the repo.
3. **Intentional design.** Every element must earn its place on its screen; when in doubt, cut. Native on each platform (Material 3 expressive on Android). See `docs/DESIGN.md`.
4. **Never restart or reconfigure a user's Music Assistant or Home Assistant** from the app or from development scripts. The app only sends player, queue and library commands (and `music/sync` when the user asks for a rescan).
5. **Transparency.** The README states that the project is built with agentic coding assistance and comes without warranty. Keep that notice. Commits made with an assistant say so in a `Co-Authored-By:` trailer.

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

1. Update versions: `desktop/package.json`, `android/app/build.gradle.kts` (`versionCode`, `versionName`) and `android/.../BuildConfigInfo.kt`.
2. Move CHANGELOG entries from Unreleased to the new version.
3. Build `npm run dist:win` and `assembleRelease` (signed with the maintainer's key from `android/keystore.properties`).
4. Tag `vX.Y.Z`, create a GitHub release, attach `Tessellators-Player-Setup-X.Y.Z.exe` and `Tessellators-Player-X.Y.Z.apk` with SHA-256 checksums.

## Roadmap (in order)

1. **Android: play on this phone.** Wire the vendored `sendspin-kmp` (Sendspin spec 1.0-rc2 for MA 2.10.14+, endpoint `<server>/sendspin` with the MA token, pairing via `sendspin/pair_web_player`; see how MA's official mobile app does it). Then a Media3 `MediaLibraryService` browse tree for **Android Auto** (Recent, Playlists, Albums, Podcasts), playing on the phone. Sideloaded apps need Android Auto's developer setting "Unknown sources".
2. **macOS build** of the desktop app (`npm run dist:mac` on a Mac; tray template icon; signing/notarisation decision).
3. **Lyrics** (MA has `metadata/get_track_lyrics`).
4. **Home Assistant controls**, only if they fit the design principles.
5. Code signing for Windows; a release workflow in CI.

## Known limits

- Headset/Bluetooth buttons on Android only reach apps that play audio on the phone; remote speakers are controlled through the notification, lock screen, Quick Settings and volume buttons.
- Android's Quick Settings player labels the output "This phone" for remote speakers.
- Windows installers are unsigned (SmartScreen warning).
