/* FOSKY STUDIO — local audio engine foundation */
const $ = id => document.getElementById(id);
let audioCtx, masterInput, masterGain, lowEQ, midEQ, highEQ, compressor, limiter, analyser;
let tracks = [], mediaRecorder, recordedChunks = [], recordingStream, masterBypassed = false;
let startedAt = 0, timerId = null;

function initAudio(){
  if(audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterInput = audioCtx.createGain();
  lowEQ = audioCtx.createBiquadFilter(); lowEQ.type='lowshelf'; lowEQ.frequency.value=120;
  midEQ = audioCtx.createBiquadFilter(); midEQ.type='peaking'; midEQ.frequency.value=2500; midEQ.Q.value=0.8;
  highEQ = audioCtx.createBiquadFilter(); highEQ.type='highshelf'; highEQ.frequency.value=9000;
  compressor = audioCtx.createDynamicsCompressor();
  limiter = audioCtx.createDynamicsCompressor(); limiter.threshold.value=-1; limiter.knee.value=0; limiter.ratio.value=20; limiter.attack.value=.001; limiter.release.value=.08;
  masterGain = audioCtx.createGain();
  analyser = audioCtx.createAnalyser(); analyser.fftSize=2048;
  masterInput.connect(lowEQ); lowEQ.connect(midEQ); midEQ.connect(highEQ); highEQ.connect(compressor); compressor.connect(limiter); limiter.connect(masterGain); masterGain.connect(analyser); analyser.connect(audioCtx.destination);
  requestAnimationFrame(meterLoop);
}

function trackAudible(t){
  const hasSolo=tracks.some(x=>x.solo);
  return !t.muted&&(!hasSolo||t.solo);
}

function refreshTrackLevels(){
  tracks.forEach(t=>{
    if(t.node)t.node.gain.value=trackAudible(t)?t.gain:0;
  });
}

function drawTracks(){
  const list=$('trackList');
  if(!tracks.length){
    list.innerHTML='<div class="empty"><div class="empty-icon">♫</div><b>Your session is empty</b><p>Import audio files to create your first multitrack session.</p></div>';
    return;
  }
  list.innerHTML='';
  tracks.forEach((t,i)=>{
    const el=document.createElement('div');
    el.className='track';

    const name=document.createElement('div');
    name.innerHTML=`<div class="track-name"></div><div class="track-meta">${formatTime(t.buffer.duration)} • AUDIO</div>`;
    name.querySelector('.track-name').textContent=t.name;

    const wave=document.createElement('div');
    wave.className='wave';
    wave.title='Audio clip loaded';
    const position=document.createElement('label');
position.innerHTML=`START POSITION <output>${(t.offset||0).toFixed(1)}s</output>`;

const offset=document.createElement('input');
offset.type='range';
offset.min=0;
offset.max=120;
offset.step=.1;
offset.value=t.offset||0;

offset.addEventListener('input',()=>{
  t.offset=+offset.value;
  position.querySelector('output').textContent=t.offset.toFixed(1)+'s';
});

position.append(offset);

    const vol=document.createElement('label');
    vol.innerHTML=`VOLUME <output>${Math.round(t.gain*100)}%</output>`;
    const range=document.createElement('input');
    range.type='range';
    range.min=0;
    range.max=1.5;
    range.step=.01;
    range.value=t.gain;
    range.addEventListener('input',()=>{
      t.gain=+range.value;
      vol.querySelector('output').textContent=Math.round(t.gain*100)+'%';
      refreshTrackLevels();
    });
    vol.append(range);

    const pan=document.createElement('label');
    pan.innerHTML=`PAN <output>${Math.round(t.pan*100)}</output>`;
    const p=document.createElement('input');
    p.type='range';
    p.min=-1;
    p.max=1;
    p.step=.01;
    p.value=t.pan;
    p.addEventListener('input',()=>{
      t.pan=+p.value;
      pan.querySelector('output').textContent=Math.round(t.pan*100);
      if(t.panner)t.panner.pan.value=t.pan;
    });
    pan.append(p);

    const actions=document.createElement('div');

    const solo=document.createElement('button');
    solo.className='outline';
    solo.textContent=t.solo?'Solo ON':'Solo';
    solo.onclick=()=>{
      t.solo=!t.solo;
      solo.textContent=t.solo?'Solo ON':'Solo';
      refreshTrackLevels();
    };

    const mute=document.createElement('button');
    mute.className='outline';
    mute.textContent=t.muted?'Unmute':'Mute';
    mute.onclick=()=>{
      t.muted=!t.muted;
      mute.textContent=t.muted?'Unmute':'Mute';
      refreshTrackLevels();
    };

    const del=document.createElement('button');
    del.className='outline';
    del.textContent='×';
    del.title='Remove track';
    del.onclick=()=>{
      stopTrack(t);
      tracks=tracks.filter(x=>x!==t);
      drawTracks();
      refreshTrackLevels();
    };

    actions.append(solo,mute,del);
    el.append(name,wave,position,vol,pan,actions);
    list.append(el);
  });
}

function stopTrack(t){if(t.source){try{t.source.stop()}catch{}t.source.disconnect();t.source=null}}
$('audioFiles').addEventListener('change',async e=>{
  initAudio(); if(audioCtx.state==='suspended') await audioCtx.resume();
  for(const file of e.target.files){try{const buffer=await audioCtx.decodeAudioData(await file.arrayBuffer());tracks.push({name:file.name,buffer,gain:1,pan:0,muted:false,source:null,node:null,panner:null})}catch(err){alert(`Could not decode ${file.name}. Try WAV, MP3, M4A or another browser-supported audio format.`)}}
  drawTracks();e.target.value='';
});
function playMix(){
  initAudio();audioCtx.resume();stopMix();const now=audioCtx.currentTime;
  tracks.forEach(t=>{const src=audioCtx.createBufferSource(),g=audioCtx.createGain(),p=audioCtx.createStereoPanner();src.buffer=t.buffer;g.gain.value=trackAudible(t)?t.gain:0;p.pan.value=t.pan;src.connect(g);g.connect(p);p.connect(masterInput);src.start(now+(t.offset||0));t.source=src;t.node=g;t.panner=p;src.onended=()=>{t.source=null}});
  startedAt=Date.now();clearInterval(timerId);timerId=setInterval(()=>{$('transportTime').textContent=formatTime((Date.now()-startedAt)/1000)},250);
}
function stopMix(){tracks.forEach(stopTrack);clearInterval(timerId)}
$('playAll').onclick=playMix;$('stopAll').onclick=()=>{stopMix();$('transportTime').textContent='00:00'};
const bindings=[['lowGain','lowVal','dB',v=>{if(lowEQ)lowEQ.gain.value=v}],['midGain','midVal','dB',v=>{if(midEQ)midEQ.gain.value=v}],['highGain','highVal','dB',v=>{if(highEQ)highEQ.gain.value=v}],['threshold','thresholdVal','dB',v=>{if(compressor)compressor.threshold.value=v}],['ratio','ratioVal',':1',v=>{if(compressor)compressor.ratio.value=v}],['attack','attackVal',' ms',v=>{if(compressor)compressor.attack.value=v/1000}],['release','releaseVal',' ms',v=>{if(compressor)compressor.release.value=v/1000}],['width','widthVal','%',()=>{}],['ceiling','ceilingVal',' dB',v=>{if(limiter)limiter.threshold.value=v}]];
bindings.forEach(([id,out,suffix,fn])=>$(id).addEventListener('input',e=>{const v=+e.target.value;$(out).textContent=(id==='ratio'?v+suffix:v+suffix);fn(v)}));
['eqEnabled','compEnabled','limiterEnabled'].forEach(id=>$(id).addEventListener('change',()=>{
  if(!audioCtx)return;
  lowEQ.gain.value=$('eqEnabled').checked?+$('lowGain').value:0;midEQ.gain.value=$('eqEnabled').checked?+$('midGain').value:0;highEQ.gain.value=$('eqEnabled').checked?+$('highGain').value:0;
  compressor.threshold.value=$('compEnabled').checked?+$('threshold').value:0;compressor.ratio.value=$('compEnabled').checked?+$('ratio').value:1;
  limiter.threshold.value=$('limiterEnabled').checked?+$('ceiling').value:0;limiter.ratio.value=$('limiterEnabled').checked?20:1;
}));
$('masterBypass').onclick=()=>{masterBypassed=!masterBypassed;if(!audioCtx)return;masterGain.gain.value=masterBypassed?0:1;$('masterBypass').textContent=masterBypassed?'Enable master chain':'Bypass master chain'};
function meterLoop(){if(analyser){const data=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(data);let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x-128)/128);const db=peak?20*Math.log10(peak):-60;$('peakReadout').textContent=db.toFixed(1)+' dBFS';$('peakBar').style.width=Math.max(0,Math.min(100,(db+60)/60*100))+'%'}requestAnimationFrame(meterLoop)}
$('recordBtn').onclick=async()=>{
  try{
    if(mediaRecorder&&mediaRecorder.state==='recording'){mediaRecorder.stop();$('recordBtn').textContent='● Start recording';$('recordStatus').textContent='Finishing recording…';return}
    recordingStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    mediaRecorder=new MediaRecorder(recordingStream);recordedChunks=[];
    mediaRecorder.ondataavailable=e=>{if(e.data.size)recordedChunks.push(e.data)};
    mediaRecorder.onstop=async()=>{const blob=new Blob(recordedChunks,{type:mediaRecorder.mimeType||'audio/webm'});const file=new File([blob],`FOSKY-Vocal-${Date.now()}.webm`,{type:blob.type});const buffer=await audioCtx.decodeAudioData(await file.arrayBuffer());tracks.push({name:file.name,buffer,gain:1,pan:0,muted:false,source:null,node:null,panner:null});drawTracks();recordingStream.getTracks().forEach(t=>t.stop());$('recordStatus').textContent='Recording added to session'};
    mediaRecorder.start();$('recordBtn').textContent='■ Stop recording';$('recordStatus').textContent='Recording…';
  }catch(e){$('recordStatus').textContent='Microphone unavailable. Use HTTPS and allow microphone access.'}
};
$('inputDevice').addEventListener('change',()=>{});
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab,.panel').forEach(x=>x.classList.remove('active'));b.classList.add('active');$(b.dataset.panel).classList.add('active')});
function projectData(){return {version:1,name:$('projectName').value,tracks:tracks.map(t=>({name:t.name,gain:t.gain,pan:t.pan,muted:t.muted,buffer:t.buffer}))}}
$('saveProject').onclick=async()=>{
  if(!tracks.length){alert('Import or record at least one track before saving.');return}
const data=projectData();
const payload={version:1,name:data.name,tracks:[]};

for(const t of tracks){
  const wav=encodeWav(t.buffer);
  payload.tracks.push({
    name:t.name,
    gain:t.gain,
    pan:t.pan,
    muted:t.muted,
    offset:t.offset||0,
    data:Array.from(new Uint8Array(await wav.arrayBuffer()))
  });
}

const blob=new Blob([JSON.stringify(payload)],{type:'application/json'});
download(blob,(data.name||'fosky-project').replace(/[^\w-]+/g,'_')+'.foskyproject');
};
function encodeWav(buffer){
  const channels=buffer.numberOfChannels,samples=buffer.length,rate=buffer.sampleRate,bits=16,block=channels*bits/8;
  const out=new ArrayBuffer(44+samples*block),v=new DataView(out);let o=0;
  const str=s=>{for(let i=0;i<s.length;i++)v.setUint8(o++,s.charCodeAt(i))};
  str('RIFF');v.setUint32(o,36+samples*block,true);o+=4;str('WAVE');str('fmt ');v.setUint32(o,16,true);o+=4;v.setUint16(o,1,true);o+=2;v.setUint16(o,channels,true);o+=2;v.setUint32(o,rate,true);o+=4;v.setUint32(o,rate*block,true);o+=4;v.setUint16(o,block,true);o+=2;v.setUint16(o,bits,true);o+=2;str('data');v.setUint32(o,samples*block,true);o+=4;
  const ch=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  for(let i=0;i<samples;i++)for(let c=0;c<channels;c++){let s=Math.max(-1,Math.min(1,ch[c][i]));v.setInt16(o,s<0?s*32768:s*32767,true);o+=2}
  return new Blob([out],{type:'audio/wav'});
}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}

