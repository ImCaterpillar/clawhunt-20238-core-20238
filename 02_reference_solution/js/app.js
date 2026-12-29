import { ORBITAL_DATA } from './data.js';
import {
  AU_KM, YEAR_DAYS, bodyState, orbitPath, hohmannTransfer,
  phaseAngleDeg, requiredPhaseDeg, nextLaunchWindow,
  unixMsToJ2000Days, j2000DaysToUnixMs
} from './physics.js';

const bodies = ORBITAL_DATA.bodies;
const byId = new Map(bodies.map(b => [b.id, b]));

const CATEGORY = { mercury: '类地行星', venus: '类地行星', earth: '类地行星', mars: '类地行星', jupiter: '气态巨行星', saturn: '气态巨行星', uranus: '冰巨行星', neptune: '冰巨行星' };

// Deterministic starfield & asteroid belt seeds (no external images)
function mulberry32(seed) {
  return function () {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(469613707);
const stars = Array.from({ length: 420 }, () => ({
  u: rng(), v: rng(), r: 0.4 + rng() * 1.35, a: 0.25 + rng() * 0.7, hue: rng()
}));
const beltAsteroids = Array.from({ length: 520 }, () => {
  const a = 2.12 + rng() * 1.18;
  const e = rng() * 0.09;
  const phase = rng() * Math.PI * 2;
  const inc = (rng() - 0.5) * 0.16;
  return { a, e, phase, inc, size: 0.7 + rng() * 1.2, brightness: 0.28 + rng() * 0.5 };
});

const state = {
  daysSinceJ2000: unixMsToJ2000Days(Date.UTC(2026, 8, 1, 0, 0, 0)),
  playing: true,
  speedDaysPerSec: 10,
  rangeLog: 1,
  scaleMode: 'visual', // visual | linear
  tiltDeg: 24,
  showOrbits: true,
  showLabels: true,
  showBelt: true,
  showGrid: true,
  selectedId: 'earth',
  filter: 'all',
  fromId: 'earth',
  toId: 'mars',
  transferProgress: 0,
  transferAnimating: false,
  windowInfo: null,
  hoveredId: null
};

const $ = (id) => document.getElementById(id);
const canvas = $('orbit-canvas');
const ctx = canvas.getContext('2d');
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let stageW = 800, stageH = 600;

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  stageW = Math.max(320, rect.width);
  stageH = Math.max(240, rect.height);
  canvas.width = Math.round(stageW * dpr);
  canvas.height = Math.round(stageH * dpr);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Map AU coordinates to screen: visual mode uses sqrt compression so outer planets remain readable
// while inner planets stay separated; linear mode maps 0..33 AU to stage radius.
function project(x, y, z) {
  const cx = stageW / 2, cy = stageH / 2;
  const minSide = Math.min(stageW, stageH);
  const r = Math.sqrt(x * x + y * y);
  let scale;
  if (state.scaleMode === 'visual') {
    const maxR = Math.sqrt(30.07); // sqrt AU scale
    scale = (minSide * 0.44) / maxR;
  } else {
    scale = (minSide * 0.44) / 31.5;
  }
  // Rotate ecliptic latitude by view tilt (foreshorten vertical axis by cos(tilt))
  const tiltRad = (state.tiltDeg * Math.PI) / 180;
  const foreshorten = Math.cos(tiltRad);
  const rScreen = state.scaleMode === 'visual' ? Math.sqrt(Math.max(r, 0.0001)) * scale : r * scale;
  const ratio = r > 1e-9 ? rScreen / r : 0;
  const px = x * ratio;
  const py = (y * ratio) * foreshorten - (z || 0) * ratio * Math.sin(tiltRad) * 0.35;
  return { sx: cx + px, sy: cy + py, cx, cy, scale };
}

function drawScene(timeSec) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Deep space backdrop
  const bgGrad = ctx.createRadialGradient(stageW * 0.5, stageH * 0.48, 10, stageW * 0.5, stageH * 0.5, Math.max(stageW, stageH) * 0.72);
  bgGrad.addColorStop(0, '#0d1d36');
  bgGrad.addColorStop(0.55, '#071122');
  bgGrad.addColorStop(1, '#02060d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, stageW, stageH);

  for (const s of stars) {
    const tw = 0.75 + 0.25 * Math.sin(timeSec * 1.4 + s.u * 30);
    ctx.fillStyle = `rgba(214, 234, 255, ${s.a * tw})`;
    ctx.beginPath();
    ctx.arc(s.u * stageW, s.v * stageH, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = stageW / 2, cy = stageH / 2;

  // Reference grid rings & spokes (in AU mapped through same projection)
  if (state.showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
    ctx.lineWidth = 1;
    const gridR = state.scaleMode === 'visual' ? [1, 2, 5, 10, 20] : [2, 5, 10, 20, 30];
    for (const gr of gridR) {
      const pts = orbitPath({ a_au: gr, e: 0, i_deg: 0, Omega_deg: 0, w_deg: 0 }, 160);
      ctx.beginPath();
      pts.forEach((p, i) => {
        const q = project(p[0], p[1], p[2]);
        if (i === 0) ctx.moveTo(q.sx, q.sy); else ctx.lineTo(q.sx, q.sy);
      });
      ctx.stroke();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.32)';
      ctx.font = '10px Segoe UI, sans-serif';
      ctx.fillText(`${gr} AU`, cx + (state.scaleMode === 'visual' ? Math.sqrt(gr) * ((Math.min(stageW, stageH) * 0.44) / Math.sqrt(30.07)) : gr * ((Math.min(stageW, stageH) * 0.44) / 31.5)) + 3, cy - 2);
    }
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI) / 6;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.035)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const q = project(Math.cos(ang) * 32, Math.sin(ang) * 32, 0);
      ctx.lineTo(q.sx, q.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Main asteroid belt (2.12–3.3 AU)
  if (state.showBelt) {
    ctx.save();
    for (const a of beltAsteroids) {
      const ang = a.phase + (state.daysSinceJ2000 * 360 / (365.25 * Math.pow(a.a, 1.5))) * (Math.PI / 180);
      const r = a.a * (1 - a.e * Math.cos(ang));
      const x = r * Math.cos(ang);
      const y = r * Math.sin(ang);
      const z = r * Math.sin(a.inc) * Math.sin(ang);
      const p = project(x, y, z);
      ctx.fillStyle = `rgba(186, 200, 220, ${a.brightness})`;
      ctx.fillRect(p.sx, p.sy, a.size, a.size);
    }
    ctx.restore();
  }

  // Planet orbital paths + positions
  const positions = new Map();
  for (const b of bodies) {
    const st = bodyState(b, state.daysSinceJ2000);
    positions.set(b.id, st);
    if (state.showOrbits) {
      const path = orbitPath(b, 220);
      ctx.beginPath();
      path.forEach((pt, idx) => {
        const q = project(pt[0], pt[1], pt[2]);
        if (idx === 0) ctx.moveTo(q.sx, q.sy); else ctx.lineTo(q.sx, q.sy);
      });
      const isSel = b.id === state.selectedId;
      ctx.strokeStyle = isSel ? b.color : hexToRgba(b.color, 0.34);
      ctx.lineWidth = isSel ? 1.9 : 1.0;
      if (isSel) { ctx.shadowColor = b.color; ctx.shadowBlur = 10; } else { ctx.shadowBlur = 0; }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  // Hohmann transfer ellipse & spacecraft marker
  if (fromBody() && toBody() && fromBody() !== toBody()) {
    drawTransferOverlay(positions.get(fromBody().id), positions.get(toBody().id));
  }

  // Draw planets sorted so inner/selected render crisply
  for (const b of bodies) {
    const st = positions.get(b.id);
    const p = project(st.x, st.y, st.z);
    const isSel = b.id === state.selectedId;
    const baseR = b.a_au < 2 ? 4.2 : b.a_au < 12 ? 6.5 : 7.5;
    const pr = isSel ? baseR + 2 : baseR;

    const glow = ctx.createRadialGradient(p.sx, p.sy, 1, p.sx, p.sy, pr * 4.2);
    glow.addColorStop(0, hexToRgba(b.color, 0.45));
    glow.addColorStop(1, hexToRgba(b.color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, pr * 4.2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, pr, 0, Math.PI * 2); ctx.fill();
    // Saturn ring accent
    if (b.id === 'saturn') {
      ctx.strokeStyle = 'rgba(233, 196, 106, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(p.sx, p.sy, pr * 2.1, pr * 0.75, -0.35, 0, Math.PI * 2); ctx.stroke();
    }
    if (isSel) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, pr + 5 + Math.sin(timeSec * 4) * 1.4, 0, Math.PI * 2); ctx.stroke();
    }
    if (state.showLabels) {
      ctx.font = isSel ? 'bold 12px "Segoe UI", "Microsoft YaHei", sans-serif' : '11px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = isSel ? '#ffffff' : 'rgba(203, 225, 255, 0.84)';
      ctx.fillText(b.name, p.sx + pr + 5, p.sy - pr - 2);
    }
  }

  // Sun with multi-layer corona
  const sunR = 14;
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, sunR * 5.5);
  halo.addColorStop(0, 'rgba(255, 247, 214, 1)');
  halo.addColorStop(0.18, 'rgba(251, 191, 36, 0.95)');
  halo.addColorStop(0.4, 'rgba(249, 115, 22, 0.32)');
  halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(cx, cy, sunR * 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff4c2';
  ctx.beginPath(); ctx.arc(cx, cy, sunR * 0.62, 0, Math.PI * 2); ctx.fill();
}

function drawTransferOverlay(st1, st2) {
  const tr = hohmannTransfer(fromBody().a_au, toBody().a_au);
  const lonDep = Math.atan2(st1.y, st1.x);
  // For robustness and physical clarity draw osculating Hohmann ellipse rotated to departure point:
  const perDist = Math.min(st1.r_au, toBody().a_au); // approximate departure radius in AU
  const apoDist = Math.max(st1.r_au, toBody().a_au);
  const aEll = (perDist + apoDist) / 2;
  const eEll = (apoDist - perDist) / (apoDist + perDist);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 200; i++) {
    const E = (2 * Math.PI * i) / 200;
    const xp = aEll * (Math.cos(E) - eEll);
    const yp = aEll * Math.sqrt(1 - eEll * eEll) * Math.sin(E);
    const x = xp * Math.cos(lonDep) - yp * Math.sin(lonDep);
    const y = xp * Math.sin(lonDep) + yp * Math.cos(lonDep);
    const q = project(x, y, 0);
    if (i === 0) ctx.moveTo(q.sx, q.sy); else ctx.lineTo(q.sx, q.sy);
  }
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;

  // Craft position along the transfer half-ellipse (E from 0 to pi*progress for outward)
  const outward = apoDist >= perDist;
  const Eprog = Math.PI * state.transferProgress;
  const Euse = outward ? Eprog : Math.PI + Eprog;
  const xp = aEll * (Math.cos(Euse) - eEll);
  const yp = aEll * Math.sqrt(1 - eEll * eEll) * Math.sin(Euse);
  const cxr = xp * Math.cos(lonDep) - yp * Math.sin(lonDep);
  const cyr = xp * Math.sin(lonDep) + yp * Math.cos(lonDep);
  const cp = project(cxr, cyr, 0);

  // Departure burn marker (triangle)
  const depP = project(perDist * Math.cos(lonDep), perDist * Math.sin(lonDep), 0);
  ctx.fillStyle = '#34d399';
  ctx.beginPath(); ctx.arc(depP.sx, depP.sy, 4.5, 0, Math.PI * 2); ctx.fill();

  // Craft icon (diamond + glow)
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cp.sx, cp.sy - 8); ctx.lineTo(cp.sx + 7, cp.sy); ctx.lineTo(cp.sx, cp.sy + 8); ctx.lineTo(cp.sx - 7, cp.sy);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.font = '11px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`探测器 ${Math.round(state.transferProgress * 100)}%`, cp.sx + 10, cp.sy - 10);
  ctx.restore();
}
function a1_rPer(b, aT) { return b.a_au; }

function hexToRgba(hex, a) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function formatDate(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fromBody() { return byId.get(state.fromId); }
function toBody() { return byId.get(state.toId); }

function renderPlanetList() {
  const ul = $('planet-list');
  ul.innerHTML = '';
  for (const b of bodies) {
    const li = document.createElement('li');
    const isOuter = b.a_au > 2;
    const isTerr = CATEGORY[b.id] === '类地行星';
    li.className = 'planet-item' + (b.id === state.selectedId ? ' selected' : '') +
      ((state.filter === 'all' || (state.filter === 'inner' && !isOuter) || (state.filter === 'outer' && isOuter) || (state.filter === 'terrestrial' && isTerr)) ? '' : ' hidden');
    li.dataset.id = b.id;
    li.dataset.role = 'planet-item';
    li.innerHTML = `<div class="planet-left"><span class="planet-dot" style="background:${b.color};color:${b.color}"></span><span>${b.name} <small style="color:var(--muted)">${b.english}</small></span></div><span class="planet-meta">${b.a_au.toFixed(3)} AU</span>`;
    li.addEventListener('click', () => selectPlanet(b.id));
    ul.appendChild(li);
  }
}

function selectPlanet(id) {
  state.selectedId = id;
  renderPlanetList();
  updateTelemetry();
}

function updateTelemetry() {
  const b = byId.get(state.selectedId);
  const st = bodyState(b, state.daysSinceJ2000);
  $('tel-a').textContent = `${b.a_au.toFixed(6)} AU`;
  $('tel-e').textContent = b.e.toFixed(6);
  $('tel-i').textContent = `${b.i_deg.toFixed(4)}°`;
  $('tel-period').textContent = `${b.period_days.toFixed(2)} 天`;
  $('tel-r').textContent = `${st.r_au.toFixed(4)} AU`;
  $('tel-r-km').textContent = `${(st.r_au * AU_KM / 1e6).toFixed(2)} 百万 km`;
  $('tel-v').textContent = `${st.v_kms.toFixed(2)} km/s`;
  $('tel-nu').textContent = `${st.nu_deg.toFixed(2)}°`;
  $('tel-m').textContent = `${st.M_deg.toFixed(2)}°`;
  $('kepler-iters').textContent = String(st.iterations);
  $('kepler-residual').textContent = st.residual.toExponential(1);
  $('sel-name').textContent = `${b.name} · ${b.english}`;
  $('sel-type').textContent = CATEGORY[b.id];
  $('sel-dot').style.background = b.color;
  $('sel-dot').style.color = b.color;
}

function updateClockUI() {
  const ms = j2000DaysToUnixMs(state.daysSinceJ2000);
  $('sim-date').textContent = formatDate(ms);
  $('sim-day-count').textContent = (state.daysSinceJ2000 >= 0 ? '+' : '') + state.daysSinceJ2000.toFixed(2);
  $('stage-epoch-badge').textContent = `EPOCH ${(2000 + state.daysSinceJ2000 / YEAR_DAYS).toFixed(3)}`;
  const stBadge = $('sim-status');
  stBadge.textContent = state.playing ? '运行中' : '已暂停';
  stBadge.className = 'badge ' + (state.playing ? 'running' : 'paused');
  $('btn-play').textContent = state.playing ? '暂停仿真' : '继续仿真';
}

function updateTransferUI() {
  const f = fromBody(), t = toBody();
  if (f === t) return;
  const tr = hohmannTransfer(f.a_au, t.a_au);
  const rp = requiredPhaseDeg(f.a_au, t.a_au, tr.transferDays);
  const phaseNow = phaseAngleDeg(f, t, state.daysSinceJ2000);
  let diff = ((phaseNow - rp.idealDeg + 180) % 360 + 360) % 360 - 180;
  $('dv-total').textContent = tr.dvTotal_kms.toFixed(3);
  $('tof').textContent = tr.transferDays.toFixed(1);
  $('dv1').textContent = `${tr.dv1_kms.toFixed(3)} km/s`;
  $('dv2').textContent = `${tr.dv2_kms.toFixed(3)} km/s`;
  $('a-trans').textContent = `${tr.aTrans_au.toFixed(4)} AU`;
  $('synodic').textContent = `${tr.synodicDays.toFixed(1)} 天`;
  $('phase-now').textContent = `${phaseNow.toFixed(2)}°`;
  $('phase-ideal').textContent = `${rp.idealDeg.toFixed(2)}°`;
  $('phase-err').textContent = `${Math.abs(diff).toFixed(2)}°`;
  $('transfer-pct').textContent = `${Math.round(state.transferProgress * 100)}%`;
  $('transfer-progress').value = String(Math.round(state.transferProgress * 1000));

  if (state.windowInfo) {
    $('window-date').textContent = formatDate(state.windowInfo.windowDateMs);
    const offsetNow = state.windowInfo.windowDayOffset + state.windowInfo.synodicBaseDay - state.daysSinceJ2000;
    const remainDays = (state.windowInfo.absoluteDay - state.daysSinceJ2000);
    $('window-countdown').textContent = remainDays.toFixed(1);
    $('window-err').textContent = `${state.windowInfo.phaseErrorAtWindowDeg.toFixed(3)}°`;
  }
}

function populateSelects() {
  for (const id of ['sel-from', 'sel-to']) {
    const s = $(id);
    for (const b of bodies) {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.name} (${b.a_au.toFixed(2)} AU)`;
      s.appendChild(opt);
    }
  }
  $('sel-from').value = state.fromId;
  $('sel-to').value = state.toId;
}

function renderElementsTable() {
  const tb = $('elements-table-body');
  tb.innerHTML = '';
  for (const b of bodies) {
    const st = bodyState(b, state.daysSinceJ2000);
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><span style="color:${b.color}">●</span> ${b.name} ${b.english}</td><td>${b.a_au.toFixed(7)}</td><td>${b.e.toFixed(6)}</td><td>${b.i_deg.toFixed(5)}</td><td>${b.Omega_deg.toFixed(4)}</td><td>${b.w_deg.toFixed(4)}</td><td>${b.n_deg_day.toFixed(6)}</td><td>${st.M_deg.toFixed(3)}</td><td>${st.r_au.toFixed(5)}</td>`;
    tr.style.cursor = 'pointer';
    tr.addEventListener('click', () => { selectPlanet(b.id); closeModal(); });
    tb.appendChild(tr);
  }
}

function openModal() { renderElementsTable(); $('elements-modal').classList.remove('hidden'); }
function closeModal() { $('elements-modal').classList.add('hidden'); }

// Wire events
$('btn-play').addEventListener('click', () => { state.playing = !state.playing; updateClockUI(); });
$('btn-today').addEventListener('click', () => { state.daysSinceJ2000 = unixMsToJ2000Days(Date.now()); updateClockUI(); updateTelemetry(); });
$('btn-reset').addEventListener('click', () => { state.daysSinceJ2000 = 0; updateClockUI(); updateTelemetry(); });
$('btn-open-table').addEventListener('click', openModal);
$('btn-close-table').addEventListener('click', closeModal);
$('elements-modal').addEventListener('click', (e) => { if (e.target === $('elements-modal')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

for (const btn of document.querySelectorAll('.speed-preset')) {
  btn.addEventListener('click', () => {
    state.speedDaysPerSec = Number(btn.dataset.days);
    document.querySelectorAll('.speed-preset').forEach(x => x.classList.toggle('active', x === btn));
    $('speed-label').textContent = btn.textContent;
    const logVal = Math.log10(Math.abs(state.speedDaysPerSec));
    $('speed-range').value = String(logVal);
    state.rangeLog = logVal;
  });
}
$('speed-range').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  state.rangeLog = v;
  state.speedDaysPerSec = Math.pow(10, v);
  const lbl = state.speedDaysPerSec >= 100 ? `${(state.speedDaysPerSec / 365.25).toFixed(2)} 年/秒` : `${state.speedDaysPerSec.toFixed(1)} 天/秒`;
  $('speed-label').textContent = lbl;
  document.querySelectorAll('.speed-preset').forEach(x => x.classList.remove('active'));
});
$('btn-jump-date').addEventListener('click', () => {
  const val = $('date-jump').value;
  if (!val) return;
  const ms = Date.parse(val + 'T00:00:00Z');
  if (!Number.isNaN(ms)) { state.daysSinceJ2000 = unixMsToJ2000Days(ms); updateClockUI(); updateTelemetry(); }
});
for (const btn of document.querySelectorAll('.seg')) {
  btn.addEventListener('click', () => {
    state.scaleMode = btn.dataset.scale;
    document.querySelectorAll('.seg').forEach(x => x.classList.toggle('active', x === btn));
    $('hud-scale').textContent = state.scaleMode === 'visual' ? '视觉压缩' : '线性 AU';
  });
}
$('chk-orbits').addEventListener('change', (e) => { state.showOrbits = e.target.checked; });
$('chk-labels').addEventListener('change', (e) => { state.showLabels = e.target.checked; });
$('chk-belt').addEventListener('change', (e) => { state.showBelt = e.target.checked; });
$('chk-grid').addEventListener('change', (e) => { state.showGrid = e.target.checked; });
$('tilt-range').addEventListener('input', (e) => { state.tiltDeg = Number(e.target.value); $('tilt-label').textContent = `${state.tiltDeg}°`; });

for (const chip of document.querySelectorAll('.filter-chip')) {
  chip.addEventListener('click', () => {
    state.filter = chip.dataset.filter;
    document.querySelectorAll('.filter-chip').forEach(x => x.classList.toggle('active', x === chip));
    renderPlanetList();
  });
}

$('sel-from').addEventListener('change', (e) => {
  state.fromId = e.target.value;
  if (state.fromId === state.toId) {
    const other = bodies.find(b => b.id !== state.fromId);
    state.toId = other.id; $('sel-to').value = state.toId;
  }
  state.windowInfo = null; $('btn-jump-window').disabled = true; $('window-date').textContent = '尚未解算';
  updateTransferUI();
});
$('sel-to').addEventListener('change', (e) => {
  state.toId = e.target.value;
  if (state.fromId === state.toId) {
    const other = bodies.find(b => b.id !== state.toId);
    state.fromId = other.id; $('sel-from').value = state.fromId;
  }
  state.windowInfo = null; $('btn-jump-window').disabled = true; $('window-date').textContent = '尚未解算';
  updateTransferUI();
});
$('transfer-progress').addEventListener('input', (e) => {
  state.transferProgress = Number(e.target.value) / 1000;
  state.transferAnimating = false;
  updateTransferUI();
});
$('btn-play-transfer').addEventListener('click', () => {
  state.transferProgress = 0;
  state.transferAnimating = true;
});
$('btn-calc-transfer').addEventListener('click', () => { state.windowInfo = null; updateTransferUI(); });
$('btn-find-window').addEventListener('click', () => {
  const tr = hohmannTransfer(fromBody().a_au, toBody().a_au);
  const info = nextLaunchWindow(fromBody(), toBody(), state.daysSinceJ2000, tr.transferDays);
  info.absoluteDay = state.daysSinceJ2000 + info.windowDayOffset;
  info.synodicBaseDay = 0;
  state.windowInfo = info;
  $('window-date').textContent = formatDate(info.windowDateMs);
  $('window-countdown').textContent = info.windowDayOffset.toFixed(1);
  $('window-err').textContent = `${info.phaseErrorAtWindowDeg.toFixed(3)}°`;
  $('btn-jump-window').disabled = false;
});
$('btn-jump-window').addEventListener('click', () => {
  if (state.windowInfo) {
    state.daysSinceJ2000 = state.windowInfo.absoluteDay;
    updateClockUI(); updateTelemetry(); updateTransferUI();
  }
});

// Canvas click to select nearest planet; wheel/drag vertical adjusts tilt
let pointerDown = null;
canvas.addEventListener('pointerdown', (e) => { pointerDown = { x: e.clientX, y: e.clientY, tilt: state.tiltDeg }; });
canvas.addEventListener('pointerup', (e) => {
  if (!pointerDown) return;
  const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  if (moved < 5) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    let best = null, bestD = 28;
    for (const b of bodies) {
      const st = bodyState(b, state.daysSinceJ2000);
      const p = project(st.x, st.y, st.z);
      const d = Math.hypot(p.sx - mx, p.sy - my);
      if (d < bestD) { bestD = d; best = b.id; }
    }
    if (best) selectPlanet(best);
  }
  pointerDown = null;
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown) return;
  const dy = e.clientY - pointerDown.y;
  if (Math.abs(dy) > 6) {
    state.tiltDeg = Math.max(0, Math.min(75, Math.round(pointerDown.tilt - dy * 0.35)));
    $('tilt-range').value = String(state.tiltDeg);
    $('tilt-label').textContent = `${state.tiltDeg}°`;
  }
});

populateSelects();
renderPlanetList();
updateClockUI();
updateTelemetry();
updateTransferUI();

let lastT = performance.now();
let uiTimer = 0;
function loop(now) {
  const dt = Math.min((now - lastT) / 1000, 0.1);
  lastT = now;
  if (state.playing) state.daysSinceJ2000 += state.speedDaysPerSec * dt;
  if (state.transferAnimating) {
    state.transferProgress = Math.min(1, state.transferProgress + dt * 0.22);
    if (state.transferProgress >= 1) state.transferAnimating = false;
  }
  drawScene(now / 1000);
  uiTimer += dt;
  if (uiTimer >= 0.12) {
    uiTimer = 0;
    updateClockUI();
    updateTelemetry();
    updateTransferUI();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Expose read-only diagnostics hook for automated acceptance tests
window.__HELIOS__ = {
  getState: () => ({ ...state }),
  bodyState: (id, day) => bodyState(byId.get(id), day != null ? day : state.daysSinceJ2000),
  hohmann: (f, t) => hohmannTransfer(byId.get(f).a_au, byId.get(t).a_au),
  version: '1.0.0'
};
