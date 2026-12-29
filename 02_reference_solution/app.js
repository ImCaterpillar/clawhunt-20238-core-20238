/* PulseForge Studio — #03447 Aurora Pulse Music Visualization Workbench
 * Modular vanilla JS (offline, zero CDN).
 * Modules inside this bundle:
 *   1. Config & Palette Registry
 *   2. State Store + localStorage Persistence
 *   3. Deterministic PRNG & Seeded Scene Assets
 *   4. Web Audio Procedural Synth (Kick / Hat / Saw Bass + Analyser)
 *   5. Spectrum & Beat Envelope Model
 *   6. Canvas Visualizers (Orbit / Wave / Nebula + Grid + HUD)
 *   7. Transport, Speed, Cue Timeline & Keyboard Shortcuts
 *   8. Exporters (WebM via MediaRecorder, PNG via toBlob, Preset JSON)
 *   9. Deterministic Test Hook window.__renderAt(ms)
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Config & Palette Registry
  // ---------------------------------------------------------------------------
  const DURATION = 32;
  const BPM = 124;
  const BEAT_SEC = 60 / BPM;
  const SIXTEENTH = BEAT_SEC / 4;
  const BARS = 64;
  const STORAGE_KEY = 'pulseforge-studio-preset-v2';

  const PALETTES = {
    cyber: { a: '#00f0ff', b: '#7b2cff', c: '#ff2ea6', rgbA: [0, 240, 255], rgbB: [123, 44, 255] },
    solar: { a: '#ff6b1a', b: '#ffd166', c: '#ff2d55', rgbA: [255, 107, 26], rgbB: [255, 209, 102] },
    ultra: { a: '#b388ff', b: '#ff4dcb', c: '#64ffda', rgbA: [179, 136, 255], rgbB: [255, 77, 203] }
  };

  const SECTIONS = [
    { name: 'Intro', start: 0, end: 8, energy: 0.55, boost: 1.0 },
    { name: 'Build', start: 8, end: 16, energy: 0.78, boost: 1.08 },
    { name: 'Drop', start: 16, end: 28, energy: 1.0, boost: 1.25 },
    { name: 'Outro', start: 28, end: 32, energy: 0.72, boost: 1.0 }
  ];

  const CUES = [
    { label: 'Intro', time: 0 },
    { label: 'Build', time: 8 },
    { label: 'Drop', time: 16 },
    { label: 'Outro', time: 28 }
  ];

  const DEFAULTS = {
    mode: 'orbit',
    palette: 'cyber',
    bassGain: 1.4,
    particleCount: 140,
    flash: true,
    grid: true,
    hud: true,
    speed: 1
  };

  // ---------------------------------------------------------------------------
  // 2. State Store + localStorage Persistence
  // ---------------------------------------------------------------------------
  const state = Object.assign({}, DEFAULTS, {
    playing: false,
    time: 0,
    frames: 0,
    fps: 60,
    exportCount: 0,
    lastExportBytes: 0,
    lastExportMime: '',
    section: 'Intro'
  });

  function sanitizePreset(raw) {
    const out = Object.assign({}, DEFAULTS);
    if (!raw || typeof raw !== 'object') return out;
    if (['orbit', 'wave', 'nebula'].includes(raw.mode)) out.mode = raw.mode;
    if (PALETTES[raw.palette]) out.palette = raw.palette;
    const bg = Number(raw.bassGain);
    if (Number.isFinite(bg)) out.bassGain = Math.min(2.5, Math.max(0.5, bg));
    const pc = Number(raw.particleCount);
    if (Number.isFinite(pc)) out.particleCount = Math.round(Math.min(260, Math.max(40, pc)));
    out.flash = raw.flash !== undefined ? Boolean(raw.flash) : out.flash;
    out.grid = raw.grid !== undefined ? Boolean(raw.grid) : out.grid;
    out.hud = raw.hud !== undefined ? Boolean(raw.hud) : out.hud;
    const sp = Number(raw.speed);
    if ([0.5, 1, 1.5, 2].includes(sp)) out.speed = sp;
    return out;
  }

  function loadPersistedPreset() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULTS);
      return sanitizePreset(JSON.parse(raw));
    } catch (err) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function savePersistedPreset() {
    try {
      const payload = {
        mode: state.mode,
        palette: state.palette,
        bassGain: state.bassGain,
        particleCount: state.particleCount,
        flash: state.flash,
        grid: state.grid,
        hud: state.hud,
        speed: state.speed
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      return false;
    }
  }

  Object.assign(state, loadPersistedPreset());

  // ---------------------------------------------------------------------------
  // 3. Deterministic PRNG & Seeded Scene Assets
  // ---------------------------------------------------------------------------
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rng = mulberry32(3447);
  const stars = Array.from({ length: 300 }, () => ({
    ang: rng() * Math.PI * 2,
    rad: 60 + rng() * 520,
    speed: 0.15 + rng() * 0.9,
    size: 1 + rng() * 2.8,
    band: rng(),
    depth: 0.2 + rng() * 0.8
  }));

  const nebulaDust = Array.from({ length: 120 }, () => ({
    u: rng(),
    v: rng(),
    phase: rng() * Math.PI * 2,
    mag: 0.4 + rng() * 0.6
  }));

  const hexRgbaCache = new Map();
  function hexRgba(hex, a) {
    const alpha = Math.round(Math.max(0, Math.min(1, a)) * 1000) / 1000;
    const key = hex + ':' + alpha;
    const hit = hexRgbaCache.get(key);
    if (hit) return hit;
    const n = parseInt(hex.slice(1), 16);
    const val = `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
    hexRgbaCache.set(key, val);
    return val;
  }

  function sectionAt(t) {
    for (const s of SECTIONS) {
      if (t >= s.start && t < s.end) return s;
    }
    return SECTIONS[SECTIONS.length - 1];
  }

  // ---------------------------------------------------------------------------
  // 4. Web Audio Procedural Synth Engine
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  let master = null;
  let analyser = null;
  let freqData = null;
  let nextNoteTime = 0;
  let stepIndex = 0;
  let schedulerId = null;

  function initAudio() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    master = audioCtx.createGain();
    master.gain.value = 0.22;
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    master.connect(analyser);
    analyser.connect(audioCtx.destination);
  }

  function kick(t) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 0.3);
  }

  function hat(t, open) {
    const len = open ? 0.12 : 0.04;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * len), audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = audioCtx.createGain();
    g.gain.value = 0.16;
    src.connect(hp);
    hp.connect(g);
    g.connect(master);
    src.start(t);
  }

  function bassNote(t, midi) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    const f = audioCtx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(180, t + 0.18);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
    o.connect(f);
    f.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 0.22);
  }

  function scheduleAudio() {
    if (!audioCtx || !state.playing) return;
    const stepDur = SIXTEENTH / state.speed;
    while (nextNoteTime < audioCtx.currentTime + 0.1) {
      const s16 = ((stepIndex % 16) + 16) % 16;
      if (s16 % 4 === 0) kick(nextNoteTime);
      if (s16 % 2 === 0 || s16 === 7 || s16 === 15) hat(nextNoteTime, s16 === 14);
      const riff = [33, 33, 45, 33, 36, 36, 48, 31];
      if (s16 % 2 === 0) bassNote(nextNoteTime, riff[(s16 / 2) | 0]);
      nextNoteTime += stepDur;
      stepIndex++;
    }
  }

  function syncAudioClock() {
    if (state.playing && audioCtx) {
      nextNoteTime = audioCtx.currentTime + 0.03;
      stepIndex = Math.floor(state.time / (SIXTEENTH * state.speed));
    }
  }

  function startPlay() {
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (audioCtx) {
      syncAudioClock();
      clearInterval(schedulerId);
      schedulerId = setInterval(scheduleAudio, 25);
    }
    state.playing = true;
    document.getElementById('btn-play').textContent = '❚❚ 暂停';
    document.getElementById('audio-badge').textContent = 'SYNTH ENGINE LIVE';
  }

  function pausePlay() {
    state.playing = false;
    clearInterval(schedulerId);
    schedulerId = null;
    document.getElementById('btn-play').textContent = '▶ 播放';
    document.getElementById('audio-badge').textContent = 'AUDIO ENGINE READY';
  }

  function seek(t) {
    state.time = Math.max(0, Math.min(DURATION, Number(t) || 0));
    document.getElementById('seek').value = state.time;
    syncAudioClock();
  }

  function setSpeed(sp) {
    const val = Number(sp);
    if (![0.5, 1, 1.5, 2].includes(val)) return state.speed;
    state.speed = val;
    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === val);
    });
    syncAudioClock();
    savePersistedPreset();
    return state.speed;
  }

  // ---------------------------------------------------------------------------
  // 5. Spectrum & Beat Envelope Model
  // ---------------------------------------------------------------------------
  let currentBands = { bass: 0, mid: 0, treble: 0, kick: 0, bins: new Array(BARS).fill(0) };

  function computeBands(t) {
    const beatPhase = ((t / BEAT_SEC) % 1 + 1) % 1;
    const kickEnv = Math.pow(Math.max(0, 1 - beatPhase * 3.2), 2.2);
    const sec = sectionAt(t);
    const section = sec.energy;
    const dropBoost = sec.boost;
    const bins = new Array(BARS);
    for (let i = 0; i < BARS; i++) {
      const u = i / BARS;
      const shape = Math.exp(-u * 2.4) * 0.85 + 0.12;
      const osc = 0.5 + 0.5 * Math.sin(t * (4 + u * 18) + i * 0.73) * Math.cos(t * 2.1 - i * 0.31);
      const kickBand = i < 8 ? kickEnv * 0.6 : 0;
      bins[i] = Math.min(1, (shape * (0.38 + osc * 0.62) * section * dropBoost + kickBand) * (state.bassGain / 1.4) * 0.92);
    }
    const avg = (s, e) => bins.slice(s, e).reduce((a, b) => a + b, 0) / (e - s);
    currentBands = { bass: avg(0, 10), mid: avg(10, 38), treble: avg(38, BARS), kick: kickEnv, bins };
    return currentBands;
  }

  // ---------------------------------------------------------------------------
  // 6. Canvas Visualizers & Scene Composition
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  function drawGrid(t, kickEnv) {
    ctx.save();
    ctx.strokeStyle = hexRgba(PALETTES[state.palette].a, 0.12 + kickEnv * 0.12);
    ctx.lineWidth = 1;
    const horizon = H * 0.62;
    for (let i = -12; i <= 12; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * 30, horizon);
      ctx.lineTo(W / 2 + i * 210, H);
      ctx.stroke();
    }
    const offset = (t * 1.8) % 1;
    for (let r = 0; r < 10; r++) {
      const p = (r + offset) / 10;
      const y = horizon + Math.pow(p, 2.2) * (H - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawOrbit(t, b, pal, kickPulse) {
    const cx = W / 2;
    const cy = H / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    const baseR = 128 + b.bass * 32 + kickPulse * 18;
    for (let i = 0; i < BARS; i++) {
      const ang = (i / BARS) * Math.PI * 2 - Math.PI / 2 + t * 0.12;
      const len = 18 + b.bins[i] * 155;
      ctx.strokeStyle = i % 2 ? hexRgba(pal.a, 0.85) : hexRgba(pal.b, 0.88);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * baseR, Math.sin(ang) * baseR);
      ctx.lineTo(Math.cos(ang) * (baseR + len), Math.sin(ang) * (baseR + len));
      ctx.stroke();
    }
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.strokeStyle = hexRgba(k === 1 ? pal.c : pal.a, 0.35 + b.kick * 0.4 - k * 0.08);
      ctx.lineWidth = 2 + (2 - k);
      ctx.arc(0, 0, baseR * (0.42 + k * 0.2) + Math.sin(t * 3 + k) * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < state.particleCount; i++) {
      const s = stars[i];
      const rr = 170 + s.rad * 0.55 + b.bins[i % BARS] * 80;
      const a = s.ang + t * s.speed * 0.5;
      const x = Math.cos(a) * rr * 1.25;
      const y = Math.sin(a) * rr * 0.85;
      ctx.fillStyle = hexRgba(s.band > 0.5 ? pal.a : pal.b, 0.55);
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWave(t, b, pal) {
    const cx = W / 2;
    const cy = H / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let layer = 0; layer < 18; layer++) {
      const depth = (layer / 18 + t * 0.22) % 1;
      const scale = Math.pow(depth, 2.1);
      ctx.beginPath();
      const lw = 120 + scale * 1050;
      const lh = 40 + scale * 480;
      for (let x = 0; x <= 80; x++) {
        const u = x / 80;
        const bin = b.bins[Math.floor(u * BARS)];
        const px = cx - lw / 2 + u * lw;
        const py = cy + Math.sin(u * 9 + t * 4 + layer) * (18 + bin * 120 * scale) + (depth - 0.5) * lh * 0.45;
        if (x === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = hexRgba(layer % 2 ? pal.a : pal.b, 0.12 + depth * 0.65);
      ctx.lineWidth = 1 + depth * 3.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNebula(t, b, pal) {
    const cx0 = W / 2;
    const cy0 = H / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < state.particleCount; i++) {
      const s = stars[i];
      const bin = b.bins[i % BARS];
      const r = 90 + s.rad * (0.5 + b.bass * 0.35) - s.depth * 40;
      const a = s.ang + t * s.speed * (0.4 + s.band);
      const x = cx0 + Math.cos(a) * r * 1.18 + Math.sin(t * 2 + s.ang * 3) * bin * 45;
      const y = cy0 + Math.sin(a) * r * 0.82 + Math.cos(t * 1.7 + s.ang * 2) * bin * 45;
      ctx.fillStyle = hexRgba(s.band > 0.66 ? pal.c : s.band > 0.33 ? pal.a : pal.b, 0.35 + bin * 0.65);
      ctx.beginPath();
      ctx.arc(x, y, s.size + bin * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < BARS; i++) {
      const a0 = (i / BARS) * Math.PI * 2 + t * 0.2;
      const r0 = 150;
      const r1 = 150 + b.bins[i] * 120;
      ctx.strokeStyle = hexRgba(pal.a, 0.6);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx0 + Math.cos(a0) * r0, cy0 + Math.sin(a0) * r0);
      ctx.lineTo(cx0 + Math.cos(a0) * r1, cy0 + Math.sin(a0) * r1);
      ctx.stroke();
    }
    // faint deep-field dust tied to treble energy
    for (const d of nebulaDust) {
      const px = (d.u * W + Math.sin(t * 0.3 + d.phase) * 30 + W) % W;
      const py = (d.v * H + Math.cos(t * 0.25 + d.phase) * 20 + H) % H;
      ctx.fillStyle = hexRgba(pal.c, 0.08 + b.treble * 0.25 * d.mag);
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.restore();
  }

  function drawHud(t, b, pal) {
    ctx.save();
    ctx.font = '600 14px monospace';
    ctx.fillStyle = hexRgba(pal.a, 0.9);
    ctx.fillText(`PULSEFORGE // ${state.mode.toUpperCase()} // 124 BPM`, 28, 36);
    ctx.fillStyle = 'rgba(230,244,255,0.72)';
    ctx.font = '12px monospace';
    ctx.fillText(`BASS ${(b.bass * 100).toFixed(0)}%  MID ${(b.mid * 100).toFixed(0)}%  TREBLE ${(b.treble * 100).toFixed(0)}%`, 28, 58);
    ctx.fillText(`T+${t.toFixed(2)}s  FRAME ${state.frames}  ${sectionAt(t).name.toUpperCase()}  ${state.speed}x`, 28, H - 24);
    for (let i = 0; i < 32; i++) {
      const h = 4 + b.bins[i * 2] * 34;
      ctx.fillStyle = hexRgba(i % 2 ? pal.b : pal.a, 0.65);
      ctx.fillRect(W - 240 + i * 7, H - 18 - h, 4, h);
    }
    ctx.restore();
  }

  function drawScene(t, opts) {
    const clearAll = opts && opts.clearAll;
    const b = computeBands(t);
    const pal = PALETTES[state.palette];
    const kickPulse = state.flash ? b.kick : 0;

    ctx.globalCompositeOperation = 'source-over';
    if (clearAll) {
      ctx.fillStyle = '#050812';
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = `rgba(5, 8, 18, ${state.mode === 'wave' ? 0.5 : 0.82})`;
      ctx.fillRect(0, 0, W, H);
    }

    const grad = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 520);
    grad.addColorStop(0, hexRgba(pal.b, 0.16 + b.bass * 0.22));
    grad.addColorStop(0.6, hexRgba(pal.a, 0.05));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    if (state.grid) drawGrid(t, b.kick);

    if (state.mode === 'orbit') drawOrbit(t, b, pal, kickPulse);
    else if (state.mode === 'wave') drawWave(t, b, pal);
    else drawNebula(t, b, pal);

    if (state.flash && kickPulse > 0.05) {
      ctx.strokeStyle = hexRgba(pal.a, kickPulse * 0.55);
      ctx.lineWidth = 6 + kickPulse * 14;
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }
    if (state.hud) drawHud(t, b, pal);
    return b;
  }

  function updateDomTelemetry(t, b) {
    document.getElementById('stat-fps').textContent = state.fps;
    document.getElementById('stat-bass').textContent = Math.round(b.bass * 100) + '%';
    document.getElementById('stat-mid').textContent = Math.round(b.mid * 100) + '%';
    document.getElementById('stat-treble').textContent = Math.round(b.treble * 100) + '%';
    document.getElementById('stat-frames').textContent = state.frames;
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = (t % 60).toFixed(2).padStart(5, '0');
    document.getElementById('timecode').textContent = `${mm}:${ss}`;
    const beatNum = (Math.floor(t / BEAT_SEC) % 4) + 1;
    document.getElementById('beat-indicator').textContent = 'BEAT ' + beatNum;
  }

  let fpsFrames = 0;
  let fpsTimer = performance.now();
  let lastTs = performance.now();

  function renderFrame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    if (state.playing) {
      state.time += dt * state.speed;
      if (state.time >= DURATION) state.time = 0;
      document.getElementById('seek').value = state.time;
    }
    state.frames++;
    fpsFrames++;
    if (now - fpsTimer >= 500) {
      state.fps = Math.max(1, Math.round(fpsFrames * 1000 / (now - fpsTimer)));
      fpsFrames = 0;
      fpsTimer = now;
    }
    const b = drawScene(state.time, { clearAll: false });
    updateDomTelemetry(state.time, b);
    requestAnimationFrame(renderFrame);
  }

  function applyUiFromState() {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
    document.querySelectorAll('.palette-btn').forEach(b => b.classList.toggle('active', b.dataset.palette === state.palette));
    document.querySelectorAll('.speed-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.speed) === state.speed));
    document.documentElement.style.setProperty('--accent', PALETTES[state.palette].a);
    document.documentElement.style.setProperty('--accent2', PALETTES[state.palette].b);
    const bassEl = document.getElementById('sens-bass');
    bassEl.value = state.bassGain;
    document.getElementById('val-bass').textContent = Number(state.bassGain).toFixed(1);
    const pEl = document.getElementById('sens-particles');
    pEl.value = state.particleCount;
    document.getElementById('val-particles').textContent = String(state.particleCount);
    document.getElementById('chk-flash').checked = state.flash;
    document.getElementById('chk-grid').checked = state.grid;
    document.getElementById('chk-hud').checked = state.hud;
  }

  // ---------------------------------------------------------------------------
  // 7. Transport, Speed, Cue Timeline & Keyboard Shortcuts
  // ---------------------------------------------------------------------------
  function setMode(mode) {
    if (!['orbit', 'wave', 'nebula'].includes(mode)) return false;
    state.mode = mode;
    applyUiFromState();
    savePersistedPreset();
    return true;
  }

  function setPalette(palette) {
    if (!PALETTES[palette]) return false;
    state.palette = palette;
    applyUiFromState();
    savePersistedPreset();
    return true;
  }

  function resetParams() {
    Object.assign(state, DEFAULTS);
    applyUiFromState();
    savePersistedPreset();
    toast('参数已恢复默认并写入本地存储');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  document.querySelectorAll('.mode-btn').forEach(btn => btn.addEventListener('click', () => setMode(btn.dataset.mode)));
  document.querySelectorAll('.palette-btn').forEach(btn => btn.addEventListener('click', () => setPalette(btn.dataset.palette)));
  document.querySelectorAll('.speed-btn').forEach(btn => btn.addEventListener('click', () => {
    setSpeed(btn.dataset.speed);
    toast(`播放倍速已切换为 ${state.speed}x`);
  }));
  document.querySelectorAll('.cue-btn').forEach(btn => btn.addEventListener('click', () => {
    seek(Number(btn.dataset.cue));
    toast(`跳转至乐句 ${btn.textContent}`);
  }));

  const bindSlider = (id, key, valId, digits) => {
    document.getElementById(id).addEventListener('input', e => {
      state[key] = parseFloat(e.target.value);
      document.getElementById(valId).textContent = digits !== undefined ? state[key].toFixed(digits) : e.target.value;
      savePersistedPreset();
    });
  };
  bindSlider('sens-bass', 'bassGain', 'val-bass', 1);
  bindSlider('sens-particles', 'particleCount', 'val-particles');
  document.getElementById('chk-flash').addEventListener('change', e => { state.flash = e.target.checked; savePersistedPreset(); });
  document.getElementById('chk-grid').addEventListener('change', e => { state.grid = e.target.checked; savePersistedPreset(); });
  document.getElementById('chk-hud').addEventListener('change', e => { state.hud = e.target.checked; savePersistedPreset(); });
  document.getElementById('btn-reset-params').addEventListener('click', resetParams);
  document.getElementById('btn-play').addEventListener('click', () => (state.playing ? pausePlay() : startPlay()));
  document.getElementById('seek').addEventListener('input', e => seek(parseFloat(e.target.value)));
  document.getElementById('btn-seek-beat').addEventListener('click', () => {
    seek(16.0);
    toast('已跳转至 16.00s Drop 高潮段');
  });

  window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      state.playing ? pausePlay() : startPlay();
    } else if (e.key === '1') setMode('orbit');
    else if (e.key === '2') setMode('wave');
    else if (e.key === '3') setMode('nebula');
    else if (e.key === 'ArrowRight') seek(state.time + 2);
    else if (e.key === 'ArrowLeft') seek(state.time - 2);
  });

  // ---------------------------------------------------------------------------
  // 8. Exporters (WebM via MediaRecorder, PNG via toBlob, Preset JSON)
  // ---------------------------------------------------------------------------
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  document.getElementById('btn-png').addEventListener('click', () => {
    canvas.toBlob(blob => {
      if (blob) {
        downloadBlob(blob, `pulseforge-${state.mode}-${state.time.toFixed(2)}s.png`);
        toast('已导出 1280×720 PNG 静帧');
      }
    }, 'image/png');
  });

  document.getElementById('btn-preset-export').addEventListener('click', () => {
    const preset = {
      name: 'PulseForge Preset',
      scenario: '#03447',
      bpm: BPM,
      mode: state.mode,
      palette: state.palette,
      bassGain: state.bassGain,
      particleCount: state.particleCount,
      flash: state.flash,
      grid: state.grid,
      hud: state.hud,
      speed: state.speed
    };
    downloadBlob(new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' }), 'pulseforge-preset.json');
    toast('预设 JSON 已导出');
  });

  document.getElementById('btn-render').addEventListener('click', async () => {
    const overlay = document.getElementById('export-overlay');
    const label = document.getElementById('export-label');
    const status = document.getElementById('export-status');
    try {
      overlay.classList.remove('hidden');
      const stream = canvas.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
      const chunks = [];
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      const done = new Promise(resolve => { rec.onstop = resolve; });
      const wasPlaying = state.playing;
      if (!wasPlaying) startPlay();
      rec.start(200);
      const t0 = performance.now();
      while (performance.now() - t0 < 4000) {
        const pct = Math.min(100, Math.round((performance.now() - t0) / 4000 * 100));
        label.textContent = `正在逐帧采集画布流… ${pct}%`;
        status.textContent = `渲染中：MediaRecorder ${mime} · ${pct}%`;
        await new Promise(r => setTimeout(r, 120));
      }
      rec.stop();
      await done;
      const blob = new Blob(chunks, { type: 'video/webm' });
      state.exportCount++;
      state.lastExportBytes = blob.size;
      state.lastExportMime = mime;
      downloadBlob(blob, `pulseforge-${state.mode}-4s.webm`);
      overlay.classList.add('hidden');
      status.textContent = `渲染完成：${(blob.size / 1024).toFixed(1)} KB WebM 视频已生成并触发下载（共 ${state.exportCount} 次）。`;
      toast(`成功渲染 4 秒视频 (${(blob.size / 1024).toFixed(0)} KB)`);
    } catch (err) {
      overlay.classList.add('hidden');
      status.textContent = '渲染失败：' + err.message;
    }
  });

  // ---------------------------------------------------------------------------
  // 9. Deterministic Test & Export Hook
  // ---------------------------------------------------------------------------
  window.__PF = {
    state,
    defaults: Object.assign({}, DEFAULTS),
    palettes: PALETTES,
    cues: CUES,
    sections: SECTIONS,
    getBands: () => currentBands,
    seek,
    setMode,
    setPalette,
    setSpeed,
    resetParams,
    savePersistedPreset,
    loadPersistedPreset
  };

  window.__renderAt = function __renderAt(ms) {
    const t = Math.max(0, Math.min(DURATION, (Number(ms) || 0) / 1000));
    pausePlay();
    state.time = t;
    document.getElementById('seek').value = t;
    const b = drawScene(t, { clearAll: true });
    state.frames++;
    updateDomTelemetry(t, b);
    return {
      ms: Math.round(t * 1000),
      time: state.time,
      mode: state.mode,
      palette: state.palette,
      section: sectionAt(t).name,
      bass: Number(b.bass.toFixed(4)),
      mid: Number(b.mid.toFixed(4)),
      treble: Number(b.treble.toFixed(4)),
      kick: Number(b.kick.toFixed(4))
    };
  };

  applyUiFromState();
  computeBands(0);
  requestAnimationFrame(renderFrame);
})();
