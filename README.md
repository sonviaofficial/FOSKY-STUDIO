# FOSKY STUDIO — starter build

A private, local-first PWA foundation for multitrack mixing and mastering.

## Run locally
Serve this folder from localhost (not by opening `index.html` directly), for example:
`python -m http.server 8000`
Then open `http://localhost:8000`.

## Deploy
Upload the contents of this folder to a GitHub repository and enable GitHub Pages. HTTPS is required for microphone recording and PWA installation.

## Current starter capabilities
- Import multiple browser-supported audio files
- Multitrack playback with per-track gain, pan and mute
- Microphone recording through MediaRecorder
- Basic live master-bus EQ, compressor and limiter controls
- Save session as a portable `.foskyproject` file
- Stereo WAV mixdown (16-bit PCM)
- PWA manifest and service-worker caching

## Important current limitations
This is the first working foundation, not a finished professional DAW. The master processing controls affect live playback, but the current WAV render is a clean track mixdown and does not yet print the mastering chain. The width control is UI-only. 24-bit/32-bit float and MP3 are not implemented yet. Advanced multitrack editing, automation, plugins, latency handling, and project restore are next milestones. Microphone capture support depends on browser/device codecs; HTTPS is required.
