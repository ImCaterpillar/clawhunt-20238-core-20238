// main.js — Entry point, RAF loop, and deterministic window.__renderAt(ms) test hook
import { renderFrame, DEFAULT_PARAMS } from './scene.js';
import { TransportClock, DURATION_MS } from './timeline.js';
import { initUI } from './ui.js';

const canvas = document.getElementById('stageCanvas');
const ctx = canvas.getContext('2d');
const clock = new TransportClock();
const params = { ...DEFAULT_PARAMS, palette: 'nebula' };
let lastInfo = null;
let uiRef = null;

function paintAt(ms) {
  lastInfo = renderFrame(ctx, ms, params);
  if (uiRef) uiRef.updateMeters(lastInfo);
  window.__lastRenderInfo = {
    ms,
    sectionId: lastInfo.section.id,
    sectionName: lastInfo.section.name,
    zoom: Number(lastInfo.cam.zoom.toFixed(4)),
    bass: Number(lastInfo.audio.bass.toFixed(4)),
    chord: lastInfo.audio.chord,
    paletteName: lastInfo.paletteName,
  };
  return lastInfo;
}

uiRef = initUI({
  clock,
  params,
  onRender: () => paintAt(clock.currentMs),
  onParamsChange: () => paintAt(clock.currentMs),
});

// Initial frame at t=0
paintAt(0);

// Deterministic API required by automated acceptance tests: renders exact ms immediately.
window.__renderAt = function renderAt(ms) {
  clock.pause();
  const t = Math.max(0, Math.min(DURATION_MS, Number(ms) || 0));
  clock.seek(t);
  uiRef.syncPlayButton();
  return paintAt(clock.currentMs);
};

window.__getState = function getState() {
  return {
    currentMs: clock.currentMs,
    playing: clock.playing,
    loop: clock.loop,
    speed: clock.speed,
    params: { ...params },
    lastRender: window.__lastRenderInfo,
  };
};

function loop(now) {
  if (clock.tick(now)) {
    paintAt(clock.currentMs);
    uiRef.syncPlayButton();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
