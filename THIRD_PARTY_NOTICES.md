# Third-party notices

This project builds on the work of others. Their licences continue to apply to their code.

## Included in this repository

| Component | Where | Licence |
|---|---|---|
| sendspin-kmp (Music Assistant) | `android/sendspin-kmp/` (vendored, unchanged sources; see `VENDORED.md`) | Apache License 2.0, `android/sendspin-kmp/LICENSE` |
| Inter typeface (The Inter Project Authors) | `android/app/src/main/res/font/inter.ttf` | SIL Open Font License 1.1, `licenses/Inter-OFL-1.1.txt` |
| Lucide icons (Lucide Icons and Contributors) | `android/app/src/main/res/drawable/ic_*.xml`, converted by `android/scripts/icons.mjs` | ISC License, `licenses/Lucide-ISC.txt` |

## Desktop dependencies (bundled into the installer)

| Component | Licence |
|---|---|
| Electron | MIT |
| Preact (with its React-compatible layer, `preact/compat`) | MIT |
| zustand | MIT |
| lucide-react | ISC |
| @fontsource-variable/inter (Inter typeface) | SIL OFL 1.1 (font), MIT (packaging) |
| bonjour-service (and multicast-dns) | MIT |

Build and test tools (electron-vite, Vite, TypeScript, electron-builder, Playwright, ws for the demo server) are not shipped.

## Android dependencies

| Component | Licence |
|---|---|
| AndroidX, Jetpack Compose, Material 3, Media3, DataStore | Apache License 2.0 |
| Kotlin standard library, kotlinx.coroutines, kotlinx.serialization, atomicfu | Apache License 2.0 |
| OkHttp | Apache License 2.0 |
| Coil | Apache License 2.0 |
| MaterialKolor | MIT |

JUnit 4 (Eclipse Public License 1.0) is only used by the tests and is not shipped.

The vendored sendspin-kmp module is not part of the build yet. When it is, it adds Ktor client, Kermit and cryptography-kotlin (Apache License 2.0), Bouncy Castle (Bouncy Castle Licence, MIT-style) and Concentus (Opus decoder, BSD 3-Clause).

## Names

"Music Assistant" and "Home Assistant" are names of projects of the Open Home Foundation. They are used only to describe what this app works with. This project is not affiliated with or endorsed by them.
