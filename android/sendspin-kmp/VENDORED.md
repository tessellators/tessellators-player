# Vendored: sendspin-kmp

Source of `io.github.music-assistant:sendspin-kmp` 0.3.0, copied unchanged from
https://github.com/music-assistant/mobile-app (folder `sendspin-kmp`, commit
`ba27fdd0a9004bc6aac222d40bba8e8272ce3731`, 2026-12-11), licensed Apache-2.0 (see LICENSE).

Why vendored: the published package sits in GitHub Packages, which needs a personal access token
for every download. Building from source needs none.

Changes: none to `src/`. `build.gradle.kts` is ours: Android target only (no iOS, which cannot
build on Windows), no ABI validation and no publishing. To update, copy `src/commonMain`,
`src/androidMain`, `consumer-rules.pro` and `CHANGELOG.md` from a newer commit and note it here.
