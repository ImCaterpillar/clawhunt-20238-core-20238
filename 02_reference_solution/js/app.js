// app.js — Entry point wiring Timeline + SceneBuilder + Animator + Controls + Export
// Exposes window.__inktide for automated verification & external inspection.

import { DURATION, SCENES, phaseAt } from "./sceneData.js";
import { buildScene, thumbnailMarkup } from "./svgScene.js";
import { createAnimator } from "./animations.js";
import { Timeline } from "./timeline.js";
import { setupControls, DEFAULT_PARAMS } from "./controls.js";
import { downloadStandaloneSvg, serializeStandaloneSvg } from "./exportSvg.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const mount = document.getElementById("svgMount");

const state = {
  scene: "lighthouse",
  theme: "paper",
  params: { ...DEFAULT_PARAMS },
  currentScene: null,
  currentAnimator: null
};

let ui = null;
const timeline = new Timeline({
  duration: DURATION,
  onTick: t => {
    if (state.currentAnimator) state.currentAnimator.renderAt(t);
    if (ui) ui.syncTimeUI(t);
  },
  onStateChange: s => { if (ui) ui.syncPlayUI(s); }
});

function loadScene(sceneId) {
  timeline.pause();
  state.scene = sceneId;
  mount.innerHTML = "";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("id", "stageSvg");
  mount.appendChild(svg);
  state.currentScene = buildScene(svg, sceneId, state.theme);
  state.currentScene.grid.setAttribute("opacity", ui && ui.el("chkGrid").checked ? "1" : "0");
  if (ui && !ui.el("chkPen").checked && state.currentScene.pen) state.currentScene.pen.style.display = "none";
  state.currentAnimator = createAnimator(state.currentScene, state.params);

  // Scene brief metadata
  const meta = SCENES.find(s => s.id === sceneId);
  document.getElementById("sceneTitle").textContent = meta.title;
  document.getElementById("sceneDesc").textContent = meta.desc;
  document.getElementById("factPaths").textContent = `${state.currentScene.inkPaths.length} 条`;
  document.getElementById("factMotion").textContent = meta.motionLabel;
  ui.hudStats.textContent = `${state.currentScene.inkPaths.length} 条墨线 · ${state.currentScene.movers.length} 个运动体`;

  if (ui) {
    ui.markGalleryActive();
    ui.renderLayerList(state.currentScene.layers);
  }
  // Render current time or reset to 0 for fresh narrative
  timeline.seek(0);
  if (ui) ui.persist();
  ui && ui.syncTimeUI(0);
  ui && ui.syncPlayUI({ playing: false });
}

function rebuildTheme(theme) {
  const t = timeline.time;
  const wasPlaying = timeline.playing;
  state.theme = theme;
  mount.innerHTML = "";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("id", "stageSvg");
  mount.appendChild(svg);
  state.currentScene = buildScene(svg, state.scene, state.theme);
  state.currentScene.grid.setAttribute("opacity", ui.el("chkGrid").checked ? "1" : "0");
  if (state.currentScene.pen && !ui.el("chkPen").checked) state.currentScene.pen.style.display = "none";
  state.currentAnimator = createAnimator(state.currentScene, state.params);
  ui.renderLayerList(state.currentScene.layers);
  timeline.seek(t);
  ui.syncTimeUI(t);
  if (wasPlaying) timeline.play();
}

function exportCurrentSvg() {
  // Render the exact current frame into a clean clone for deterministic export
  const t = timeline.time;
  const cleanSvg = state.currentScene.svg;
  downloadStandaloneSvg(cleanSvg, {
    title: SCENES.find(s => s.id === state.scene).title,
    time: t,
    theme: state.theme
  }, `inktide-${state.scene}-${state.theme}-${t.toFixed(2)}s.svg`);
  return serializeStandaloneSvg(cleanSvg, { time: t, theme: state.theme });
}

ui = setupControls({
  timeline,
  currentScene: null,
  sceneMetaList: SCENES,
  getParams: () => state.params,
  setParams: p => { state.params = p; },
  onParamChange: (key, value) => {
    if (key === "*") state.params = value;
    state.currentAnimator = createAnimator(state.currentScene, state.params);
    state.currentAnimator.renderAt(timeline.time);
  },
  onSceneChange: id => loadScene(id),
  onThemeChange: theme => rebuildTheme(theme),
  getTheme: () => state.theme,
  getScene: () => state.scene,
  exportSvg: exportCurrentSvg,
  onTickUpdate: t => {
    // Keep HUD phase label in sync with timeline
    const ph = phaseAt(t);
    ui.el("hudState").dataset.phaseName = ph.name;
  }
});

// Restore saved preferences before initial render
const saved = ui.prefs || {};
if (saved.params) state.params = { ...DEFAULT_PARAMS, ...saved.params };
const initTheme = ["paper", "indigo", "midnight"].includes(saved.theme) ? saved.theme : "paper";
const initScene = SCENES.some(s => s.id === saved.scene) ? saved.scene : "lighthouse";
document.documentElement.setAttribute("data-theme", initTheme);
document.querySelectorAll(".theme-btn").forEach(b => b.classList.toggle("active", b.dataset.themeChoice === initTheme));
ui.applyTheme(initTheme);
state.theme = initTheme;
ui.renderGalleryCards((id, th) => thumbnailMarkup(id, th));
if (saved.pen === false) ui.el("chkPen").checked = false;
if (saved.grid === true) ui.el("chkGrid").checked = true;
loadScene(initScene);
if (saved.params) {
  // Re-sync sliders with loaded param values
  ["rngInk", "rngRough", "rngWash", "rngSway", "rngParticles", "rngWave"].forEach((id, idx) => {
    const keys = ["ink", "rough", "wash", "sway", "particles", "wave"];
    ui.el(id).value = state.params[keys[idx]];
  });
}

// External inspection & verification API
window.__inktide = {
  timeline,
  getState: () => ({
    scene: state.scene,
    theme: state.theme,
    time: timeline.time,
    playing: timeline.playing,
    speed: timeline.speed,
    params: { ...state.params },
    inkCount: state.currentScene.inkPaths.length,
    washCount: state.currentScene.washNodes.length,
    moverCount: state.currentScene.movers.length
  }),
  seek: t => { timeline.seek(t); ui.syncTimeUI(timeline.time); },
  loadScene,
  setTheme: th => ui.applyTheme(th),
  getExportMarkup: () => exportCurrentSvg()
};
