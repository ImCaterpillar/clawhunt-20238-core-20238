// data.js — constants, palettes, defaults, deterministic math helpers
// Part of NEON HORIZON Music Visualizer (ClawHunt #12453)

export const DURATION_MS = 24000;
export const FPS = 60;
export const BPM = 120;
export const BEAT_MS = (60 / BPM) * 1000; // 500 ms
export const BAND_COUNT = 96;
export const STORAGE_KEY = 'neon_horizon_12453_config_v1';

export const CHAPTERS = [
  { id: 'nebula', index: 0, start: 0, end: 6000, numeral: 'I', title: 'NEBULA AWAKENING', cn: '星云苏醒', cue: '在引力尘埃中听见第一束光' },
  { id: 'core', index: 1, start: 6000, end: 12000, numeral: 'II', title: 'PULSE CORE', cn: '脉冲核心', cue: '心跳频率与星环共振' },
  { id: 'velocity', index: 2, start: 12000, end: 18000, numeral: 'III', title: 'VELOCITY GRID', cn: '极速矩阵', cue: '地平线之上 光速穿行' },
  { id: 'finale', index: 3, start: 18000, end: 24000, numeral: 'IV', title: 'HORIZON FINALE', cn: '地平线终章', cue: '让所有频段照亮黎明' }
];

export const PRESETS = {
  neon: { name: '霓虹合成波', primary: '#00f0ff', secondary: '#ff2bd6', accent: '#ffe66d', bgInner: '#24134f', bgOuter: '#05030f' },
  solar: { name: '日冕金红', primary: '#ffb703', secondary: '#fb5607', accent: '#fff3b0', bgInner: '#3b1026', bgOuter: '#0b0308' },
  aurora: { name: '极光翠绿', primary: '#2ef2b3', secondary: '#3a86ff', accent: '#d8fff3', bgInner: '#0d2b45', bgOuter: '#020b14' },
  violet: { name: '紫晶星芒', primary: '#c77dff', secondary: '#5e60ce', accent: '#ff70a6', bgInner: '#2a0f4d', bgOuter: '#080212' }
};

export const DEFAULT_CONFIG = {
  preset: 'neon',
  primary: '#00f0ff',
  secondary: '#ff2bd6',
  accent: '#ffe66d',
  bgInner: '#24134f',
  bgOuter: '#05030f',
  density: 1.0,       // particle density multiplier 0.3..2.0
  gain: 1.15,         // spectrum gain 0.5..2.0
  glow: 0.85,         // bloom intensity 0..1.5
  speed: 1.0,         // visual motion speed multiplier 0.3..2.5
  title: 'NEON HORIZON',
  subtitle: 'SYNTHETIC PULSE · 120 BPM',
  tag: 'NEON HORIZON // AUDIO-REACTIVE FILM',
  loop: true,
  playbackRate: 1.0
};

export const DEFAULT_BOOKMARKS = [
  { id: 'bm-ch1', ms: 0, label: 'I 星云苏醒' },
  { id: 'bm-ch2', ms: 6000, label: 'II 脉冲核心' },
  { id: 'bm-ch3', ms: 12000, label: 'III 极速矩阵' },
  { id: 'bm-ch4', ms: 18000, label: 'IV 地平线终章' }
];

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function easeOutCubic(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }

// Deterministic hash PRNG (mulberry32)
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function mixHex(h1, h2, t) {
  const a = hexToRgb(h1), b = hexToRgb(h2);
  const c = k => Math.round(lerp(a[k], b[k], t));
  return `rgb(${c('r')},${c('g')},${c('b')})`;
}

// Sample 96 bands at arbitrary time ms with linear interpolation between 60fps frames.
export function sampleBands(features, ms, gain = 1) {
  const fps = features.fps || 60;
  const pos = clamp(ms / 1000, 0, features.duration_seconds - 0.001) * fps;
  const i0 = clamp(Math.floor(pos), 0, features.spectrum.length - 1);
  const i1 = clamp(i0 + 1, 0, features.spectrum.length - 1);
  const f = pos - i0;
  const row0 = features.spectrum[i0];
  const row1 = features.spectrum[i1];
  const out = new Float32Array(BAND_COUNT);
  for (let b = 0; b < BAND_COUNT; b++) {
    out[b] = clamp(lerp(row0[b] || 0, row1[b] || 0, f) * gain, 0, 1.4);
  }
  return out;
}

export function bandAverage(bands, from, to) {
  let s = 0, n = 0;
  for (let i = from; i < to; i++) { s += bands[i] || 0; n++; }
  return n ? s / n : 0;
}

export function formatTime(ms) {
  const total = Math.max(0, ms) / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}
