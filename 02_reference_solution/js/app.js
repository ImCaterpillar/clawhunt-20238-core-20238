import { DURATION, PALETTES, KEYFRAMES, SCENES, LAYERS } from './data.js';
import { buildSceneSvg } from './scenes.js';

const state = {
  sceneId: 'baize',
  paletteId: 'ink',
  playing: true,
  time: 0,
  speed: 1,
  loop: true,
  jitter: 14,
  drawPct: 100,
  paperTex: true,
  particles: true,
  pulseUntil: 0,
  hidden: new Set(),
  solo: null,
  picked: null
};

const $ = (id) => document.getElementById(id);
const host = $('svgHost');
let lastTick = performance.now();

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove('show'), 2200);
}

function currentPalette() { return PALETTES[state.paletteId]; }

function applyPaletteCssVars() {
  const P = currentPalette();
  const root = document.documentElement.style;
  root.setProperty('--paper', P.paper);
  root.setProperty('--ink', P.ink);
  root.setProperty('--accent', P.accent);
  root.setProperty('--secondary', P.secondary);
  root.setProperty('--gold', P.gold);
  host.style.background = P.paper;
}

function renderScenes() {
  $('sceneList').innerHTML = SCENES.map(s => `
    <div class="scene-card ${s.id === state.sceneId ? 'active' : ''}" data-scene-id="${s.id}" role="button" tabindex="0">
      <div class="scene-thumb">${s.glyph}</div>
      <div class="scene-meta"><strong>${s.name}</strong><span>${s.subtitle}</span></div>
    </div>`).join('');
  document.querySelectorAll('.scene-card').forEach(el => {
    el.addEventListener('click', () => selectScene(el.dataset.sceneId));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') selectScene(el.dataset.sceneId); });
  });
}

function renderLayers() {
  $('layerList').innerHTML = LAYERS.map(l => {
    const visible = state.solo ? state.solo === l.id : !state.hidden.has(l.id);
    return `<div class="layer-row ${!visible ? 'hidden-layer' : ''} ${state.picked === l.id ? 'picked' : ''}" data-layer-id="${l.id}">
      <span class="layer-name"><i class="swatch-dot" style="background:${l.color}"></i>${l.name}</span>
      <span class="layer-actions">
        <button class="act-eye ${visible ? 'on' : ''}" data-eye="${l.id}" title="显示/隐藏">显</button>
        <button class="act-solo ${state.solo === l.id ? 'on' : ''}" data-solo="${l.id}" title="独显">独</button>
      </span>
    </div>`;
  }).join('');

  document.querySelectorAll('.layer-row').forEach(row => {
    row.addEventListener('click', (e) => {
      const eye = e.target.dataset.eye;
      const solo = e.target.dataset.solo;
      if (eye) {
        if (state.solo) state.solo = null;
        if (state.hidden.has(eye)) state.hidden.delete(eye); else state.hidden.add(eye);
        renderLayers(); applyLayerVisibility(); return;
      }
      if (solo) {
        state.solo = state.solo === solo ? null : solo;
        renderLayers(); applyLayerVisibility(); return;
      }
      pickLayer(row.dataset.layerId);
    });
  });
  updateLayerVisibilityStats();
}

function renderPalettes() {
  $('paletteList').innerHTML = Object.entries(PALETTES).map(([id, p]) => `
    <div class="palette-card ${id === state.paletteId ? 'active' : ''}" data-pal="${id}">
      <span class="palette-name">${p.name}</span>
      <span class="p-swatches">${[p.paper, p.ink, p.accent, p.secondary, p.gold].map(c => `<i style="background:${c}"></i>`).join('')}</span>
    </div>`).join('');
  document.querySelectorAll('.palette-card').forEach(el => {
    el.addEventListener('click', () => {
      state.paletteId = el.dataset.pal;
      applyPaletteCssVars();
      renderPalettes();
      const svg = $('mainSvg');
      if (svg) {
        const P = currentPalette();
        svg.style.setProperty('--paper', P.paper);
        svg.style.setProperty('--ink', P.ink);
        svg.style.setProperty('--accent', P.accent);
        svg.style.setProperty('--secondary', P.secondary);
        svg.style.setProperty('--gold', P.gold);
        svg.style.background = P.paper;
        svg.querySelector('rect')?.setAttribute('fill', P.paper);
      }
      toast('已切换色卡：' + currentPalette().name);
    });
  });
}

