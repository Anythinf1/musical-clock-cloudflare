# Contributing

Read [AGENTS.md](AGENTS.md) before making changes. The source repository is public; browser and TV services run locally.

## Set up

Use Node.js 22.18 or later and install dependencies with `npm ci`. Native Mac
builds also need Xcode's command-line tools. Keep build output and caches on the
external volume as described in the [development notes](docs/DEVELOPMENT.md).

## Verify changes

```sh
npm test
npm run typecheck
npm run build
```

For native changes, run `./scripts/build-macos.sh` after the web build and open
the resulting app. Check live settings, saved preferences after reopening, and
a song demo. `./scripts/package-macos.sh` also builds distribution artifacts.

Preserve saved song choices and listening corrections when changing preference
schemas. Keep native settings simple: styles, basic playback and size controls,
and a toggle plus Demo button per song. The native app must remain self-contained.

Do not commit credentials, dependencies, compiler caches, app bundles, disk
images, or other generated release files. Document behavior changes in
[CHANGELOG.md](CHANGELOG.md).
