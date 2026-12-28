# Privacy policy

Player has no accounts, no telemetry, no analytics and no server of its own. This policy covers the desktop app (Windows, macOS) and the Android app.

## What stays on your device

- **The Music Assistant token**, only encrypted. Desktop: with the keystore of the operating system (DPAPI on Windows, Keychain on macOS). Android: AES-256-GCM with a key in the Android Keystore. It is never written to a log.
- **Settings:** the server address and the ID of that server, the selected player and the theme, on desktop also window, tray, media key and start options.
- **Up to eight recent searches.** *Clear all* under the search field removes them.
- **The last screen:** which screen, library section and pages (an album, playlist, artist or show) were open, and how lists are filtered and sorted, so the app opens where you left off. What you type into a search is not part of it.
- **The update check:** your choice, the time of the last check, what it found and a version you skipped.
- **Cover art** may be kept in the app's cache.

Android excludes the app's data from cloud backup and from transfer to another device.

## What the app sends and to whom

- **Your Music Assistant server**, at the address you chose: the token to sign in, what you search for, and commands for playback, queue, favourites and library. Cover art also comes through this server. Plain `http://` is only used for addresses in a private network or VPN, everything else needs `https://`. With `http://`, the token and everything else travels unencrypted inside that network.
- **Your local network:** while the setup screen looks for servers, the app asks for Music Assistant with mDNS. The question contains nothing about you.
- **GitHub**, only for the update check described below.

Nothing is sent to the makers of the app. Music Assistant and the music services you use with it have their own privacy policies. Links open in your browser, and only when you click or tap them.

## Update check

The check is off until you turn it on. When it is on, the app asks `api.github.com` at most once a day whether a newer version exists. *Check now* in Settings sends the same request once, also when the daily check is off.

GitHub sees your IP address and the app version, see the [GitHub privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). Nothing about your server, players or library is sent. Nothing is downloaded or installed.

## Permissions

Android:

- **Internet** and, on Android 17 and newer, **local network:** to reach your Music Assistant server. Android asks you about the local network.
- **Foreground service** and **media playback:** to show the media controls for the selected player.
- **Notifications:** for the media notification.

macOS asks once whether the app may use the local network. The desktop app denies all web permissions, such as camera, microphone and location.

## Delete your data

- **Everything:** *Delete all app data* in Settings removes the token, the server address, recent searches, the last screen, all settings and cached covers from the device. The app asks first.
- **Token:** *Forget token* in Settings deletes it from the device and closes the open pages. To make it useless everywhere, also revoke it in your Music Assistant profile.
- **Android:** uninstall the app or choose *Clear storage* in the system settings.
- **Windows:** tick *Also delete my settings* when you uninstall.
- **macOS:** delete the app and the folder `~/Library/Application Support/Tessellators Player for Music Assistant` (the name of the app up to 0.6.0).

## Changes to this policy

Changes are made in this file. Its history on GitHub shows every version, and `CHANGELOG.md` mentions changes that matter to users.
