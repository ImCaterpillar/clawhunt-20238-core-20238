// scenes.js — four bespoke chapter scenes for NEON HORIZON (#12453)
import { CHAPTERS, clamp, lerp, smoothstep, easeOutCubic, rgba, mixHex, makeRng, bandAverage } from './data.js';

const W = 1280, H = 720;
const TAU = Math.PI * 2;

// ---------- shared typographic helpers ----------
function drawLetters(ctx, text, cx, y, opts) {
  const { t, startT = 0, stagger = 0.045, cfg, size = 54, weight = 800, spacing = 8, align = 'center' } = opts;
  ctx.save();
  ctx.font = `${weight} ${size}px "Segoe UI", "Microsoft YaHei", sans-serif`;
  ctx.textBaseline = 'middle';
  const chars = [...text];
  const meas = chars.map(c => ctx.measureText(c).width + spacing);
  const total = meas.reduce((a, b) => a + b, 0) - spacing;
  let x = align === 'center' ? cx - total / 2 : cx;
  for (let i = 0; i < chars.length; i++) {
    const p = clamp((t - startT - i * stagger) / 0.42, 0, 1);
    if (p <= 0) { x += meas[i]; continue; }
    const e = easeOutCubic(p);
    ctx.save();
    ctx.translate(x + meas[i] / 2, y + (1 - e) * 26);
    ctx.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e);
    ctx.globalAlpha = e;
    ctx.shadowColor = cfg.primary;
    ctx.shadowBlur = 26 * e;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    x += meas[i];
  }
  ctx.restore();
  return total;
}

function drawCue(ctx, text, cx, y, alpha, cfg) {
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.font = '500 19px "Microsoft YaHei", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = rgba(cfg.accent, 0.95);
  ctx.shadowColor = cfg.accent;
  ctx.shadowBlur = 14;
  ctx.fillText(text, cx, y);
  ctx.restore();
}

function ring(ctx, cx, cy, r, color, width, alpha, dash) {
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0.1, r), 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function polyline(ctx, pts, color, width, alpha, close = false) {
  if (!pts.length) return;
  ctx.save();
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function bezierPoint(p0, p1, p2, p3, u) {
  const v = 1 - u;
  return [
    v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
    v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]
  ];
}

