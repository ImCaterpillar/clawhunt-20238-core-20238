// exporter.js — parameter JSON export, canvas PNG export, deterministic WebM video export
export class ExportManager {
  constructor(canvas, getConfig) {
    this.canvas = canvas;
    this.getConfig = getConfig;
  }

  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return filename;
  }

  exportParamsJSON(extra = {}) {
    const payload = {
      schema: 'neon-horizon-config/v1',
      exportedAt: new Date().toISOString(),
      problemId: '#12453',
      config: { ...this.getConfig() },
      ...extra
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    return this.downloadBlob(blob, 'neon_horizon_params.json');
  }

  async exportCanvasPNG() {
    const blob = await new Promise(resolve => this.canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Canvas toBlob failed');
    return this.downloadBlob(blob, `neon_horizon_${Date.now()}.png`);
  }

  // Deterministic video export: steps the timeline engine in fixed 1/60s increments,
  // capturing a frame after every renderAt, then muxes via MediaRecorder.
  async exportDeterministicVideo({ engine, renderFn, fps = 30, durationMs = 24000, startMs = 0, onProgress = () => {} }) {
    const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = mimeCandidates.find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
    const stream = this.canvas.captureStream(0);
    const track = stream.getVideoTracks()[0];
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise(resolve => { rec.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' })); });

    const wasPlaying = engine.playing;
    engine.pause();
    rec.start(200);
    const stepMs = 1000 / fps;
    const totalFrames = Math.ceil(durationMs / stepMs);
    for (let i = 0; i < totalFrames; i++) {
      const ms = startMs + i * stepMs;
      renderFn(ms);
      if (track && typeof track.requestFrame === 'function') track.requestFrame();
      onProgress((i + 1) / totalFrames, i + 1, totalFrames);
      await new Promise(r => setTimeout(r, 1000 / fps * 0.35)); // allow encoder to consume frame
    }
    rec.stop();
    const blob = await stopped;
    if (wasPlaying) engine.play();
    this.downloadBlob(blob, `neon_horizon_deterministic_${Date.now()}.webm`);
    return { size: blob.size, frames: totalFrames, type: blob.type };
  }
}
