// scene.js — Pure deterministic frame renderer for the 1280x720 stage canvas
import { sampleAudioAt } from './audio_data.js';
import { getSectionAt, getTransitionEnvelope, getBeatInfo, SECTIONS, BEAT_MS } from './timeline.js';
import { PALETTES, resolvePalette, evaluateCamera, hexToRgb, easeOutBack, smoothstep, lerp } from './keyframes.js';
import { drawParticleField } from './particles.js';

export const DEFAULT_PARAMS = {
  palette: 'auto',
  sensitivity: 1.2,
  density: 900,
  zoomAmt: 0.35,
  bloom: 0.65,
  showWaveform: true,
  showRing: true,
  showTypography: true,
};

function drawBackdrop(ctx, ms, audio, pal) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const g = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.5, W * 0.72);
  g.addColorStop(0, `rgb(${pal.bg1Rgb.map((v) => Math.min(255, v + audio.bass * 28)).join(',')})`);
  g.addColorStop(1, pal.bg0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Slow nebula clouds (pure sine blobs, additive soft glow)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 5; i++) {
    const t = ms / 1000;
    const x = W * (0.5 + 0.32 * Math.sin(t * 0.21 + i * 1.7));
    const y = H * (0.5 + 0.26 * Math.cos(t * 0.17 + i * 2.3));
    const r = 260 + 90 * Math.sin(t * 0.3 + i);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = i % 2 ? pal.secondaryRgb : pal.primaryRgb;
    rg.addColorStop(0, `rgba(${col},${(0.07 + pal_alpha(pal) * 0 + paramsBloomFallback(0.04) + audio.mid * 0.06).toFixed(3)})`);
    rg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}
function pal_alpha() { return 0; }
function paramsBloomFallback(v) { return v; }