// ================= CHAPTER 0 · NEBULA AWAKENING =================
function sceneNebula(ctx, S) {
  const { localMs, t, bands, bass, mid, cfg } = S;
  const intro = smoothstep(0, 1400, localMs);
  const cx = 640, cy = 318;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 96-band radial spectrum halo (two mirrored layers)
  for (let layer = 0; layer < 2; layer++) {
    const baseR = layer === 0 ? 150 : 188;
    const n = 96;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU - Math.PI / 2 + t * 0.06 * (layer ? -1 : 1);
      const amp = bands[i] * (layer ? 0.55 : 1.0) * intro;
      const r0 = baseR;
      const r1 = baseR + 18 + amp * 185;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      ctx.strokeStyle = i % 2 === 0 ? rgba(cfg.primary, 0.55 * intro) : rgba(cfg.secondary, 0.5 * intro);
      ctx.lineWidth = layer ? 2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + ca * r0, cy + sa * r0);
      ctx.lineTo(cx + ca * r1, cy + sa * r1);
      ctx.stroke();
    }
  }

  // Bezier sound-wave rings (3 nested closed bezier loops modulated by low/mid bands)
  for (let k = 0; k < 3; k++) {
    const N = 72;
    const pts = [];
    const baseR = 118 + k * 34;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + t * (0.18 + k * 0.07);
      const band = bands[(i * 3 + k * 17) % 96];
      const r = baseR + band * 48 * Math.sin(t * 1.3 + i * 0.5 + k) * intro + bass * 22 * (k + 1);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    // convert ring to smooth closed cubic bezier segments
    ctx.save();
    ctx.strokeStyle = rgba(k === 1 ? cfg.secondary : cfg.primary, 0.42 * intro);
    ctx.lineWidth = 1.6 + k * 0.4;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % N];
      const p2 = pts[(i + 2) % N];
      if (i === 0) ctx.moveTo(p0[0], p0[1]);
      const c1 = [p1[0] + (p1[0] - p0[0]) / 6, p1[1] + (p1[1] - p0[1]) / 6];
      const c2 = [p1[0] - (p2[0] - p0[0]) / 6, p1[1] - (p2[1] - p0[1]) / 6];
      ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p1[0], p1[1]);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Orbital light particles with bezier trails
  for (let j = 0; j < 5; j++) {
    const u = ((t * 0.16 + j * 0.21) % 1);
    const anchor = [
      [cx - 520, cy + 210], [cx - 200, cy - 260], [cx + 460, cy - 220], [cx + 540, cy + 160], [cx + 30, cy + 300]
    ][j];
    const ctrl1 = [cx + Math.cos(j * 1.7 + t * 0.5) * 260, cy - 250 + j * 50];
    const ctrl2 = [cx + Math.sin(j * 1.1 + t * 0.4) * 320, cy + 260 - j * 40];
    const pts = [];
    for (let s = 0; s <= 46; s++) pts.push(bezierPoint(anchor, ctrl1, ctrl2, [cx, cy], (s / 46) * u));
    polyline(ctx, pts, j % 2 ? cfg.secondary : cfg.primary, 1.8, 0.35 * intro);
    const head = pts[pts.length - 1];
    const g = ctx.createRadialGradient(head[0], head[1], 0, head[0], head[1], 22);
    g.addColorStop(0, rgba(cfg.accent, 0.95 * intro));
    g.addColorStop(1, rgba(cfg.accent, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(head[0], head[1], 22, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Central dark disc with ring
  ctx.save();
  ctx.globalAlpha = intro;
  const disc = ctx.createRadialGradient(cx, cy, 10, cx, cy, 132);
  disc.addColorStop(0, 'rgba(10,6,26,0.96)');
  disc.addColorStop(0.82, 'rgba(8,4,20,0.88)');
  disc.addColorStop(1, 'rgba(8,4,20,0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, 132, 0, TAU);
  ctx.fill();
  ring(ctx, cx, cy, 132 + bass * 16, cfg.primary, 2, 0.85, [2, 10]);
  ring(ctx, cx, cy, 148 + bass * 22, cfg.secondary, 1.2, 0.5);
  ctx.restore();

  // Title block
  const titleIn = 0.35;
  drawLetters(ctx, cfg.title, cx, 318, { t, startT: titleIn, cfg, size: 56, spacing: 10 });
  drawLetters(ctx, cfg.subtitle, cx, 366, { t, startT: 0.95, cfg, size: 18, weight: 600, spacing: 4 });
  drawCue(ctx, CHAPTERS[0].cue, cx, 522, smoothstep(1.1, 1.9, localMs / 1000), cfg);
}

// ================= CHAPTER 1 · PULSE CORE =================
function sceneCore(ctx, S) {
  const { localMs, t, bands, bass, mid, high, beatPulse, beatIndex, cfg } = S;
  const lt = localMs / 1000;
  const cx = 640, cy = 322;
  const rng = makeRng(7701);

  // Beat shockwave rings emitted on each beat
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) {
    const since = localMs - (beatIndex - k) * 500;
    if (since < 0 || since > 1500) continue;
    const p = since / 1500;
    const r = 60 + easeOutCubic(p) * 420;
    ring(ctx, cx, cy, r, k % 2 ? cfg.secondary : cfg.primary, 3.2 * (1 - p) + 0.6, (1 - p) * 0.65);
  }

  // Energy core sphere layers
  const coreR = 86 + bass * 40 + beatPulse * 14;
  const g = ctx.createRadialGradient(cx - coreR * 0.25, cy - coreR * 0.3, 4, cx, cy, coreR);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.18, rgba(cfg.accent, 0.98));
  g.addColorStop(0.45, rgba(cfg.primary, 0.85));
  g.addColorStop(0.82, rgba(cfg.secondary, 0.45));
  g.addColorStop(1, rgba(cfg.secondary, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR, 0, TAU);
  ctx.fill();

  // Rotating wireframe latitude rings on core
  for (let i = 1; i <= 5; i++) {
    const tilt = (i / 6) * Math.PI;
    const rr = coreR * Math.abs(Math.cos(tilt));
    const yOff = Math.sin(tilt) * coreR * 0.55;
    ctx.save();
    ctx.strokeStyle = rgba('#ffffff', 0.18 + 0.1 * beatPulse);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + yOff, rr, rr * 0.24, t * 0.2 + i, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // 3D projected particle rings (two tilted orbits)
  for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
    const N = 72;
    const tiltX = 1.05 + ringIdx * 0.55;
    const rotY = t * (0.35 + ringIdx * 0.2) * (ringIdx ? -1 : 1);
    const R = 215 + ringIdx * 78 + bass * 26;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const amp = bands[(i + ringIdx * 31) % 96];
      const rr = R + amp * 60 + beatPulse * 16;
      // 3D point on XZ ring then project
      let x = Math.cos(a + rotY) * rr;
      let z = Math.sin(a + rotY) * rr;
      let y = 0;
      // rotate around X axis by tiltX
      const y2 = y * Math.cos(tiltX) - z * Math.sin(tiltX);
      const z2 = y * Math.sin(tiltX) + z * Math.cos(tiltX);
      const persp = 720 / (720 + z2);
      const px = cx + x * persp;
      const py = cy + y2 * persp;
      const sz = clamp((1.6 + amp * 3.4) * persp, 0.4, 5.5);
      const depth = clamp((z2 + rr) / (2 * rr), 0, 1);
      ctx.fillStyle = ringIdx === 0 ? rgba(cfg.primary, 0.25 + 0.6 * (1 - depth)) : rgba(cfg.secondary, 0.2 + 0.55 * (1 - depth));
      ctx.beginPath();
      ctx.arc(px, py, sz, 0, TAU);
      ctx.fill();
      if (i % 6 === 0) {
        const prevA = ((i - 1) / N) * TAU;
        const px0 = cx + Math.cos(prevA + rotY) * rr * persp;
        const py0 = cy + (Math.sin(prevA + rotY) * -Math.sin(tiltX)) * rr * persp;
        ctx.strokeStyle = rgba(ringIdx === 0 ? cfg.primary : cfg.secondary, 0.16);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    }
  }

  // Radial energy spikes from the mid bands
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU + t * 0.25;
    const len = 40 + bands[(i * 2) % 96] * 110;
    const x0 = cx + Math.cos(a) * (coreR + 16);
    const y0 = cy + Math.sin(a) * (coreR + 16);
    const x1 = cx + Math.cos(a) * (coreR + 16 + len);
    const y1 = cy + Math.sin(a) * (coreR + 16 + len);
    ctx.strokeStyle = rgba(i % 2 ? cfg.primary : cfg.accent, 0.3 + mid * 0.4);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();

  // HUD blocks for chapter
  ctx.save();
  const bx = 110, by = 120;
  ctx.fillStyle = 'rgba(5,4,16,0.55)';
  ctx.fillRect(bx, by, 190, 76);
  ctx.strokeStyle = rgba(cfg.primary, 0.65);
  ctx.strokeRect(bx, by, 190, 76);
  ctx.font = '700 22px Consolas, monospace';
  ctx.fillStyle = rgba(cfg.primary, 0.95);
  ctx.fillText(`${(120 + beatPulse * 4).toFixed(1)} BPM`, bx + 16, by + 32);
  ctx.font = '500 12px Consolas, monospace';
  ctx.fillStyle = 'rgba(220,235,255,0.75)';
  ctx.fillText(`BEAT ${String(beatIndex + 1).padStart(3, '0')} · CORE ${(bass * 100).toFixed(0)}%`, bx + 16, by + 56);
  // vertical mini meter
  for (let i = 0; i < 12; i++) {
    const on = i / 12 < bass;
    ctx.fillStyle = on ? rgba(cfg.secondary, 0.9) : 'rgba(255,255,255,0.14)';
    ctx.fillRect(bx + 16 + i * 13, by + 64, 8, 4);
  }
  ctx.restore();

  // Title
  drawLetters(ctx, 'PULSE CORE', cx, 548, { t: lt, startT: 0.25, cfg, size: 50, spacing: 9, align: 'center' });
  drawCue(ctx, CHAPTERS[1].cue, cx, 600, smoothstep(0.7, 1.5, lt), cfg);
}

// ================= CHAPTER 2 · VELOCITY GRID =================
function sceneVelocity(ctx, S) {
  const { localMs, t, bands, bass, mid, high, cfg } = S;
  const lt = localMs / 1000;
  const horizonY = 372;
  const vanishX = 640;
  const speed = cfg.speed;
  const travel = (t * 1.0 * speed) % 1;

  ctx.save();
  // —— perspective floor grid scrolling toward camera
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizonY, W, H - horizonY - 50);
  ctx.clip();
  // horizon glow band
  const hg = ctx.createLinearGradient(0, horizonY - 70, 0, horizonY + 80);
  hg.addColorStop(0, rgba(cfg.secondary, 0));
  hg.addColorStop(0.55, rgba(cfg.secondary, 0.35 + bass * 0.25));
  hg.addColorStop(1, rgba(cfg.primary, 0));
  ctx.fillStyle = hg;
  ctx.fillRect(0, horizonY - 70, W, 150);

  const lines = 22;
  for (let i = 0; i < lines; i++) {
    const p = ((i / lines) + travel * (1 / lines)) % 1;
    const z = 1 - p;           // 1 near horizon -> 0 near camera
    const y = horizonY + Math.pow(p, 2.6) * 320;
    const alpha = (0.16 + p * 0.55) * smoothstep(0, 0.15, p);
    ctx.strokeStyle = rgba(cfg.primary, alpha);
    ctx.lineWidth = 0.7 + p * 2.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // converging lines
  for (let i = -14; i <= 14; i++) {
    const xBottom = vanishX + i * 130;
    ctx.strokeStyle = rgba(i % 2 === 0 ? cfg.primary : cfg.secondary, 0.24);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(vanishX + i * 8, horizonY);
    ctx.lineTo(xBottom, H);
    ctx.stroke();
  }
  ctx.restore();

  // —— sun disc on horizon with horizontal bar cutouts
  const sunR = 108 + bass * 16;
  const sunY = horizonY - 46;
  ctx.save();
  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, '#fff3b0');
  sunGrad.addColorStop(0.45, cfg.accent);
  sunGrad.addColorStop(0.8, cfg.secondary);
  sunGrad.addColorStop(1, cfg.secondary);
  ctx.fillStyle = sunGrad;
  ctx.shadowColor = cfg.secondary;
  ctx.shadowBlur = 42;
  ctx.beginPath();
  ctx.arc(vanishX, sunY, sunR, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  // horizontal cut lines across lower half of sun
  for (let i = 0; i < 7; i++) {
    const y = sunY + 10 + i * 14 + (travel * 14);
    const h = 3 + i * 1.1;
    ctx.fillStyle = 'rgba(8,4,22,0.92)';
    ctx.fillRect(vanishX - sunR - 4, y, sunR * 2 + 8, h);
  }
  ctx.restore();

  // —— speed tunnel spectrum: 96 bands as receding vertical bars from center outward
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 48; i++) {
      const amp = bands[i * 2 + (side > 0 ? 0 : 1)] || 0;
      const x = vanishX + side * (30 + i * 12.6);
      const h = 8 + amp * 200 * (0.4 + 0.6 * (i / 48));
      const alpha = 0.55 * (1 - i / 70);
      ctx.fillStyle = i % 2 ? rgba(cfg.primary, alpha) : rgba(cfg.secondary, alpha);
      ctx.fillRect(x - 2.4, horizonY - 12 - h * 0.12, 4.8, h * 0.12 + amp * 30);
    }
  }
  ctx.restore();

  // —— Bezier light ribbons crossing the sky
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) {
    const pts = [];
    const yBase = 120 + k * 46;
    for (let s = 0; s <= 60; s++) {
      const u = s / 60;
      const x = u * W;
      const wave = Math.sin(u * 8 + t * 2.4 + k * 1.4) * (26 + bands[(k * 13 + s) % 96] * 60);
      pts.push([x, yBase + wave + high * 20]);
    }
    ctx.save();
    ctx.shadowColor = k % 2 ? cfg.secondary : cfg.primary;
    ctx.shadowBlur = 18 * cfg.glow;
    polyline(ctx, pts, k % 2 ? cfg.secondary : cfg.primary, 2.2 + k * 0.4, 0.5);
    ctx.restore();
  }
  ctx.restore();

  // —— moving speed streaks (light trails)
  const rng = makeRng(4242);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 80; i++) {
    const rx = rng(), rs = 0.3 + rng() * 0.9, rp = rng() * 10;
    const ang = rng() * TAU;
    const p = (t * rs * speed * 0.5 + rx) % 1;
    const dist = 40 + Math.pow(p, 2.2) * 640;
    const len = 14 + p * 90;
    const x0 = vanishX + Math.cos(ang) * dist;
    const y0 = horizonY + Math.sin(ang) * dist * 0.48;
    const x1 = vanishX + Math.cos(ang) * (dist + len);
    const y1 = horizonY + Math.sin(ang) * (dist + len) * 0.48;
    ctx.strokeStyle = rgba(i % 3 === 0 ? cfg.accent : cfg.primary, 0.15 + p * 0.45);
    ctx.lineWidth = 1 + p * 2.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();

  // —— Title skewed with italic motion
  ctx.save();
  ctx.translate(640, 250);
  ctx.transform(1, 0, -0.18, 1, 0, 0);
  drawLetters(ctx, 'VELOCITY GRID', 0, 0, { t: lt, startT: 0.15, cfg, size: 58, spacing: 8 });
  ctx.restore();
  drawCue(ctx, CHAPTERS[2].cue, 640, 300, smoothstep(0.6, 1.4, lt), cfg);
  ctx.restore();
}

