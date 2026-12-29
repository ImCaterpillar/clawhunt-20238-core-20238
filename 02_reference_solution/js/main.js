import { SynthEngine, TRACKS } from './audio.js';
import { Visualizer, MODE_LABELS } from './renderers.js';

const engine = new SynthEngine();
const viz = new Visualizer(document.getElementById('viz-canvas'), document.getElementById('mini-spectrum'));

const $ = id => document.getElementById(id);
const trackListEl = $('track-list');

function fmtTime(s) {
  s = Math.max(0, Math.floor(s || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderTracks() {
  trackListEl.innerHTML = '';
  TRACKS.forEach(t => {
    const el = document.createElement('div');
    el.className = 'track-item' + (!engine.fileName && engine.track.id === t.id ? ' active' : '');
    el.dataset.track = t.id;
    el.innerHTML = `<strong>${t.title}</strong><span>${t.genre} · ${t.bpm} BPM</span>`;
    el.addEventListener('click', () => selectTrack(t.id));
    trackListEl.appendChild(el);
  });
}

function syncTrackMeta() {
  $('stage-title').textContent = engine.track.title;
  $('stage-sub').textContent = `${engine.track.genre} · ${engine.track.bpm} BPM · 调性 ${engine.track.keyLabel}`;
  $('now-title').textContent = engine.track.title;
}

function selectTrack(id) {
  engine.selectTrack(id);
  renderTracks();
  syncTrackMeta();
}

$('btn-play').addEventListener('click', () => {
  if (engine.playing) { engine.pause(); } else { engine.play(); }
});

$('btn-upload').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    await engine.loadAudioFile(file);
    syncTrackMeta();
    renderTracks();
    if (!engine.playing) engine.play();
  } catch (err) {
    $('engine-status').innerHTML = '<i></i>音频解码失败';
  }
  e.target.value = '';
});

$('btn-export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.download = `pulseforge-${Date.now()}.png`;
  a.href = viz.canvas.toDataURL('image/png');
  a.click();
});

$('btn-fullscreen').addEventListener('click', async () => {
  const stage = $('stage');
  if (!document.fullscreenElement) {
    if (stage.requestFullscreen) await stage.requestFullscreen();
  } else if (document.exitFullscreen) {
    await document.exitFullscreen();
  }
});

document.querySelectorAll('.palette-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.palette-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const pal = btn.dataset.pal;
    document.body.dataset.palette = pal;
    viz.palette = pal;
  });
});

document.querySelectorAll('#mode-tabs button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#mode-tabs button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    viz.mode = btn.dataset.mode;
    $('mode-badge').textContent = MODE_LABELS[viz.mode];
  });
});

$('seek-bar').addEventListener('input', e => {
  engine.seek((Number(e.target.value) / 1000) * engine.track.duration);
});
$('vol-slider').addEventListener('input', e => {
  engine.setVolume(Number(e.target.value) / 100);
});

const bindSlider = (id, outId, key, fmt = v => v) => {
  $(id).addEventListener('input', e => {
    const v = Number(e.target.value);
    viz.params[key] = v;
    $(outId).textContent = fmt(v);
    if (key === 'smooth') engine.setSmoothing(v);
  });
};
bindSlider('ctl-gain', 'out-gain', 'gain', v => v.toFixed(1));
bindSlider('ctl-smooth', 'out-smooth', 'smooth', v => v.toFixed(2));
bindSlider('ctl-glow', 'out-glow', 'glow', v => String(v));
bindSlider('ctl-scale', 'out-scale', 'scale', v => v.toFixed(2));

$('ctl-mirror').addEventListener('change', e => { viz.params.mirror = e.target.checked; });
$('ctl-shock').addEventListener('change', e => { viz.params.shock = e.target.checked; });
$('ctl-osd').addEventListener('change', e => {
  viz.params.osd = e.target.checked;
  $('osd-stats').style.display = e.target.checked ? 'flex' : 'none';
});

$('btn-reset').addEventListener('click', () => {
  const defaults = { gain: 1.4, smooth: 0.78, glow: 22, scale: 1.0 };
  Object.assign(viz.params, defaults, { mirror: true, shock: true, osd: true });
  $('ctl-gain').value = 1.4; $('out-gain').textContent = '1.4';
  $('ctl-smooth').value = 0.78; $('out-smooth').textContent = '0.78';
  $('ctl-glow').value = 22; $('out-glow').textContent = '22';
  $('ctl-scale').value = 1; $('out-scale').textContent = '1.0';
  $('ctl-mirror').checked = true; $('ctl-shock').checked = true; $('ctl-osd').checked = true;
  $('osd-stats').style.display = 'flex';
  engine.setSmoothing(0.78);
});

window.addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
    e.preventDefault();
    if (engine.playing) engine.pause(); else engine.play();
  }
});

let lastUi = 0;
function loop(now) {
  const gain = viz.params.gain;
  const data = engine.sample(gain, viz.params.smooth);
  viz.render(data);
  $('btn-play').textContent = engine.playing ? '❚❚' : '▶';
  $('engine-status').innerHTML = `<i></i>${engine.playing ? '引擎运行中' : '引擎就绪'}`;
  if (now - lastUi > 120) {
    lastUi = now;
    const pos = engine.position;
    $('time-label').textContent = `${fmtTime(pos)} / ${fmtTime(engine.track.duration)}`;
    if (document.activeElement !== $('seek-bar')) {
      $('seek-bar').value = Math.floor((pos / engine.track.duration) * 1000);
    }
    $('meter-bass').style.width = `${Math.round(data.bass * 100)}%`;
    $('meter-mid').style.width = `${Math.round(data.mid * 100)}%`;
    $('meter-treble').style.width = `${Math.round(data.treble * 100)}%`;
    $('val-bass').textContent = `${Math.round(data.bass * 100)}%`;
    $('val-mid').textContent = `${Math.round(data.mid * 100)}%`;
    $('val-treble').textContent = `${Math.round(data.treble * 100)}%`;
    $('dom-freq').textContent = `${data.dominantHz} Hz`;
    $('stat-fps').textContent = viz.fps;
    $('stat-peak').textContent = `${data.peakDb.toFixed(1)} dB`;
    $('stat-particles').textContent = viz.lastParticleCount;
  }
  requestAnimationFrame(loop);
}

renderTracks();
syncTrackMeta();
requestAnimationFrame(loop);

// Expose read-only diagnostic handle for automated acceptance tests
window.__PULSEFORGE__ = { engine, viz };
