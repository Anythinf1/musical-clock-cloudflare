# musical-clock

A floating, circular  clock that plays a short music-video clip when a
song lyric matches the time. At quarter past one, for example, Lady A's
**Need You Now** plays with the lyric lined up to the clock.

The  app bundles its clock and song cues. After installation it needs no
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

## How to Use
Download the zip file (musical-clock-cloudflare-upload.zip)
Add a new cloudflare worker and upload the zip file
set it a website path to use and set it going 
visit your new website and wait for the clock to get to a time where a song is playing

in the top right  there is a settings cog this allows you to debug but changing the time to the next song or video
it also allows you to add your own videos, these are stored per device and wont be saved by the cloudflare worker

YouTube videos are embedded from their original uploads; video and audio files
are not bundled with the app. Keep credentials and generated installers out of Git.
