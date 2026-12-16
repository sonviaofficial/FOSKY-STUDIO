
/* ==========================================
   FOSKY STUDIO — AUDIO ENGINE
   Arrangement • Playback • Mixer • Mastering
========================================== */

const $ = id => document.getElementById(id);

let audioContext;
let masterGain;
let lowEQ;
let midEQ;
let highEQ;
let compressor;
let limiter;

let tracks = [];
let selectedClip = null;
let isPlaying = false;
let playStartedAt = 0;
let playTimer = null;
let playheadPosition = 0;
let zoom = 10;
let recording = null;
let mediaRecorder = null;
let recordedChunks = [];
let activeSources = [];

const state = {
  bpm: 120,
  projectName: "Untitled Project"
};

/* ==========================================
   AUDIO ENGINE INITIALIZATION
========================================== */

async function initAudio() {
  if (!audioContext) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    audioContext = new AudioContextClass();

    masterGain = audioContext.createGain();

    lowEQ = audioContext.createBiquadFilter();
    lowEQ.type = "lowshelf";
    lowEQ.frequency.value = 250;

    midEQ = audioContext.createBiquadFilter();
    midEQ.type = "peaking";
    midEQ.frequency.value = 1000;
    midEQ.Q.value = 1;

    highEQ = audioContext.createBiquadFilter();
    highEQ.type = "highshelf";
    highEQ.frequency.value = 8000;

    compressor = audioContext.createDynamicsCompressor();

    limiter = audioContext.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.08;

    masterGain.connect(lowEQ);
    lowEQ.connect(midEQ);
    midEQ.connect(highEQ);
    highEQ.connect(compressor);
    compressor.connect(limiter);
    limiter.connect(audioContext.destination);

    buildMasteringControls();
  }

  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }
}

function setAudioStatus(message) {
  const status = $("audioStatus");
  if (status) status.textContent = message;
}

function trackHasSolo() {
  return tracks.some(track => track.solo);
}

function trackAudible(track) {
  return !track.mute &&
    (!trackHasSolo() || track.solo);
}

function updateTrackAudio(track) {
  if (!track.gainNode || !audioContext) return;

  track.gainNode.gain.setTargetAtTime(
    trackAudible(track) ? track.volume : 0,
    audioContext.currentTime,
    0.015
  );

  if (track.panNode) {
    track.panNode.pan.setTargetAtTime(
      track.pan,
      audioContext.currentTime,
      0.015
    );
  }
}

function createTrackNodes(track) {
  if (track.gainNode) return;

  track.gainNode = audioContext.createGain();
  track.panNode = audioContext.createStereoPanner();

  track.gainNode.connect(track.panNode);
  track.panNode.connect(masterGain);

  updateTrackAudio(track);
}

/* ==========================================
   IMPORT AUDIO
========================================== */

$("importAudioBtn").addEventListener("click", () => {
  $("audioInput").click();
});

$("audioInput").addEventListener("change", async event => {
  const files = [...event.target.files];

  if (!files.length) return;

  await initAudio();

  setAudioStatus("Importing audio...");

  for (const file of files) {
    try {
      const arrayBuffer = await file.arrayBuffer();

      const decoded = await audioContext.decodeAudioData(
        arrayBuffer.slice(0)
      );

      const track = {
        id: crypto.randomUUID(),
        name: file.name.replace(/\.[^/.]+$/, ""),
        buffer: decoded,
        volume: 1,
        pan: 0,
        mute: false,
        solo: false,
        clips: [],
        gainNode: null,
        panNode: null
      };

      track.clips.push({
        id: crypto.randomUUID(),
        buffer: decoded,
        offset: 0,
        gain: 1,
        name: track.name
      });

      tracks.push(track);

      createTrackNodes(track);
    } catch (error) {
      console.error("Audio import failed:", error);
      alert("Could not import " + file.name);
    }
  }

  event.target.value = "";

  drawTracks();
  drawMixer();

  setAudioStatus("Audio imported successfully");
});

/* ==========================================
   WAVEFORM DRAWING
========================================== */

function drawWaveform(canvas, buffer) {
  if (!canvas || !buffer) return;

  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);

  const dpr = window.devicePixelRatio || 1;

  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext("2d");

  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const data = buffer.getChannelData(0);
  const samplesPerPixel = Math.max(
    1,
    Math.floor(data.length / width)
  );

  const center = height / 2;

  ctx.strokeStyle = "#f0cb76";
  ctx.lineWidth = 1;

  ctx.beginPath();

  for (let x = 0; x < width; x++) {
    const start = x * samplesPerPixel;
    let min = 1;
    let max = -1;

    for (
      let i = start;
      i < Math.min(start + samplesPerPixel, data.length);
      i++
    ) {
      min = Math.min(min, data[i]);
      max = Math.max(max, data[i]);
    }

    const top = center - max * center * 0.9;
    const bottom = center - min * center * 0.9;

    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }

  ctx.stroke();
}

/* ==========================================
   ARRANGEMENT RENDERING
========================================== */

