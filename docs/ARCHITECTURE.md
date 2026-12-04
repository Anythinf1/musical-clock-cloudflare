# Architecture

The project shares its clock and playback engine between a browser app and a
self-contained native Mac app.

## Native Mac app

`macos/MusicClock.swift` owns the circular AppKit window, menu-bar controls,
WebKit view, and native settings bridge. `macos/ClockModel.swift` provides the
SwiftUI settings panel and persists preferences in UserDefaults. Song switches,
styles, and other preferences are sent to the clock immediately.

The native bridge accepts messages only from the trusted main frame. Settings
and demo commands are validated by `lib/native-desktop.ts` and
`lib/remote-control.ts` before the shared engine applies them.

## Shared clock engine

`app/music-clock.tsx` coordinates scheduling and playback.
`app/analog-clock.tsx` renders the face and animated hands. The modules in `lib/`
handle local-time occurrences, pre-roll and fades, per-video lyric positions,
clock styles, and storage.

A video lyric position refers to the exact linked recording. The player starts
before that position so the lyric arrives at its clock time. Existing listening
corrections are preserved when settings change.

## Packaging

1. `npm run build` produces the browser app and the native clock page.
2. `scripts/bundle-macos.mjs` bundles that page, its scripts, styles, and song cues
   into app resources.
3. `scripts/build-macos.sh` compiles the AppKit/SwiftUI host for Apple Silicon and
   Intel and signs the app.
4. `scripts/package-macos.sh` produces the DMG and ZIP, with optional Developer ID
   signing and notarization.

The installed Mac app loads its bundled resources and communicates through the
native bridge. It launches no local server and makes no requests to the private
TV controller. YouTube playback is the part that requires internet access.

## Browser and TV

The browser version uses the same shared engine. `/tv` is a clean display;
`/remote` sends transient commands through `/api/remote` to open browser/TV
sessions. `android-tv/` is a separate full-screen WebView host for that local
service. Its remote commands do not control the self-contained Mac app.

## Catalog and data

`data/catalog.sqlite` stores the timed-song catalog. `public/catalog.json` and
`public/human-clock.json` are browser snapshots. Catalog import and matching
scripts live in `scripts/`; source details and timing provenance are retained in
[DEVELOPMENT.md](DEVELOPMENT.md).
