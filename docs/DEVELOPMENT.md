# Detailed development notes

For the project overview and quick start, see [README.md](../README.md).


A small Next.js analog clock with a soundtrack. A song marker sits on the dial;
seven seconds before its time, the song starts near the time lyric and fades
from silence over two seconds. It then plays at the selected volume for five
seconds before the lyric. The lyric
should arrive with the clock, rather than starting the entire song at that time.

The starter entry is **Need You Now — Lady A**, at **1:15 AM and PM** in the
device’s local timezone. The official YouTube video is included; its video lyric cue is set to
69 seconds, corrected six seconds earlier from the original estimate based on
listening listening test. Existing untouched starter cues migrate automatically;
custom video positions and album timestamps are preserved.

## Run

Requires Node.js 22.18 or newer. This project runs locally only.

```sh
npm ci
npm run dev
```

Open https://your-machine.your-tailnet.ts.net:8443/ from a device on your tailnet.
Loopback access is also available at http://127.0.0.1:3000. Run `npm test`,
`npm run typecheck`, and `npm run build`
to check the project. `npm start` serves the production build.

## Clock and settings

The default page has a black background with only a white analog clock and a settings
cog in the top right. The settings dialog contains music enable/disable, volume,
song editing, discovery, backups and audio calibration. Escape closes settings.

**Debug mode** is off by default and its preference is saved in the browser
database. Turning it on adds **Next song** and **Return to now** controls below
the clock. Skipping works with music off so the clock can be inspected silently;
music starts enabled automatically; use settings to pause it. The debug controls show when music is
off. Skips cover the full catalog, with one stop per clock time. Saved choices
take precedence; alternate recording versions and repeated choruses do not
create duplicate stops. A catalog stop without matching attached audio shows
its song and time without playing. Browsing a stop does not add or enable that
song in the normal saved schedule.

## Video in the clock

Linked YouTube videos play through a circular mask at the center of the dial,
behind the clock hands. Video starts up to **12 seconds before the marked lyric**:
five seconds of muted, covered pre-roll, followed by the existing two-second
fade and five full-volume seconds before the lyric. After stable playback starts,
a white cover holds for the pre-roll, then opens with a 1.2-second iris animation.
The reveal uses a playback timer: YouTube does not expose whether its controls
have disappeared, so this cannot guarantee removal of every title, ad or overlay.
The video is center-cropped to fill the circle; hovering it does not expose controls.
Reduced-motion mode opens the circle without animation.

Short intros or late starts reduce the covered pre-roll to the source material
available before the normal seven-second lead-in. The lyric timestamp itself
never moves. Local audio retains its existing seven-second lead-in. Debug skips
now land fifteen seconds before the cue, leaving room to see the entire startup.

Eight seconds after the marked lyric (or when the video ends sooner), playback
stops on the final frame and the iris
closes over 1.2 seconds before the player disappears. Playback errors, disabling
music, resetting debug, or opening settings remove it immediately. Startup buffering restarts the
settling timer. Automatic playback pauses while settings are open and does not
start in a hidden tab. Music starts enabled automatically each visit. If sound is blocked, tap
**Play video** below the circle or **Tap to allow sound** for attached audio. A late unlock seeks forward to retain the target time.

**Settings → YouTube video link or ID** (in the song editor) accepts watch,
short and embed URLs. **YouTube lyric at (seconds)** is independent of the
album's source timestamp and correction; mark the video position while
listening to that exact video. Linked video takes precedence over an attached
audio file. With no explicit video link, attached album audio retains precise playback. Debug's **Next video** skips to the next linked or matched video;
**Next song** continues to step through every catalog time.

### Five official videos included

The requested five videos install into the device's saved schedule once on
reload, alongside Lady A. They are enabled without an API key. Existing edits
and audio are preserved; deleting a featured song does not bring it back on
the next reload. Existing saved choices retain priority at occupied clock times.