function drawTunnel(ctx, cx, cy, ms, audio, pal, params) {
  // Perspective hyper-tunnel of rotating rings receding to vanishing point
  const rings = 26;
  const spacing = 4200;
  const offset = (ms * 0.28) % spacing;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = rings - 1; i >= 0; i--) {
    const z = (i * spacing + spacing - offset) / spacing; // distance in front
    const depth = 1 / (z * 0.32 + 0.32);
    const baseR = 95 * depth * (1 + audio.bass * params.sensitivity * 0.45);
    const sides = 6 + (i % 3);
    const rot = ms * 0.00045 + z * 0.55;
    const alpha = Math.min(0.85, 0.06 + depth * 0.075) * (0.65 + params.bloom * 0.5);
    const col = i % 2 ? pal.secondaryRgb : pal.primaryRgb;
    ctx.strokeStyle = `rgba(${col},${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, depth * 2.4);
    ctx.beginPath();
    for (let k = 0; k <= sides; k++) {
      const a = rot + (k / sides) * Math.PI * 2;
      const band = audio.spec[(k * 7 + i * 3) % 64];
      const rr = baseR * (1 + band * 0.22);
      const px = cx + Math.cos(a) * rr * 1.35;
      const py = cy + Math.sin(a) * rr * 1.05;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Warp speed lines
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2 + 0.07;
    const inner = 150 + audio.spec[k] * 120;
    const outer = inner + 120 + audio.beatFrac < 0.2 ? 420 : 220;
    const x1 = cx + Math.cos(a) * inner, y1 = cy + Math.sin(a) * inner * 0.8;
    const x2 = cx + Math.cos(a) * (inner + 160 + audio.treble * 200), y2 = cy + Math.sin(a) * (inner + 160 + audio.treble * 200) * 0.8;
    ctx.strokeStyle = `rgba(${pal.accentRgb},${(0.08 + audio.treble * 0.25).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
}

function drawSupernova(ctx, cx, cy, ms, audio, pal, params, beat) {
  // Reactor core + plasma arcs + beat-triggered shockwaves + frequency bars crown
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const coreR = 70 + audio.bass * params.sensitivity * 95 + beat.pulse * 22;
  for (let layer = 4; layer >= 1; layer--) {
    const r = coreR * (1 + layer * 0.42) * (0.85 + params.bloom * 0.4);
    const g = ctx.createRadialGradient(cx, cy, coreR * 0.2, cx, cy, r);
    g.addColorStop(0, `rgba(${pal.accentRgb},${(0.32 / layer + audio.bass * 0.25).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(${pal.primaryRgb},${(0.22 / layer).toFixed(3)})`);
    g.addColorStop(1, `rgba(${pal.secondaryRgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  // Plasma filaments
  for (let arm = 0; arm < 5; arm++) {
    ctx.strokeStyle = `rgba(${pal.accentRgb},0.45)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let s = 0; s <= 40; s++) {
      const f = s / 40;
      const ang = arm * (Math.PI * 2 / 5) + f * 3.4 + ms * 0.0016;
      const rr = coreR * 0.5 + f * (220 + audio.mid * 180);
      const px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // Shockwaves on last 16 beats (one expanding ring per beat)
  for (let k = 0; k < 4; k++) {
    const bIndex = beat.beat - k;
    const ageMs = ms - bIndex * BEAT_MS;
    if (ageMs >= 0 && ageMs < 1500) {
      const p = ageMs / 1500;
      const rr = 110 + easeOutBack(p) * 460;
      ctx.strokeStyle = `rgba(${k % 2 ? pal.secondaryRgb : pal.primaryRgb},${((1 - p) * 0.55).toFixed(3)})`;
      ctx.lineWidth = (1 - p) * 9 + 1;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Crown of frequency columns around core (96 radial bars)
  const bars = 96;
  for (let i = 0; i < bars; i++) {
    const v = audio.spec[Math.floor(i / bars * 64)] * params.sensitivity;
    const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const r0 = coreR * 1.18;
    const len = 14 + v * 130;
    ctx.strokeStyle = i % 4 === 0 ? pal.accent : pal.primary;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
    ctx.stroke();
  }
  ctx.restore();
}

function drawHorizon(ctx, cx, cy, ms, audio, pal, params) {
  // Synthwave perspective grid + floating spectral monolith mountains + orbital rings
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const horizonY = H * 0.63;
  ctx.save();
  const glow = ctx.createLinearGradient(0, horizonY - 180, 0, H);
  glow.addColorStop(0, `rgba(${pal.secondaryRgb},0)`);
  glow.addColorStop(0.32, `rgba(${pal.primaryRgb},0.22)`);
  glow.addColorStop(1, `rgba(${pal.bg1Rgb},0.05)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, horizonY - 180, W, H - horizonY + 180);

  ctx.strokeStyle = `rgba(${pal.primaryRgb},0.38)`;
  ctx.lineWidth = 1.2;
  for (let i = -18; i <= 18; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 24, horizonY);
    ctx.lineTo(cx + i * 150, H);
    ctx.stroke();
  }
  const scroll = (ms * 0.0007) % 1;
  for (let r = 0; r < 16; r++) {
    const p = ((r + scroll) / 16);
    const y = horizonY + Math.pow(p, 2.1) * (H - horizonY + 40);
    ctx.globalAlpha = 0.18 + p * 0.45;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Floating 3D-ish spectral crystal monoliths (64 bars mirrored around center)
  const bars = 64;
  for (let i = 0; i < bars; i++) {
    const xNorm = (i / (bars - 1)) * 2 - 1;
    const x = cx + xNorm * W * 0.42;
    const h = 18 + audio.spec[i] * params.sensitivity * 210 * (1 - Math.abs(xNorm) * 0.35);
    const w = 9;
    const floatY = Math.sin(ms * 0.0018 + i * 0.4) * 9;
    ctx.fillStyle = `rgba(${pal.primaryRgb},0.72)`;
    ctx.fillRect(x - w / 2, horizonY - h + floatY, w, h);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x - w / 2, horizonY - h - 3 + floatY, w, 3);
    ctx.fillStyle = `rgba(${pal.secondaryRgb},0.18)`;
    ctx.fillRect(x - w / 2, horizonY + 4 + floatY, w, h * 0.42);
  }
  // Orbital halo above horizon
  ctx.strokeStyle = `rgba(${pal.accentRgb},${(0.25 + params.bloom * 0.3).toFixed(3)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, horizonY - 130, 240 + audio.bass * 80, 42 + audio.mid * 20, Math.sin(ms * 0.0006) * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawFinale(ctx, cx, cy, ms, audio, pal, params, beat) {
  // Dual counter-rotating Lissajous wave cages + beat laser fans + aurora ribbons
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Laser fan on beats
  const rays = 28;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + Math.floor(ms / BEAT_MS) * 0.13;
    const len = 320 + audio.spec[(i * 3) % 64] * 380;
    ctx.strokeStyle = `rgba(${i % 2 ? pal.secondaryRgb : pal.primaryRgb},${(0.07 + beat.pulse * 0.2).toFixed(3)})`;
    ctx.lineWidth = 1 + beat.pulse * 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }
  // Aurora ribbons across the canvas
  for (let ribbon = 0; ribbon < 5; ribbon++) {
    ctx.beginPath();
    for (let x = 0; x <= ctx.canvas.width; x += 16) {
      const nx = x / ctx.canvas.width;
      const y = ctx.canvas.height * (0.28 + ribbon * 0.11) + Math.sin(nx * 8 + ms * 0.0022 + ribbon) * (38 + audio.mid * 90) + Math.cos(nx * 17 - ms * 0.003) * 18;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ribbon % 2 ? `rgba(${pal.secondaryRgb},0.28)` : `rgba(${pal.primaryRgb},0.32)`;
    ctx.lineWidth = 14 + audio.bass * 18;
    ctx.stroke();
  }
  // Lissajous harmonic cage
  for (let ring = 0; ring < 3; ring++) {
    ctx.beginPath();
    const rot = ms * 0.0009 * (ring % 2 ? -1 : 1) * (1 + ring * 0.3);
    for (let s = 0; s <= 240; s++) {
      const u = (s / 240) * Math.PI * 2;
      const harm = 3 + ring * 2;
      const rad = (175 + ring * 36) * (1 + audio.bass * 0.35 * params.sensitivity);
      const x = Math.sin(u * harm + ms * 0.0018) * rad;
      const y = Math.sin(u * (harm - 1) + rot * 3) * rad * 0.78;
      const rx = cx + x * Math.cos(rot) - y * Math.sin(rot);
      const ry = cy + x * Math.sin(rot) + y * Math.cos(rot);
      if (s === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.strokeStyle = ring === 0 ? pal.accent : (ring === 1 ? pal.primary : pal.secondary);
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawRadialRing(ctx, cx, cy, audio, pal, params) {
  const n = 128;
  const r0 = 118;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const v = audio.spec[Math.floor(i / n * 64)] * params.sensitivity;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const r1 = r0 + 4 + v * 105;
    ctx.strokeStyle = `rgba(${i % 3 === 0 ? pal.secondaryRgb : pal.primaryRgb},${(0.42 + params.bloom * 0.4).toFixed(3)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaveform(ctx, audio, pal) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const yBase = H - 46;
  ctx.save();
  ctx.strokeStyle = `rgba(${pal.secondaryRgb},0.85)`;
  ctx.lineWidth = 2.4;
  ctx.shadowColor = pal.secondary;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  for (let x = 0; x <= W - 120; x += 6) {
    const f = x / (W - 120);
    const specIdx = Math.min(63, Math.floor(f * 64));
    const sym = (audio.spec[specIdx] - 0.42) * 62 * Math.sin(f * Math.PI * 3 + audio.beatFrac * Math.PI);
    const px = 60 + x;
    const py = yBase + sym;
    if (x === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawTypography(ctx, ms, section, pal, transition) {
  // Kinetic section titles with staggered reveal + HUD side telemetry inside stage
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const localMs = section.localMs;
  const enter = easeOutBack(Math.min(1, localMs / 900));
  const exit = 1 - smoothstep(section.endMs - section.startMs - 650, section.endMs - section.startMs, localMs);
  const alpha = Math.max(0, Math.min(1, enter)) * exit;

  ctx.save();
  // Top-left cinematic slug
  ctx.fillStyle = `rgba(${pal.accentRgb},0.85)`;
  ctx.font = '600 13px "Segoe UI", sans-serif';
  ctx.fillText(`SCENE 0${section.index + 1} // ${section.en}`, 30, 46);

  // Right vertical spectrum meters
  for (let i = 0; i < 16; i++) {
    const v = Math.max(0, Math.min(1, 0.2 + 0.6 * Math.abs(Math.sin(ms * 0.004 + i * 0.8))));
    ctx.fillStyle = `rgba(${pal.secondaryRgb},${(0.18 + v * 0.4).toFixed(3)})`;
    ctx.fillRect(W - 36, 90 + i * 26, 8, 16 + v * 6);
  }

  if (alpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const yTitle = section.id === 'break' ? 130 : 96;
    ctx.translate(0, (1 - enter) * -26);
    ctx.textAlign = 'center';
    ctx.font = '700 42px "Microsoft YaHei", "Segoe UI", sans-serif';
    ctx.shadowColor = pal.primary;
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(section.name, W / 2, yTitle);
    ctx.shadowBlur = 0;
    ctx.font = '600 14px "Segoe UI", sans-serif';
    ctx.fillStyle = pal.accent;
    ctx.fillText(`— ${section.en} · 144 BPM —`, W / 2, yTitle + 28);
    ctx.restore();
  }

  // Intro brand watermark and finale end-card at 18.6s+
  if (section.id === 'intro') {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'center';
    ctx.font = '800 62px "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.shadowColor = pal.primary; ctx.shadowBlur = 26;
    ctx.fillText('PULSEFORGE', W / 2, H * 0.54 + Math.sin(ms * 0.002) * 4);
    ctx.font = '500 18px "Segoe UI", sans-serif';
    ctx.fillStyle = pal.secondary;
    ctx.fillText('脉冲锻造 · 确定性代码生成视频', W / 2, H * 0.54 + 36);
    ctx.restore();
  }
  if (section.id === 'drop2' && ms >= 18600) {
    const p = smoothstep(18600, 19100, ms);
    ctx.save();
    ctx.globalAlpha = p;
    ctx.fillStyle = 'rgba(3, 12, 10, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '800 54px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = pal.secondary; ctx.shadowBlur = 24;
    ctx.fillText('PULSEFORGE // 脉冲锻造', W / 2, H * 0.48);
    ctx.font = '500 20px "Segoe UI", sans-serif';
    ctx.fillStyle = pal.accent;
    ctx.fillText('DETERMINISTIC AUDIO-REACTIVE RENDER · 20.0s MASTER CUT', W / 2, H * 0.48 + 46);
    ctx.restore();
  }
  ctx.restore();
}

function renderSectionVisual(ctx, mode, cx, cy, ms, audio, pal, params, beat) {
  if (mode === 'tunnel') drawTunnel(ctx, cx, cy, ms, audio, pal, params);
  else if (mode === 'supernova') drawSupernova(ctx, cx, cy, ms, audio, pal, params, beat);
  else if (mode === 'horizon') drawHorizon(ctx, cx, cy, ms, audio, pal, params);
  else drawFinale(ctx, cx, cy, ms, audio, pal, params, beat);
}

export function renderFrame(ctx, ms, params) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const section = getSectionAt(ms);
  const transition = getTransitionEnvelope(ms);
  const audio = sampleAudioAt(ms);
  const beat = getBeatInfo(ms);
  const pal = resolvePalette(p, section, transition);
  const cam = evaluateCamera(ms, section, audio, p);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const cx = W / 2 + cam.panX, cy = H * 0.52 + cam.panY;

  drawBackdrop(ctx, ms, audio, pal);

  ctx.save();
  // Camera transform around visual center
  ctx.translate(cx, cy);
  ctx.rotate(cam.rotation);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cx, -cy);

  if (transition.from && transition.to && transition.mix > 0 && transition.mix < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - transition.mix;
    renderSectionVisual(ctx, transition.from.mode, cx, cy, ms, audio, pal, p, beat);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = transition.mix;
    renderSectionVisual(ctx, transition.to.mode, cx, cy, ms, audio, pal, p, beat);
    ctx.restore();
  } else {
    renderSectionVisual(ctx, section.mode, cx, cy, ms, audio, pal, p, beat);
  }
  drawParticleField(ctx, cx, cy, ms, audio, pal, p, section);
  if (p.showRing) drawRadialRing(ctx, cx, cy, audio, pal, p);
  ctx.restore();

  if (p.showWaveform) drawWaveform(ctx, audio, pal);

  // Beat flash vignette + section cut flash
  if (transition.flash > 0.01) {
    ctx.fillStyle = `rgba(255,255,255,${transition.flash.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  if (p.showTypography) drawTypography(ctx, ms, section, pal, transition);

  // Scanline subtle texture for video-grade finish
  ctx.fillStyle = 'rgba(255,255,255,0.014)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  return { section, audio, beat, cam, paletteName: pal.name };
}