function drawTracks() {
  const labels = $("trackLabels");
  const timeline = $("timelineTracks");
  const content = $("timelineContent");

  labels.innerHTML = "";
  timeline.innerHTML = "";

  if (!tracks.length) {
    labels.innerHTML =
      '<div class="empty-tracks">Import audio to begin.</div>';

    timeline.innerHTML = `
      <div class="empty-timeline">
        <div class="empty-icon">♫</div>
        <h3>Your arrangement starts here</h3>
        <p>Import your beat or vocal recordings to create separate tracks.</p>
      </div>
    `;

    updateTimelineWidth();
    return;
  }

  tracks.forEach((track, index) => {
    const label = document.createElement("div");
    label.className = "track-label";

    label.innerHTML = `
      <strong>${escapeHTML(track.name)}</strong>
      <small>Track ${index + 1}</small>

      <div class="track-controls">
        <button data-action="solo"
          data-id="${track.id}"
          style="${track.solo ? "color:#f4d58a" : ""}">S</button>

        <button data-action="mute"
          data-id="${track.id}"
          style="${track.mute ? "color:#ff7777" : ""}">M</button>
      </div>
    `;

    labels.appendChild(label);

    const row = document.createElement("div");
    row.className = "timeline-track-row";
    row.dataset.trackId = track.id;

    row.addEventListener("click", event => {
      if (event.target.closest(".audio-clip")) return;

      const rect = row.getBoundingClientRect();
      const x = event.clientX - rect.left;

      playheadPosition = Math.max(0, x / zoom);
      updatePlayhead();
    });

    track.clips.forEach(clip => {
      const clipElement = document.createElement("div");

      clipElement.className =
        "audio-clip" +
        (selectedClip === clip.id ? " selected" : "");

      clipElement.style.left = clip.offset * zoom + "px";
      clipElement.style.width = Math.max(
        30,
        clip.buffer.duration * zoom
      ) + "px";

      clipElement.innerHTML = `
        <span class="audio-clip-name">
          ${escapeHTML(clip.name)}
        </span>
        <canvas></canvas>
      `;

      clipElement.addEventListener("click", event => {
        event.stopPropagation();
        selectClip(track, clip);
      });

      row.appendChild(clipElement);

      requestAnimationFrame(() => {
        drawWaveform(
          clipElement.querySelector("canvas"),
          clip.buffer
        );
      });
    });

    timeline.appendChild(row);
  });

  labels.querySelectorAll("button").forEach(button => {
    button.addEventListener("click", () => {
      const track = tracks.find(
        item => item.id === button.dataset.id
      );

      if (!track) return;

      if (button.dataset.action === "solo") {
        track.solo = !track.solo;
      } else {
        track.mute = !track.mute;
      }

      tracks.forEach(updateTrackAudio);

      drawTracks();
      drawMixer();
    });
  });

  updateTimelineWidth();
  updatePlayhead();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function updateTimelineWidth() {
  const longest = Math.max(
    90,
    ...tracks.flatMap(track =>
      track.clips.map(clip =>
        clip.offset + clip.buffer.duration
      )
    )
  );

  $("timelineContent").style.width =
    Math.max(900, (longest + 20) * zoom) + "px";
}

function updatePlayhead() {
  const playhead = $("playhead");

  if (!playhead) return;

  playhead.style.left =
    155 + playheadPosition * zoom + "px";

  const minutes = Math.floor(playheadPosition / 60);
  const seconds = Math.floor(playheadPosition % 60);
  const milliseconds = Math.floor(
    (playheadPosition % 1) * 1000
  );

  $("transportTime").textContent =
    String(minutes).padStart(2, "0") + ":" +
    String(seconds).padStart(2, "0") + "." +
    String(milliseconds).padStart(3, "0");
}

/* ==========================================
   CLIP INSPECTOR
========================================== */

function selectClip(track, clip) {
  selectedClip = clip.id;

  $("selectedClipName").textContent = clip.name;
  $("clipGain").value = clip.gain * 100;
  $("clipGainValue").textContent =
    Math.round(clip.gain * 100) + "%";

  $("clipPosition").value = clip.offset.toFixed(2);

  const waveform = $("editingWaveform");
  waveform.innerHTML = "";

  const canvas = document.createElement("canvas");
  canvas.style.width = "100%";
  canvas.style.height = "200px";

  waveform.appendChild(canvas);

  requestAnimationFrame(() => {
    drawWaveform(canvas, clip.buffer);
  });

  drawTracks();
}

function findSelectedClip() {
  for (const track of tracks) {
    const clip = track.clips.find(
      item => item.id === selectedClip
    );

    if (clip) return { track, clip };
  }

  return null;
}

$("clipGain").addEventListener("input", event => {
  const selected = findSelectedClip();

  if (!selected) return;

  selected.clip.gain =
    Number(event.target.value) / 100;

  $("clipGainValue").textContent =
    event.target.value + "%";
});

$("clipPosition").addEventListener("change", event => {
  const selected = findSelectedClip();

  if (!selected) return;

  selected.clip.offset = Math.max(
    0,
    Number(event.target.value) || 0
  );

  drawTracks();
});

$("deleteClipBtn").addEventListener("click", () => {
  const selected = findSelectedClip();

  if (!selected) return;

  selected.track.clips =
    selected.track.clips.filter(
      clip => clip.id !== selectedClip
    );

  selectedClip = null;

  $("selectedClipName").textContent = "No clip selected";

  drawTracks();
  updateTimelineWidth();
});

/* ==========================================
   SPLIT CLIP AT PLAYHEAD
========================================== */

function sliceBuffer(buffer, start, end) {
  const sampleRate = buffer.sampleRate;

  const startSample = Math.floor(start * sampleRate);
  const endSample = Math.floor(end * sampleRate);

  const length = Math.max(0, endSample - startSample);

  const output = audioContext.createBuffer(
    buffer.numberOfChannels,
    length,
    sampleRate
  );

  for (
    let channel = 0;
    channel < buffer.numberOfChannels;
    channel++
  ) {
    output.copyToChannel(
      buffer.getChannelData(channel).slice(
        startSample,
        endSample
      ),
      channel
    );
  }

  return output;
}

function splitSelectedClip() {
  const selected = findSelectedClip();

  if (!selected) {
    alert("Select a clip first.");
    return;
  }

  const { track, clip } = selected;

  const localTime = playheadPosition - clip.offset;

  if (
    localTime <= 0.01 ||
    localTime >= clip.buffer.duration - 0.01
  ) {
    alert("Move the playhead inside the selected clip.");
    return;
  }

  const first = sliceBuffer(
    clip.buffer,
    0,
    localTime
  );

  const second = sliceBuffer(
    clip.buffer,
    localTime,
    clip.buffer.duration
  );

  const firstClip = {
    id: crypto.randomUUID(),
    name: clip.name,
    buffer: first,
    offset: clip.offset,
    gain: clip.gain
  };

  const secondClip = {
    id: crypto.randomUUID(),
    name: clip.name,
    buffer: second,
    offset: clip.offset + localTime,
    gain: clip.gain
  };

  const index = track.clips.findIndex(
    item => item.id === clip.id
  );

  track.clips.splice(index, 1, firstClip, secondClip);

  selectedClip = firstClip.id;

  selectClip(track, firstClip);
  drawTracks();
}

$("splitClipBtn").addEventListener(
  "click",
  splitSelectedClip
);

/* ==========================================
   PLAYBACK
========================================== */

function stopPlayback() {
  if (!audioContext) return;

  activeSources.forEach(source => {
    try {
      source.stop();
    } catch (error) {}
  });

  activeSources = [];

  isPlaying = false;

  clearInterval(playTimer);

  setAudioStatus("Playback stopped");
}

async function playMix() {
  await initAudio();

  if (isPlaying) return;

  const startAt = playheadPosition;
  const now = audioContext.currentTime;

  activeSources = [];

  tracks.forEach(track => {
    createTrackNodes(track);
    updateTrackAudio(track);

    track.clips.forEach(clip => {
      const clipStart = clip.offset;
      const clipEnd = clip.offset + clip.buffer.duration;

      if (clipEnd <= startAt) return;

      const source = audioContext.createBufferSource();
      const clipGain = audioContext.createGain();

      source.buffer = clip.buffer;
      clipGain.gain.value = clip.gain;

      source.connect(clipGain);
      clipGain.connect(track.gainNode);

      const skip = Math.max(0, startAt - clipStart);
      const startDelay = Math.max(0, clipStart - startAt);

      source.start(
        now + startDelay,
        skip
      );

      activeSources.push(source);
    });
  });

  if (!activeSources.length) {
    setAudioStatus("No audio to play");
    return;
  }

  isPlaying = true;
  playStartedAt = now;
  playheadPosition = startAt;

  setAudioStatus("Playing");

  playTimer = setInterval(() => {
    if (!isPlaying) return;

    playheadPosition =
      startAt + audioContext.currentTime - playStartedAt;

    updatePlayhead();

    const end = Math.max(
      0,
      ...tracks.flatMap(track =>
        track.clips.map(clip =>
          clip.offset + clip.buffer.duration
        )
      )
    );

    if (playheadPosition >= end) {
      stopPlayback();
      playheadPosition = 0;
      updatePlayhead();
      setAudioStatus("Playback complete");
    }
  }, 30);
}

$("playBtn").addEventListener("click", playMix);

$("stopBtn").addEventListener("click", () => {
  stopPlayback();
  playheadPosition = 0;
  updatePlayhead();
});

/* ==========================================
   MIXER
========================================== */

function drawMixer() {
  const container = $("mixerContainer");

  if (!tracks.length) {
    container.innerHTML =
      '<div class="mixer-empty">Your imported audio tracks will appear here.</div>';
    return;
  }

  container.innerHTML = "";

  tracks.forEach(track => {
    const channel = document.createElement("div");
    channel.className = "mixer-channel";

    channel.innerHTML = `
      <h3>${escapeHTML(track.name)}</h3>

      <div class="mixer-meter">
        <div class="mixer-meter-fill"></div>
      </div>

      <strong class="volume-value">
        ${Math.round(track.volume * 100)}%
      </strong>

      <input class="volume-control"
        type="range" min="0" max="150"
        value="${track.volume * 100}">

      <label>Pan</label>

      <input class="pan-control"
        type="range" min="-100" max="100"
        value="${track.pan * 100}">

      <div class="mixer-controls">
        <button class="solo-control">Solo</button>
        <button class="mute-control">Mute</button>
      </div>
    `;

    const volume = channel.querySelector(".volume-control");
    const pan = channel.querySelector(".pan-control");

    volume.addEventListener("input", () => {
      track.volume = Number(volume.value) / 100;

      channel.querySelector(".volume-value").textContent =
        volume.value + "%";

      updateTrackAudio(track);
    });

    pan.addEventListener("input", () => {
      track.pan = Number(pan.value) / 100;
      updateTrackAudio(track);
    });

    channel.querySelector(".solo-control").addEventListener(
      "click",
      () => {
        track.solo = !track.solo;
        tracks.forEach(updateTrackAudio);
        drawTracks();
        drawMixer();
      }
    );

    channel.querySelector(".mute-control").addEventListener(
      "click",
      () => {
        track.mute = !track.mute;
        tracks.forEach(updateTrackAudio);
        drawTracks();
        drawMixer();
      }
    );

    container.appendChild(channel);
  });
}

/* ==========================================
   MASTERING CONTROLS
========================================== */

function bindRange(id, callback, outputId, suffix = "") {
  const input = $(id);
  const output = $(outputId);

  if (!input) return;

  input.addEventListener("input", () => {
    const value = Number(input.value);

    callback(value);

    if (output) {
      output.textContent = value + suffix;
    }
  });
}

function buildMasteringControls() {
  bindRange(
    "masterVolume",
    value => {
      masterGain.gain.setTargetAtTime(
        value / 100,
        audioContext.currentTime,
        0.02
      );
    },
    "masterVolumeValue",
    "%"
  );

  bindRange(
    "masterLow",
    value => lowEQ.gain.setTargetAtTime(
      value,
      audioContext.currentTime,
      0.02
    ),
    "masterLowValue",
    " dB"
  );

  bindRange(
    "masterMid",
    value => midEQ.gain.setTargetAtTime(
      value,
      audioContext.currentTime,
      0.02
    ),
    "masterMidValue",
    " dB"
  );

  bindRange(
    "masterHigh",
    value => highEQ.gain.setTargetAtTime(
      value,
      audioContext.currentTime,
      0.02
    ),
    "masterHighValue",
    " dB"
  );

  bindRange(
    "compressorAmount",
    value => {
      compressor.threshold.value = -10 - value * 0.6;
      compressor.ratio.value = 1 + value / 12;
    },
    "compressorValue",
    "%"
  );

  bindRange(
    "limiterAmount",
    value => {
      limiter.threshold.value = -1 - value * 0.35;
    },
    "limiterValue",
    "%"
  );

  bindRange(
    "stereoWidth",
    () => {},
    "stereoWidthValue",
    "%"
  );
}

/* ==========================================
   NAVIGATION
========================================== */

document.querySelectorAll(".nav-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".nav-tab").forEach(item =>
      item.classList.remove("active")
    );

    document.querySelectorAll(".workspace-page").forEach(page =>
      page.classList.remove("active")
    );

    tab.classList.add("active");

    $(tab.dataset.page).classList.add("active");
  });
});

