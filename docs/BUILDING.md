# Building

The repository holds two apps that share a design and the same Music Assistant protocol:

| Folder | App | Stack |
|---|---|---|
| `desktop/` | Windows, macOS | Electron, React, TypeScript, electron-vite, electron-builder |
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

Release builds come from GitHub Actions: pushing a tag `vX.Y.Z` runs `.github/workflows/release.yml`, which builds the Windows installer and the macOS disk images (Apple silicon and Intel) and opens a draft release with `SHA256SUMS.txt`. *Actions > Release > Run workflow* builds the same files as downloadable artifacts without a release. Neither platform is code-signed yet: the macOS app carries an ad-hoc signature and is not notarised.

### Size budgets

`npm run size -- renderer` (after `npm run build`) and `npm run size -- installers dist` (after packaging) print sizes and fail above budget: renderer JS 320 kB, each installer 110 MB, Android release APK 10 MB. CI checks the renderer on every push; the release workflow checks the installers. React DOM alone is about 190 kB of the renderer, so watch what new code adds. Only the `en-US` and `de` Chromium locales ship (`electronLanguages` in `electron-builder.yml`).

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

Create your own key once and keep it safe and out of the repository (losing it means users must uninstall before they can update):

```powershell
keytool -genkeypair -keystore release.jks -storetype PKCS12 -alias player -keyalg EC -groupname secp256r1 -validity 10000
```

Then create `android/keystore.properties` (git-ignored):

```properties
storeFile=../path/to/release.jks
storePassword=...
keyAlias=player
keyPassword=...
```

`storeFile` is relative to the `android/` folder.

## The demo server

`desktop/mock/ma-mock.mjs` is a small fake Music Assistant: invented artists, albums, tracks, playlists and podcasts, three speakers, generated covers. Use it for development, tests and **all screenshots**.

```powershell
cd desktop
npm run mock         # http://127.0.0.1:8099, token: mock-token
npm run test:ui      # drives every desktop view with Playwright (needs npm run build first)
```

The Android emulator reaches it at `http://10.0.2.2:8099`. Debug builds of the Android app also decode the mock's SVG covers (real Music Assistant serves JPEG or PNG).

## Continuous integration

`.github/workflows/ci.yml` type-checks and builds the desktop app and builds both Android variants on every push and pull request.
