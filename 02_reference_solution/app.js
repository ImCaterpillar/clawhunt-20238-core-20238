/* ATLAS-9 UI, Canvas Renderer & Interaction Controller */
(function () {
  'use strict';
  const E = window.BallisticEngine;

  const PRESETS = {
    calm: { label: '静风标准', v0: 240, angleDeg: 52, cd: 0.42, massKg: 32, areaM2: 0.04, windMs: 0, shearPerKm: 0, crosswindMs: 0, densityScale: 1, gravity: 9.81, targetDist: 2550 },
    tailwind: { label: '强顺风', v0: 235, angleDeg: 50, cd: 0.42, massKg: 32, areaM2: 0.04, windMs: 15, shearPerKm: 10, crosswindMs: 0, densityScale: 1, gravity: 9.81, targetDist: 2850 },
    headwind: { label: '逆风压制', v0: 245, angleDeg: 54, cd: 0.42, massKg: 32, areaM2: 0.04, windMs: -15, shearPerKm: -8, crosswindMs: 0, densityScale: 1, gravity: 9.81, targetDist: 2250 },
    cross_shear: { label: '侧风切变', v0: 230, angleDeg: 48, cd: 0.45, massKg: 32, areaM2: 0.04, windMs: 8, shearPerKm: 16, crosswindMs: 14, densityScale: 1, gravity: 9.81, targetDist: 2850 },
    thin_air: { label: '稀薄高空', v0: 240, angleDeg: 50, cd: 0.35, massKg: 32, areaM2: 0.04, windMs: 5, shearPerKm: 8, crosswindMs: 0, densityScale: 0.55, gravity: 9.81, targetDist: 3400 }
  };

  const TRAJ_COLORS = ['#38bdf8', '#fbbf24', '#34d399', '#a78bfa', '#fb923c', '#f472b6'];

  const state = {
    params: Object.assign({}, E.DEFAULTS, { gravity: 9.81 }),
    trajectory: null,
    vacuum: null,
    history: [],
    playing: false,
    playTime: 0,
    follow: true,
    showVacuum: true,
    showStream: true,
    zoom: 1,
    panX: 0,
    panY: 0,
    mc: null,
    toleranceM: 80,
    lastSolve: null,
    fps: 60,
    seed: 4476
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $('rangeCanvas');
  const ctx = canvas.getContext('2d');
  const windCanvas = $('windCanvas');
  const wctx = windCanvas.getContext('2d');
  const cepCanvas = $('cepCanvas');
  const cctx = cepCanvas.getContext('2d');

  const BINDINGS = [
    { key: 'v0', slider: 'v0Slider', input: 'v0Input' },
    { key: 'angleDeg', slider: 'angleSlider', input: 'angleInput' },
    { key: 'cd', slider: 'cdSlider', input: 'cdInput' },
    { key: 'massKg', slider: 'massSlider', input: 'massInput' },
    { key: 'areaM2', slider: 'areaSlider', input: 'areaInput' },
    { key: 'windMs', slider: 'windSlider', input: 'windInput' },
    { key: 'shearPerKm', slider: 'shearSlider', input: 'shearInput' },
    { key: 'crosswindMs', slider: 'crosswindSlider', input: 'crosswindInput' },
    { key: 'densityScale', slider: 'densitySlider', input: 'densityInput' },
    { key: 'gravity', slider: 'gravitySlider', input: 'gravityInput' },
    { key: 'targetDist', slider: 'targetSlider', input: 'targetInput' }
  ];

  let recomputeTimer = null;
  let toastTimer = null;

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function syncInputsFromState() {
    for (const b of BINDINGS) {
      const val = state.params[b.key];
      $(b.slider).value = val;
      $(b.input).value = val;
    }
    $('targetInput').value = state.params.targetDist;
    $('targetSlider').value = Math.min(5500, Math.max(500, state.params.targetDist));
  }

  function syncNumbersOnly() {
    for (const b of BINDINGS) $(b.input).value = state.params[b.key];
    $('targetSlider').value = Math.min(5500, Math.max(500, state.params.targetDist));
  }

  function computeTrajectories() {
    state.trajectory = E.simulate(state.params, { dt: 0.005, sampleEvery: 0.05 });
    // Vacuum trajectory as synthetic trajectory points for rendering
    const th = state.params.angleDeg * Math.PI / 180;
    const vx = state.params.v0 * Math.cos(th);
    const vy0 = state.params.v0 * Math.sin(th);
    const g = state.params.gravity;
    const T = state.trajectory.vacuumFlightTime;
    const pts = [];
    for (let i = 0; i <= 120; i++) {
      const t = T * i / 120;
      pts.push({ t, x: vx * t, y: E.LAUNCH_Y + vy0 * t - 0.5 * g * t * t, z: 0, speed: Math.hypot(vx, vy0 - g * t) });
    }
    state.vacuum = { range: state.trajectory.vacuumRange, flightTime: T, points: pts };
  }

  function updateReadouts() {
    const tr = state.trajectory;
    if (!tr) return;
    $('mRange').innerHTML = tr.range.toFixed(1) + ' <small>m</small>';
    $('mVacuumRange').textContent = '真空 ' + tr.vacuumRange.toFixed(0) + ' m';
    $('mDragLoss').textContent = tr.dragLossPct.toFixed(1) + '%';
    $('mApex').innerHTML = tr.apex.toFixed(1) + ' <small>m</small>';
    $('mApexTime').textContent = 't=' + tr.apexTime.toFixed(2) + ' s';
    $('mFlightTime').innerHTML = tr.flightTime.toFixed(2) + ' <small>s</small>';
    $('mImpactSpeed').textContent = '着速 ' + tr.impactSpeed.toFixed(1) + ' m/s';
    $('mDrift').innerHTML = tr.drift.toFixed(1) + ' <small>m</small>';
    $('mCep').textContent = state.mc ? ('CEP: ' + state.mc.cep.toFixed(1) + ' m') : 'CEP: — m';

    const maxT = tr.flightTime;
    const t = Math.min(state.playTime, maxT);
    const pos = E.sampleAtTime(tr, t);
    const pct = maxT > 0 ? (t / maxT * 1000) : 0;
    $('timeScrubber').value = Math.round(pct);
    $('timeReadout').textContent = 't = ' + t.toFixed(2) + ' / ' + maxT.toFixed(2) + ' s';
    $('posReadout').textContent = 'x=' + pos.x.toFixed(0) + 'm · h=' + Math.max(0, pos.y - 30).toFixed(0) + 'm · v=' + pos.speed.toFixed(1) + 'm/s';
    const ePct = Math.max(0, (pos.speed * pos.speed) / (state.params.v0 * state.params.v0) * 100);
    $('energyReadout').textContent = '动能 ' + ePct.toFixed(0) + '%';

    const wNow = state.params.windMs + state.params.shearPerKm * (Math.max(0, pos.y - 30) / 1000);
    $('hudAlt').textContent = Math.max(0, pos.y - 30).toFixed(0) + ' m';
    $('hudWind').textContent = wNow.toFixed(1) + ' m/s';
    $('zoomBadge').textContent = Math.round(state.zoom * 100) + '%';
    $('simStatusText').textContent = state.playing ? 'SIMULATING · 仿真中' : 'READY · 待命';
    $('simStatusDot').style.background = state.playing ? '#fbbf24' : '#34d399';
    $('simStatusDot').style.boxShadow = state.playing ? '0 0 8px #fbbf24' : '0 0 8px #34d399';
  }

  function renderHistoryList() {
    const ul = $('historyList');
    ul.innerHTML = '';
    state.history.forEach((h, idx) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      const sw = document.createElement('span');
      sw.className = 'hist-swatch';
      sw.style.background = h.color;
      label.appendChild(sw);
      label.appendChild(document.createTextNode('#' + (idx + 1) + ' v=' + h.v0 + ' θ=' + h.angleDeg.toFixed(1) + '°'));
      const r = document.createElement('b');
      r.style.color = h.color;
      r.textContent = h.range.toFixed(0) + 'm';
      li.appendChild(label);
      li.appendChild(r);
      ul.appendChild(li);
    });
  }

  function pushHistory() {
    state.history.push({
      color: TRAJ_COLORS[state.history.length % TRAJ_COLORS.length],
      v0: state.params.v0,
      angleDeg: state.params.angleDeg,
      range: state.trajectory.range,
      drift: state.trajectory.drift,
      params: Object.assign({}, state.params),
      trajectory: state.trajectory
    });
    if (state.history.length > 6) state.history.shift();
    renderHistoryList();
  }

  // ---- World-to-screen mapping ----
  function viewTransform() {
    const w = canvas.width, h = canvas.height;
    // Fit world x in [ -150, maxRange*1.12 ] and altitude in [ 0, maxApex*1.25 ]
    const maxR = Math.max(state.params.targetDist * 1.15, state.trajectory ? state.trajectory.range * 1.12 : 3000, 1800);
    const maxH = Math.max(state.trajectory ? state.trajectory.apex * 1.22 : 900, 700);
    const worldW = maxR + 300;
    const worldH = maxH + 120;
    const baseScale = Math.min(w / worldW, h / worldH);
    const scale = baseScale * state.zoom;
    let originX = 55 - state.panX * scale;
    let groundY = h - 48 + state.panY * scale;
    if (state.follow && state.playing) {
      const pos = E.sampleAtTime(state.trajectory, state.playTime);
      const sx = originX + pos.x * scale;
      if (sx > w * 0.62) originX -= (sx - w * 0.62);
      const sy = groundY - pos.y * scale;
      if (sy < h * 0.3) groundY += (h * 0.3 - sy);
    }
    return { scale, originX, groundY, w, h };
  }

  function worldToScreen(x, y, v) {
    return { x: v.originX + x * v.scale, y: v.groundY - y * v.scale };
  }

  function drawRange() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(300, Math.round(rect.width * dpr));
    const ch = Math.max(200, Math.round(rect.height * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }

    const w = canvas.width, h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#070e1c');
    grad.addColorStop(0.65, '#10223a');
    grad.addColorStop(1, '#18334d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const v = viewTransform();
    // Grid lines (every 250m or adaptive)
    const stepX = v.scale < 0.15 ? 500 : 250;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.lineWidth = 1;
    ctx.font = `${Math.max(10, 11 * dpr)}px Consolas, monospace`;
    ctx.fillStyle = 'rgba(143, 166, 194, 0.75)';
    for (let gx = 0; gx <= 12000; gx += stepX) {
      const p = worldToScreen(gx, 0, v);
      if (p.x < 0 || p.x > w) continue;
      ctx.beginPath(); ctx.moveTo(p.x, 0); ctx.lineTo(p.x, h); ctx.stroke();
      ctx.fillText((gx / 1000).toFixed(gx % 1000 === 0 ? 1 : 2) + 'km', p.x + 3, h - 8);
    }
    const stepY = v.scale < 0.14 ? 500 : 200;
    for (let gy = 0; gy < 6000; gy += stepY) {
      const p = worldToScreen(0, gy, v);
      if (p.y < 0 || p.y > h - 40) continue;
      ctx.beginPath(); ctx.moveTo(0, p.y); ctx.lineTo(w, p.y); ctx.stroke();
      ctx.fillText(gy + 'm', 6, p.y - 4);
    }

    // Terrain polygon
    ctx.beginPath();
    const xStart = Math.max(0, (0 - v.originX) / v.scale - 200);
    const xEnd = (w - v.originX) / v.scale + 300;
    for (let x = xStart; x <= xEnd; x += 25) {
      const p = worldToScreen(x, E.terrainHeight(x, false), v);
      if (x === xStart) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.lineTo(w + 20, h + 20);
    ctx.lineTo(-20, h + 20);
    ctx.closePath();
    const tgrad = ctx.createLinearGradient(0, v.groundY - 120 * v.scale, 0, h);
    tgrad.addColorStop(0, '#153d3a');
    tgrad.addColorStop(1, '#091b22');
    ctx.fillStyle = tgrad;
    ctx.fill();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Wind streamlines particles
    if (state.showStream) {
      const now = performance.now() * 0.001;
      for (let i = 0; i < 42; i++) {
        const baseX = ((i * 173.7) % 5200);
        const alt = 120 + ((i * 97.3) % 1500);
        const wAlt = state.params.windMs + state.params.shearPerKm * (alt / 1000);
        const drift = (now * (30 + wAlt * 6) + baseX) % 5200;
        const x = (i % 2 === 0) ? drift : (5200 - drift);
        const len = Math.max(12, Math.min(90, Math.abs(wAlt) * 4)) * Math.sign(wAlt || 1);
        const p1 = worldToScreen(x, alt + 30, v);
        const p2 = worldToScreen(x + len, alt + 30, v);
        ctx.strokeStyle = wAlt >= 0 ? 'rgba(251, 191, 36, 0.38)' : 'rgba(167, 139, 250, 0.38)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
    }

    // Target bullseye + tolerance rings + CEP ellipse (in plan-like projected ring)
    const tPos = worldToScreen(state.params.targetDist, E.terrainHeight(state.params.targetDist, false), v);
    const tolPx = Math.max(6, state.toleranceM * v.scale);
    ctx.save();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2;
    [tolPx, tolPx * 0.6, tolPx * 0.25].forEach((rx, idx) => {
      ctx.globalAlpha = 0.35 + idx * 0.25;
      ctx.beginPath(); ctx.ellipse(tPos.x, tPos.y, rx, Math.max(3, rx * 0.18), 0, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(tPos.x - 1.5, tPos.y - 46, 3, 46);
    ctx.beginPath(); ctx.moveTo(tPos.x, tPos.y - 46); ctx.lineTo(tPos.x + 22, tPos.y - 39); ctx.lineTo(tPos.x, tPos.y - 32); ctx.fill();
    ctx.font = `${Math.max(10, 11 * dpr)}px Consolas, monospace`;
    ctx.fillText('TARGET ' + (state.params.targetDist / 1000).toFixed(2) + 'km', tPos.x - 44, tPos.y - 54);
    ctx.restore();

    // CEP dispersion footprint ellipse (side-projected spread scaled by crosswind factor)
    if (state.mc) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
      ctx.setLineDash([4, 4]);
      const rx = Math.max(4, state.mc.cep * v.scale * 1.35);
      ctx.beginPath(); ctx.ellipse(tPos.x, tPos.y - 2, rx, Math.max(5, rx * 0.12), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Launch pad + angle arc + barrel
    const base0 = worldToScreen(0, 30, v);
    const barrelLen = 64 * Math.max(1, v.scale * 2.5);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(base0.x, base0.y);
    ctx.lineTo(base0.x + Math.cos(state.params.angleDeg * Math.PI / 180) * barrelLen, base0.y - Math.sin(state.params.angleDeg * Math.PI / 180) * barrelLen);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.fillRect(base0.x - 14, base0.y - 8, 28, 14);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(base0.x, base0.y, 46, -state.params.angleDeg * Math.PI / 180, 0);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('θ=' + state.params.angleDeg.toFixed(1) + '°', base0.x + 50, base0.y - 12);

    // Vacuum dashed reference
    if (state.showVacuum && state.vacuum) {
      ctx.save();
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      state.vacuum.points.forEach((pt, i) => {
        const p = worldToScreen(pt.x, pt.y, v);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Historical trajectories
    state.history.forEach((h) => {
      ctx.save();
      ctx.strokeStyle = h.color;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 2;
      ctx.beginPath();
      h.trajectory.points.forEach((pt, i) => {
        const p = worldToScreen(pt.x, pt.y, v);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      const end = h.trajectory.points[h.trajectory.points.length - 1];
      const ep = worldToScreen(end.x, end.y, v);
      ctx.fillStyle = h.color;
      ctx.beginPath(); ctx.arc(ep.x, ep.y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    // Current predicted trajectory (full or up to current playtime)
    if (state.trajectory) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3;
      ctx.beginPath();
      let lastPt = null;
      for (let i = 0; i < state.trajectory.points.length; i++) {
        const pt = state.trajectory.points[i];
        if (state.playTime > 0 && pt.t > state.playTime) break;
        const p = worldToScreen(pt.x, pt.y, v);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        lastPt = pt;
      }
      ctx.stroke();
      ctx.restore();

      // Projectile & velocity vector
      const pos = E.sampleAtTime(state.trajectory, Math.min(state.playTime, state.trajectory.flightTime));
      const cur = worldToScreen(pos.x, pos.y, v);
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(cur.x, cur.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;

      // velocity direction tangent
      const dt = 0.05;
      const t2 = Math.min(state.trajectory.flightTime, pos.t + dt);
      const pos2 = E.sampleAtTime(state.trajectory, t2);
      let dx = pos2.x - pos.x, dy = pos2.y - pos.y;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      const vLen = 48;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cur.x, cur.y);
      ctx.lineTo(cur.x + dx * vLen, cur.y - dy * vLen);
      ctx.stroke();
      // arrowhead
      ctx.beginPath();
      ctx.moveTo(cur.x + dx * vLen, cur.y - dy * vLen);
      ctx.lineTo(cur.x + dx * (vLen - 9) - dy * 5, cur.y - dy * (vLen - 9) - dx * 5);
      ctx.lineTo(cur.x + dx * (vLen - 9) + dy * 5, cur.y - dy * (vLen - 9) + dx * 5);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      void lastPt;
    }
  }

  function drawWindProfile() {
    const rect = windCanvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(100, Math.round(rect.width * dpr));
    const H = Math.max(60, Math.round(rect.height * dpr));
    if (windCanvas.width !== W || windCanvas.height !== H) { windCanvas.width = W; windCanvas.height = H; }
    wctx.fillStyle = '#070d1a';
    wctx.fillRect(0, 0, W, H);
    wctx.strokeStyle = 'rgba(56,189,248,0.12)';
    wctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      wctx.beginPath(); wctx.moveTo(W * i / 4, 0); wctx.lineTo(W * i / 4, H); wctx.stroke();
    }
    wctx.strokeStyle = 'rgba(251,191,36,0.9)';
    wctx.lineWidth = 2 * dpr;
    wctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const altKm = i / 50 * 10; // 0..10 km
      const w = state.params.windMs + state.params.shearPerKm * altKm;
      const x = W * (0.5 + w / 90);
      const y = H - 6 - (altKm / 10) * (H - 14);
      if (i === 0) wctx.moveTo(x, y); else wctx.lineTo(x, y);
    }
    wctx.stroke();
    wctx.fillStyle = '#fbbf24';
    wctx.font = `${10 * dpr}px Consolas, monospace`;
    const wGround = state.params.windMs;
    wctx.fillText('w₀=' + wGround.toFixed(1) + 'm/s', 6, H - 8);
    $('windTopReadout').textContent = '10km 处 ' + (state.params.windMs + state.params.shearPerKm * 10).toFixed(1) + ' m/s';
  }

  function drawCepPlot() {
    const rect = cepCanvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(120, Math.round(rect.width * dpr));
    const H = Math.max(80, Math.round(rect.height * dpr));
    if (cepCanvas.width !== W || cepCanvas.height !== H) { cepCanvas.width = W; cepCanvas.height = H; }
    cctx.fillStyle = '#070d1a';
    cctx.fillRect(0, 0, W, H);
    const cx = W * 0.5, cy = H * 0.5;
    const scale = W / 900; // +-450m window
    cctx.strokeStyle = 'rgba(56,189,248,0.12)';
    cctx.lineWidth = 1;
    cctx.beginPath(); cctx.moveTo(cx, 0); cctx.lineTo(cx, H); cctx.moveTo(0, cy); cctx.lineTo(W, cy); cctx.stroke();

    // Target ring
    const tolPx = state.toleranceM * scale;
    cctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
    cctx.setLineDash([4, 3]);
    cctx.beginPath(); cctx.arc(cx, cy, tolPx, 0, Math.PI * 2); cctx.stroke();
    cctx.setLineDash([]);

    if (state.mc) {
      // bias offset from target shown explicitly
      const biasX = state.mc.meanRangeError;
      cctx.strokeStyle = '#fb7185';
      cctx.lineWidth = 1.5 * dpr;
      cctx.beginPath(); cctx.arc(cx + biasX * scale, cy - state.mc.meanDrift * scale, Math.max(2, state.mc.cep * scale), 0, Math.PI * 2); cctx.stroke();
      for (const p of state.mc.points) {
        const px = cx + (p.x - state.params.targetDist) * scale;
        const py = cy - (p.z - state.mc.meanDrift) * scale;
        cctx.fillStyle = Math.hypot(p.x - state.params.targetDist, p.z) <= state.toleranceM ? '#34d399' : 'rgba(251,113,133,0.8)';
        cctx.fillRect(px - 1.3, py - 1.3, 2.6, 2.6);
      }
      // mean marker
      cctx.fillStyle = '#fbbf24';
      cctx.beginPath(); cctx.arc(cx + biasX * scale, cy - state.mc.meanDrift * scale, 3.5, 0, Math.PI * 2); cctx.fill();
    }
  }

  function renderAll() {
    drawRange();
    drawWindProfile();
    drawCepPlot();
    updateReadouts();
  }

  // ---- Actions exposed for UI & automated verification ----
  function setParam(key, value, fromInput) {
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    state.params[key] = num;
    for (const b of BINDINGS) {
      if (b.key === key) {
        if (fromInput !== 'slider') $(b.slider).value = Math.min(Number($(b.slider).max), Math.max(Number($(b.slider).min), num));
        if (fromInput !== 'input') $(b.input).value = num;
      }
    }
    state.playing = false;
    state.playTime = 0;
    computeTrajectories();
    renderAll();
  }

  function applyPreset(id) {
    const p = PRESETS[id];
    if (!p) return false;
    state.params = Object.assign({}, E.DEFAULTS, p);
    state.toleranceM = id === 'tailwind' ? 80 : id === 'headwind' ? 80 : 80;
    state.playing = false;
    state.playTime = 0;
    state.panX = 0; state.panY = 0; state.zoom = 1;
    document.querySelectorAll('.preset-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.preset === id));
    document.querySelectorAll('.target-chip').forEach((btn) => btn.classList.toggle('active', Number(btn.dataset.dist) === state.params.targetDist));
    syncInputsFromState();
    computeTrajectories();
    renderAll();
    toast('已载入预设：' + p.label);
    return true;
  }

  function fireShot() {
    state.playTime = 0;
    state.playing = true;
    pushHistory();
    toast('试射已叠加至历史轨迹（共 ' + state.history.length + ' 条）');
  }

  function solveFire() {
    const mode = $('solveMode').value;
    const target = Number($('targetInput').value) || state.params.targetDist;
    state.params.targetDist = target;
    const res = E.solveFire(state.params, target, mode, 40, 0.8);
    state.lastSolve = res;
    if (res.feasible || Number.isFinite(res.value)) {
      if (mode === 'speed') {
        state.params.v0 = Math.min(650, Math.max(60, Math.round(res.value * 100) / 100));
      } else {
        state.params.angleDeg = Math.min(85, Math.max(8, Math.round(res.value * 100) / 100));
      }
      // Recompute with exact solved values to update trajectory
      const exact = E.simulate(state.params, { dt: 0.005, sampleEvery: 0.05 });
      state.playTime = 0; state.playing = false;
      syncInputsFromState();
      computeTrajectories();
      $('solveReadout').textContent = (res.feasible ? '✓ 解算收敛' : '△ 已达搜索边界') + ' · ' + (mode === 'speed' ? 'v₀=' : 'θ=') + res.value.toFixed(2) + ' · 迭代 ' + res.iterations + ' 次 · 残差 ' + res.residual_m.toFixed(2) + ' m';
      void exact;
      renderAll();
      return res;
    }
    return res;
  }

  function runMonteCarlo() {
    const sv = Number($('sigmaVInput').value);
    const sa = Number($('sigmaAngleInput').value);
    state.seed = (state.seed + 17) >>> 0;
    state.mc = E.runMonteCarlo(state.params, 100, sv, sa, state.seed, state.toleranceM);
    $('cepVal').textContent = state.mc.cep.toFixed(1) + ' m';
    $('hitRateVal').textContent = state.mc.hitRate.toFixed(1) + '%';
    $('mcSummary').textContent = '样本 ' + state.mc.count + ' 发 · 均值偏差 ' + state.mc.meanRangeError.toFixed(1) + ' m · 绿点=命中靶环';
    renderAll();
    return state.mc;
  }

  function clearTrajectories() {
    state.history = [];
    state.mc = null;
    state.playTime = 0;
    state.playing = false;
    $('cepVal').textContent = '— m';
    $('hitRateVal').textContent = '—%';
    $('mcSummary').textContent = '点击「100 发散布」生成落点椭圆';
    $('solveReadout').textContent = '落点误差容限 ±' + state.toleranceM + ' m · 尚未解算';
    renderHistoryList();
    renderAll();
  }

  // ---- Event wiring ----
  for (const b of BINDINGS) {
    $(b.slider).addEventListener('input', (ev) => setParam(b.key, ev.target.value, 'slider'));
    $(b.input).addEventListener('change', (ev) => {
      setParam(b.key, ev.target.value, 'input');
      syncNumbersOnly();
    });
  }
  $('targetInput').addEventListener('change', () => {
    state.toleranceM = Math.max(30, Math.round(state.params.targetDist * 0.0314));
    renderAll();
  });

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });
  document.querySelectorAll('.target-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.target-chip').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.params.targetDist = Number(btn.dataset.dist);
      state.toleranceM = Number(btn.dataset.tol);
      $('targetInput').value = state.params.targetDist;
      $('targetSlider').value = state.params.targetDist;
      $('solveReadout').textContent = '落点误差容限 ±' + state.toleranceM + ' m · 目标已切换';
      renderAll();
    });
  });

  $('solveBtn').addEventListener('click', solveFire);
  $('mcBtn').addEventListener('click', runMonteCarlo);
  $('clearTrajBtn').addEventListener('click', () => { clearTrajectories(); toast('已清空历史轨迹与散布'); });
  $('stepFireBtn').addEventListener('click', fireShot);

  $('playBtn').addEventListener('click', () => {
    if (state.playing) {
      state.playing = false;
      $('playBtn').textContent = '▶ 继续演示';
    } else {
      if (state.playTime >= state.trajectory.flightTime) state.playTime = 0;
      state.playing = true;
      $('playBtn').textContent = '⏸ 暂停演示';
    }
    renderAll();
  });

  $('timeScrubber').addEventListener('input', (ev) => {
    state.playing = false;
    $('playBtn').textContent = '▶ 发射演示';
    state.playTime = (Number(ev.target.value) / 1000) * state.trajectory.flightTime;
    renderAll();
  });

  function bindToggle(id, key) {
    $(id).addEventListener('click', () => {
      state[key] = !state[key];
      $(id).classList.toggle('active', state[key]);
      renderAll();
    });
  }
  bindToggle('followBtn', 'follow');
  bindToggle('vacuumToggle', 'showVacuum');
  bindToggle('streamToggle', 'showStream');

  $('exportBtn').addEventListener('click', () => {
    const data = {
      exported_at: new Date().toISOString(),
      params: state.params,
      trajectory_summary: state.trajectory ? {
        range: state.trajectory.range, apex: state.trajectory.apex, flightTime: state.trajectory.flightTime,
        drift: state.trajectory.drift, dragLossPct: state.trajectory.dragLossPct, vacuumRange: state.trajectory.vacuumRange
      } : null,
      history_count: state.history.length,
      cep: state.mc ? state.mc.cep : null
    };
    state.lastExport = data;
    toast('弹道摘要已生成（' + data.history_count + ' 条历史轨迹），可在控制台读取 window.__atlas.lastExport');
  });

  // Canvas pan & zoom
  let drag = null;
  canvas.addEventListener('pointerdown', (ev) => {
    drag = { x: ev.clientX, y: ev.clientY, panX: state.panX, panY: state.panY };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const v = viewTransform();
    state.panX = drag.panX + (ev.clientX - drag.x) / (v.scale * state.zoom);
    state.panY = drag.panY - (ev.clientY - drag.y) / (v.scale * state.zoom);
    if (state.follow) { state.follow = false; $('followBtn').classList.remove('active'); }
    renderAll();
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY < 0 ? 1.12 : 0.89;
    state.zoom = Math.min(5, Math.max(0.4, state.zoom * factor));
    renderAll();
  }, { passive: false });

  window.addEventListener('resize', renderAll);

  let lastFrame = performance.now();
  let fpsAccum = 0, fpsCount = 0;
  function loop(now) {
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;
    fpsAccum += dt; fpsCount++;
    if (fpsAccum >= 0.5) {
      state.fps = Math.round(fpsCount / fpsAccum);
      $('fpsReadout').textContent = state.fps + ' FPS';
      fpsAccum = 0; fpsCount = 0;
    }
    if (state.playing) {
      state.playTime += dt;
      if (state.playTime >= state.trajectory.flightTime) {
        state.playTime = state.trajectory.flightTime;
        state.playing = false;
        $('playBtn').textContent = '▶ 发射演示';
      }
      renderAll();
    }
    requestAnimationFrame(loop);
  }

  computeTrajectories();
  renderAll();
  requestAnimationFrame(loop);

  window.__atlas = {
    state,
    setParam: (k, v) => { setParam(k, v); },
    applyPreset,
    fireShot,
    solveFire,
    runMonteCarlo,
    clearTrajectories,
    engine: E,
    getTrajectory: () => state.trajectory,
    renderAll
  };
})();
