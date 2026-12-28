# Security policy

Security is the first priority of this project. Thank you for helping keep it safe.

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Use GitHub's **private vulnerability reporting**: open the repository's *Security* tab and choose *Report a vulnerability*. Include:

- what you found and where (file, function, version or commit),
- how to reproduce it,
- what an attacker could do with it.

You will get an answer as soon as the maintainers can manage; this is a volunteer project without a guaranteed response time. Fixes are released as soon as they are ready, and reporters are credited unless they prefer otherwise.

## Scope

In scope: both apps in this repository (desktop and Android), their handling of the Music Assistant token, network connections, local storage and the build/release configuration.

Out of scope: Music Assistant, Home Assistant and other third-party projects. Please report those to their own maintainers.

## What the apps do to stay safe

- The Music Assistant token is stored only encrypted (OS keystore on desktop, Android Keystore on Android) and never logged.
- Plain `http://` is allowed only to private-network and VPN addresses; everything else must use `https://`.
- On plain `http://` the token goes only to the server that accepted it before. If a server with another ID answers, the app stops and asks. This is a check, not a proof: server IDs are no secret, so on an untrusted network use `https://` or a VPN.
- Servers found on the network are only offered at private addresses, and the user picks one; nothing is filled in by itself.
- The desktop interface runs sandboxed on its own origin (`app://player`), can read only its own files, and reaches only the configured Music Assistant server; the main process refuses every other request.
- No telemetry, analytics or third-party servers. The only host besides the user's Music Assistant server is api.github.com, opt-in, for a daily update check (desktop and Android): one unauthenticated GET of the latest release, no query parameters, redirects refused, response size and time capped, release notes shown as plain text, download links accepted only under this repository's releases page.
- Android app data is excluded from cloud backups and device transfers.
- Release builds are minified; signing keys are never committed.

## Verifying downloads

- Every release lists SHA-256 checksums of all files in `SHA256SUMS.txt`. Compare with `certutil -hashfile <file> SHA256` (Windows), `shasum -a 256 <file>` (macOS) or `sha256sum <file>` (Linux).
- The Android APK is signed with the project's own key. Its certificate SHA-256 fingerprint is in the README and in every release's notes; check it with `apksigner verify --print-certs` or AppVerifier. Android refuses an update signed with another key.
- Windows installers are not code-signed and macOS apps are not notarised yet.

## Supported versions

Only the latest release receives fixes.
