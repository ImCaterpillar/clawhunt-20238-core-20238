// PulseForge Studio — 4 procedural Canvas 2D visualizers + shockwaves + particles
export const PALETTES = {
  neon: ['#00f5d4', '#9b5de5', '#ff2e93'],
  solar: ['#ffb703', '#fb5607', '#ff006e'],
  aurora: ['#4cc9f0', '#4361ee', '#7209b7']
};

export const MODE_LABELS = {
  radial: '径向脉冲 · RADIAL PULSE',
  bars: '频谱矩阵 · SPECTRUM MATRIX',
  wave: '流光波形 · FLOW OSCILLOSCOPE',
  particles: '粒子星云 · PARTICLE NEBULA'
};

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class Visualizer {
  constructor(canvas, miniCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mini = miniCanvas;
    this.mctx = miniCanvas.getContext('2d');
    this.mode = 'radial';
    this.palette = 'neon';
    this.params = { gain: 1.4, smooth: 0.78, glow: 22, scale: 1.0, mirror: true, shock: true, osd: true };
    this.shockwaves = [];
    this.particles = Array.from({ length: 160 }, (_, i) => ({
      angle: (i / 160) * Math.PI * 2,
      dist: 60 + Math.random() * 220,
      speed: 0.004 + Math.random() * 0.016,
      size: 1 + Math.random() * 2.5,
      orbit: Math.random() * Math.PI * 2
    }));
    this.lastBass = 0;
    this.rotation = 0;
    this.t = 0;
    this.fps = 60;
    this.frames = 0;
    this.lastFpsTime = performance.now();
    this.lastParticleCount = 0;
  }

  hexToRgba(hex, a) {
    const [r, g, b] = hexRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(rect.width * dpr));
    const h = Math.max(240, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.w = w; this.h = h;
  }

  render(data) {
    this.resize();
    const ctx = this.ctx;
    const W = this.w, H = this.h;
    this.t += 0.016;
    const cols = PALETTES[this.palette];
    this.params.glow = this.params.glow;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 6, 15, 0.28)';
    ctx.fillRect(0, 0, W, H);

    // Background grid glow
    const grad = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.6);
    grad.addColorStop(0, this.hexToRgba(cols[1], 0.08 + data.bass * 0.12));
    grad.addColorStop(1, 'rgba(4,6,15,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Beat detection for shockwaves
    if (this.params.shock && data.bass > 0.36 && data.bass - this.lastBass > 0.08) {
      this.shockwaves.push({ r: 30, alpha: 0.85 });
    }
    this.lastBass = data.bass;
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.r += 7 + data.bass * 12;
      s.alpha *= 0.95;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, s.r * this.params.scale, 0, Math.PI * 2);
      ctx.strokeStyle = this.hexToRgba(cols[0], s.alpha * 0.55);
      ctx.lineWidth = 2;
      ctx.stroke();
      if (s.alpha < 0.03 || s.r > Math.max(W, H)) this.shockwaves.splice(i, 1);
    }

    if (this.mode === 'radial') this.drawRadial(ctx, W, H, cols, data);
    else if (this.mode === 'bars') this.drawBars(ctx, W, H, cols, data);
    else if (this.mode === 'wave') this.drawWave(ctx, W, H, cols, data);
    else this.drawParticles(ctx, W, H, cols, data);

    ctx.restore();
    this.drawMini(data);

    this.frames++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.lastFpsTime));
      this.frames = 0;
      this.lastFpsTime = now;
    }
  }

  drawRadial(ctx, W, H, cols, data) {
    const cx = W / 2, cy = H / 2;
    const baseR = Math.min(W, H) * 0.19 * this.params.scale;
    this.rotation += 0.004 + data.bass * 0.02;
    const count = 128;
    const smooth = data.smooth;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowBlur = this.params.glow;
    for (let i = 0; i < count; i++) {
      const v = Math.min(1.6, smooth[2 + i * 3]);
      const a = (i / count) * Math.PI * 2 + this.rotation;
      const len = (8 + v * 155) * this.params.scale;
      const grad = ctx.createLinearGradient(Math.cos(a) * baseR, Math.sin(a) * baseR, Math.cos(a) * (baseR + len), Math.sin(a) * (baseR + len));
      grad.addColorStop(0, cols[0]);
      grad.addColorStop(1, cols[2]);
      ctx.strokeStyle = grad;
      ctx.shadowColor = cols[0];
      ctx.lineWidth = Math.max(2, (Math.PI * 2 * baseR / count) * 0.62);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * baseR, Math.sin(a) * baseR);
      ctx.lineTo(Math.cos(a) * (baseR + len), Math.sin(a) * (baseR + len));
      ctx.stroke();
      if (this.params.mirror && i < count / 2) {
        const ma = -a;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ma) * baseR, Math.sin(ma) * baseR);
        ctx.lineTo(Math.cos(ma) * (baseR + len * 0.8), Math.sin(ma) * (baseR + len * 0.8));
        ctx.stroke();
      }
    }
    // Inner pulsing core ring
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.88 + data.bass * 28, 0, Math.PI * 2);
    ctx.strokeStyle = this.hexToRgba(cols[1], 0.85);
    ctx.lineWidth = 3;
    ctx.shadowColor = cols[1];
    ctx.shadowBlur = this.params.glow * 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = this.hexToRgba(cols[0], 0.12 + data.bass * 0.25);
    ctx.fill();
    ctx.restore();
    this.lastParticleCount = 0;
  }

  drawBars(ctx, W, H, cols, data) {
    const bars = 64;
    const margin = W * 0.08;
    const usable = W - margin * 2;
    const bw = usable / bars;
    const bottom = H * 0.78;
    ctx.save();
    ctx.shadowBlur = this.params.glow;
    for (let i = 0; i < bars; i++) {
      const bin = 2 + Math.floor(Math.pow(i / bars, 1.6) * 340);
      const v = Math.min(1.5, data.smooth[bin]);
      const bh = (12 + v * H * 0.52) * this.params.scale;
      const x = margin + i * bw;
      const grad = ctx.createLinearGradient(0, bottom - bh, 0, bottom);
      grad.addColorStop(0, cols[2]);
      grad.addColorStop(0.5, cols[1]);
      grad.addColorStop(1, cols[0]);
      ctx.fillStyle = grad;
      ctx.shadowColor = cols[0];
      const r = Math.min(bw * 0.36, 6);
      ctx.beginPath();
      ctx.roundRect(x + bw * 0.14, bottom - bh, bw * 0.72, bh, [r, r, 0, 0]);
      ctx.fill();
      // Top cap
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + bw * 0.14, bottom - bh - 4, bw * 0.72, 3);
      // Reflection
      if (this.params.mirror) {
        ctx.save();
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = cols[0];
        ctx.fillRect(x + bw * 0.14, bottom + 8, bw * 0.72, bh * 0.28);
        ctx.restore();
      }
    }
    ctx.restore();
    this.lastParticleCount = 0;
  }

  drawWave(ctx, W, H, cols, data) {
    ctx.save();
    ctx.shadowBlur = this.params.glow;
    const layers = 4;
    for (let l = 0; l < layers; l++) {
      ctx.beginPath();
      const step = 4;
      const amp = (55 + data.mid * 110) * this.params.scale;
      const cy = H / 2 + (l - 1.5) * 28;
      for (let x = 0; x <= W; x += step) {
        const wi = Math.floor((x / W) * (data.wave.length - 1));
        const sample = (data.wave[wi] - 128) / 128;
        const y = cy + sample * amp * 2.2 + Math.sin(x * 0.012 + this.t * (2 + l)) * (18 + data.treble * 60);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = cols[l % cols.length];
      ctx.globalAlpha = 1 - l * 0.18;
      ctx.lineWidth = 3.5 - l * 0.6;
      ctx.shadowColor = cols[l % cols.length];
      ctx.stroke();
    }
    ctx.restore();
    this.lastParticleCount = 0;
  }

  drawParticles(ctx, W, H, cols, data) {
    const cx = W / 2, cy = H / 2;
    const active = Math.floor(40 + data.bass * 120);
    this.lastParticleCount = active;
    ctx.save();
    ctx.shadowBlur = this.params.glow;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (i >= active && i % 2 === 1) continue;
      const energy = data.smooth[4 + (i * 5) % 300];
      p.angle += p.speed * (1 + data.bass * 4);
      p.orbit += 0.01;
      const radius = (p.dist + energy * 130) * this.params.scale;
      const x = cx + Math.cos(p.angle) * radius * 1.25;
      const y = cy + Math.sin(p.angle) * radius * 0.85;
      const sz = p.size * (1 + energy * 2.2);
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? cols[2] : cols[i % 2];
      ctx.shadowColor = ctx.fillStyle;
      ctx.fill();
      if (i % 5 === 0) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x, y);
        ctx.strokeStyle = this.hexToRgba(cols[0], 0.12 + energy * 0.2);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawMini(data) {
    const c = this.mctx;
    const w = this.mini.width, h = this.mini.height;
    const cols = PALETTES[this.palette];
    c.clearRect(0, 0, w, h);
    const n = 48;
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const v = Math.min(1.2, data.smooth[2 + i * 4] || 0);
      const bh = Math.max(2, v * (h - 8));
      c.fillStyle = cols[0];
      c.globalAlpha = 0.4 + v * 0.6;
      c.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
    c.globalAlpha = 1;
  }
}
