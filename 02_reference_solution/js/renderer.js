// renderer.js — master deterministic Canvas2D renderer, atmosphere, HUD, transitions
import {
  BAND_COUNT, CHAPTERS, sampleBands, bandAverage, clamp, lerp,
  smoothstep, rgba, mixHex, makeRng, formatTime
} from './data.js';
import { renderChapterScene } from './scenes.js';

const WIDTH = 1280;
const HEIGHT = 720;

export class VisualRenderer {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.config = config;
    this.width = WIDTH;
    this.height = HEIGHT;
    this.frameCount = 0;
    // Pre-generate deterministic star & dust seeds (positions computed analytically from t)
    const rng = makeRng(20261229);
    this.stars = Array.from({ length: 360 }, (_, i) => ({
      x: rng() * WIDTH,
      y: rng() * HEIGHT,
      z: 0.15 + rng() * 0.85,
      size: 0.5 + rng() * 1.9,
      phase: rng() * Math.PI * 2,
      tint: rng()
    }));
    this.dust = Array.from({ length: 420 }, (_, i) => ({
      angle: rng() * Math.PI * 2,
      radius: 80 + rng() * 520,
      speed: (0.04 + rng() * 0.16) * (rng() > 0.5 ? 1 : -1),
      size: 0.8 + rng() * 2.6,
      phase: rng() * 10,
      drift: rng() * 2 - 1
    }));
  }

  updateConfig(cfg) { this.config = cfg; }

  render(ms, extraState = {}) {
    const ctx = this.ctx;
    const cfg = this.config;
    const t = ms / 1000;
    this.frameCount++;
    const bands = sampleBands(extraState.features, ms, cfg.gain);
    const bass = bandAverage(bands, 0, 14);
    const mid = bandAverage(bands, 20, 62);
    const high = bandAverage(bands, 64, 96);
    const beatPulse = Math.exp(-((ms % 500) / 1000) * 9);
    const beatIndex = Math.floor(ms / 500);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Background deep-space radial gradient
    const bg = ctx.createRadialGradient(640, 330, 40, 640, 360, 820);
    bg.addColorStop(0, cfg.bgInner);
    bg.addColorStop(0.62, mixHex(cfg.bgInner, cfg.bgOuter, 0.55));
    bg.addColorStop(1, cfg.bgOuter);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Camera breathing transform driven by bass and beat
    const zoom = 1 + bass * 0.035 + beatPulse * 0.012;
    ctx.save();
    ctx.translate(640, 360);
    ctx.scale(zoom, zoom);
    ctx.translate(-640, -360);

    this.drawStars(ctx, t, cfg);
    this.drawNebulaGlow(ctx, t, bass, mid, cfg);
    this.drawDust(ctx, t, cfg, bass);

    // Render active scene (with crossfade near chapter boundaries for continuity)
    const chapterIdx = Math.min(3, Math.floor(ms / 6000));
    const localMs = ms - chapterIdx * 6000;
    renderChapterScene(ctx, chapterIdx, {
      ms, t, localMs, duration: 6000, bands, bass, mid, high,
      beatPulse, beatIndex, cfg, stars: this.stars
    });
    const boundaryWindow = 260;
    const distToNext = (chapterIdx + 1) * 6000 - ms;
    if (chapterIdx < 3 && distToNext < boundaryWindow) {
      const alpha = smoothstep(0, boundaryWindow, boundaryWindow - distToNext) * 0.55;
      ctx.save();
      ctx.globalAlpha = alpha;
      renderChapterScene(ctx, chapterIdx + 1, {
        ms, t, localMs: localMs + 6000, duration: 6000, bands, bass, mid, high,
        beatPulse, beatIndex, cfg, stars: this.stars
      });
      ctx.restore();
    }
    ctx.restore(); // end camera

    // Transition flash sweep around 6s / 12s / 18s
    for (const b of [6000, 12000, 18000]) {
      const d = Math.abs(ms - b);
      if (d < 420) {
        const s = 1 - d / 420;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
        fg.addColorStop(0, rgba(cfg.primary, 0));
        fg.addColorStop(clamp((ms - (b - 420)) / 840, 0.05, 0.95), rgba(cfg.primary, 0.28 * s));
        fg.addColorStop(1, rgba(cfg.secondary, 0));
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.strokeStyle = rgba(cfg.accent, 0.55 * s);
        ctx.lineWidth = 3 + 8 * s;
        ctx.beginPath();
        ctx.arc(640, 360, 120 + (1 - s) * 900, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    this.drawCinematicBars(ctx, cfg);
    this.drawHUD(ctx, ms, beatPulse, beatIndex, extraState, cfg);
    ctx.restore();
    return { bands, bass, mid, high, beatPulse, chapterIdx };
  }

  drawStars(ctx, t, cfg) {
    ctx.save();
    for (const s of this.stars) {
      const y = (s.y + t * 8 * s.z * this.config.speed) % HEIGHT;
      const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.6 + s.phase));
      ctx.fillStyle = s.tint > 0.75 ? rgba(cfg.primary, 0.65 * twinkle) : `rgba(220,230,255,${(0.55 * twinkle * s.z).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, y, s.size * (0.7 + 0.4 * s.z), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawNebulaGlow(ctx, t, bass, mid, cfg) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const clouds = [
      { x: 640 + Math.sin(t * 0.45) * 140, y: 330 + Math.cos(t * 0.31) * 70, r: 420 + bass * 120, c: cfg.primary, a: 0.12 + bass * 0.1 },
      { x: 640 + Math.cos(t * 0.37 + 1) * 220, y: 380 + Math.sin(t * 0.29) * 80, r: 360 + mid * 140, c: cfg.secondary, a: 0.11 + mid * 0.1 }
    ];
    for (const cl of clouds) {
      const g = ctx.createRadialGradient(cl.x, cl.y, 0, cl.x, cl.y, cl.r);
      g.addColorStop(0, rgba(cl.c, cl.a * this.config.glow));
      g.addColorStop(0.5, rgba(cl.c, cl.a * 0.35));
      g.addColorStop(1, rgba(cl.c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    ctx.restore();
  }

  drawDust(ctx, t, cfg, bass) {
    const count = Math.floor(this.dust.length * clamp(this.config.density, 0.3, 2) / 1.0 * 0.7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < Math.min(this.dust.length, count); i++) {
      const p = this.dust[i];
      const ang = p.angle + t * p.speed * this.config.speed;
      const rad = p.radius + Math.sin(t * 0.8 + p.phase) * 26 + bass * 30;
      const x = 640 + Math.cos(ang) * rad * 1.35;
      const y = 360 + Math.sin(ang) * rad * 0.78;
      if (x < -10 || x > WIDTH + 10 || y < -10 || y > HEIGHT + 10) continue;
      ctx.fillStyle = i % 2 === 0 ? rgba(cfg.primary, 0.28) : rgba(cfg.secondary, 0.26);
      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.7 + bass), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawCinematicBars(ctx, cfg) {
    ctx.save();
    ctx.fillStyle = 'rgba(2,2,8,0.88)';
    ctx.fillRect(0, 0, WIDTH, 46);
    ctx.fillRect(0, HEIGHT - 50, WIDTH, 50);
    const g = ctx.createLinearGradient(0, 0, WIDTH, 0);
    g.addColorStop(0, rgba(cfg.primary, 0));
    g.addColorStop(0.5, rgba(cfg.primary, 0.55));
    g.addColorStop(1, rgba(cfg.secondary, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 45, WIDTH, 1.5);
    ctx.fillRect(0, HEIGHT - 50, WIDTH, 1.5);
    ctx.restore();
  }

  drawHUD(ctx, ms, beatPulse, beatIndex, extraState, cfg) {
    const chapterIdx = Math.min(3, Math.floor(ms / 6000));
    const ch = CHAPTERS[chapterIdx];
    ctx.save();
    // Top left tag
    ctx.font = '600 14px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = rgba(cfg.primary, 0.9);
    ctx.textAlign = 'left';
    ctx.fillText(cfg.tag || 'NEON HORIZON', 34, 28);

    // Top right chapter indicator + beat LEDs
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(230,240,255,0.85)';
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText(`CH ${ch.numeral} / IV  ·  ${ch.cn}`, WIDTH - 150, 28);
    for (let k = 0; k < 4; k++) {
      const active = (beatIndex % 4) === k;
      const alpha = active ? 0.65 + 0.35 * beatPulse : 0.22;
      ctx.fillStyle = k === (beatIndex % 4) ? rgba(cfg.secondary, alpha) : rgba(cfg.primary, alpha * 0.7);
      ctx.beginPath();
      ctx.arc(WIDTH - 118 + k * 24, 23, active ? 5.5 + beatPulse * 1.5 : 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom timecode and mini progress bar (canvas-native, visible in exported video)
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '500 14px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${formatTime(ms)} / 00:24.00`, 34, HEIGHT - 20);
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(cfg.accent, 0.9);
    ctx.font = '600 12px Consolas, sans-serif';
    ctx.fillText(`${(ms / 1000).toFixed(2)}s  ·  BEAT ${String(beatIndex + 1).padStart(2, '0')}  ·  ${ch.title}`, WIDTH / 2, HEIGHT - 20);

    const bx = WIDTH - 290, bw = 256;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(bx, HEIGHT - 24, bw, 4);
    const pg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    pg.addColorStop(0, cfg.primary);
    pg.addColorStop(1, cfg.secondary);
    ctx.fillStyle = pg;
    ctx.fillRect(bx, HEIGHT - 24, bw * (ms / 24000), 4);
    ctx.restore();
  }
}

export { WIDTH, HEIGHT };
