# Building

The repository holds two apps that share a design and the same Music Assistant protocol:

| Folder | App | Stack |
|---|---|---|
| `desktop/` | Windows, macOS | Electron, Preact (React-compatible), TypeScript, electron-vite, electron-builder |
| `android/` | Android 13+ | Kotlin, Jetpack Compose, Material 3, Media3 |

## Desktop

Requirements: Node.js 22 or newer, npm.

```powershell
cd desktop
npm ci
npm run dev          # development build with hot reload
npm run typecheck
npm run build        # type-check and bundle into out/
npm run dist:win     # Windows installer in dist/
npm run dist:mac     # macOS disk images in dist/ (run on a Mac)
npm run icon         # re-render the icons from SVG (uses Electron)
```

The token is stored with Electron `safeStorage` in the app's user-data folder. For tests, `PLAYER_USER_DATA` points the app at a separate profile and `PLAYER_FAKE_DISCOVERY` makes server discovery return the given URL instead of scanning the network.

Releases are built on the maintainer's PC, see [Releases](#releases). The desktop apps are not code-signed yet: the macOS app carries an ad-hoc signature and is not notarised.

### Size budgets

`npm run size -- renderer` (after `npm run build`) and `npm run size -- installers dist` (after packaging) print sizes and fail above budget: renderer JS 330 kB, each installer 115 MB, Android release APK 50 MB (more only with the maintainer's OK and a valid reason). `scripts/check.ps1` checks the renderer and the APK, `scripts/release.ps1` and `macos.yml` check the installers. The renderer writes React components and builds them with Preact (`preact/compat`, aliased in `electron.vite.config.ts`), which keeps it near 130 kB instead of 330 kB with React DOM. Only the `en-US` and `de` Chromium locales ship (`electronLanguages` in `electron-builder.yml`).

## Android

Requirements: JDK 21, the Android SDK with **platform 37.1** and **build-tools 37** (Android Studio installs these, or use the command-line tools and `sdkmanager "platforms/android-37.1" "build-tools/37.0.0"`).

Without a signing key every build works, the release APK is then unsigned.

Tell Gradle where the SDK is, either with the `ANDROID_HOME` environment variable or a `android/local.properties` file (never committed):

```properties
sdk.dir=C\:\\Users\\you\\AppData\\Local\\Android\\Sdk
```

Then:

```powershell
cd android
.\gradlew.bat :app:assembleDebug     # app/build/outputs/apk/debug/
.\gradlew.bat :app:assembleRelease   # minified; signed if keystore.properties exists
```

### Signing a release

Create your own key once and keep it safe and out of the repository (losing it means users must uninstall before they can update). Use letters and digits only in the password:

```powershell
keytool -genkeypair -keystore release.jks -storetype PKCS12 -alias player -keyalg RSA -keysize 4096 -validity 10000
```

A PKCS12 keystore has one password: the key password is the same as the store password.

For local release builds, create `android/keystore.properties` (git-ignored):

```properties
storeFile=../path/to/release.jks
storePassword=...
keyAlias=player
keyPassword=...
```

`storeFile` is relative to the folder of `keystore.properties`, or an absolute path. To keep the file elsewhere, name it in the `KEYSTORE_PROPERTIES` environment variable.

The app version comes from `desktop/package.json` for all three apps: Android's `versionName` is the same `X.Y.Z` and `versionCode` is `(X*10000 + Y*100 + Z) * 10`, plus 9 for a stable release, so a beta sorts before its stable release.

## The demo server

`desktop/mock/ma-mock.mjs` is a small fake Music Assistant: invented artists, albums, tracks, playlists, podcasts and audiobooks, three players, generated covers. Use it for development, tests and **all screenshots**, never a real library.

```powershell
cd desktop
npm run mock         # http://127.0.0.1:8099, token: mock-token
npm run test:ui      # drives every desktop view with Playwright (needs npm run build first)
```

The Android emulator reaches it at `http://10.0.2.2:8099`. Debug builds of the Android app also decode the mock's SVG covers (real Music Assistant serves JPEG or PNG).

### README screenshots

Only from the demo server. Desktop: start `npm run mock`, run `npm run build`, then `node scripts/screenshots.mjs .shots/profile ../docs/screenshots` in `desktop/` (2x, framed with the window's rounded corners, WebP). On Linux without Playwright's own browser, set `CHROMIUM_PATH` to a Chrome or Chromium binary. Android: start an emulator (Pixel 7, API 35 or newer), install the debug APK, start `npm run mock`, then run `node android/scripts/screenshots.mjs shots` and `node android/scripts/round-corners.mjs shots docs/screenshots` (rounded corners, WebP).

## Checks before a pull request

No check runs on GitHub. `scripts/check.ps1` runs all of them on Windows and stops at the first failure: tests, builds, size budgets, the interface test against a fresh demo server and the dependency scans. `-Only desktop` and `-Only android` run one half.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\check.ps1
```

The single steps, for example on another system:

```powershell
# Desktop, in desktop/
npm run typecheck
npm run test:unit
npm run build
npm run size -- renderer
npm run mock         # leave it running, then in a second terminal:
npm run test:ui      # once per fresh start of the demo server

# Android, in android/
.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest :app:lintDebug :app:assembleRelease
```

`scripts/contrast.mjs` measures the contrast of the running desktop app against the demo server, in both themes and with six cover colours. Run it after `npm run build` when you change colours (it starts the demo server itself).

Never commit tokens, keystores, `keystore.properties`, `local.properties` or `.env` files.

## Dependencies

Dependencies are scanned and updated by hand before each release, at least once a month. Dependabot only sends alerts for the npm lockfile. `scripts/check.ps1` scans what the apps ship and fails on high or critical findings; findings in build tools are only listed. To run the scans yourself:

```powershell
# in desktop/
node scripts/audit-shipped.mjs
# in android/ (utf8: Windows PowerShell writes UTF-16 with ">")
.\gradlew.bat -q :app:dependencies --configuration releaseRuntimeClasspath | Out-File -Encoding utf8 app/build/deps.txt
node scripts/audit.mjs app/build/deps.txt
```

## Releases

```powershell
powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Tag vX.Y.Z -DryRun
```

`scripts/release.ps1` builds the Windows installer and the signed Android APK from a fresh clone of the pushed tag in a temporary folder. It needs `JAVA_HOME` (JDK 21), `ANDROID_HOME`, a signed-in `gh` and the signing key (see above). It checks the sizes, the app ID, the version and the certificate of the APK, writes `SHA256SUMS.txt` and opens a draft release. With `-DryRun` it stops before the release. It never changes a published release.

macOS disk images can only be built on a Mac, so a cloud service builds them from the public tag. Nothing starts by itself:

- **CircleCI, the first choice** (`.circleci/config.yml`). Started by hand with the parameter `tag`. It builds both disk images on an Apple silicon Mac, writes their checksums, runs the interface test and keeps the files as artifacts. It holds no secrets and cannot change the release, so the maintainer adds the files to the draft.
- **GitHub, the fallback** (`.github/workflows/macos.yml`), the only workflow. Started by hand with the tag, only if CircleCI fails. It does the same on GitHub's Mac and adds the files to the draft, its checksums and its notes by itself.

All steps are in `AGENTS.md`.
