// timeline.js — Deterministic time mapping, sections, beat grid, transport clock
import { AUDIO_DATA } from './audio_data.js';

export const DURATION_MS = AUDIO_DATA.durationMs;
export const BPM = AUDIO_DATA.bpm;
export const BEAT_MS = 60000 / BPM;
export const FRAME_MS = 1000 / 60;

export const SECTIONS = [
  { id: 'intro', index: 0, name: '序章 · 信号觉醒', en: 'SIGNAL AWAKENING', startMs: 0, endMs: 4000, palette: 'nebula', mode: 'tunnel' },
  { id: 'drop1', index: 1, name: '第一幕 · 脉冲超载', en: 'PULSE OVERDRIVE', startMs: 4000, endMs: 10000, palette: 'inferno', mode: 'supernova' },
  { id: 'break', index: 2, name: '间奏 · 失重漂浮', en: 'ZERO GRAVITY DRIFT', startMs: 10000, endMs: 14000, palette: 'glacier', mode: 'horizon' },
  { id: 'drop2', index: 3, name: '终章 · 超新星爆发', en: 'SUPERNOVA FINALE', startMs: 14000, endMs: 20000, palette: 'aurora', mode: 'finale' },
];

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function normalizeTime(ms, loop = true) {
  if (!Number.isFinite(ms)) return 0;
  if (loop) return ((ms % DURATION_MS) + DURATION_MS) % DURATION_MS;
  return clamp(ms, 0, DURATION_MS - 0.001);
}

export function getSectionAt(ms) {
  const t = normalizeTime(ms, false);
  for (const s of SECTIONS) {
    if (t >= s.startMs && t < s.endMs) {
      const local = (t - s.startMs) / (s.endMs - s.startMs);
      return { ...s, localProgress: local, localMs: t - s.startMs, remainingMs: s.endMs - t };
    }
  }
  const last = SECTIONS[SECTIONS.length - 1];
  return { ...last, localProgress: 1, localMs: last.endMs - last.startMs, remainingMs: 0 };
}

export function getTransitionEnvelope(ms) {
  // 480ms cross-blend around section boundaries, plus white flash envelope at cut point
  const half = 240;
  let mix = 0, flash = 0, from = null, to = null;
  for (let i = 1; i < SECTIONS.length; i++) {
    const b = SECTIONS[i].startMs;
    const d = ms - b;
    if (Math.abs(d) <= half) {
      mix = (d + half) / (2 * half);
      from = SECTIONS[i - 1];
      to = SECTIONS[i];
      flash = Math.pow(1 - Math.abs(d) / half, 2) * 0.55;
    }
  }
  return { mix, flash, from, to };
}

export function getBeatInfo(ms) {
  const beatFloat = ms / BEAT_MS;
  const beat = Math.floor(beatFloat);
  const frac = beatFloat - beat;
  const bar = Math.floor(beat / 4);
  const inBar = beat % 4;
  const pulse = Math.exp(-frac * 7.5);
  return { beatFloat, beat, frac, bar, inBar, pulse };
}

export function formatTimecode(ms) {
  const t = clamp(ms, 0, DURATION_MS);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const milli = Math.floor(t % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

// Keyframe markers rendered onto the timeline ruler (time ms, track label, color)
export const TIMELINE_TRACKS = [
  { name: 'CAMERA 镜头推拉', color: '#8b5cf6', keys: [
    { ms: 0, label: 'wide 0.92' }, { ms: 3800, label: 'push 1.35' }, { ms: 4000, label: 'cut-drop' },
    { ms: 9900, label: 'orbit' }, { ms: 10000, label: 'float' }, { ms: 13900, label: 'pullback' },
    { ms: 14000, label: 'drop2-wide' }, { ms: 19600, label: 'zoom-in' }
  ]},
  { name: 'FX / PARTICLE 粒子与光效', color: '#22d3ee', keys: [
    { ms: 0, label: 'stardust' }, { ms: 2000, label: 'burst-a' }, { ms: 4000, label: 'shockwave' },
    { ms: 6000, label: 'ember-ring' }, { ms: 10000, label: 'crystals' }, { ms: 12000, label: 'slow-drift' },
    { ms: 14000, label: 'supernova' }, { ms: 16000, label: 'beam-grid' }, { ms: 18000, label: 'aurora-storm' }
  ]},
  { name: 'TYPE 排版关键帧', color: '#f472b6', keys: [
    { ms: 150, label: 'title-in' }, { ms: 3200, label: 'title-out' }, { ms: 4100, label: 'drop-title' },
    { ms: 9100, label: 'fade' }, { ms: 10100, label: 'drift-type' }, { ms: 14100, label: 'finale-type' },
    { ms: 18800, label: 'endcard' }
  ]}
];

export class TransportClock {
  constructor() {
    this.currentMs = 0;
    this.playing = false;
    this.loop = true;
    this.speed = 1;
    this._lastTick = null;
  }
  play(nowPerf) { this.playing = true; this._lastTick = nowPerf ?? performance.now(); }
  pause() { this.playing = false; this._lastTick = null; }
  toggle(nowPerf) { if (this.playing) this.pause(); else this.play(nowPerf); return this.playing; }
  seek(ms) { this.currentMs = normalizeTime(ms, this.loop); }
  stepFrames(delta) { this.pause(); this.currentMs = normalizeTime(this.currentMs + delta * FRAME_MS, this.loop); }
  tick(nowPerf) {
    if (!this.playing) return false;
    const dt = Math.min(100, nowPerf - (this._lastTick ?? nowPerf));
    this._lastTick = nowPerf;
    let next = this.currentMs + dt * this.speed;
    if (next >= DURATION_MS) {
      if (this.loop) next = next % DURATION_MS;
      else { next = DURATION_MS - 0.01; this.pause(); }
    }
    this.currentMs = next;
    return true;
  }
}
