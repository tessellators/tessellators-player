# Working on this repository (guide for AI coding assistants and humans)

Player for Music Assistant, by Tessellators: an unofficial, intentional player and remote for Music Assistant (MA). Desktop (Electron, Windows and macOS) and Android (Kotlin, Compose, Media3) in one repository. Public on GitHub, so everything here is public.

Read first: `README.md`, `docs/DESIGN.md`, `docs/ARCHITECTURE.md`, `docs/BUILDING.md`, `SECURITY.md`, `PRIVACY.md`, `DECISIONS.md`.

## Status

Licence: **Apache-2.0** (`LICENSE`, `NOTICE`), the same as Music Assistant and Home Assistant. Name: **Player**, under the icon, in windows, menus, settings and running text. The long form "Player for Music Assistant" is only for the README title and opening and the About section, each with "by Tessellators" once. It is unofficial; never present it as an official Music Assistant app.

Repository: `tessellators/tessellators-player` on GitHub. App IDs: desktop `io.github.tessellators.player.desktop` (`desktop/electron-builder.yml` `appId` and `setAppUserModelId` in `desktop/src/main/index.ts`, keep both equal), Android `io.github.tessellators.player`. These IDs and the Android signing key never change, or installed apps lose their updates. `productName` in `desktop/package.json` keeps the old name "Tessellators Player for Music Assistant" on purpose: the settings folder and the macOS Keychain entry come from it (`desktop/scripts/check-name.mjs` checks the packed app). Repository, download file and package names keep their old form too.

Commits use the maintainer's GitHub no-reply address; never commit with a personal email address. Commits, pull requests, reviews and comments name no assistant as author or co-author, and contain no session links or tool signatures.

## Code map

| Path | What it is |
|---|---|
| `desktop/src/main/` | Electron main process: window, tray, IPC (`index.ts`), settings and token (`store.ts`), update check (`update.ts`), server discovery (`discovery.ts`), the page's origin and what it may reach (`page.ts`) |
| `desktop/src/preload/` | The only bridge between the interface and main |
| `desktop/src/shared/` | IPC types (`ipc.ts`) and the address rule (`netpolicy.ts`) |
| `desktop/src/renderer/src/` | Interface: `store.ts` (state and commands), `nav.ts` (places and Back), `ma/` (WebSocket client, types, search ranking), `views/`, `components/`, `styles.css` |
| `desktop/mock/` | Demo server for development, tests and screenshots |
| `desktop/scripts/` | Interface test, screenshots, icons, size budgets |
| `android/app/src/main/java/io/github/tessellators/player/` | `ma/` (client, repository, address rule), `data/` (token, settings, updates, discovery), `playback/` (media session), `ui/` (screens) |
| `scripts/` | `check.ps1` (all checks), `release.ps1` (Windows and Android release), both run on the maintainer's PC |
| `.circleci/config.yml` | macOS disk images on CircleCI, started by hand with the tag |
| `.github/workflows/macos.yml` | The only workflow, the fallback for the disk images, started by hand |

Details are in `docs/ARCHITECTURE.md`, the reasons for unusual choices in `DECISIONS.md`.

## Build and test

All checks at once: `scripts\check.ps1` (`-Only desktop` or `-Only android` for one half). No check runs on GitHub.

Desktop (`desktop/`): `npm ci`, `npm run dev`, `npm run typecheck`, `npm run test:unit`, `npm run build`, `npm run size -- renderer`, `npm run mock` + `npm run test:ui` (59 Playwright steps, run once per fresh mock start), `npm run dist:win`.

Android (`android/`): JDK 21, SDK platform 37.1, build-tools 37. `.\gradlew.bat :app:assembleDebug :app:assembleRelease`. Emulator tests: start the mock, use `http://10.0.2.2:8099` in the app. mDNS discovery in the emulator can see real servers on the host's network: never capture the setup screen there for screenshots.

## Principles

