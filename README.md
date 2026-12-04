# musical-clock

A floating, circular macOS clock that plays a short music-video clip when a
song lyric matches the time. At quarter past one, for example, Lady A's
**Need You Now** plays with the lyric lined up to the clock.

The Mac app bundles its clock and song cues. After installation it needs no
Node.js, local server, checkout, or Tailscale connection. The clock works
offline; YouTube playback requires internet access.

[![Silent quarter-after-one demo](docs/assets/quarter-after-one.gif)](docs/assets/quarter-after-one.mp4)

[Watch the silent video](docs/assets/quarter-after-one.mp4)

## Features

- Four clock styles: Classic, Midnight, Heritage, and Minimal.
- A native settings window with live size, volume, and appearance changes.
- A song on/off switch and Demo button for each song.
- Circular video playback behind the hands, with a fade and iris animation.
- A ticking second hand, optional demo countdown, and always-on-top mode.
- Saved preferences and calibrated video cue positions.

The repository also includes a browser clock, remote controls, and an Android
TV wrapper. The Mac app runs independently of those components.

## Build the Mac app

Source builds require Node.js 22.18+, npm, Xcode's command-line tools, and macOS.
Build output goes to `dist/` by default. Set `CLOCK_BUILD_ROOT` to use another
build directory.

```sh
npm ci
npm test
npm run build
./scripts/package-macos.sh
```

The packaging script creates a Universal 2 app for Apple Silicon and Intel Macs
running macOS 13 or later, plus a DMG and ZIP in
`dist/`. Open the DMG and drag **Musical Clock**
to **Applications**, or extract the ZIP and move the app there.

Right-click the clock or use its menu-bar icon to open **Settings & Demos**.
The keyboard shortcut is **⌘,**. Drag the clock face to move it.

Local builds are ad-hoc signed. Distribution with Gatekeeper trust requires a
Developer ID certificate and Apple notarization; see the
[build and signing notes](docs/DEVELOPMENT.md#build-and-package).

## Run the browser version

```sh
npm run dev
```

Open `http://127.0.0.1:3000`. Use `/tv` for a clean display and `/remote` for its
controller. The production server uses `npm run build` followed by `npm start`.
Both servers bind to loopback. The separate Mac app needs neither server.

## Repository layout

```text
musical-clock/
├── macos/                 Native Mac app, settings panel, and icon
├── app/                   Next.js clock, browser settings, and display routes
├── lib/                   Scheduling, video cues, styles, storage, and validation
├── scripts/               Build, packaging, and song-catalog tools
├── tests/                 Automated tests
├── data/catalog.sqlite    Local timed-song catalog
├── public/                Browser catalog snapshots
├── android-tv/            Full-screen Android TV wrapper
├── docs/                  Architecture and detailed development notes
├── README.md
├── CONTRIBUTING.md
├── CHANGELOG.md
└── AGENTS.md              Repository-specific development instructions
```

## Development

```sh
npm test
npm run typecheck
npm run build
```

See [CONTRIBUTING.md](CONTRIBUTING.md), the
[architecture overview](docs/ARCHITECTURE.md), and the
[detailed development notes](docs/DEVELOPMENT.md) for the native bridge,
calibrated songs, catalog tooling, and local TV setup.

YouTube videos are embedded from their original uploads; video and audio files
are not bundled with the app. Keep credentials and generated installers out of Git.
