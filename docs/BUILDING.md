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
npm install
npm run dev          # development build with hot reload
npm run typecheck
npm run build        # type-check and bundle into out/
npm run dist:win     # Windows installer in dist/
npm run dist:mac     # macOS disk images in dist/ (run on a Mac)
npm run icon         # re-render the icons from SVG (uses Electron)
```

The token is stored with Electron `safeStorage` in the app's user-data folder. For tests, `PLAYER_USER_DATA` points the app at a separate profile and `PLAYER_FAKE_DISCOVERY` makes server discovery return the given URL instead of scanning the network.

Release builds come from GitHub Actions: pushing a tag `vX.Y.Z` (or a beta `vX.Y.Z-beta`, see the release steps in `AGENTS.md`) runs `.github/workflows/release.yml`, which builds the Windows installer, the macOS disk images (Apple silicon and Intel) and the signed Android APK, and opens a draft release with `SHA256SUMS.txt`. *Actions > Release > Run workflow* builds the same files as downloadable artifacts without a release. Both macOS disk images are built on GitHub's Intel Mac runner, because the Apple silicon runners are often out of capacity; if the macOS job of a tag run is cancelled anyway, the release ships Windows and Android, and *Run workflow* with that tag builds the macOS apps and adds them to the release. The desktop apps are not code-signed yet: the macOS app carries an ad-hoc signature and is not notarised.

### Size budgets

`npm run size -- renderer` (after `npm run build`) and `npm run size -- installers dist` (after packaging) print sizes and fail above budget: renderer JS 330 kB, each installer 110 MB, Android release APK 10 MB. CI checks the renderer and the APK on every push; the release workflow checks the installers. The renderer writes React components and builds them with Preact (`preact/compat`, aliased in `electron.vite.config.ts`), which keeps it near 130 kB instead of 330 kB with React DOM. Only the `en-US` and `de` Chromium locales ship (`electronLanguages` in `electron-builder.yml`).

## Android

Requirements: JDK 21, the Android SDK with **platform 37.1** and **build-tools 37** (Android Studio installs these, or use the command-line tools and `sdkmanager "platforms/android-37.1" "build-tools/37.0.0"`).

CI (`.github/workflows/ci.yml`, job *Android*) builds and lints the debug app on every push and pull request, unsigned and without secrets.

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

`android/sendspin-kmp` is Music Assistant's Sendspin client library (Apache-2.0), vendored unchanged; see its `VENDORED.md`. It is prepared for the "play on this phone" feature, not used by the app yet and left out of the Gradle build (`settings.gradle.kts`) until then.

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

`storeFile` is relative to the `android/` folder.

The release workflow signs from four secrets in the protected `release` environment (Settings > Environments; deployment limited to `v*` tags) instead: `ANDROID_KEYSTORE_BASE64` (the `.jks` file, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. It writes the keystore and a `keystore.properties` to the runner's temp folder (`KEYSTORE_PROPERTIES` points Gradle there), deletes both after the build, checks the signature with `apksigner` and prints the certificate SHA-256 into the log and the release notes. Without the secrets (forks, manual runs elsewhere) it builds `Tessellators-Player-X.Y.Z-unsigned.apk`, and a tagged release fails.

The app version comes from `desktop/package.json` for all three apps: Android's `versionName` is the same `X.Y.Z` and `versionCode` is `(X*10000 + Y*100 + Z) * 10`, plus 9 for a stable release, so a beta sorts before its stable release.

## The demo server

`desktop/mock/ma-mock.mjs` is a small fake Music Assistant: invented artists, albums, tracks, playlists and podcasts, three players, generated covers. Use it for development, tests and **all screenshots**, never a real library.

```powershell
cd desktop
npm run mock         # http://127.0.0.1:8099, token: mock-token
npm run test:ui      # drives every desktop view with Playwright (needs npm run build first)
```

The Android emulator reaches it at `http://10.0.2.2:8099`. Debug builds of the Android app also decode the mock's SVG covers (real Music Assistant serves JPEG or PNG).

### README screenshots

Only from the demo server. Desktop: start `npm run mock`, run `npm run build`, then `node scripts/screenshots.mjs .shots/profile ../docs/screenshots` in `desktop/` (2x, framed with the window's rounded corners, WebP). On Linux without Playwright's own browser, set `CHROMIUM_PATH` to a Chrome or Chromium binary. Android: run *Actions > Android screenshots*, which drives the debug app on an emulator with `android/scripts/screenshots.mjs` and uploads the WebP files.

## Checks before a pull request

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

## Continuous integration

`.github/workflows/ci.yml` type-checks, builds and tests the desktop app on Windows and macOS, and builds, tests and lints the Android app, on every push to `main` and every pull request. It also builds the minified Android release and checks its size. A pull request without changes in `desktop/` skips the macOS tests; its check still reports. A new push cancels the outdated run of the same pull request. Every job has a time limit, and build files are kept for 7 days.

It also scans the dependencies and fails on high or critical findings in the packages that the apps ship. Findings in build tools are only listed. To run the scans yourself:

```powershell
# in desktop/
node scripts/audit-shipped.mjs
# in android/
.\gradlew.bat -q :app:dependencies --configuration releaseRuntimeClasspath > app/build/deps.txt
node scripts/audit.mjs app/build/deps.txt
```
