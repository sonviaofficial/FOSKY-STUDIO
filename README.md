# FOSKY STUDIO — personal music workspace

A local-first progressive web app foundation for arranging, recording, mixing and mastering audio.

## Run locally
Serve this folder from localhost (not by opening `index.html` directly), for example:
`python -m http.server 8000`
Then open `http://localhost:8000`.

## Deploy
Upload the contents of this folder to a GitHub repository and enable GitHub Pages. HTTPS is required for microphone recording and PWA installation.

## Working features
- Import multiple browser-supported audio files
- Multitrack playback with per-track gain, pan, mute and solo
- Split clips at the playhead and adjust clip gain/position
- Microphone recording through MediaRecorder
- Live master-bus EQ, compressor and limiter controls
- Save and reopen portable `.foskyproject` sessions, including audio data
- Offline-rendered stereo WAV mixdown with master EQ, compressor and limiter
- PWA manifest and service-worker caching

## Current limitations
- Stereo width control is still UI-only and is not printed into the WAV export
- Waveform range selection and cut/copy/delete/silence editing are not implemented yet
- Advanced automation, plugin hosting, latency compensation, 24-bit/32-bit float and MP3 export are not implemented
- AI stem separation and alternate backing-vocal voice transformation are future features and require an appropriate processing engine/model
- Large projects can require substantial device memory when saving or reopening
- Microphone capture depends on browser/device codec support; HTTPS is required outside localhost