1. **No personal data, ever.** No real server addresses, hostnames, player names, provider accounts, tokens, library contents or screenshots of a real library in code, tests, docs, commits or issues. The app learns all of that at runtime from the user's MA. Use the demo server (`desktop/mock`, token `mock-token`) for development, tests and screenshots.
2. **Security first.** Tokens only encrypted at rest (OS keystore / Android Keystore), never logged or printed. Plain http only to private-network/VPN hosts (`netpolicy.ts`, `NetworkPolicy.kt`); keep both in step (`testdata/address-rule.json` tests both). No telemetry, no third-party services. Signing keys and `keystore.properties` never enter the repo.
3. **Intentional design.** Every element must earn its place on its screen; when in doubt, cut. Native on each platform (Material 3 expressive on Android). See `docs/DESIGN.md`.
4. **Never restart or reconfigure a user's Music Assistant or Home Assistant** from the app or from development scripts. The app only sends player, queue and library commands (and `music/sync` when the user asks for a rescan).
5. **Transparency.** The README states that the project is built with agentic AI and comes without guarantee. Keep that notice.

## Working rules

- Verify Music Assistant API details against a server's `/api-docs/commands.json` (any MA 2.11 server; the demo server implements only what the apps use) or the MA source, not from memory. Extend the demo server when you use a new command.
- Before you change UI, show the change with screenshots from the demo server.
- Keep desktop and Android behaviour aligned where a feature exists in both.
- Update `CHANGELOG.md` (Unreleased) with every user-visible change.
- Pin dependency versions; check licences of anything new against the project licence and add it to `THIRD_PARTY_NOTICES.md`.
- Update `PRIVACY.md` with every change to what the app stores, sends or asks permission for.
- Add a line to `DECISIONS.md` for a choice that is not obvious from the code.

## Lean by default

The app stays small and the work stays cheap, without trading away quality or security.

**App weight**
- Budgets (enforced by `scripts/check.ps1` and the release build): renderer JS ≤ 330 kB minified, each desktop installer ≤ 115 MB, Android release APK ≤ 50 MB. A higher limit needs the maintainer's OK and a valid reason. Say in the PR if a change moves a size noticeably.
- Prefer platform APIs over packages (Electron `net.fetch`, `nativeTheme`, `navigator.mediaSession`; Android framework and Media3). Add a dependency only when it replaces substantial or security-sensitive code; pin it exactly and record its licence.
- Icons as named `lucide-react` imports. No UI kits, CSS frameworks, extra state or utility libraries.
- A hidden window does no work beyond WebSocket events: no polling, timers or animations.

**Working efficiently (assistants)**
- Start from the issue: spec, decisions and acceptance criteria are there. Don't reopen decided questions; verify each new MA command once against `commands.json` when implementing.
- Find code through the map in `docs/ARCHITECTURE.md` and `grep`, then read line ranges, not whole files. Largest files: `store.ts`, `styles.css`, `App.tsx`, `main/index.ts`, Android `MaRepository.kt` and `Browse.kt`.
- Reuse the existing patterns instead of inventing new ones:
  - MA player and queue commands: in `store.ts` next to the other `player_queues/*` calls; add each new command to `mock/ma-mock.mjs` and a step to `scripts/ui-test.mjs`.
  - Settings: `AppSettings` in `src/shared/ipc.ts`, default in `src/main/store.ts`, whitelist and validation in `settings:update`.
  - IPC: typed in `DeskApi`, exposed in `src/preload/index.ts`, arguments validated in main.
- One issue, one small PR on its own branch; desktop and Android parts may be separate PRs.
- Gates before merge, not after every edit: `scripts\check.ps1`, or one half of it when only `desktop/` or `android/` changed. After a failure re-run only what failed, then the script once more.
- Never add a workflow, a trigger to `macos.yml` or a Dependabot configuration, and never start a workflow: only the maintainer does.
- Security check on every PR: no token, server address or player name in logs, URLs, tests or docs; new IPC arguments validated; no new outbound host (only api.github.com, opt-in); `netpolicy.ts` and `NetworkPolicy.kt` in step; untrusted text (server data, release notes) never rendered as HTML.
- Keep large output out of context: `tail` or `grep` build logs and bundles.

