# FOSKY STUDIO — personal music workspace

A local-first progressive web app foundation for arranging, recording, mixing and mastering audio.

## Run locally
Serve this folder from localhost (not by opening `index.html` directly), for example:
`python -m http.server 8000`
Then open `http://localhost:8000`.

## Deploy
Upload the contents of this folder to a GitHub repository and enable GitHub Pages. HTTPS is required for microphone recording and PWA installation.

## New FOSKY feature shell (v3)
- Five main areas: AI Song Creator, Raw Recording, AI Mastering, Professional Studio and My AI Voice
- Raw Recording captures 30, 45 or 60 seconds from the microphone, with in-page preview and download
- AI Song Creator prepares a structured creative brief from the user's idea, genre and mood
- AI Mastering accepts an audio-file selection and prepares the session handoff
- Professional Studio retains the existing arrangement, editing, mixer and mastering workspaces
- Service-worker cache bumped to v3 so deployed devices can receive the updated shell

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
- AI song generation, AI mastering and personal voice cloning are not connected yet. The interface is honest about this and does not claim to generate or process audio until a secure provider/backend is integrated.
- Raw voice recordings are held in the current browser session and can be downloaded; they are not uploaded or saved as an AI voice profile.
- Stereo width control is still UI-only and is not printed into the WAV export
- Waveform range selection and cut/copy/delete/silence editing are not implemented yet
- Advanced automation, plugin hosting, latency compensation, 24-bit/32-bit float and MP3 export are not implemented
- AI stem separation and alternate backing-vocal voice transformation are future features and require an appropriate processing engine/model
- Large projects can require substantial device memory when saving or reopening
- Microphone capture depends on browser/device codec support; HTTPS is required outside localhost

## Vocal Remover (v4 interface)
- Added a dedicated Vocal Remover section for remix workflows.
- Accepts an audio file selection and prepares a two-stem workflow: instrumental/beat and isolated vocal.
- Includes separate preview/download result slots for each stem, ready for the processing response.
- Actual separation is not active yet. It requires a secure backend endpoint (`POST /api/stems/separate`) connected to a licensed/authorized stem-separation model. The current UI does not upload audio or fake completed results.
- Once the backend is integrated, both returned stems should be saved separately and offered for import into Professional Studio as independent tracks.


## V5 — lyrics, personal voice selection and AI raw vocal workflow
- AI Song Creator now requires a lyrics field and includes genre, mood, song type, vocal delivery and a personal voice-profile selector.
- The 30–60 second personal voice reference recording is embedded inside AI Song Creator rather than a separate My AI Voice page.
- The former Raw Recording section is now AI Raw Vocal: lyrics + uploaded beat + selected voice + genre/style, intended to generate a dry vocal-only file for the user to download and master independently.
- The voice sample currently exists only in the browser session and is selectable as a reference in the UI; it is not yet a trained voice-cloning model.
- AI song generation, voice training/cloning and raw-vocal generation are not active until a secure provider/backend is connected. No fake output is generated.


## V6 — integrated AI Song Creator
- Reworked the mobile song creator around Lyrics, Styles and Audio controls, based on the user's supplied reference screenshot.
- Removed the standalone Raw Recording / Raw Vocal navigation page. Creation mode now switches between Full Song and Raw Vocal Only inside the same creator.
- Lyrics and personal voice selection are part of the same creation brief. Raw Vocal Only requires an uploaded beat.
- Personal voice sample is stored locally in the browser using IndexedDB and restored into the voice selector on the same browser/device. It remains a reference recording, not a trained clone.
- AI song generation, voice cloning and dry raw-vocal rendering still require a secure AI provider/backend; the interface does not fake generated audio.
