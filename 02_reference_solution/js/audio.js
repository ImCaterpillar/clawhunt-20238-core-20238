// PulseForge Studio — procedural Web Audio synthesizer & analyzer engine
export const TRACKS = [
  { id: 'neon', title: 'Neon Horizon', genre: 'Synthwave', bpm: 118, duration: 32, root: 110.0, scale: [0, 3, 5, 7, 10, 12, 15, 14], prog: [0, 8, 3, 10], wave: 'sawtooth', keyLabel: 'A Minor' },
  { id: 'aurora', title: 'Crystal Aurora', genre: 'Melodic House', bpm: 124, duration: 32, root: 130.81, scale: [0, 2, 4, 7, 9, 12, 14, 16], prog: [0, 7, 5, 10], wave: 'triangle', keyLabel: 'C Major' },
  { id: 'cyber', title: 'Cyber Drift', genre: 'Dark Electro', bpm: 132, duration: 32, root: 98.0, scale: [0, 2, 3, 7, 8, 10, 12, 15], prog: [0, 3, 7, 10], wave: 'sawtooth', keyLabel: 'G Minor' },
  { id: 'lunar', title: 'Lunar Echo', genre: 'Ambient Downtempo', bpm: 96, duration: 32, root: 146.83, scale: [0, 2, 3, 5, 7, 10, 12, 14], prog: [0, 5, 3, 10], wave: 'sine', keyLabel: 'D Dorian' }
];

const noteFreq = (base, semi) => base * Math.pow(2, semi / 12);

export class SynthEngine {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.master = null;
    this.track = TRACKS[0];
    this.playing = false;
    this.volume = 0.65;
    this.offset = 0; // seconds into track
    this.startedAt = 0;
    this.nextBeat = 0;
    this.beatIndex = 0;
    this.timer = null;
    this.fileName = null;
    this.fileAudioBuffer = null;
    this.fileSource = null;
    this.freqData = new Uint8Array(1024);
    this.smoothData = new Float32Array(1024);
    this.waveData = new Uint8Array(2048);
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.78;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.comp = this.ctx.createDynamicsCompressor();
      this.master.connect(this.comp);
      this.comp.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  get position() {
    if (!this.playing) return this.offset;
    const t = this.offset + (this.ctx.currentTime - this.startedAt);
    return t % this.track.duration;
  }

  selectTrack(trackId) {
    const t = TRACKS.find(x => x.id === trackId);
    if (!t) return false;
    const wasPlaying = this.playing;
    this.stop(true);
    this.track = t;
    this.fileAudioBuffer = null;
    this.fileName = null;
    this.offset = 0;
    if (wasPlaying) this.play();
    return true;
  }

  async loadAudioFile(file) {
    this.ensureContext();
    const arr = await file.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(arr);
    const wasPlaying = this.playing;
    this.stop(true);
    this.fileAudioBuffer = decoded;
    this.fileName = file.name.replace(/\.[^.]+$/, '');
    this.track = { ...this.track, title: this.fileName, genre: 'Local Audio', duration: Math.max(1, decoded.duration), keyLabel: 'Decoded' };
    this.offset = 0;
    if (wasPlaying) this.play();
    return this.track.duration;
  }

  async play() {
    this.ensureContext();
    if (this.playing) return;
    this.playing = true;
    this.startedAt = this.ctx.currentTime;
    if (this.fileAudioBuffer) {
      this.fileSource = this.ctx.createBufferSource();
      this.fileSource.buffer = this.fileAudioBuffer;
      this.fileSource.loop = true;
      this.fileSource.connect(this.master);
      this.fileSource.start(0, this.offset % this.fileAudioBuffer.duration);
      this.nextBeat = this.ctx.currentTime + 0.2;
      this.timer = setInterval(() => this.scheduleExternalBeats(), 60);
    } else {
      this.nextBeat = this.ctx.currentTime + 0.03;
      this.beatIndex = Math.floor((this.offset / (60 / this.track.bpm)) % 64);
      this.timer = setInterval(() => this.scheduleSynth(), 25);
    }
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.position;
    this.stop(false);
  }