// ================= CHAPTER 3 · HORIZON FINALE =================
function sceneHorizon(ctx, S) {
  const { localMs, t, bands, bass, mid, high, cfg, beatPulse } = S;
  const lt = localMs / 1000;
  const horizonY = 470;

  // —— big synthwave sun
  const sunR = 168;
  const sunX = 640, sunY = horizonY - 40;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(sunX, sunY, 30, sunX, sunY, sunR * 2.4);
  glow.addColorStop(0, rgba(cfg.secondary, 0.5 + beatPulse * 0.2));
  glow.addColorStop(0.5, rgba(cfg.secondary, 0.16));
  glow.addColorStop(1, rgba(cfg.secondary, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  ctx.save();
  const sg = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sg.addColorStop(0, '#fff6c2');
  sg.addColorStop(0.35, cfg.accent);
  sg.addColorStop(0.68, cfg.secondary);
  sg.addColorStop(1, '#7a1fa2');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, TAU);
  ctx.fill();
  // cut stripes growing toward bottom
  for (let i = 0; i < 12; i++) {
    const p = i / 11;
    const y = sunY - sunR * 0.1 + p * sunR * 1.1;
    const h = 2 + p * 10;
    ctx.fillStyle = 'rgba(8,4,22,0.95)';
    ctx.fillRect(sunX - sunR - 2, y, sunR * 2 + 4, h);
  }
  ctx.restore();

  // —— horizon line & water reflection shimmer
  ctx.save();
  const hl = ctx.createLinearGradient(0, 0, W, 0);
  hl.addColorStop(0, rgba(cfg.primary, 0));
  hl.addColorStop(0.5, rgba(cfg.primary, 0.95));
  hl.addColorStop(1, rgba(cfg.secondary, 0));
  ctx.fillStyle = hl;
  ctx.fillRect(0, horizonY, W, 3);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 28; i++) {
    const p = i / 28;
    const y = horizonY + 8 + p * 180;
    const w = (sunR * 1.4 * (1 - p * 0.6)) * (0.55 + 0.45 * Math.sin(t * 4 + i * 1.3));
    ctx.fillStyle = rgba(i % 2 ? cfg.secondary : cfg.accent, 0.3 * (1 - p * 0.7));
    ctx.fillRect(sunX - w / 2, y, w, 2.2);
  }
  ctx.restore();

  // —— city skyline: spectrum bars as neon towers on both sides
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let side = 0; side < 2; side++) {
    const dir = side === 0 ? -1 : 1;
    for (let i = 0; i < 16; i++) {
      const amp = bands[(i * 3 + side * 37) % 96];
      const wBar = 16 + (i % 3) * 6;
      const x = 640 + dir * (230 + i * 27);
      const h = 30 + amp * 200 + (i % 4) * 16;
      const yTop = horizonY - h;
      const g = ctx.createLinearGradient(0, yTop, 0, horizonY);
      g.addColorStop(0, rgba(cfg.primary, 0.85));
      g.addColorStop(1, rgba(cfg.secondary, 0.12));
      ctx.fillStyle = g;
      ctx.fillRect(x - wBar / 2, yTop, wBar, h);
      // windows
      ctx.fillStyle = rgba(cfg.accent, 0.5);
      for (let wy = yTop + 8; wy < horizonY - 8; wy += 14) {
        if (((wy * 13 + i * 7) % 5) < 2) ctx.fillRect(x - wBar / 2 + 3, wy, wBar - 6, 3);
      }
    }
  }
  ctx.restore();

  // —— finale fireworks particles (deterministic bursts from beat timeline)
  const rng = makeRng(9090);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let burst = 0; burst < 7; burst++) {
    const bx = 160 + rng() * 960;
    const by = 130 + rng() * 210;
    const startMs = 19.0 + burst * 0.55;
    const age = lt - startMs;
    if (age < 0 || age > 1.4) continue;
    const p = age / 1.4;
    const n = 26 + Math.floor(rng() * 20);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + rng() * 0.4;
      const sp = 60 + rng() * 120;
      const px = bx + Math.cos(ang) * sp * p;
      const py = by + Math.sin(ang) * sp * p + 60 * p * p;
      const a = (1 - p) * 0.9;
      ctx.fillStyle = rgba(i % 3 === 0 ? cfg.accent : (i % 2 ? cfg.primary : cfg.secondary), a);
      ctx.beginPath();
      ctx.arc(px, py, 2.6 * (1 - p * 0.5), 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  // —— Finale title with big letter entrance and underline sweep
  const sweep = smoothstep(0.2, 0.9, lt) * 460;
  ctx.save();
  ctx.fillStyle = rgba(cfg.primary, 0.9);
  ctx.shadowColor = cfg.primary;
  ctx.shadowBlur = 18;
  ctx.fillRect(640 - sweep / 2, 206, sweep, 2.5);
  ctx.fillRect(640 - sweep / 2, 268, sweep, 2.5);
  ctx.restore();
  drawLetters(ctx, cfg.title, 640, 238, { t: lt, startT: 0.1, cfg, size: 62, spacing: 11 });
  drawLetters(ctx, CHAPTERS[3].title, 640, 322, { t: lt, startT: 0.6, cfg, size: 26, weight: 700, spacing: 6 });
  drawCue(ctx, CHAPTERS[3].cue, 640, 362, smoothstep(0.9, 1.7, lt), cfg);
}

export function renderChapterScene(ctx, index, S) {
  if (index === 0) return sceneNebula(ctx, S);
  if (index === 1) return sceneCore(ctx, S);
  if (index === 2) return sceneVelocity(ctx, S);
  return sceneHorizon(ctx, S);
}