$('renderWav').onclick=()=>{
  if(!tracks.length){
    $('exportStatus').textContent='Import audio tracks before rendering.';
    return;
  }

  const rate=tracks[0].buffer.sampleRate;
  const channels=2;

  const length=Math.max(...tracks.map(t=>
    Math.ceil((t.offset||0)*rate)+t.buffer.length
  ));

  const offline=new OfflineAudioContext(channels,length,rate);

  const sum=offline.createGain();
  sum.connect(offline.destination);

  tracks.forEach(t=>{
    if(!trackAudible(t))return;

    const src=offline.createBufferSource();
    const g=offline.createGain();
    const p=offline.createStereoPanner();

    src.buffer=t.buffer;
    g.gain.value=t.gain;
    p.pan.value=t.pan;

    src.connect(g);
    g.connect(p);
    p.connect(sum);

    src.start(t.offset||0);
  });

  $('exportStatus').textContent='Rendering WAV…';

  offline.startRendering().then(buf=>{
    download(
      encodeWav(buf),
      ($('projectName').value||'FOSKY-Mix').replace(/[^\w-]+/g,'_')+'.wav'
    );
    $('exportStatus').textContent='WAV mixdown rendered (16-bit PCM).';
  }).catch(e=>{
    $('exportStatus').textContent='Render failed: '+e.message;
  });
};

$('exportMix').onclick=()=>$('renderWav').click();
$('offlineStatus').textContent=navigator.onLine?'● LOCAL ENGINE':'● OFFLINE MODE';
window.addEventListener('online',()=>$('offlineStatus').textContent='● LOCAL ENGINE');window.addEventListener('offline',()=>$('offlineStatus').textContent='● OFFLINE MODE');
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