  stop(fullReset) {
    this.playing = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.fileSource) { try { this.fileSource.stop(); } catch (e) {} this.fileSource.disconnect(); this.fileSource = null; }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.analyser.disconnect();
      this.analyser.connect(this.ctx.destination);
      this.offset = fullReset ? 0 : this.offset;
      void now;
    }
  }

  seek(seconds) {
    const dur = this.track.duration;
    this.offset = Math.max(0, Math.min(dur - 0.05, seconds));
    if (this.playing) {
      const was = true;
      this.stop(false);
      this.offset = seconds;
      this.playing = false;
      if (was) this.play();
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
  }

  setSmoothing(v) {
    if (this.analyser) this.analyser.smoothingTimeConstant = v;
  }

  scheduleSynth() {
    if (!this.playing || this.fileAudioBuffer) return;
    const now = this.ctx.currentTime;
    const beatDur = 60 / this.track.bpm;
    while (this.nextBeat < now + 0.12) {
      this.triggerBeat(this.beatIndex, this.nextBeat, beatDur);
      this.nextBeat += beatDur / 2; // eighth-note grid
      this.beatIndex++;
    }
  }

  scheduleExternalBeats() {
    // Keep metronomic pulse alive subtly only for particles when local audio plays
    const beatDur = 60 / this.track.bpm;
    while (this.nextBeat < this.ctx.currentTime + 0.05) this.nextBeat += beatDur;
  }

  triggerBeat(step, time, beatDur) {
    const eighth = step % 8;
    const bar = Math.floor(step / 8) % 4;
    const isKick = eighth % 2 === 0;
    if (isKick) this.kick(time, eighth === 0 ? 1 : 0.78);
    if (eighth % 2 === 1 || this.track.bpm > 120) this.hat(time, eighth === 2 || eighth === 6 ? 0.18 : 0.08, eighth % 4 === 2);
    if (eighth === 2 || eighth === 6) this.snare(time, 0.24);

    const chordDeg = this.track.prog[bar];
    const bassNote = noteFreq(this.track.root, this.track.scale[chordDeg % this.track.scale.length] - 12);
    this.bass(time, bassNote, beatDur * 0.42);

    if (eighth % 2 === 0 || this.track.bpm >= 124) {
      const sIdx = (step + bar * 3) % this.track.scale.length;
      const semi = this.track.scale[sIdx] + 12 + (eighth === 4 ? 12 : 0);
      this.lead(time, noteFreq(this.track.root, semi), beatDur * 0.32);
    }
  }

  kick(time, vel) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(155, time);
    o.frequency.exponentialRampToValueAtTime(46, time + 0.14);
    g.gain.setValueAtTime(0.9 * vel, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
    o.connect(g); g.connect(this.master);
    o.start(time); o.stop(time + 0.3);
  }

  hat(time, vel, open) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7200;
    const g = this.ctx.createGain();
    const dur = open ? 0.14 : 0.045;
    g.gain.setValueAtTime(vel, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(time); s.stop(time + dur + 0.01);
  }

  snare(time, vel) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(time); s.stop(time + 0.2);
  }

  bass(time, freq, dur) {
    const o = this.ctx.createOscillator();
    o.type = this.track.wave === 'sine' ? 'sine' : 'sawtooth';
    o.frequency.setValueAtTime(freq, time);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(620, time);
    f.frequency.exponentialRampToValueAtTime(180, time + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.34, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(time); o.stop(time + dur + 0.02);
  }

  lead(time, freq, dur) {
    const o = this.ctx.createOscillator();
    o.type = this.track.wave;
    o.frequency.setValueAtTime(freq, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.13, time + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    o.connect(g); g.connect(this.master);
    o.start(time); o.stop(time + dur + 0.02);
  }

  sample(gainMul, smoothing) {
    if (!this.analyser) return { bass: 0, mid: 0, treble: 0, peakDb: -60, dominantHz: 0, raw: this.freqData, smooth: this.smoothData, wave: this.waveData.fill(128) };
    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.waveData);
    const sr = this.ctx ? this.ctx.sampleRate : 48000;
    const binHz = sr / this.analyser.fftSize;
    const avg = (a, b) => {
      let s = 0;
      for (let i = a; i < b; i++) s += this.freqData[i];
      return (s / (b - a)) / 255;
    };
    const bass = Math.min(1, avg(1, 10) * gainMul);
    const mid = Math.min(1, avg(10, 90) * gainMul);
    const treble = Math.min(1, avg(90, 380) * gainMul * 1.4);
    let maxV = 0, maxIdx = 1;
    for (let i = 1; i < 700; i++) {
      if (this.freqData[i] > maxV) { maxV = this.freqData[i]; maxIdx = i; }
    }
    let rms = 0;
    for (let i = 0; i < this.waveData.length; i++) {
      const n = (this.waveData[i] - 128) / 128;
      rms += n * n;
    }
    rms = Math.sqrt(rms / this.waveData.length);
    const peakDb = rms > 0.0001 ? Math.max(-60, 20 * Math.log10(rms * 3)) : -60;
    const limit = this.freqData.length - 2;
    for (let i = 1; i < limit; i++) {
      const target = (this.freqData[i] / 255) * gainMul;
      this.smoothData[i] = this.smoothData[i] * smoothing + target * (1 - smoothing);
    }
    return { bass, mid, treble, peakDb, dominantHz: Math.round(maxIdx * binHz), raw: this.freqData, smooth: this.smoothData, wave: this.waveData };
  }
}
