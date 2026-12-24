# Harmony local preview

Use Node 24 with built-in SQLite. From this directory run `node server.mjs` and open http://127.0.0.1:8787. No npm packages are required. The temporary preview ends when the workspace runtime stops.

For optional integrations copy .env.example to .env and run `node --env-file=.env server.mjs`. Register the exact redirect URLs under your configured origin with paths /callback/google and /callback/youtube for Google, and /callback/spotify for Spotify. Enable YouTube Data API v3. Keep .env and harmony.db private. Reconnect when provider tokens expire. Imports read up to 1,000 items per request sequence. Sync replaces the local track list.

Choose Add music and select authorized audio, optionally with same-basename timestamped LRC files. Use Artist - Album - Title filenames. Audio stays in memory locally. Playlist and room metadata can include filenames and sizes. Public playlists are visible to all visitors. Collaborative edits are last-write-wins. Google sign-in uses email as the visible account name.

Test rooms in two browser profiles using separate accounts and matching files. Create a room, join by code, and press play to enable sound. The host controls the queue. Rooms use 700 ms polling, with approximate drift correction. Sessions and rooms expire and are lost on restart. Loopback links work only on this computer.

Development build only. Before internet deployment add HTTPS reverse proxying, stricter request validation and rate limits, persistent session and token management, privacy controls, provider compliance review, multi-device testing and monitoring. No hosted audio catalog or redistribution rights are included.

## Android offline edition

Requires Android 8 or later and an updated Android System WebView. Use Add music to select audio from the system picker. Playback, playlists, favorites, equalizer profiles, queue, history, sleep timer and LRC lyrics work locally. Reopen tracks after restarting. The APK requests no Internet permission. Rooms, accounts and provider imports are web-only. Background playback depends on Android keeping the activity alive.

To build, open Actions → Build Harmony Android and download the Harmony-Android artifact from a successful run. This produces a debug APK with a temporary signing key. Different CI runs may require uninstalling the prior APK, which clears its local data. For local builds use Windows PowerShell 7, JDK 17 and Android SDK Platform 35 plus Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME and run ./android/build.ps1. Keep android/debug.jks private. Use a separate release key for distribution.