function renderStoryboard() {
  $('storyboard').innerHTML = KEYFRAMES.map(k => `
    <button class="story-card" data-kf="${k.id}" data-time="${k.time}">
      <b>${k.label} <em>${k.time.toFixed(0)}s</em></b>
      <span>${k.note}</span>
    </button>`).join('');
  document.querySelectorAll('.story-card').forEach(el => {
    el.addEventListener('click', () => {
      seekTo(parseFloat(el.dataset.time));
      toast('跳转分镜：' + KEYFRAMES.find(k => k.id === el.dataset.kf).label);
    });
  });
}

function renderSvg() {
  host.innerHTML = buildSceneSvg(state.sceneId, currentPalette(), state.jitter, state.paperTex);
  const svg = $('mainSvg');
  if (!state.playing) svg.classList.add('paused-svg');
  applyLayerVisibility();
  applyDrawProgress();
  const sc = SCENES.find(s => s.id === state.sceneId);
  $('sceneTitle').textContent = sc.name;
  $('sceneSubtitle').textContent = sc.subtitle;
  $('chapterMark').textContent = sc.chapter;
  $('paperSeal').textContent = sc.seal;
  const count = svg.querySelectorAll('path, circle, rect').length;
  $('pathCountStat').textContent = `${count} 个矢量图元`;
}

function applyLayerVisibility() {
  const svg = $('mainSvg');
  if (!svg) return;
  svg.querySelectorAll('[data-layer]').forEach(g => {
    const id = g.dataset.layer;
    const visible = state.solo ? state.solo === id : !state.hidden.has(id);
    g.style.display = visible ? '' : 'none';
    g.style.opacity = state.picked && state.picked !== id ? '0.35' : '1';
  });
  updateLayerVisibilityStats();
}

function updateLayerVisibilityStats() {
  let vis = 0;
  LAYERS.forEach(l => {
    if (state.solo ? state.solo === l.id : !state.hidden.has(l.id)) vis++;
  });
  $('layerCountStat').textContent = `${vis}/6 可见图层`;
}

function applyDrawProgress() {
  const svg = $('mainSvg');
  if (!svg) return;
  const offset = 2400 * (1 - state.drawPct / 100);
  svg.querySelectorAll('.draw-path').forEach(p => {
    p.style.strokeDasharray = '2400';
    p.style.strokeDashoffset = String(offset);
  });
  $('valDraw').textContent = String(state.drawPct);
}

function applyJitter() {
  const svg = $('mainSvg');
  if (svg && svg.querySelector('#dispMap')) {
    svg.querySelector('#dispMap').setAttribute('scale', String(state.jitter));
  }
  $('valJitter').textContent = String(state.jitter);
  $('mScale').textContent = String(state.jitter);
}

function seekTo(t) {
  state.time = Math.max(0, Math.min(DURATION, t));
  renderFrame();
}

function currentKeyframe(t) {
  let cur = KEYFRAMES[0];
  for (const k of KEYFRAMES) if (t >= k.time) cur = k;
  return cur;
}

function renderFrame() {
  const t = state.time;
  $('timeNow').textContent = t.toFixed(2).padStart(5, '0');
  $('timelineRange').value = String(t);
  const kf = currentKeyframe(t);
  const idx = KEYFRAMES.indexOf(kf);
  $('phaseCaption').textContent = `${kf.label} — ${kf.note}`;
  $('mPhase').textContent = kf.short;
  document.querySelectorAll('.story-card').forEach(el => {
    el.classList.toggle('active', el.dataset.kf === kf.id);
  });

  const phase = (t / DURATION) * Math.PI * 2;
  const pulseBoost = performance.now() < state.pulseUntil ? 1.8 : 1;
  const bob = Math.sin(phase * 2) * 11 * pulseBoost;
  const tilt = Math.sin(phase * 2 + 0.8) * 3.2;
  const breath = 1 + Math.sin(phase * 3) * 0.022;
  const drift = Math.sin(phase) * 32;

  const svg = $('mainSvg');
  if (svg) {
    svg.classList.toggle('paused-svg', !state.playing);
    const beast = svg.querySelector('#beastMotionGroup');
    if (beast) beast.setAttribute('transform', `translate(0 ${bob.toFixed(2)}) rotate(${tilt.toFixed(2)} 480 330) scale(1 ${breath.toFixed(4)})`);
    const clouds = svg.querySelector('[data-layer="clouds"]');
    if (clouds) clouds.setAttribute('transform', `translate(${drift.toFixed(2)} 0)`);
    const sky = svg.querySelector('[data-layer="sky"]');
    if (sky) sky.setAttribute('opacity', (0.88 + Math.sin(phase * 2) * 0.12).toFixed(3));
    const partLayer = svg.querySelector('[data-layer="particles"]');
    if (partLayer) {
      partLayer.style.display = state.particles ? '' : 'none';
      partLayer.setAttribute('transform', `translate(${(Math.cos(phase * 2) * 12).toFixed(2)} ${(Math.sin(phase * 3) * 10).toFixed(2)})`);
      partLayer.querySelectorAll('.firefly').forEach((c, i) => {
        c.setAttribute('opacity', (0.35 + 0.65 * Math.abs(Math.sin(phase * 3 + i))).toFixed(2));
      });
    }
  }
  $('mBreath').textContent = `${bob.toFixed(1)} px`;
  $('mCloud').textContent = `${Math.round((phase * 180) / Math.PI)}°`;
  void idx;
}