/* ==========================================
   TIMELINE TOOLS
========================================== */

$("zoomInBtn").addEventListener("click", () => {
  zoom = Math.min(zoom * 1.25, 80);
  updateZoom();
});

$("zoomOutBtn").addEventListener("click", () => {
  zoom = Math.max(zoom / 1.25, 2);
  updateZoom();
});

$("fitTimelineBtn").addEventListener("click", () => {
  const longest = Math.max(
    60,
    ...tracks.flatMap(track =>
      track.clips.map(clip =>
        clip.offset + clip.buffer.duration
      )
    )
  );

  const available = $("timelineScroll").clientWidth;

  zoom = Math.max(2, Math.min(80, available / longest));

  updateZoom();
});

function updateZoom() {
  $("zoomValue").textContent =
    Math.round(zoom / 10 * 100) + "%";

  drawTracks();
}

let currentTool = "select";

["selectTool", "splitTool", "trimTool"].forEach(id => {
  $(id).addEventListener("click", () => {
    currentTool = id.replace("Tool", "");

    document.querySelectorAll(".tool-button").forEach(button =>
      button.classList.remove("active")
    );

    $(id).classList.add("active");
  });
});

$("timelineTracks").addEventListener("dblclick", () => {
  if (currentTool === "split") {
    splitSelectedClip();
  }
});

