# musical-clock

The browser and TV services are **local only**. Do not deploy or
publish it to Vercel or any other hosting service unless Ryder explicitly asks
for deployment in a later task. This overrides general deployment preferences.

The source repository is public at https://github.com/rydercalmdown/musical-clock.
The installed app remains self-contained; do not deploy the web service without
an explicit request. Keep credentials, private hostnames and generated releases
out of Git. Local web servers must bind to 127.0.0.1. Preserve catalog data,
browser storage, attached audio and native preferences.

For work on this host, keep build output and caches on external storage. Pass
CLOCK_BUILD_ROOT=/Volumes/External/tmp/musical-clock-macos and an external TMPDIR
to native build commands. The packaging scripts default to dist/ for other users.

The normal view is only a white clock with a thick dark rim on black, with a settings cog. All controls
belong in settings; only debug mode may show controls below the clock. The TV
remote may optionally show a large animated countdown behind the clock before
a video preview. The floating macOS desktop view is a circular transparent
window showing only the clock and rim. Its self-contained app bundles the clock
and has a separate native Settings & Demos panel with live changes. Do not
reintroduce a dependency on Node, Tailscale, a checkout or a running web server
for the installed Mac app. Preserve its saved native preferences.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

Native settings use simple song toggles with a Demo button per row. Demos use
the default lead-in. Offer preset clock styles; do not reintroduce native
start-time, rim-thickness or detailed song-timing controls.
