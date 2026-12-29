// timeline.js — Deterministic master timeline: play / pause / replay / seek / speed
// Owns the authoritative clock (t in seconds, 0..DURATION). Rendering is pure:
// renderAt(t) is always safe to call with any t (used by scrubbing and export).

import { DURATION } from "./sceneData.js";

export class Timeline {
  constructor({ duration = DURATION, onTick, onStateChange } = {}) {
    this.duration = duration;
    this.time = 0;
    this.playing = false;
    this.speed = 1;
    this.rafId = 0;
    this.lastTs = 0;
    this.onTick = onTick || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this._frame = this._frame.bind(this);
  }

  play() {
    if (this.playing) return;
    if (this.time >= this.duration - 1e-4) this.time = 0;
    this.playing = true;
    this.lastTs = 0;
    this.rafId = requestAnimationFrame(this._frame);
    this.onStateChange({ playing: true, time: this.time, speed: this.speed });
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.rafId);
    this.onStateChange({ playing: false, time: this.time, speed: this.speed });
  }

  toggle() { this.playing ? this.pause() : this.play(); }

  replay() {
    this.pause();
    this.time = 0;
    this.onTick(0);
    this.play();
  }

  seek(t) {
    this.time = Math.min(this.duration, Math.max(0, Number(t) || 0));
    this.onTick(this.time);
  }

  nudge(delta) { this.seek(this.time + delta); }

  setSpeed(s) {
    this.speed = Number(s) || 1;
    this.onStateChange({ playing: this.playing, time: this.time, speed: this.speed });
  }

  _frame(ts) {
    if (!this.playing) return;
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.time += dt * this.speed;
    if (this.time >= this.duration) {
      this.time = this.duration;
      this.onTick(this.time);
      this.playing = false;
      this.onStateChange({ playing: false, time: this.time, speed: this.speed, ended: true });
      return;
    }
    this.onTick(this.time);
    this.rafId = requestAnimationFrame(this._frame);
  }
}
