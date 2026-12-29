// audio.js — optional WebAudio playback of the bundled WAV synced to timeline ms
export class AudioSync {
  constructor(srcUrl) {
    this.srcUrl = srcUrl;
    this.audio = null;
    this.enabled = false;
  }

  async ensure() {
    if (!this.audio) {
      this.audio = new Audio(this.srcUrl);
      this.audio.preload = 'auto';
    }
    return this.audio;
  }

  async toggle(engine) {
    const a = await this.ensure();
    this.enabled = !this.enabled;
    if (this.enabled) {
      a.currentTime = engine.timeMs / 1000;
      a.volume = 0.85;
      try { await a.play(); } catch (_) { /* autoplay policy: user gesture already used */ }
      engine.on((s) => {
        if (!this.enabled) return;
        if (s.playing && a.paused) { a.currentTime = s.timeMs / 1000; a.play().catch(() => {}); }
        if (!s.playing && !a.paused) a.pause();
        if (Math.abs(a.currentTime * 1000 - s.timeMs) > 120 && s.playing) a.currentTime = s.timeMs / 1000;
      });
    } else {
      this.audio.pause();
    }
    return this.enabled;
  }
}