/* ==========================================
   MICROPHONE RECORDING
========================================== */

$("recordBtn").addEventListener("click", async () => {
  if (recording) {
    mediaRecorder.stop();
    recording = false;
    $("recordBtn").textContent = "●";
    setAudioStatus("Processing recording...");
    return;
  }

  try {
    await initAudio();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    recordedChunks = [];

    mediaRecorder = new MediaRecorder(stream);

    mediaRecorder.ondataavailable = event => {
      if (event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(recordedChunks, {
        type: mediaRecorder.mimeType
      });

      const arrayBuffer = await blob.arrayBuffer();

      const decoded = await audioContext.decodeAudioData(
        arrayBuffer
      );

      const track = {
        id: crypto.randomUUID(),
        name: "Recorded Vocal",
        buffer: decoded,
        volume: 1,
        pan: 0,
        mute: false,
        solo: false,
        clips: [{
          id: crypto.randomUUID(),
          name: "Recorded Vocal",
          buffer: decoded,
          offset: playheadPosition,
          gain: 1
        }]
      };

      tracks.push(track);

      stream.getTracks().forEach(item => item.stop());

      drawTracks();
      drawMixer();

      setAudioStatus("Recording added to arrangement");
    };

    mediaRecorder.start();
    recording = true;

    $("recordBtn").textContent = "■";

    setAudioStatus("Recording microphone");

  } catch (error) {
    console.error(error);
    alert("Microphone access failed. Check your browser permissions.");
    recording = false;
  }
});

/*
==========================================
   PROJECT BUTTONS
========================================== */

$("newProjectBtn").addEventListener("click", () => {
  if (!confirm("Start a new project? Unsaved arrangement changes will be lost.")) {
    return;
  }

  stopPlayback();

  tracks = [];
  selectedClip = null;
  playheadPosition = 0;
  state.projectName = "Untitled Project";

  $("selectedClipName").textContent = "No clip selected";
  $("projectName").textContent = "Untitled Project";

  drawTracks();
  drawMixer();
  updatePlayhead();
});

function bufferToBase64(buffer) {
  const chunks = [];
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    const bytes = new Uint8Array(samples.length * 4);
    new Float32Array(bytes.buffer).set(samples);
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode(...bytes.subarray(i, i + step));
    }
    chunks.push(btoa(binary));
  }
  return {
    sampleRate: buffer.sampleRate,
    length: buffer.length,
    numberOfChannels: buffer.numberOfChannels,
    channels: chunks
  };
}