function pickLayer(layerId) {
  state.picked = layerId;
  const info = LAYERS.find(l => l.id === layerId);
  const svg = $('mainSvg');
  const g = svg ? svg.querySelector(`[data-layer="${layerId}"]`) : null;
  const nPaths = g ? g.querySelectorAll('path, circle, rect').length : 0;
  $('pickedBody').innerHTML = `<strong>${info.name}</strong>（<code>${layerId}</code>）<br>矢量节点：<b>${nPaths}</b> 个<br>${info.desc}`;
  renderLayers();
  applyLayerVisibility();
}

function selectScene(id) {
  state.sceneId = id;
  state.picked = null;
  state.hidden.clear();
  state.solo = null;
  $('pickedBody').textContent = '尚未拾取图层。点击画布中的异兽、远山或云雾查看矢量细节。';
  renderScenes();
  renderLayers();
  renderSvg();
  renderFrame();
}

function exportSvg() {
  const clone = host.querySelector('svg').cloneNode(true);
  // Bake current time transform & visibility into standalone SVG with CSS keyframe animations
  const P = currentPalette();
  clone.setAttribute('width', '960');
  clone.setAttribute('height', '540');
  clone.querySelectorAll('.layer-g').forEach(g => {
    if (g.style.display === 'none') g.remove();
  });
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `
    .draw-path { stroke-dasharray: 2400; animation: inkDraw 12s ease-in-out infinite alternate; }
    .beast-body { animation: beastBob 4s ease-in-out infinite; }
    .anim-fire { animation: fireGlow 1.6s ease-in-out infinite; }
    @keyframes inkDraw { from { stroke-dashoffset: ${2400 * (1 - state.drawPct / 100)}; } to { stroke-dashoffset: 0; } }
    @keyframes beastBob { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-12px); } }
    @keyframes fireGlow { 0%,100% { opacity: .6; } 50% { opacity: 1; } }
  `;
  clone.insertBefore(style, clone.firstChild);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  downloadBlob(xml, `inkscroll-${state.sceneId}-${state.paletteId}.svg`, 'image/svg+xml;charset=utf-8');
  void P;
  toast('已导出独立动画 SVG（内嵌笔触描绘与呼吸动画）');
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function spawnInkSplash(x, y) {
  const ring = document.createElement('div');
  ring.className = 'ink-splash';
  ring.style.left = `${x}px`; ring.style.top = `${y}px`;
  ring.style.width = '54px'; ring.style.height = '54px';
  host.appendChild(ring);
  setTimeout(() => ring.remove(), 900);
}

// Wire controls
$('btnPlay').addEventListener('click', () => {
  state.playing = !state.playing;
  $('btnPlay').textContent = state.playing ? '❚❚ 暂停' : '▶ 播放';
  renderFrame();
});
$('btnStepBack').addEventListener('click', () => { state.playing = false; $('btnPlay').textContent = '▶ 播放'; seekTo(state.time - 1 / 12); });
$('btnStepFwd').addEventListener('click', () => { state.playing = false; $('btnPlay').textContent = '▶ 播放'; seekTo(state.time + 1 / 12); });
$('timelineRange').addEventListener('input', (e) => { seekTo(parseFloat(e.target.value)); });
$('chkLoop').addEventListener('change', (e) => { state.loop = e.target.checked; });
document.querySelectorAll('#speedGroup .chip').forEach(btn => {
  btn.addEventListener('click', () => {
    state.speed = parseFloat(btn.dataset.speed);
    document.querySelectorAll('#speedGroup .chip').forEach(b => b.classList.toggle('active', b === btn));
    toast(`播放倍速：${state.speed}×`);
  });
});

$('rngJitter').addEventListener('input', (e) => { state.jitter = parseInt(e.target.value, 10); applyJitter(); });
$('rngDraw').addEventListener('input', (e) => { state.drawPct = parseInt(e.target.value, 10); applyDrawProgress(); });
$('chkPaperTex').addEventListener('change', (e) => { state.paperTex = e.target.checked; renderSvg(); applyJitter(); renderFrame(); });
$('chkParticles').addEventListener('change', (e) => { state.particles = e.target.checked; renderFrame(); });
$('btnShowAllLayers').addEventListener('click', () => { state.hidden.clear(); state.solo = null; renderLayers(); applyLayerVisibility(); toast('已恢复全部 6 个图层显示'); });
$('btnClearInk').addEventListener('click', () => {
  spawnInkSplashList.length = 0;
  const svg = $('mainSvg');
  if (svg) svg.querySelectorAll('.user-ink-drop').forEach(n => n.remove());
  host.querySelectorAll('.ink-splash').forEach(n => n.remove());
  state.picked = null; $('pickedBody').textContent = '已清空互动墨滴与拾取高亮。';
  renderLayers(); applyLayerVisibility(); toast('墨韵留白：画面已恢复清雅');
});
const spawnInkSplashList = [];

$('btnPulse').addEventListener('click', () => { state.pulseUntil = performance.now() + 2400; toast('朱砂点睛：异兽灵力爆发 2.4 秒'); });
$('btnExportSvg').addEventListener('click', exportSvg);
$('btnExportJson').addEventListener('click', () => {
  const payload = { project: '墨灵山海 InkScroll Studio', problem: 11846, exportedAt: new Date().toISOString(), state: { ...state, hidden: Array.from(state.hidden) } };
  downloadBlob(JSON.stringify(payload, null, 2), `inkscroll-project-${state.sceneId}.json`, 'application/json;charset=utf-8');
  toast('已导出工程参数 JSON');
});

// Canvas click: ink ripple + layer picking
host.addEventListener('click', (e) => {
  const rect = host.getBoundingClientRect();
  const x = e.clientX - rect.left, y = e.clientY - rect.top;
  spawnInkSplash(x, y);
  const svg = $('mainSvg');
  if (!svg) return;
  const svgPt = svg.createSVGPoint();
  svgPt.x = ((x / rect.width) * 960);
  svgPt.y = ((y / rect.height) * 540);
  // Add persistent ink drop dot inside particles layer or overlay
  const drop = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  drop.setAttribute('cx', svgPt.x.toFixed(1));
  drop.setAttribute('cy', svgPt.y.toFixed(1));
  drop.setAttribute('r', (5 + Math.random() * 7).toFixed(1));
  drop.setAttribute('fill', 'var(--ink)');
  drop.setAttribute('fill-opacity', '0.22');
  drop.setAttribute('class', 'user-ink-drop');
  drop.setAttribute('pointer-events', 'none');
  svg.appendChild(drop);

  let target = e.target;
  while (target && target !== svg && !target.dataset?.layer) target = target.parentElement;
  if (target && target.dataset && target.dataset.layer) {
    pickLayer(target.dataset.layer);
  }
});

function tick(now) {
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (state.playing) {
    state.time += dt * state.speed;
    if (state.time >= DURATION) {
      if (state.loop) state.time = state.time % DURATION;
      else { state.time = DURATION; state.playing = false; $('btnPlay').textContent = '▶ 播放'; }
    }
  }
  renderFrame();
  requestAnimationFrame(tick);
}

// Expose for automated verification & debugging
window.__INK_SCROLL__ = {
  state,
  seekTo,
  pickLayer,
  selectScene,
  getSnapshot: () => ({ ...state, hidden: Array.from(state.hidden) })
};

// Initial render
applyPaletteCssVars();
renderScenes();
renderLayers();
renderPalettes();
renderStoryboard();
renderSvg();
renderFrame();
requestAnimationFrame(tick);