| Clock time | Video | Video lyric position | Timing source |
| --- | --- | --- | --- |
| 00:30 | [ABBA — Gimme! Gimme! Gimme!](https://www.youtube.com/watch?v=XEjLoHdbVeE) | 00:37.500 | Listening correction +1.5 seconds from captions; official video's English captions |
| 02:00 | [Anna Nalick — Breathe (2 AM)](https://www.youtube.com/watch?v=FcvXr-9XtgA) | 02:40.920 | Listening correction +4 seconds from LRCLIB record 7825450, same 249-second duration; estimate |
| 03:00 | [Matchbox Twenty — 3AM](https://www.youtube.com/watch?v=C-Naa1HXeDQ) | 02:00 | Listening correction +2 seconds from official video's automatic English captions |
| 06:00 | [The Bangles — Manic Monday](https://www.youtube.com/watch?v=SsmVgoXDq2w) | 00:19 | Listening correction +1 second from official video's English captions |
| 21:00 | [Billy Joel — Piano Man](https://www.youtube.com/watch?v=gxEPV4kolz0) | 00:32 | Listening correction +2 seconds; official video's English captions |

These are starting points, not verified word boundaries: video captions round
line timings, and Breathe has no captions in this upload. Breathe uses the later
2 AM line and 3AM uses the second chorus, leaving enough source audio for the
full covered pre-roll. Fine-tune individual videos in settings after listening.
YouTube's availability, region restrictions and ads can still affect playback.

### Automatic YouTube matching setup

1. In [Google Cloud](https://console.cloud.google.com/), create or select a project.
2. Enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
3. Open [Credentials](https://console.cloud.google.com/apis/credentials), then
   **Create credentials → API key**. No OAuth client is needed for public searches.
4. Restrict the key to **YouTube Data API v3** and website referrers matching
   `https://your-machine.your-tailnet.ts.net:8443/*`.
5. Turn music off, enter it under **Settings → YouTube Data API key**, save, then turn music on.

With a key, the clock schedules the complete catalog (one song per clock time,
with saved choices taking precedence). Only the next song is searched, and the
result is cached per title, artist and recording duration. Search results must
allow embedding and match the album duration within two seconds; otherwise the
app asks for a manual video link. Matching duration cannot prove an identical
intro or lyric position: automatic video offsets remain unverified estimates
based on the album timings. Listen and calibrate important cues.

Without a key, existing linked videos and cached matches still play. The key
and match cache stay in this device's IndexedDB settings; API keys are excluded
from backups. Cached metadata expires after 30 days. Saving the key retries
previously unmatched songs. API errors back off, and a denied key/quota stops
lookups for a day or until settings are saved. YouTube currently gives default
projects 100 search calls per day, so discovering every catalog video takes
multiple days unless the project has more quota. No bulk search runs on load.

References: [player parameters](https://developers.google.com/youtube/player_parameters),
[player visibility and overlays](https://developers.google.com/youtube/terms/required-minimum-functionality),
[API setup](https://developers.google.com/youtube/data/getting-started),
[search quota](https://developers.google.com/youtube/data/determine_quota_cost).

## Line the lyric up

1. Open **Settings (the cog) → Tune** while music is off.
2. For precise playback, attach your own audio file. It stays in IndexedDB on
   this device and is never uploaded or included in the repository.
3. Play the file, pause at the beginning of the time lyric, and select **Mark
   current audio position**. Fine-tune the offset in seconds as needed.
4. Save the song and turn music back on. Browser audio may need a tap; interacting with the clock unlocks it.
5. Turn on **Debug mode** in settings and close settings. **Next song** below
   the clock jumps to fifteen seconds before the next cue. Repeated clicks advance
   through the schedule. **Return to now** restores real time. Turning debug
   mode off also restores real time; simulated time is never saved across reloads.

With a local file, the clip is decoded before arming and scheduled ahead using
Web Audio’s clock, aligning the marked audio sample with the target wall time.
Audio output latency, device clock accuracy, and the accuracy of the marked cue
still affect what you hear. Only a short excerpt plays (up to seven seconds of
lead-in and eighteen seconds after the lyric). Each clip has its own two-second
fade envelope; changing the main volume preserves that envelope. Short lead-ins
shorten the fade so the lyric is still at full volume. Late starts resume the
existing envelope instead of moving the lyric. YouTube previews apply the fade
when playback begins, with the same streaming timing limitations below.

YouTube also works without supplying audio. Use its player and **Mark current
YouTube position** to calibrate the correct version. Streaming playback is
best-effort: buffering, keyframe seeking, ads, video availability and browser
autoplay policies can move the lyric off the target time. The app reports player
errors and autoplay blocks rather than claiming exact synchronization.

Keep the page open and the device awake. Music cannot play after the tab closes
or reliably while the device sleeps. Some browsers suspend background audio;
disable and re-enable music if the app reports this. Song settings, imported
recordings, timing corrections and audio are stored in IndexedDB. Existing
localStorage settings migrate automatically, without removing audio. Nothing
syncs across devices; use JSON backups to move catalog data and cues. Avoid overlapping cues: a single streaming player handles one song at a
time. Settings are locked while the clock is armed.

## Add songs

Use **Settings → Add a song**. Enter a time, the matching lyric, a YouTube video
ID, and the lyric’s timestamp. Turn off **Play at both AM & PM** for one daily
24-hour time. A linked video plays in the clock; clear its link to use attached audio instead. The dial
shows each enabled cue at its hour/minute position.


## Discover songs and save timings

Open **Settings** to browse the recording catalog or search LRCLIB. The starter
catalog includes timed matches from the full Human Clock list and the original
recommendations from Lady A, ABBA, Anna Nalick, Matchbox Twenty, Gwen Stefani,
The Bangles, Rebecca Black, Billy Joel and The Cure, plus additional songs.

Select **Add cue** for a particular recording and lyric occurrence. The editor
preserves the source line timestamp in integer milliseconds and stores your
fine adjustment separately. The final playback point is their sum. Review the
clock time and AM/PM setting, attach matching audio, listen near the cue, and
save. Imported line timings are **not verified word timings**; the time phrase
may start partway through a lyric line. The verification checkbox records your
listening check; imported cues start unverified.

The database retains title, artist, album, duration, LRCLIB record ID and source
URL, import date, lyric excerpt, clock time, source offset, correction,
verification state, and an optional exact Spotify recording ID. A recording's
audio is shared between all its cues. The selected file must match the listed
recording duration within two seconds; matching duration is a sanity check,
not proof that it is the same recording. Catalog cues without audio stay saved
but do not play without matching audio, a linked video or an API-matched video. Automatic video matches remain unverified.

**Export catalog & cues** creates a JSON backup. **Import backup** merges by ID
and retains existing songs. Backups exclude audio; attach files on the new
device separately. Same-ID cues in the backup replace the corresponding saved
cue. Browser data is scoped to the current origin. Use the same localhost address
and port to keep using the same browser database.

### Local SQLite catalog

The repository's `data/catalog.sqlite` is the local catalog used by the import
tool. It has separate `recordings` and `cues` tables. The local web app uses
`public/catalog.json`, an exported snapshot, and saves personal changes in its
browser database.

```sh
# Refresh the curated searches from LRCLIB, then export the web snapshot.
npm run catalog -- seed

# Add another song's timed references to SQLite and export the snapshot.
npm run catalog -- search "Song title" "Artist"

# Re-export SQLite after local edits; this does not call LRCLIB.
npm run catalog -- export

# Scan an already-downloaded, decompressed LRCLIB SQLite dump read-only.
# The optional bound defaults to 100,000 recordings.
npm run catalog -- scan /Volumes/External/path/to/lrclib.sqlite 100000
```

The dump scanner supports LRCLIB's `tracks`/`lyrics` schema, selecting the latest
lyric revision, and flat exports with equivalent metadata columns. It streams
rows without loading the whole dump into memory and copies only recordings with
recognized time references into the small local database. It does not download
the full LRCLIB dump automatically. Keep full dumps and temporary output on
external storage. Re-export after changing the shared SQLite catalog;
browser changes persist locally and can be backed up independently.

LRCLIB searches are explicit button actions, cached, and sequential. The client
identifies itself and respects `Retry-After` on rate limits. A search matches
recording metadata, not the full text of all lyrics. The offline dump scanner
provides lyric-content discovery. English time phrases and AM/PM inference are
conservative, so review each candidate before enabling it. Repeated choruses
are stored as separate selectable lyric occurrences. Debug prefers occurrences with
at least seven seconds of preceding audio, preserving the two-second fade plus
five-second lead-in wherever the recording allows it.

The catalog includes all 14 additional recommendations: Judas Priest, Snoop
Dogg, Frank Sinatra, Gary U.S. Bonds, Chicago, Leonard Cohen, The Who,
The Notorious B.I.G., Elton John, Moby Grape, Tiësto, Rufus Wainwright,
Iron Maiden and Bill Haley. Chicago's ambiguous phrase produces both 03:34 and
03:35 candidates. Bill Haley's counted hours share line timestamps until each
word is calibrated; these are not verified word cues.

### Existing music-clock databases

[Human Clock's Time Songs Database](https://humanclock.com/timesongs) lists
1,413 source references, with the
[full song list](https://humanclock.com/songlist) grouped by time. All 1,413
references are included in the local `human_songs` SQLite table and
`public/human-clock.json`, with title, artist, source time, contributor credit,
source URL, timing-lookup status and matched recording IDs. The page repeats
its list for mobile; the importer reads the desktop table once. The imported
snapshot has 847 matched source references, 1,985 total recordings and 4,536
lyric cues, covering 309 clock times in debug mode. The remaining 566 source
references stay visible with their lookup status. Duplicate
submissions stay distinct. Eight source entries have no title; those are
preserved as “Untitled in source.” Weekday-only entries have no clock time.

Open **Settings → All Human Clock songs** to browse the complete list. The
catalog filter searches both timed recordings and the source list. Matched
songs offer **Show timed recordings**; unresolved songs offer an explicit
LRCLIB search. Unresolved references do not become scheduled cues and never
receive made-up timestamps. Source lyric blocks are not copied into the
export; the timed catalog retains short lyric excerpts from LRCLIB.

Human Clock does not supply recording positions. The importer matches exact
normalized artist/title identities against [LRCLIB](https://lrclib.net/docs),
then matches detected clock references or exact quoted LRC lines containing
the expected hour/minute, and imports up to three distinct
recording durations per song. Explicit source AM/PM refines ambiguous LRC
references. Timings remain unverified until checked by listening. Missing
recordings, missing synced lyrics and unmatched time phrases have separate
statuses. These songs remain in the full list for manual follow-up.

Bulk lookups allow at most two requests in flight, start at least 500 ms apart,
cache responses on external storage, and honor `Retry-After`. The SQLite
status checkpoint makes an interrupted run resumable. A normal rerun skips
completed songs; `--refresh` reprocesses them (using cached API results when
available). It preserves reviewed cue corrections and attached browser audio.
Browser catalog refreshes also preserve personally corrected cues.

To reproduce the import, first confirm `/Volumes/External` is mounted:

```sh
mkdir -p /Volumes/External/tmp/music-clock-human-clock
curl --fail https://humanclock.com/songlist \
  -o /Volumes/External/tmp/music-clock-human-clock/songlist.html
python3 scripts/human-clock-parse.py \
  /Volumes/External/tmp/music-clock-human-clock/songlist.html \
  /Volumes/External/tmp/music-clock-human-clock/songs.json
TMPDIR=/Volumes/External/tmp npm run catalog:human -- \
  /Volumes/External/tmp/music-clock-human-clock/songs.json \
  /Volumes/External/tmp/music-clock-human-clock/cache
```

Both snapshots are exported from SQLite at checkpoints and completion. No
network lookup runs automatically in the browser. The normal saved schedule
is preserved; debug navigation includes the expanded timed catalog.

[The Pudding's song clock](https://pudding.cool/projects/clocks/songs/) contains
8,968 songs found through Spotify, with [source code](https://github.com/the-pudding/clocks).
It matches times in song titles, so its list does not establish that the lyric
actually says a time or provide the moment it is sung.

### Spotify

**Find on Spotify** searches for the recording. Paste an exact Spotify track
link, URI or ID into the cue editor to save a direct recording link. This is
recording identification only; Spotify login and scheduled playback are not
connected. Spotify's developer policy requires written approval for alarm
functionality. Playback controls also cannot guarantee sample-accurate wall-clock
alignment. No Spotify credentials or tokens are collected by this project.

Sources: https://lrclib.net/docs and https://developer.spotify.com/policy

## Local browser service

The browser and TV versions run locally. Both npm run dev and npm start bind
to 127.0.0.1:3000. For access from another device, configure your own private
network proxy. Do not expose the controller to the public internet.

Set CLOCK_ALLOWED_DEV_ORIGINS in a local .env.local file if the development
server needs to accept a private hostname. See .env.example. Native Mac apps
bundle their own clock resources and do not use this server.

## TV filming and remote control

Open `/tv` for the white clock with a thick dark rim on a black background: no settings cog, debug controls or sound prompts.
Open `/remote` on a phone or computer on the tailnet to trigger **Next video**,
choose one of the six linked videos, or return the TV to real time. Previews
default to fifteen seconds before the lyric's clock time. The remote can instead
start two seconds before the video reveal, or three seconds when the optional
animated countdown is enabled. The countdown uses the player's actual warmup
progress and zooms large numbers behind the clock before the iris opens.
Skipping again or returning to now cancels the previous countdown. Commands are transient,
stay on the local server and are discarded when it restarts. Keep one TV display
open; commands reach every open `/tv` page. The controller shows a connection
after the display checks in, and expires it after five seconds without a check-in.

For Android TV, `android-tv/` provides a small full-screen WebView wrapper with
autoplay enabled and the screen kept awake. It has only Internet permission and
allows cleartext traffic only to loopback. Build with the existing Android 35
SDK, JDK 21 and Android debug signing key:

```sh
./scripts/build-tv.sh
```

After pairing the Mac with the TV's wireless debugging pairing port and code,
connect to its separately advertised debugging port, then explicitly target it:

```sh
adb -s TV_IP:DEBUG_PORT reverse tcp:3000 tcp:3000
adb -s TV_IP:DEBUG_PORT install -r /Volumes/External/tmp/music-clock-tv/music-clock-tv.apk
adb -s TV_IP:DEBUG_PORT shell am start -n dev.ryder.musicclock/.MainActivity
```

The wrapper serves its own `https://dev.ryder.musicclock/tv` app origin from
`http://127.0.0.1:3000/tv` through that ADB reverse connection. Its WebView
intercepts only GET requests for that installed app ID; YouTube and other
external requests use normal HTTPS. This gives embedded media the actual
installed app identity. The virtual origin does not register or publish a domain.
Keep the Mac's local server and ADB connection running during filming. This
does not change Tailscale Serve, firewall rules or hosted infrastructure. The
debuggable wrapper is intended for this local filming setup.

The filming session uses Google platform-tools 36.0.2 from external scratch
storage, with its ADB server on port 5048 (`adb -P 5048 ...`). The installed
37.0.1 build crashes on this Mac. Keep the stable bridge running for the
loopback reverse tunnel; no SDK installation is replaced.

For filming with the TV wrapper, use `npm run build` followed by `npm start`
(with external `TMPDIR`). The app origin is deliberately independent of the
Mac hostname and cannot connect to the development-only hot reload socket.
The hour and minute hands have white outlines; the second hand advances once
per second with a short overshoot and settle, disabled for reduced motion.

## Installable macOS app

The Mac app is self-contained: it bundles a production clock page, styles,
JavaScript and the six linked song cues. It does not need Node, this checkout,
Tailscale, a local web server or the external drive after installation. The
clock works offline; YouTube playback needs internet access. The TV and browser
clock remain independent local-server clients.

Open **Musical Clock**, then right-click the circular clock or use the menu-bar
clock icon → **Settings & Demos…** (Command-comma). The separate native panel
updates the clock immediately: music, volume, size, ticking or sweeping seconds,
always-on-top and four styles (Classic, Midnight, Heritage and Minimal). Each
song has an on/off switch and its own Demo button. Demos use the default lead-in,
with an optional countdown and Return to Now control. Song times and video
positions stay calibrated internally; existing saved corrections are preserved. Mac demos control only
that app. The circular app shows countdown numbers on the face behind the hands.

Preferences and cue changes persist in the app's UserDefaults under
`dev.ryder.musicclock.desktop`; they do not overwrite browser or TV data.
The window position is remembered separately. Drag the face to move it.

### Build and package

On a Mac with Node.js and Xcode command-line tools:

```sh
npm run build
./scripts/package-macos.sh
```

This builds a Universal 2 app (Apple Silicon and Intel, macOS 13+) and writes:

- `dist/Musical Clock.app`
- `dist/Musical-Clock-1.3.0-universal.dmg`
- `dist/Musical-Clock-1.3.0-universal.zip`

Open the disk image and drag **Musical Clock** to **Applications**. Build
resources are fully bundled, including a native app icon. `build-macos.sh` builds just the app.

The HTML uses an HTTPS base matching the installed bundle ID to identify the
app to embedded YouTube. Only trusted main-frame native bridge messages are
accepted. The native bridge validates settings before applying them. No external
page gets native commands, filesystem access or a script execution interface.

Without a Developer ID, the build is ad-hoc signed for local use and is not
Apple notarized. For distribution with Gatekeeper trust, set
`CLOCK_SIGN_IDENTITY` to an installed **Developer ID Application** identity and
`CLOCK_NOTARY_PROFILE` to an existing `notarytool` keychain profile before
running `package-macos.sh`. The script signs, submits the disk image for Apple
notarization, and staples the accepted ticket. No credentials are stored here.
