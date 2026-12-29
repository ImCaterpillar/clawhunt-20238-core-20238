// timeline.js — deterministic timeline clock, transport controls, bookmarks
import { DURATION_MS, BEAT_MS, CHAPTERS, clamp } from './data.js';

export class TimelineEngine {
  constructor(config, onChange) {
    this.duration = DURATION_MS;
    this.timeMs = 0;
    this.playing = false;
    this.rate = config.playbackRate || 1;
    this.loop = config.loop !== false;
    this.bookmarks = [];
    this.manualRender = false; // true after __renderAt(ms) until user presses play
    this.listeners = new Set();
    this.onChange = onChange || (() => {});
    this._raf = null;
    this._lastTick = 0;
    this._tick = this._tick.bind(this);
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  emit(reason = 'tick') {
    const state = this.getState();
    this.listeners.forEach(fn => fn(state, reason));
    this.onChange(state, reason);
  }

  getState() {
    const chapter = this.getChapter(this.timeMs);
    const beatPos = (this.timeMs % BEAT_MS) / BEAT_MS;
    const beatIndex = Math.floor(this.timeMs / BEAT_MS);
    const nextBeatDist = (1 - beatPos) * BEAT_MS;
    return {
      timeMs: this.timeMs,
      duration: this.duration,
      playing: this.playing,
      rate: this.rate,
      loop: this.loop,
      manualRender: this.manualRender,
      chapterId: chapter.id,
      chapterIndex: chapter.index,
      chapterProgress: (this.timeMs - chapter.start) / (chapter.end - chapter.start),
      beatPos,
      beatIndex,
      beatPulse: Math.exp(-((this.timeMs % BEAT_MS) / 1000) * 9),
      nextBeatMs: nextBeatDist,
      bookmarks: this.bookmarks.slice()
    };
  }

  getChapter(ms) {
    for (const ch of CHAPTERS) {
      if (ms >= ch.start && ms < ch.end) return ch;
    }
    return CHAPTERS[CHAPTERS.length - 1];
  }

  // Chapter transition intensity in [0,1] during 420ms window around boundary
  transitionAt(ms) {
    const bounds = [6000, 12000, 18000];
    for (const b of bounds) {
      const d = Math.abs(ms - b);
      if (d < 480) {
        return { boundary: b, progress: clamp((ms - (b - 480)) / 960, 0, 1), strength: Math.pow(1 - d / 480, 2) };
      }
    }
    return null;
  }

  play() {
    if (this.timeMs >= this.duration - 1) this.timeMs = 0;
    this.playing = true;
    this.manualRender = false;
    this._lastTick = performance.now();
    if (!this._raf) this._raf = requestAnimationFrame(this._tick);
    this.emit('play');
  }

  pause() {
    this.playing = false;
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
    this.emit('pause');
  }

  toggle() { this.playing ? this.pause() : this.play(); return this.playing; }

  stop() { this.pause(); this.seek(0); }

  _tick(now) {
    this._raf = null;
    if (!this.playing) return;
    const dt = Math.min(100, Math.max(0, now - this._lastTick));
    this._lastTick = now;
    this.timeMs += dt * this.rate;
    if (this.timeMs >= this.duration) {
      if (this.loop) {
        this.timeMs = this.timeMs % this.duration;
      } else {
        this.timeMs = this.duration;
        this.playing = false;
        this.emit('ended');
        return;
      }
    }
    this.emit('tick');
    this._raf = requestAnimationFrame(this._tick);
  }

  seek(ms, { manual = true } = {}) {
    this.timeMs = clamp(Number(ms) || 0, 0, this.duration);
    if (manual && !this.playing) this.manualRender = true;
    this.emit('seek');
    return this.timeMs;
  }

  seekFraction(frac) { return this.seek(clamp(frac, 0, 1) * this.duration); }

  stepFrames(count = 1) {
    this.pause();
    this.manualRender = false;
    const frameMs = 1000 / 60;
    this.timeMs = clamp(this.timeMs + count * frameMs, 0, this.duration);
    this.emit('step');
    return this.timeMs;
  }

  setRate(rate) {
    this.rate = clamp(Number(rate) || 1, 0.25, 4);
    this.emit('rate');
    return this.rate;
  }

  setLoop(on) { this.loop = Boolean(on); this.emit('loop'); }

  setBookmarks(list) { this.bookmarks = list.slice(); this.emit('bookmarks'); }

  addBookmark(ms, label) {
    const msClean = Math.round(clamp(ms, 0, this.duration));
    const bm = { id: 'bm-' + msClean + '-' + (this.bookmarks.length), ms: msClean, label: label || `书签 ${this.bookmarks.length + 1}` };
    this.bookmarks.push(bm);
    this.bookmarks.sort((a, b) => a.ms - b.ms);
    this.emit('bookmarks');
    return bm;
  }

  removeBookmark(id) {
    this.bookmarks = this.bookmarks.filter(b => b.id !== id);
    this.emit('bookmarks');
  }
}
