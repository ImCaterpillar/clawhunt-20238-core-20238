// ui.js — Timeline ruler, transport buttons, inspector controls, localStorage persistence, meters
import { DURATION_MS, SECTIONS, TIMELINE_TRACKS, formatTimecode, getSectionAt, BEAT_MS } from './timeline.js';
import { sampleAudioAt } from './audio_data.js';

const STORAGE_KEY = 'pulseforge_12455_state_v1';

export function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function savePersistedState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* ignore quota or private mode */ }
}

export function drawTimelineRuler(canvas, currentMs, customBookmarks) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, W, H);

  // Section bands at top
  const bandH = 16;
  for (const s of SECTIONS) {
    const x0 = (s.startMs / DURATION_MS) * W;
    const w = ((s.endMs - s.startMs) / DURATION_MS) * W;
    const colors = { intro: '#3b2a6d', drop1: '#6d251b', break: '#14475e', drop2: '#145a44' };
    ctx.fillStyle = colors[s.id];
    ctx.fillRect(x0 + 1, 0, w - 2, bandH);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '10px sans-serif';
    ctx.fillText(s.name.split(' · ')[1] || s.name, x0 + 5, 11.5);
  }

  // Mini audio energy waveform strip under section bands
  ctx.fillStyle = 'rgba(139,92,246,0.45)';
  for (let x = 0; x < W; x += 3) {
    const ms = (x / W) * DURATION_MS;
    const a = sampleAudioAt(ms);
    const h = a.bass * 10;
    ctx.fillRect(x, 18, 2, h);
  }

  // Beat tick marks + second ruler numbers
  ctx.strokeStyle = 'rgba(148,163,184,0.28)';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '9px monospace';
  for (let ms = 0; ms <= DURATION_MS; ms += BEAT_MS / 2) {
    const x = (ms / DURATION_MS) * W;
    const isBeat = Math.abs(ms % BEAT_MS) < 1;
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, isBeat ? 36 : 33);
    ctx.stroke();
  }
  for (let sec = 0; sec <= 20; sec++) {
    const x = (sec * 1000 / DURATION_MS) * W;
    ctx.fillText(`${sec}s`, Math.min(W - 16, x + 2), 40);
  }

  // Keyframe track lanes (3 compact lanes at y=44, 52, 60)
  TIMELINE_TRACKS.forEach((tr, idx) => {
    const y = 46 + idx * 6.5;
    ctx.fillStyle = tr.color;
    for (const k of tr.keys) {
      const x = (k.ms / DURATION_MS) * W;
      ctx.beginPath();
      ctx.moveTo(x, y - 3);
      ctx.lineTo(x + 3.5, y);
      ctx.lineTo(x, y + 3);
      ctx.lineTo(x - 3.5, y);
      ctx.closePath();
      ctx.fill();
    }
  });

  // Custom bookmarks (cyan triangles)
  ctx.fillStyle = '#22d3ee';
  for (const bm of customBookmarks) {
    const x = (bm.ms / DURATION_MS) * W;
    ctx.beginPath();
    ctx.moveTo(x, 28); ctx.lineTo(x - 4, 20); ctx.lineTo(x + 4, 20);
    ctx.closePath(); ctx.fill();
  }
}

export function renderBookmarkFlags(layerEl, customBookmarks, onJump) {
  layerEl.innerHTML = '';
  for (const bm of customBookmarks) {
    const el = document.createElement('div');
    el.className = 'bm-flag';
    el.style.left = `${(bm.ms / DURATION_MS) * 100}%`;
    el.title = bm.label;
    layerEl.appendChild(el);
  }
  const box = document.getElementById('customBookmarks');
  if (box) {
    box.innerHTML = '';
    customBookmarks.forEach((bm, i) => {
      const b = document.createElement('button');
      b.className = 'btn small';
      b.textContent = `书签${i + 1} ${(bm.ms / 1000).toFixed(1)}s`;
      b.onclick = () => onJump(bm.ms);
      box.appendChild(b);
    });
  }
}