function base64ToBuffer(data, context) {
  const buffer = context.createBuffer(
    data.numberOfChannels,
    data.length,
    data.sampleRate
  );
  data.channels.forEach((encoded, channel) => {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const samples = new Float32Array(bytes.buffer);
    buffer.copyToChannel(samples, channel);
  });
  return buffer;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFilename(value) {
  return (value || "fosky-project").replace(/[^a-z0-9_-]+/gi, "_");
}

$("saveProjectBtn").addEventListener("click", () => {
  try {
    const payload = {
      format: "FOSKY-STUDIO-PROJECT",
      version: 1,
      savedAt: new Date().toISOString(),
      projectName: state.projectName,
      bpm: Number($("bpmInput").value) || 120,
      key: $("keyInput").value,
      mastering: Object.fromEntries([
        "masterVolume", "masterLow", "masterMid", "masterHigh",
        "compressorAmount", "limiterAmount", "stereoWidth"
      ].map(id => [id, Number($(id).value)])),
      tracks: tracks.map(track => ({
        id: track.id,
        name: track.name,
        volume: track.volume,
        pan: track.pan,
        mute: track.mute,
        solo: track.solo,
        clips: track.clips.map(clip => ({
          id: clip.id,
          name: clip.name,
          offset: clip.offset,
          gain: clip.gain,
          buffer: bufferToBase64(clip.buffer)
        }))
      }))
    };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    downloadBlob(blob, safeFilename(state.projectName) + ".foskyproject");
    setAudioStatus("Project saved to your device");
  } catch (error) {
    console.error("Project save failed:", error);
    alert("Could not save this project. It may be too large for available memory.");
    setAudioStatus("Project save failed");
  }
});

$("loadProjectBtn").addEventListener("click", () => $("projectInput").click());

$("projectInput").addEventListener("change", async event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    if (payload.format !== "FOSKY-STUDIO-PROJECT" || !Array.isArray(payload.tracks)) {
      throw new Error("This is not a supported FOSKY project file.");
    }
    await initAudio();
    stopPlayback();
    const restoredTracks = payload.tracks.map(saved => {
      const track = {
        id: saved.id || crypto.randomUUID(),
        name: saved.name || "Audio Track",
        volume: Number(saved.volume ?? 1),
        pan: Number(saved.pan ?? 0),
        mute: Boolean(saved.mute),
        solo: Boolean(saved.solo),
        clips: (saved.clips || []).map(clip => ({
          id: clip.id || crypto.randomUUID(),
          name: clip.name || saved.name || "Audio Clip",
          offset: Math.max(0, Number(clip.offset) || 0),
          gain: Number(clip.gain ?? 1),
          buffer: base64ToBuffer(clip.buffer, audioContext)
        })),
        gainNode: null,
        panNode: null
      };
      createTrackNodes(track);
      return track;
    });
    tracks = restoredTracks;
    selectedClip = null;
    playheadPosition = 0;
    state.projectName = payload.projectName || file.name.replace(/\.foskyproject$/i, "");
    $("projectName").textContent = state.projectName;
    $("bpmInput").value = payload.bpm || 120;
    $("keyInput").value = payload.key || "C";
    if (payload.mastering) {
      Object.entries(payload.mastering).forEach(([id, value]) => {
        if ($(id)) {
          $(id).value = value;
          $(id).dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
    }
    tracks.forEach(updateTrackAudio);
    $("selectedClipName").textContent = "No clip selected";
    drawTracks();
    drawMixer();
    updatePlayhead();
    setAudioStatus("Project opened successfully");
  } catch (error) {
    console.error("Project open failed:", error);
    alert("Could not open this project: " + error.message);
    setAudioStatus("Project open failed");
  } finally {
    event.target.value = "";
  }
});

function writeWav(audioBuffer) {
  const channels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const frames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);
  const writeText = (offset, value) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);
  const channelData = Array.from({ length: channels }, (_, i) => audioBuffer.getChannelData(i));
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: "audio/wav" });
}