## Release

Windows, macOS and Android from one tag. Windows and Android are built on the maintainer's PC, only the macOS disk images in the cloud: on CircleCI, or on GitHub if CircleCI fails.

Versions follow SemVer: stable `X.Y.Z`, a beta `X.Y.Z-beta` (plain `-beta`, no number; a fixed beta gets a new patch number). First stable is `1.0.0`. Tag, release title (`Player X.Y.Z`) and CHANGELOG heading name the same version.

1. Update the version in `desktop/package.json` (and `package-lock.json`: `npm version X.Y.Z[-beta] --no-git-tag-version` in `desktop/`). Android reads it from there (`versionCode` = (X*10000 + Y*100 + Z) * 10, + 9 for stable, so a beta sorts before its stable release; `versionName` keeps `-beta`).
2. Move CHANGELOG entries from Unreleased to the new version (`## [X.Y.Z-beta] - YYYY-MM-DD`); the release notes are taken from that section.
3. Scan and update the dependencies (`docs/BUILDING.md`, at least once a month), merge, and run `scripts\check.ps1` on `main`.
4. Push the tag `vX.Y.Z` or `vX.Y.Z-beta`. Nothing on GitHub reacts to it.
5. Run `scripts\release.ps1 -Tag vX.Y.Z` (try it with `-DryRun` first). It checks the tag against `package.json`, builds `Tessellators-Player-Setup-X.Y.Z.exe` and the signed `Tessellators-Player-X.Y.Z.apk` from a fresh clone, checks the certificate, writes `SHA256SUMS.txt` and opens a **draft** release. The release title is `Player X.Y.Z`, without the `v`. From v1.0.0 on a `-beta` tag is marked pre-release; 0.x betas stay Latest so download links and the update check reach them.
6. Get `Tessellators-Player-X.Y.Z-arm64.dmg` and `-x64.dmg` (ad-hoc signed, not notarised) into the draft.
   - **CircleCI first.** Start a pipeline by hand (*Trigger Pipeline*) with the parameter `tag` set to the tag. Wait until the whole job is green: the interface test runs last. Download both `.dmg` files and `SHA256SUMS-macOS.txt` from the artifacts and compare the checksums. Then, while the release is still a draft:
     1. Download `SHA256SUMS.txt` from the draft and add the two lines of `SHA256SUMS-macOS.txt` to it, so that one list covers all four files.
     2. In the release notes, replace the row `| Desktop | macOS 13+ | follows shortly |` with one row for each disk image, the same as `macos.yml` writes them.
     3. Upload the files with `gh release upload vX.Y.Z <both .dmg> SHA256SUMS.txt --clobber` and the notes with `gh release edit vX.Y.Z --notes-file <file>`. `SHA256SUMS-macOS.txt` itself is not part of the release.
   - **`macos.yml` as the fallback**, only if CircleCI fails. The maintainer starts it with the tag. It does all of this by itself.
7. Check the draft: two `.dmg`, one `.exe`, one `.apk` and `SHA256SUMS.txt`, all four files match the list after a fresh download, and the notes have no "follows shortly". Only then publish it: a published release is never changed and can't get files later.

## Roadmap (in order)

1. **Lyrics** (MA has `metadata/get_track_lyrics`).
2. **Home Assistant controls**, only if they fit the design principles.
3. Code signing for Windows and notarisation for macOS.

Non-goal: **Android Auto.** Intentionally not supported; the README points to the official Music Assistant mobile app for it. Do not add a `MediaLibraryService` browse tree for cars.

## Known limits

- Headset/Bluetooth buttons on Android only reach apps that play audio on the phone; remote speakers are controlled through the notification, lock screen, Quick Settings and volume buttons.
- Android's Quick Settings player labels the output "This phone" for remote speakers.
- Windows installers are unsigned (SmartScreen warning); macOS apps are not notarised (Gatekeeper asks once).
- macOS uses the same frameless window and window buttons as Windows.
