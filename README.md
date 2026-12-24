# Harmony Linked 1.6

Home and Discover show live iTunes charts. Bangla maps to Bengali in India, Hindi to Bollywood in India and English to US Pop. Charts and artist searches may include other languages. Charts refresh after 15 minutes on reopening or manually. New releases sorts chart entries by date. Find artists then select Releases for recent artist songs beyond the chart. Select a song to play an exact artist and title match from your own files or connected library. Otherwise link a recording manually. Reopen local files after restart. Chart feeds supply metadata only. Availability varies by region and subscription. Searches go directly to iTunes. No Apple credentials are stored.

This Android preview installs separately from prior builds.

## Archive library

Browse six colorful Home categories. Choose Bangla, Hindi (Hindustani archive), English, Classical, All songs or Favorites. The vocal collection contains four Bengali recordings, two 1904 Hindustani performances by Gauhar Jaan and five vintage English songs. The historical catalog describes the two recordings as Hindustani. They are not verified as modern standard Hindi. This release contains no commercial pop catalog.

The Wikimedia Commons API supplies original public-domain audio links and license metadata for all 209 entries. Classical movements are separate tracks. Preview installs separately from earlier versions.
The catalog snapshot includes Commons page IDs and source URLs, not audio. Refresh checks those IDs against the MediaWiki API and keeps originals marked Public domain and Copyrighted=False. Availability can change. For source details, append the page ID to https://commons.wikimedia.org/wiki/Special:Redirect/page/ . Collection https://commons.wikimedia.org/wiki/Category:Musopen

This debug preview installs separately from earlier versions. Playlists and app data remain separate.
Select Audius for live trending tracks. Enter a search term and press Search Audius. Tap a track to open its official Audius page in your browser or installed app. Hearts save metadata in Harmony. Audius audio is not copied into Harmony and is outside the local equalizer and room queue. The Android build uses a separate app ID to preserve the original offline preview and its data.

## Web server

Use Node 24 with built-in SQLite. From this directory run `node server.mjs` and open http://127.0.0.1:8787. No npm packages are required. The temporary preview ends when the workspace runtime stops.

For optional integrations copy .env.example to .env and run `node --env-file=.env server.mjs`. Register the exact redirect URLs under your configured origin with paths /callback/google and /callback/youtube for Google, and /callback/spotify for Spotify. Enable YouTube Data API v3. Keep .env and harmony.db private. Reconnect when provider tokens expire. Imports read up to 1,000 items per request sequence. Sync replaces the local track list.

Choose Add music and select authorized audio, optionally with same-basename timestamped LRC files. Use Artist - Album - Title filenames. Audio stays in memory locally. Playlist and room metadata can include filenames and sizes. Public playlists are visible to all visitors. Collaborative edits are last-write-wins. Google sign-in uses email as the visible account name.

Test rooms in two browser profiles using separate accounts and matching files. Create a room, join by code, and press play to enable sound. The host controls the queue. Rooms use 700 ms polling, with approximate drift correction. Sessions and rooms expire and are lost on restart. Loopback links work only on this computer.

Development build only. Before internet deployment add HTTPS reverse proxying, stricter request validation and rate limits, persistent session and token management, privacy controls, provider compliance review, multi-device testing and monitoring. No hosted audio catalog or redistribution rights are included.

## Android player

Requires Android 8 or later and an updated Android System WebView. Use Add music to select audio from the system picker. Playback, playlists, favorites, equalizer profiles, queue, history, sleep timer and LRC lyrics work locally. Reopen tracks after restarting. The APK uses Internet access for optional HTTPS library streaming. Rooms, accounts and provider imports are web-only. Background playback depends on Android keeping the activity alive.

To build, open Actions → Build Harmony Android and download the Harmony-Android artifact from a successful run. This produces a debug APK with a temporary signing key. Different CI runs may require uninstalling the prior APK, which clears its local data. For local builds use Windows PowerShell 7, JDK 17 and Android SDK Platform 35 plus Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME and run ./android/build.ps1. Keep android/debug.jks private. Use a separate release key for distribution.


## Private streaming API

Use a dedicated directory containing only audio you own or are authorized to stream. This is a single shared library. Anyone with the library key can read all tracks. No music is bundled or pulled from providers.

1. Copy .env.example to .env. Set MUSIC_DIR to the absolute folder path and MUSIC_KEY to a random 32-byte hex string. Generate one locally with Node using crypto.randomBytes(32).toString("hex"). Keep .env private.
2. Start node --env-file=.env server.mjs on Node 24. Open My Library → Connect streaming library and enter the key. The catalog reads the top level of the folder. Use Artist - Album - Title filenames.
3. For Android build the updated APK. Use a trusted HTTPS reverse proxy pointing to the loopback server and expose only /music/ for streaming. Set ORIGIN to the public HTTPS origin. Disable proxy access logs for playback URLs because they carry temporary access tickets. Enter the server origin and key on the phone. The phone cannot reach your computer via 127.0.0.1.
4. Reconnect after restarting the app, rotating the key, restarting the server or when tickets expire after 24 hours. Each room listener must have permission and connect separately. Never share your library key in rooms.

GET /music/tracks accepts Authorization Bearer with MUSIC_KEY and returns metadata plus per-track tickets. GET or HEAD /music/play/{ticket} serves original bytes and supports single HTTP Range requests. Streams use MP3, AAC, M4A, FLAC, WAV, Ogg, Opus or WebM depending on device support. No transcoding. Keep the server private and restrict access to trusted devices.