$("exportBtn").addEventListener("click", async () => {
  if (!tracks.some(track => track.clips.length)) {
    alert("Import or record audio before exporting.");
    return;
  }
  const button = $("exportBtn");
  button.disabled = true;
  button.textContent = "Rendering…";
  setAudioStatus("Rendering mastered WAV mix…");
  try {
    stopPlayback();
    const endTime = Math.max(...tracks.flatMap(track =>
      track.clips.map(clip => clip.offset + clip.buffer.duration)
    ));
    const sampleRate = audioContext ? audioContext.sampleRate : 44100;
    const length = Math.ceil((endTime + 0.15) * sampleRate);
    const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineContext) throw new Error("Offline audio rendering is not supported in this browser.");
    const offline = new OfflineContext(2, length, sampleRate);
    const master = offline.createGain();
    const low = offline.createBiquadFilter();
    low.type = "lowshelf"; low.frequency.value = 250;
    const mid = offline.createBiquadFilter();
    mid.type = "peaking"; mid.frequency.value = 1000; mid.Q.value = 1;
    const high = offline.createBiquadFilter();
    high.type = "highshelf"; high.frequency.value = 8000;
    const comp = offline.createDynamicsCompressor();
    const limit = offline.createDynamicsCompressor();
    const val = id => Number($(id).value);
    master.gain.value = val("masterVolume") / 100;
    low.gain.value = val("masterLow");
    mid.gain.value = val("masterMid");
    high.gain.value = val("masterHigh");
    comp.threshold.value = -10 - val("compressorAmount") * 0.6;
    comp.ratio.value = 1 + val("compressorAmount") / 12;
    limit.threshold.value = -1 - val("limiterAmount") * 0.35;
    limit.knee.value = 0; limit.ratio.value = 20;
    limit.attack.value = 0.003; limit.release.value = 0.08;
    master.connect(low); low.connect(mid); mid.connect(high);
    high.connect(comp); comp.connect(limit); limit.connect(offline.destination);
    const hasSolo = tracks.some(track => track.solo);
    tracks.forEach(track => {
      if (track.mute || (hasSolo && !track.solo)) return;
      const gain = offline.createGain();
      const pan = offline.createStereoPanner();
      gain.gain.value = track.volume;
      pan.pan.value = track.pan;
      gain.connect(pan); pan.connect(master);
      track.clips.forEach(clip => {
        const source = offline.createBufferSource();
        const clipGain = offline.createGain();
        source.buffer = clip.buffer;
        clipGain.gain.value = clip.gain;
        source.connect(clipGain); clipGain.connect(gain);
        source.start(Math.max(0, clip.offset));
      });
    });
    const rendered = await offline.startRendering();
    downloadBlob(writeWav(rendered), safeFilename(state.projectName) + "-mix.wav");
    setAudioStatus("WAV export complete");
  } catch (error) {
    console.error("WAV export failed:", error);
    alert("WAV export failed: " + error.message);
    setAudioStatus("WAV export failed");
  } finally {
    button.disabled = false;
    button.textContent = "Export";
  }
});

/* ==========================================
   EDITING PLACEHOLDERS
========================================== */

[
  "cutSelectionBtn",
  "copySelectionBtn",
  "deleteSelectionBtn",
  "silenceSelectionBtn"
].forEach(id => {
  $(id).addEventListener("click", () => {
    alert(
      "Precise waveform selection editing is the next development stage."
    );
  });
});

/* ==========================================
   INITIAL STATE
========================================== */

drawTracks();
drawMixer();
updatePlayhead();

setAudioStatus("Audio Engine Ready");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => console.log("Service worker:", error));
  });
}

/* ==========================================
   NEW FEATURE NAVIGATION + VOICE CAPTURE
========================================== */
document.querySelectorAll('.feature-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.feature-tab').forEach(item => item.classList.remove('active'));
    document.querySelectorAll('.feature-page').forEach(page => page.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(tab.dataset.feature)?.classList.add('active');
  });
});

const voiceDuration = document.getElementById('recordDuration');
const voiceClock = document.getElementById('recordClock');
const voiceStatus = document.getElementById('recordStatus');
const startVoiceBtn = document.getElementById('startVoiceRecord');
const stopVoiceBtn = document.getElementById('stopVoiceRecord');
const voicePreview = document.getElementById('voicePreview');
const voiceDownload = document.getElementById('downloadVoiceSample');
let voiceRecorder = null;
let voiceStream = null;
let voiceChunks = [];
let voiceStartedAt = 0;
let voiceTimer = null;
let voiceStopTimer = null;
let voiceBlobUrl = null;

function showVoiceTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  voiceClock.textContent = `${String(Math.floor(safe / 60)).padStart(2,'0')}:${String(safe % 60).padStart(2,'0')}`;
}
function finishVoiceRecording() {
  if (voiceRecorder && voiceRecorder.state !== 'inactive') voiceRecorder.stop();
  clearInterval(voiceTimer);
  clearTimeout(voiceStopTimer);
  if (voiceStream) voiceStream.getTracks().forEach(track => track.stop());
  voiceStream = null;
  startVoiceBtn.disabled = false;
  stopVoiceBtn.disabled = true;
}
startVoiceBtn?.addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    voiceStatus.textContent = 'This browser cannot record audio here. Open the installed studio over HTTPS and try again.';
    return;
  }
  try {
    voiceStream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    voiceChunks = [];
    const mime = ['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
    voiceRecorder = new MediaRecorder(voiceStream, mime ? {mimeType:mime} : undefined);
    voiceRecorder.ondataavailable = event => { if (event.data?.size) voiceChunks.push(event.data); };
    voiceRecorder.onstop = async () => {
      const blob = new Blob(voiceChunks, {type:voiceRecorder.mimeType || 'audio/webm'});
      if (voiceBlobUrl) URL.revokeObjectURL(voiceBlobUrl);
      voiceBlobUrl = URL.createObjectURL(blob);
      voicePreview.src = voiceBlobUrl;
      voicePreview.hidden = false;
      voiceDownload.href = voiceBlobUrl;
      voiceDownload.download = `fosky-raw-voice.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
      voiceDownload.hidden = false;
      const profileName = `My Voice (${new Date().toLocaleDateString()})`;
      const profileId = 'fosky-personal-voice';
      const voiceSelect = document.getElementById('songVoiceSelect');
      voiceSelect.innerHTML = `<option value="">Select a voice profile</option><option value="${profileId}">${profileName} — sample recorded</option>`;
      voiceSelect.value = profileId;
      document.getElementById('voiceProfileStatus').textContent = `Voice sample captured (${Math.round(blob.size/1024)} KB). Selected for this song. This is a reference sample, not yet a trained AI voice model.`;
      voiceStatus.textContent = 'Voice sample recorded and selected. Keep a copy using Download voice sample. AI voice training still requires a connected provider.';
      try { await saveVoiceSample(blob, profileName); } catch (e) { voiceStatus.textContent += ' Browser storage was unavailable; download a backup copy.'; }
    };
    voiceRecorder.start(250);
    voiceStartedAt = Date.now();
    const limit = Number(voiceDuration.value);
    startVoiceBtn.disabled = true;
    stopVoiceBtn.disabled = false;
    voiceStatus.textContent = 'Recording in progress. Keep speaking naturally.';
    showVoiceTime(0);
    voiceTimer = setInterval(() => showVoiceTime((Date.now()-voiceStartedAt)/1000), 200);
    voiceStopTimer = setTimeout(finishVoiceRecording, limit*1000);
  } catch (error) {
    voiceStatus.textContent = error.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow microphone access in your browser settings and try again.' : `Could not start recording: ${error.message}`;
  }
});
stopVoiceBtn?.addEventListener('click', finishVoiceRecording);


// Persist the user's own voice reference locally in this browser (never uploaded here).
function openVoiceDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('fosky-studio-private', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('voiceSamples');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function saveVoiceSample(blob, name) {
  const db = await openVoiceDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('voiceSamples', 'readwrite');
    tx.objectStore('voiceSamples').put({blob, name, savedAt: Date.now()}, 'personal');
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
  db.close();
}
async function restoreVoiceSample() {
  try {
    const db = await openVoiceDB();
    const item = await new Promise((resolve, reject) => {
      const req = db.transaction('voiceSamples').objectStore('voiceSamples').get('personal');
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
    db.close();
    if (!item?.blob) return;
    if (voiceBlobUrl) URL.revokeObjectURL(voiceBlobUrl);
    voiceBlobUrl = URL.createObjectURL(item.blob);
    voicePreview.src = voiceBlobUrl; voicePreview.hidden = false;
    voiceDownload.href = voiceBlobUrl; voiceDownload.hidden = false;
    voiceDownload.download = `fosky-voice-reference.${item.blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    const select = document.getElementById('songVoiceSelect');
    select.innerHTML = `<option value="">Select a voice profile</option><option value="fosky-personal-voice">${item.name || 'My Voice'} — saved sample</option>`;
    document.getElementById('voiceProfileStatus').textContent = 'Your voice reference is saved in this browser. It is not yet a trained AI voice model.';
  } catch (e) { console.warn('Could not restore local voice sample', e); }
}
restoreVoiceSample();

const songAudioUpload = document.getElementById('songAudioUpload');
songAudioUpload?.addEventListener('change', event => {
  const file = event.target.files?.[0];
  document.getElementById('songAudioInfo').textContent = file ? `${file.name} • ${(file.size/1024/1024).toFixed(2)} MB` : 'No audio reference added';
});
const lyricsEditor = document.getElementById('songLyrics');
lyricsEditor?.addEventListener('input', () => { document.getElementById('lyricsCount').textContent = `${lyricsEditor.value.length} characters`; });
document.getElementById('lyricsFocusBtn')?.addEventListener('click', () => lyricsEditor.focus());
document.getElementById('stylesFocusBtn')?.addEventListener('click', () => document.getElementById('songStyles').focus());
const creationMode = document.getElementById('creationMode');
creationMode?.addEventListener('change', () => {
  const raw = creationMode.value === 'raw-vocal';
  document.getElementById('creationModeNote').textContent = raw
    ? 'Raw Vocal Only creates a dry vocal performance from your lyrics, selected personal voice and uploaded beat. You download the vocal and master it yourself. Upload your beat using Audio above.'
    : 'Full Song creates a complete song with vocals and production when an AI provider is connected.';
  document.getElementById('prepareSongBtn').innerHTML = raw ? '✦ &nbsp; Create Raw Vocal' : '✦ &nbsp; Create';
});

document.getElementById('prepareSongBtn')?.addEventListener('click', () => {
  const lyrics = lyricsEditor.value.trim();
  const voice = document.getElementById('songVoiceSelect').value;
  const mode = creationMode.value;
  const audioFile = songAudioUpload.files?.[0];
  const status = document.getElementById('songBriefStatus');
  if (!lyrics) { status.textContent = 'Add your lyrics first. The AI will use these lyrics to create your song.'; lyricsEditor.focus(); return; }
  if (!voice) { status.textContent = 'Record and select your personal voice profile first, or choose another supported voice when the AI provider is connected.'; return; }
  if (mode === 'raw-vocal' && !audioFile) { status.textContent = 'For Raw Vocal Only, upload your beat/instrumental using the Audio button first.'; return; }
  const brief = `FOSKY STUDIO — ${mode === 'raw-vocal' ? 'RAW VOCAL ONLY' : 'FULL SONG'}\n\nLyrics:\n${lyrics}\n\nStyles: ${document.getElementById('songStyles').value || 'Not specified'}\nDirection: ${document.getElementById('songIdea').value || 'Not specified'}\nGenre: ${document.getElementById('songGenre').value}\nMood: ${document.getElementById('songMood').value}\nSong type: ${document.getElementById('songType').value}\nVocal delivery: ${document.getElementById('songDelivery').value}\nVoice profile: ${voice}\nAudio reference / beat: ${audioFile?.name || 'None'}\n\nStatus: Prepared for secure AI provider integration. No audio generated.`;
  const output = document.getElementById('songBrief'); output.textContent = brief; output.hidden = false;
  status.textContent = mode === 'raw-vocal'
    ? 'Your lyrics, beat, styles and personal voice selection are ready. The voice-generation provider is not connected yet, so no raw vocal has been generated.'
    : 'Your lyrics, styles and personal voice selection are ready. The AI song and voice provider is not connected yet, so no song has been generated.';
});

document.getElementById('masterUpload')?.addEventListener('change', event => {
  const file = event.target.files?.[0];
  document.getElementById('masterFileInfo').textContent = file ? `${file.name} • ${(file.size/1024/1024).toFixed(2)} MB` : 'No audio selected.';
});
document.getElementById('prepareMasterBtn')?.addEventListener('click', () => {
  const file = document.getElementById('masterUpload').files?.[0];
  document.getElementById('masterStatus').textContent = file ? `${file.name} is selected. The mastering provider still needs to be connected before processing can begin.` : 'Choose an audio file first.';
});

/* ==========================================
   VOCAL REMOVER — STEM SEPARATION HANDOFF
   Processing is intentionally not simulated.
   Secure backend contract: POST /api/stems/separate
========================================== */
const stemUpload = $("stemUpload");
const stemFileInfo = $("stemFileInfo");
const stemStatus = $("stemStatus");
const separateStemsBtn = $("separateStemsBtn");
let selectedStemFile = null;
let stemResultUrls = [];

stemUpload?.addEventListener("change", event => {
  selectedStemFile = event.target.files?.[0] || null;
  if (!selectedStemFile) {
    stemFileInfo.textContent = "No song selected.";
    separateStemsBtn.disabled = true;
    stemStatus.textContent = "Choose an audio file to prepare your separation.";
    return;
  }
  const maxBytes = 150 * 1024 * 1024;
  if (!selectedStemFile.type.startsWith("audio/")) {
    selectedStemFile = null;
    stemUpload.value = "";
    stemFileInfo.textContent = "That file is not recognized as audio.";
    separateStemsBtn.disabled = true;
    return;
  }
  if (selectedStemFile.size > maxBytes) {
    selectedStemFile = null;
    stemUpload.value = "";
    stemFileInfo.textContent = "File is too large. Choose an audio file under 150 MB.";
    separateStemsBtn.disabled = true;
    return;
  }
  stemFileInfo.textContent = `${selectedStemFile.name} • ${(selectedStemFile.size / 1024 / 1024).toFixed(2)} MB`;
  separateStemsBtn.disabled = false;
  stemStatus.textContent = "Song selected. The app is ready for the secure stem-separation service, which is not connected yet.";
});

separateStemsBtn?.addEventListener("click", async () => {
  if (!selectedStemFile) {
    stemStatus.textContent = "Choose your original song first.";
    return;
  }
  // Do not send private audio to an unconfigured or guessed third-party URL.
  // The production backend will be configured after the provider is selected.
  stemStatus.textContent = "Your song is ready, but separation cannot start yet: the secure AI stem-separation backend has not been connected. No audio has been uploaded.";
});

window.addEventListener("beforeunload", () => {
  stemResultUrls.forEach(url => URL.revokeObjectURL(url));
});