export function initUI({ clock, params, onRender, onParamsChange }) {
  const $ = (id) => document.getElementById(id);
  const btnPlay = $('btnPlay');
  const seekSlider = $('seekSlider');
  const speedSelect = $('speedSelect');
  const paletteSelect = $('paletteSelect');
  const persisted = loadPersistedState();
  let customBookmarks = persisted?.bookmarks || [{ ms: 4000, label: 'Drop 1' }, { ms: 14000, label: 'Drop 2' }];
  let audioEl = null;
  let audioEnabled = false;

  if (persisted?.params) {
    Object.assign(params, persisted.params);
    for (const id of ['sensitivity', 'density', 'zoomAmt', 'bloom']) {
      if (persisted.params[id] !== undefined) {
        $(id).value = persisted.params[id];
      }
    }
    for (const id of ['showWaveform', 'showRing', 'showTypography']) {
      if (persisted.params[id] !== undefined) $(id).checked = persisted.params[id];
    }
    paletteSelect.value = params.palette === 'auto' ? 'nebula' : params.palette;
  }

  function persist() {
    savePersistedState({ params, bookmarks: customBookmarks, speed: clock.speed, loop: clock.loop });
  }

  function syncPlayButton() {
    btnPlay.textContent = clock.playing ? '⏸ 暂停' : '▶ 播放';
    btnPlay.classList.toggle('active', clock.playing);
    $('playStateDot').classList.toggle('playing', clock.playing);
    $('playStateText').textContent = clock.playing ? `PLAYING @ ${clock.speed}x` : 'READY / PAUSED';
    $('btnLoop').classList.toggle('active', clock.loop);
    $('btnLoop').setAttribute('aria-pressed', String(clock.loop));
  }

  function updateOutputs() {
    $('outSensitivity').textContent = Number(params.sensitivity).toFixed(2);
    $('outDensity').textContent = String(Math.round(params.density));
    $('outZoomAmt').textContent = Number(params.zoomAmt).toFixed(2);
    $('outBloom').textContent = Number(params.bloom).toFixed(2);
  }

  function updateMeters(info) {
    const b = Math.min(100, Math.round(info.audio.bass * 100));
    const m = Math.min(100, Math.round(info.audio.mid * 100));
    const t = Math.min(100, Math.round(info.audio.treble * 100));
    $('meterBass').style.width = `${b}%`; $('valBass').textContent = `${b}%`;
    $('meterMid').style.width = `${m}%`; $('valMid').textContent = `${m}%`;
    $('meterTreb').style.width = `${t}%`; $('valTreb').textContent = `${t}%`;
    $('timecode').textContent = formatTimecode(clock.currentMs);
    $('sectionLabel').textContent = info.section.name;
    $('beatLabel').textContent = `${(info.beat.beat % 48) + 1} / 48`;
    $('chordLabel').textContent = info.audio.chord;
    $('hudMeta').textContent = `ZOOM ${info.cam.zoom.toFixed(2)}x · PARTICLES ${params.density} · ${palShort(paletteSelect.value)}`;
    const pct = (clock.currentMs / DURATION_MS) * 100;
    $('playhead').style.left = `${pct}%`;
    if (document.activeElement !== seekSlider) seekSlider.value = String(Math.round(clock.currentMs));
  }

  function palShort(v) { return (v || 'nebula').toUpperCase(); }

  btnPlay.addEventListener('click', () => {
    clock.toggle(performance.now());
    syncPlayButton();
    onRender();
  });
  $('btnStop').addEventListener('click', () => {
    clock.pause(); clock.seek(0); syncPlayButton(); onRender(); persist();
  });
  $('btnPrevFrame').addEventListener('click', () => { clock.stepFrames(-1); syncPlayButton(); onRender(); });
  $('btnNextFrame').addEventListener('click', () => { clock.stepFrames(1); syncPlayButton(); onRender(); });
  $('btnLoop').addEventListener('click', () => { clock.loop = !clock.loop; syncPlayButton(); persist(); });

  speedSelect.addEventListener('change', () => {
    clock.speed = Number(speedSelect.value);
    syncPlayButton(); persist();
  });

  seekSlider.addEventListener('input', () => {
    clock.seek(Number(seekSlider.value));
    onRender();
  });

  document.querySelectorAll('.bookmark-jump').forEach((btn) => {
    btn.addEventListener('click', () => {
      clock.seek(Number(btn.dataset.ms));
      onRender();
    });
  });

  paletteSelect.addEventListener('change', () => {
    params.palette = paletteSelect.value;
    onParamsChange(); persist(); onRender();
  });

  const rangeMap = [
    ['sensitivity', parseFloat], ['density', Number], ['zoomAmt', parseFloat], ['bloom', parseFloat],
  ];
  rangeMap.forEach(([id, conv]) => {
    $(id).addEventListener('input', (e) => {
      params[id] = conv(e.target.value);
      updateOutputs(); onParamsChange(); onRender(); persist();
    });
  });

  [['showWaveform', 'showWaveform'], ['showRing', 'showRing'], ['showTypography', 'showTypography']].forEach(([id, key]) => {
    $(id).addEventListener('change', (e) => { params[key] = e.target.checked; onRender(); persist(); });
  });

  $('btnResetParams').addEventListener('click', () => {
    Object.assign(params, { palette: 'nebula', sensitivity: 1.2, density: 900, zoomAmt: 0.35, bloom: 0.65, showWaveform: true, showRing: true, showTypography: true });
    $('sensitivity').value = 1.2; $('density').value = 900; $('zoomAmt').value = 0.35; $('bloom').value = 0.65;
    $('showWaveform').checked = true; $('showRing').checked = true; $('showTypography').checked = true;
    paletteSelect.value = 'nebula';
    updateOutputs(); onRender(); persist();
  });

  $('btnSnapshot').addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = `pulseforge_${Math.round(clock.currentMs)}ms.png`;
    link.href = $('stageCanvas').toDataURL('image/png');
    link.click();
  });

  $('btnAddBookmark').addEventListener('click', () => {
    customBookmarks.push({ ms: Math.round(clock.currentMs), label: `Bookmark ${customBookmarks.length + 1}` });
    drawTimelineRuler($('rulerCanvas'), clock.currentMs, customBookmarks);
    renderBookmarkFlags($('bookmarkLayer'), customBookmarks, (ms) => { clock.seek(ms); onRender(); });
    persist();
  });

  $('btnAudio').addEventListener('click', () => {
    if (!audioEl) {
      audioEl = new Audio('../01_task_and_materials/pulse_144bpm_original.wav');
      audioEl.loop = true;
    }
    audioEnabled = !audioEnabled;
    if (audioEnabled) {
      audioEl.currentTime = (clock.currentMs / 1000) % 20;
      audioEl.playbackRate = clock.speed;
      audioEl.play().catch(() => {});
      $('btnAudio').textContent = '🔊 音频监听开';
      $('btnAudio').classList.add('active');
    } else {
      audioEl.pause();
      $('btnAudio').textContent = '🔇 音频监听关';
      $('btnAudio').classList.remove('active');
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); clock.toggle(performance.now()); syncPlayButton(); }
    if (e.code === 'ArrowLeft') { e.preventDefault(); clock.stepFrames(-1); syncPlayButton(); onRender(); }
    if (e.code === 'ArrowRight') { e.preventDefault(); clock.stepFrames(1); syncPlayButton(); onRender(); }
    if (e.code === 'KeyL') { clock.loop = !clock.loop; syncPlayButton(); }
    if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
      const idx = Number(e.code.slice(-1)) - 1;
      clock.seek(SECTIONS[idx].startMs);
      onRender();
    }
  });

  updateOutputs();
  speedSelect.value = String(clock.speed);
  syncPlayButton();
  drawTimelineRuler($('rulerCanvas'), clock.currentMs, customBookmarks);
  renderBookmarkFlags($('bookmarkLayer'), customBookmarks, (ms) => { clock.seek(ms); onRender(); });

  return { syncPlayButton, updateMeters, updateOutputs };
}
