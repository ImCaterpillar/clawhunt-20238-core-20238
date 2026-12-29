// AURELIA KINETIC STAGE 05360 — Deterministic Particle Choreography Engine
// Pure ES Module, zero external dependencies. All timeline motion is a pure function of clock.

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
export function easeInOutCubic(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hash01(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export class KineticEngine {
  constructor(canvas, spec) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.spec = spec;
    this.N = spec.particleCount;
    this.duration = spec.duration;
    this.forms = spec.forms.slice(); // helix, torus, glyph, supernova
    this.keyframes = spec.keyframeMarkers.slice().sort((a, b) => a.time - b.time);

    this.clock = 0;
    this.playing = true;
    this.speed = 1;
    this.overrideForm = null;
    this.overrideBlend = 1;
    this.overrideFromWeights = { helix: 1, torus: 0, glyph: 0, supernova: 0 };
    this.glowOverride = null;

    this.settings = {
      linkDistance: spec.defaults.linkDistance,
      glow: spec.defaults.glow,
      particleSize: spec.defaults.particleSize,
      pointerRadius: spec.defaults.pointerRadius,
      pointerMode: spec.defaults.pointerMode,
      links: spec.defaults.links,
      autoCam: spec.defaults.autoCam,
      theme: spec.defaults.theme,
    };

    this.pointer = { x: -9999, y: -9999, active: false };
    this.offsets = new Float32Array(this.N * 3); // x,y offsets and vx,vy packed separately
    this.vel = new Float32Array(this.N * 2);
    this.rings = [];
    this.activeLinks = 0;
    this.fps = 60;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this.camera = { zoom: 1, rotation: 0 };
    this.screenPoints = new Float32Array(this.N * 2);

    this.bloomCanvas = document.createElement('canvas');
    this.bloomCtx = this.bloomCanvas.getContext('2d');

    this.targets = {
      helix: this.buildHelix(),
      torus: this.buildTorus(),
      glyph: this.buildGlyph(),
      supernova: this.buildSupernova(),
    };
    this.seeds = new Float32Array(this.N * 4);
    for (let i = 0; i < this.N; i++) {
      this.seeds[i * 4] = hash01(i + 1);
      this.seeds[i * 4 + 1] = hash01(i * 3.1 + 7);
      this.seeds[i * 4 + 2] = i / this.N; // normalized index for wave stagger
      this.seeds[i * 4 + 3] = hash01(i * 7.7 + 13);
    }
    this.rgbThemes = {};
    for (const [k, arr] of Object.entries(spec.themes)) {
      this.rgbThemes[k] = arr.map(hexToRgb);
    }

    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.bloomCanvas.width = Math.max(1, Math.round(w * 0.5));
    this.bloomCanvas.height = Math.max(1, Math.round(h * 0.5));
  }

  buildHelix() {
    const arr = new Float32Array(this.N * 3);
    for (let i = 0; i < this.N; i++) {
      const u = i / this.N;
      const strand = i % 2 === 0 ? 0 : Math.PI;
      const angle = u * TAU * 3.2 + strand;
      const r = 118 + 22 * Math.sin(u * TAU * 4);
      arr[i * 3] = Math.cos(angle) * r;
      arr[i * 3 + 1] = (u - 0.5) * 500;
      arr[i * 3 + 2] = Math.sin(angle) * r;
    }
    return arr;
  }

  buildTorus() {
    const arr = new Float32Array(this.N * 3);
    const R = 205, r0 = 56;
    for (let i = 0; i < this.N; i++) {
      const theta = (i / this.N) * TAU * 9;
      const phi = i * GOLDEN_ANGLE;
      const r = r0 + 18 * Math.sin(phi * 2);
      arr[i * 3] = (R + r * Math.cos(phi)) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * 1.4;
      arr[i * 3 + 2] = (R + r * Math.cos(phi)) * Math.sin(theta);
    }
    return arr;
  }

  buildGlyph() {
    const off = document.createElement('canvas');
    off.width = 1000; off.height = 300;
    const c = off.getContext('2d');
    c.fillStyle = '#fff';
    c.font = '900 176px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('AURELIA', 500, 156);
    const data = c.getImageData(0, 0, off.width, off.height).data;
    const pts = [];
    for (let y = 0; y < off.height; y += 3) {
      for (let x = 0; x < off.width; x += 3) {
        if (data[(y * off.width + x) * 4 + 3] > 128) pts.push([(x - 500) * 0.78, (y - 150) * 0.78]);
      }
    }
    const arr = new Float32Array(this.N * 3);
    for (let i = 0; i < this.N; i++) {
      // Deterministic golden-ratio stride across sampled glyph pixels
      const idx = Math.floor((i * 0.61803398875 % 1) * pts.length);
      const p = pts[idx % pts.length] || [0, 0];
      arr[i * 3] = p[0];
      arr[i * 3 + 1] = p[1];
      arr[i * 3 + 2] = (hash01(i * 5.3) - 0.5) * 14;
    }
    return arr;
  }

  buildSupernova() {
    const arr = new Float32Array(this.N * 3);
    for (let i = 0; i < this.N; i++) {
      const y = 1 - (i / (this.N - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = GOLDEN_ANGLE * i;
      const shell = 0.48 + 0.52 * Math.pow(hash01(i * 2.71 + 3), 0.65);
      const r = 265 * shell;
      arr[i * 3] = Math.cos(theta) * radius * r;
      arr[i * 3 + 1] = y * r;
      arr[i * 3 + 2] = Math.sin(theta) * radius * r;
    }
    return arr;
  }

  // Locate keyframe segment for time t in [0, duration) along with active morph transition (prevKey -> kf)
  segmentAt(t) {
    const dur = this.duration;
    const tt = ((t % dur) + dur) % dur;
    let idx = this.keyframes.length - 1;
    for (let i = 0; i < this.keyframes.length; i++) {
      if (tt >= this.keyframes[i].time) idx = i;
      else break;
    }
    const kfA = this.keyframes[idx];
    const kfB = idx + 1 < this.keyframes.length
      ? this.keyframes[idx + 1]
      : { ...this.keyframes[0], time: dur };
    const segLen = Math.max(0.001, kfB.time - kfA.time);
    const segProgress = clamp((tt - kfA.time) / segLen, 0, 1);
    const localTime = tt - kfA.time;
    return { idx, kfA, kfB, localTime, segProgress, time: tt };
  }

  // Per-particle morph weights with spatial/index stagger (wavefront sweep kfA -> kfB)
  particleWeights(i, time, staggerEnabled = true) {
    const seg = this.segmentAt(time);
    const transDur = this.spec.morphTransitionDuration;
    const maxStagger = staggerEnabled ? this.spec.staggerMaxSeconds : 0;
    const stagger = this.seeds[i * 4 + 2] * maxStagger;
    const m = easeInOutCubic((seg.localTime - stagger) / transDur);
    const w = { helix: 0, torus: 0, glyph: 0, supernova: 0 };
    w[seg.kfA.form] = (w[seg.kfA.form] || 0) + (1 - m);
    w[seg.kfB.form] = (w[seg.kfB.form] || 0) + m;
    return w;
  }

  nominalWeights(time) {
    const seg = this.segmentAt(time);
    const m = smoothstep(seg.localTime / this.spec.morphTransitionDuration);
    const w = { helix: 0, torus: 0, glyph: 0, supernova: 0 };
    w[seg.kfA.form] = (w[seg.kfA.form] || 0) + (1 - m);
    w[seg.kfB.form] = (w[seg.kfB.form] || 0) + m;
    return w;
  }

  currentWeights() {
    let base = this.nominalWeights(this.clock);
    if (this.overrideForm && this.overrideBlend < 1) {
      const t = easeInOutCubic(this.overrideBlend);
      const target = { helix: 0, torus: 0, glyph: 0, supernova: 0 };
      target[this.overrideForm] = 1;
      const out = {};
      for (const k of this.forms) out[k] = lerp(this.overrideFromWeights[k] ?? base[k], target[k], t);
      return out;
    }
    if (this.overrideForm) {
      const target = { helix: 0, torus: 0, glyph: 0, supernova: 0 };
      target[this.overrideForm] = 1;
      return target;
    }
    return base;
  }

  dominantForm(weights) {
    if (this.overrideForm) return this.overrideForm;
    let best = this.forms[0], bv = -1;
    for (const k of this.forms) if (weights[k] > bv) { bv = weights[k]; best = k; }
    return best;
  }

  effectiveGlow() {
    if (this.glowOverride !== null) return this.glowOverride;
    const seg = this.segmentAt(this.clock);
    return lerp(seg.kfA.glow, seg.kfB.glow, smoothstep(seg.segProgress));
  }

  effectiveBurst() {
    const seg = this.segmentAt(this.clock);
    return lerp(seg.kfA.burst, seg.kfB.burst, smoothstep(seg.segProgress));
  }

  computeCamera(time) {
    if (!this.settings.autoCam) return { zoom: 1, rotation: 0 };
    const c = this.spec.camera;
    const zoomMid = (c.zoomMin + c.zoomMax) / 2;
    const zoomAmp = (c.zoomMax - c.zoomMin) / 2;
    const rotMid = (c.rotMin + c.rotMax) / 2;
    const rotAmp = (c.rotMax - c.rotMin) / 2;
    return {
      zoom: zoomMid + zoomAmp * Math.sin((time / this.duration) * TAU),
      rotation: rotMid + rotAmp * Math.sin((time / this.duration) * TAU * 2 + 0.6),
    };
  }

  // Pure deterministic seek: sets clock and immediately renders without residual physics
  seek(seconds) {
    this.clock = clamp(seconds, 0, this.duration - 0.0001);
    this.anchorClock = this.clock;
    this.anchorWall = performance.now() / 1000;
    this.overrideBlend = 1;
    this.offsets.fill(0);
    this.vel.fill(0);
    this.rings = [];
    this.anchorClock = this.clock;
    this.anchorWall = performance.now() / 1000;
    this.render();
  }

  setPlaying(playing) {
    this.anchorClock = this.clock;
    this.anchorWall = performance.now() / 1000;
    this.playing = Boolean(playing);
  }

  setForm(formName) {
    if (!this.forms.includes(formName)) return;
    this.overrideFromWeights = this.currentWeights();
    this.overrideForm = formName;
    this._overrideStartClock = this.clock;
    this._overrideStartWall = performance.now() / 1000;
    this._overrideDur = 0.7;
    this.overrideBlend = 0;
    this._dirty = true;
    this.triggerPulse();
    this.render();
    // Ensure manual formation override settles deterministically to target form
    this.overrideBlend = 1;
    this.render(0);
  }

  setSetting(key, value) {
    if (key === 'glow') {
      this.settings.glow = Number(value);
      this.glowOverride = Number(value);
    } else if (key in this.settings) {
      this.settings[key] = value;
    }
  }

  triggerPulse() {
    this.rings.push({ r: 18, alpha: 0.95, width: 3.2 }, { r: -46, alpha: 0.75, width: 2.2 }, { r: -110, alpha: 0.55, width: 1.6 });
    if (this.rings.length > 18) this.rings.splice(0, this.rings.length - 18);
  }

  reset() {
    this.clock = 0;
    this.overrideForm = null;
    this.overrideBlend = 1;
    this.glowOverride = null;
    this.speed = 1;
    this.pointer.active = false;
    this.offsets.fill(0);
    this.vel.fill(0);
    this.rings = [];
    this.settings = {
      ...this.settings,
      linkDistance: this.spec.defaults.linkDistance,
      glow: this.spec.defaults.glow,
      particleSize: this.spec.defaults.particleSize,
      pointerRadius: this.spec.defaults.pointerRadius,
      pointerMode: this.spec.defaults.pointerMode,
      links: this.spec.defaults.links,
      autoCam: this.spec.defaults.autoCam,
      theme: this.spec.defaults.theme,
    };
    this.anchorClock = 0;
    this.anchorWall = performance.now() / 1000;
    this.render();
  }

  step(dt) {
    const rawDt = Math.max(0, dt);
    const clampedDt = Math.min(rawDt, 0.25);
    const wallNow = performance.now() / 1000;
    if (this.playing) {
      if (this.anchorWall !== undefined) {
        this.clock = (this.anchorClock + (wallNow - this.anchorWall) * this.speed) % this.duration;
      } else {
        this.clock = (this.clock + rawDt * this.speed) % this.duration;
      }
    }
    // Advance override morph with real wall clock so manual buttons finish in fixed wall time even at low FPS
    if (this.overrideForm && this.overrideBlend < 1 && this._overrideStartWall !== undefined) {
      this.overrideBlend = clamp((wallNow - this._overrideStartWall) / (this._overrideDur || 0.7), 0, 1);
    }
    // Advance shockwave rings
    const speedPx = 520 * (0.4 + 0.6 * this.speed);
    for (const r of this.rings) {
      r.r += speedPx * clampedDt;
      r.alpha *= Math.pow(0.32, clampedDt);
    }
    this.rings = this.rings.filter(r => r.alpha > 0.025 && r.r < 1400);

    this._fpsAccum += dt;
    this._fpsFrames += 1;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }
    if (this.playing || this.rings.length > 0 || this.pointer.active || (this.overrideForm && this.overrideBlend < 1)) {
      this.render(clampedDt);
    } else {
      // While paused and idle, refresh camera state without re-rasterizing 2600 particles every rAF tick.
      this.camera = this.computeCamera(this.clock);
    }
  }

  targetPosition(form, i, time, burst, out, offsetIdx) {
    const arr = this.targets[form];
    let x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
    if (form === 'helix') {
      const u = this.seeds[i * 4 + 2];
      const baseAngle = Math.atan2(z, x);
      const rad = Math.hypot(x, z);
      const a = baseAngle + time * 0.95 + u * 0.4;
      const squeeze = 1 + 0.22 * burst * Math.sin(time * 3.2 - u * 14);
      x = Math.cos(a) * rad * squeeze;
      z = Math.sin(a) * rad * squeeze;
      y += 20 * Math.sin(time * 1.8 + u * 10) - 20;
    } else if (form === 'torus') {
      const ay = time * (0.55 + burst * 1.25);
      const ax = 0.45 + 0.25 * Math.sin(time * 0.6);
      const x1 = x * Math.cos(ay) + z * Math.sin(ay);
      const z1 = -x * Math.sin(ay) + z * Math.cos(ay);
      const y2 = y * Math.cos(ax) - z1 * Math.sin(ax);
      const z2 = y * Math.sin(ax) + z1 * Math.cos(ax);
      x = x1; y = y2; z = z2;
    } else if (form === 'glyph') {
      const s = 1 + 0.025 * Math.sin(time * 2.2) + burst * 0.08;
      x *= s; y *= s;
      z += 4 * Math.sin(time * 3 + i * 0.05);
    } else if (form === 'supernova') {
      const pulse = 1 + 0.14 * Math.sin(time * 4.2 + this.seeds[i * 4] * 6.28) + burst * 0.32;
      const swirl = time * 0.35;
      const x1 = x * Math.cos(swirl) + z * Math.sin(swirl);
      const z1 = -x * Math.sin(swirl) + z * Math.cos(swirl);
      x = x1 * pulse; y = y * pulse; z = z1 * pulse;
    }
    out[offsetIdx] = x;
    out[offsetIdx + 1] = y;
    out[offsetIdx + 2] = z;
  }

  render(dt = 0) {
    const ctx = this.ctx;
    const W = this.width, H = this.height;
    const time = this.clock;
    const weights = this.currentWeights();
    const burst = this.effectiveBurst();
    const glow = this.effectiveGlow();
    this.camera = this.computeCamera(time);
    const palette = this.rgbThemes[this.settings.theme] || this.rgbThemes.neon;

    // Background + subtle radial nebula glow
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.fillStyle = this.spec.palette.bg;
    ctx.fillRect(0, 0, W, H);

    const cx = W * 0.56, cy = H * 0.44;
    const dominant = this.dominantForm(weights);
    const accent = palette[dominant === 'helix' ? 0 : dominant === 'torus' ? 1 : dominant === 'glyph' ? 0 : 2];
    const haloR = Math.max(W, H) * 0.48;
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, haloR);
    grad.addColorStop(0, `rgba(${accent[0]},${accent[1]},${accent[2]},${0.10 + glow * 0.09})`);
    grad.addColorStop(0.45, `rgba(${palette[1][0]},${palette[1][1]},${palette[1][2]},0.045)`);
    grad.addColorStop(1, 'rgba(7,8,13,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle perspective stage floor grid lines
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.042)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const horizon = H * 0.68;
    for (let k = -12; k <= 12; k++) {
      ctx.moveTo(cx + k * 26, horizon);
      ctx.lineTo(cx + k * 130, H);
    }
    for (let j = 0; j < 7; j++) {
      const yy = horizon + Math.pow(j / 6, 1.7) * (H - horizon);
      ctx.moveTo(0, yy); ctx.lineTo(W, yy);
    }
    ctx.stroke();

    // Compute 3D positions and project with camera rig
    const b0 = this._tmpA || (this._tmpA = new Float32Array(3));
    const b1 = this._tmpB || (this._tmpB = new Float32Array(3));
    const b2 = this._tmpC || (this._tmpC = new Float32Array(3));
    const b3 = this._tmpD || (this._tmpD = new Float32Array(3));
    const cosR = Math.cos(this.camera.rotation), sinR = Math.sin(this.camera.rotation);
    const zoom = this.camera.zoom;
    const linkD = this.settings.linkDistance;
    const pRad = this.settings.pointerRadius;
    const pointerScreenX = this.pointer.x, pointerScreenY = this.pointer.y;
    const repelSign = this.settings.pointerMode === 'attract' ? -1 : 1;
    const stiffness = 34, damping = Math.pow(0.08, Math.max(dt, 0.001));

    const bloomCtx = this.bloomCtx;
    const bw = this.bloomCanvas.width, bh = this.bloomCanvas.height;
    bloomCtx.globalCompositeOperation = 'source-over';
    bloomCtx.fillStyle = '#000';
    bloomCtx.fillRect(0, 0, bw, bh);
    bloomCtx.globalCompositeOperation = 'lighter';

    const ptScreen = this.screenPoints;
    for (let i = 0; i < this.N; i++) {
      this.targetPosition('helix', i, time, burst, b0, 0);
      this.targetPosition('torus', i, time, burst, b1, 0);
      this.targetPosition('glyph', i, time, burst, b2, 0);
      this.targetPosition('supernova', i, time, burst, b3, 0);
      const pw = this.overrideForm ? weights : this.particleWeights(i, time, true);
      const wh = pw.helix, wt = pw.torus, wg = pw.glyph, ws = pw.supernova;
      let x = b0[0] * wh + b1[0] * wt + b2[0] * wg + b3[0] * ws;
      let y = b0[1] * wh + b1[1] * wt + b2[1] * wg + b3[1] * ws;
      let z = b0[2] * wh + b1[2] * wt + b2[2] * wg + b3[2] * ws;

      // Deterministic micro-turbulence scaled by burst
      const s4 = i * 4;
      x += Math.sin(time * 1.7 + this.seeds[s4] * TAU) * (3 + burst * 26);
      y += Math.cos(time * 1.5 + this.seeds[s4 + 1] * TAU) * (3 + burst * 26);

      // Spring physics offsets (pointer interaction)
      const ox = this.offsets[i * 2], oy = this.offsets[i * 2 + 1];
      let sx0 = cx + (x * cosR - y * sinR) * zoom;
      let sy0 = cy + (x * sinR + y * cosR) * zoom + oy;
      if (this.pointer.active) {
        const dx = sx0 + ox - pointerScreenX;
        const dy = sy0 - pointerScreenY;
        const d2 = dx * dx + dy * dy;
        if (d2 < pRad * pRad && d2 > 1) {
          const d = Math.sqrt(d2);
          const f = (1 - d / pRad) * 260 * repelSign;
          this.vel[i * 2] += (dx / d) * f * (dt || 0.016);
          this.vel[i * 2 + 1] += (dy / d) * f * (dt || 0.016);
        }
      }
      if (dt > 0 && (ox !== 0 || oy !== 0 || this.vel[i * 2] !== 0 || this.vel[i * 2 + 1] !== 0)) {
        this.vel[i * 2] += -ox * stiffness * dt;
        this.vel[i * 2 + 1] += -oy * stiffness * dt;
        this.vel[i * 2] *= damping;
        this.vel[i * 2 + 1] *= damping;
        this.offsets[i * 2] += this.vel[i * 2] * dt;
        this.offsets[i * 2 + 1] += this.vel[i * 2 + 1] * dt;
      } else if (dt === 0 && this.pointer.active) {
        // Instant visual displacement on deterministic seek if pointer over canvas
        const d = Math.hypot(sx0 - pointerScreenX, sy0 - pointerScreenY);
        if (d < pRad) {
          this.offsets[i * 2] = (sx0 - pointerScreenX) / Math.max(d, 1) * (pRad - d) * 0.4 * repelSign;
          this.offsets[i * 2 + 1] = (sy0 - pointerScreenY) / Math.max(d, 1) * (pRad - d) * 0.4 * repelSign;
        }
      }
      const fx = sx0 + this.offsets[i * 2];
      const fy = cy + (x * sinR + y * cosR) * zoom + this.offsets[i * 2 + 1];
      // Perspective depth cue
      const persp = 920 / Math.max(240, 920 + z * zoom);
      ptScreen[i * 2] = fx + (fx - cx) * (persp - 1);
      ptScreen[i * 2 + 1] = fy + (fy - cy) * (persp - 1);
      this._depthArr = this._depthArr || new Float32Array(this.N);
      this._depthArr[i] = persp;
    }

    // Draw particles on main canvas and bloom buffer
    ctx.globalCompositeOperation = 'lighter';
    const sizeBase = this.settings.particleSize;
    for (let i = 0; i < this.N; i++) {
      const px = ptScreen[i * 2], py = ptScreen[i * 2 + 1];
      if (px < -20 || px > W + 20 || py < -20 || py > H + 20) continue;
      const colIdx = (i + (i % 7 === 0 ? 2 : 0)) % 4;
      const col = palette[colIdx];
      const persp = this._depthArr[i];
      const sz = sizeBase * persp * (0.8 + 0.35 * this.seeds[i * 4]);
      if (!this._colorCache || this._colorCacheKey !== this.settings.theme) {
        this._colorCacheKey = this.settings.theme;
        this._colorCache = palette.map(c => `rgba(${c[0]},${c[1]},${c[2]},0.72)`);
        this._bloomColorCache = palette.map(c => `rgba(${c[0]},${c[1]},${c[2]},0.38)`);
      }
      ctx.fillStyle = this._colorCache[colIdx];
      ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
      bloomCtx.fillStyle = this._bloomColorCache[colIdx];
      const bs = sz * 1.9;
      bloomCtx.fillRect(px * 0.5 - bs * 0.5, py * 0.5 - bs * 0.5, bs, bs);
    }

    // Bloom post-process pass (half-res blurred additive)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(glow * 0.62, 0.05, 1.2);
    ctx.drawImage(this.bloomCanvas, 0, 0, W, H);
    ctx.restore();

    // Constellation links via spatial hash grid
    this.activeLinks = 0;
    if (this.settings.links && linkD > 0) {
      const cell = linkD;
      const grid = new Map();
      for (let i = 0; i < this.N; i++) {
        const gx = Math.floor(ptScreen[i * 2] / cell), gy = Math.floor(ptScreen[i * 2 + 1] / cell);
        const key = gx * 73856093 ^ gy * 19349663;
        let bucket = grid.get(key);
        if (!bucket) { bucket = []; grid.set(key, bucket); }
        bucket.push(i);
      }
      const maxD2 = linkD * linkD;
      const BUCKETS = 6;
      const batches = Array.from({ length: BUCKETS }, () => []);
      for (let i = 0; i < this.N; i++) {
        const xi = ptScreen[i * 2], yi = ptScreen[i * 2 + 1];
        const gx = Math.floor(xi / cell), gy = Math.floor(yi / cell);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const key = (gx + dx) * 73856093 ^ (gy + dy) * 19349663;
            const bucket = grid.get(key);
            if (!bucket) continue;
            for (let bi = 0; bi < bucket.length; bi++) {
              const j = bucket[bi];
              if (j <= i) continue;
              const ddx = ptScreen[j * 2] - xi, ddy = ptScreen[j * 2 + 1] - yi;
              const d2 = ddx * ddx + ddy * ddy;
              if (d2 < maxD2) {
                this.activeLinks++;
                const alpha = (1 - Math.sqrt(d2) / linkD) * 0.22 * clamp(glow + 0.2, 0.2, 1.2);
                const b = Math.min(BUCKETS - 1, Math.floor((alpha / 0.26) * BUCKETS));
                // Cap drawn segments per alpha bucket to bound raster cost (dense neighborhoods
                // otherwise emit 160k+ segments/frame and saturate software canvas stroke()).
                if (b >= 0 && batches[b].length < 2400) {
                  batches[b].push(xi, yi, ptScreen[j * 2], ptScreen[j * 2 + 1]);
                }
              }
            }
          }
        }
      }
      ctx.lineWidth = 0.7;
      for (let b = 0; b < BUCKETS; b++) {
        const seg = batches[b];
        if (!seg.length) continue;
        const a = ((b + 0.5) / BUCKETS) * 0.26;
        ctx.strokeStyle = `rgba(${palette[0][0]},${palette[0][1]},${palette[0][2]},${a.toFixed(3)})`;
        ctx.beginPath();
        for (let k = 0; k < seg.length; k += 4) {
          ctx.moveTo(seg[k], seg[k + 1]);
          ctx.lineTo(seg[k + 2], seg[k + 3]);
        }
        ctx.stroke();
      }
    }

    // Shockwave pulse rings
    for (const ring of this.rings) {
      if (ring.r <= 2) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, 0, TAU);
      ctx.strokeStyle = `rgba(${accent[0]},${accent[1]},${accent[2]},${ring.alpha.toFixed(3)})`;
      ctx.lineWidth = ring.width;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // Pointer field indicator ring when hovering
    if (this.pointer.active) {
      ctx.beginPath();
      ctx.arc(pointerScreenX, pointerScreenY, pRad, 0, TAU);
      ctx.strokeStyle = this.settings.pointerMode === 'repel'
        ? 'rgba(255,46,147,0.22)' : 'rgba(0,240,255,0.24)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  getState() {
    const weights = this.currentWeights();
    return {
      clock: Number(this.clock.toFixed(4)),
      duration: this.duration,
      playing: this.playing,
      speed: this.speed,
      form: this.dominantForm(weights),
      weights: {
        helix: Number(weights.helix.toFixed(4)),
        torus: Number(weights.torus.toFixed(4)),
        glyph: Number(weights.glyph.toFixed(4)),
        supernova: Number(weights.supernova.toFixed(4)),
      },
      bloom: Number(this.effectiveGlow().toFixed(4)),
      linkDistance: this.settings.linkDistance,
      links: this.settings.links,
      particleSize: this.settings.particleSize,
      pointerRadius: this.settings.pointerRadius,
      pointerMode: this.settings.pointerMode,
      autoCam: this.settings.autoCam,
      theme: this.settings.theme,
      zoom: Number(this.camera.zoom.toFixed(4)),
      rotation: Number(this.camera.rotation.toFixed(4)),
      particleCount: this.N,
      activeLinks: this.activeLinks,
      rings: this.rings.length,
      fps: this.fps,
    };
  }
}
