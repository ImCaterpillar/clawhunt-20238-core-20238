// controls.js — Workbench UI bindings: transport, sliders, gallery, themes,
// tooltips, keyboard shortcuts, localStorage preference persistence.

const STORAGE_KEY = "inktide.prefs.v1";

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* private mode or storage disabled */ }
  return {};
}

export function savePrefs(prefs) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
}

export const DEFAULT_PARAMS = {
  ink: 2.2, rough: 1.0, wash: 0.85, sway: 1.0, particles: 28, wave: 1.0
};

export function setupControls(ctx) {
  const {
    timeline, getParams, setParams, onParamChange, onSceneChange, onThemeChange,
    getTheme, getScene, exportSvg, sceneMetaList
  } = ctx;
  const prefs = loadPrefs();
  const root = document.documentElement;

  const el = id => document.getElementById(id);
  const btnPlay = el("btnPlay"), playIcon = el("playIcon"), scrubber = el("scrubber");
  const timeCurrent = el("timeCurrent"), hudState = el("hudState"), hudStats = el("hudStats");
  const liveStatus = el("liveStatus"), btnReplay = el("btnReplay"), btnExport = el("btnExport");
  const tooltip = el("tooltip"), canvasFrame = el("canvasFrame");

  function announce(msg) { if (liveStatus) liveStatus.textContent = msg; }

  function syncPlayUI(state) {
    const playing = state ? state.playing : timeline.playing;
    playIcon.textContent = playing ? "❚❚" : "▶";
    btnPlay.setAttribute("aria-pressed", String(playing));
    hudState.textContent = playing ? `播放中 · ${timeline.speed}×` : (timeline.time >= timeline.duration - 0.01 ? "已完成" : "已暂停");
    if (ctx.currentScene) {
      ctx.currentScene.svg.dataset.cssAnim = playing ? "running" : "paused";
    }
  }

  function syncTimeUI(t) {
    scrubber.value = t.toFixed(2);
    timeCurrent.textContent = t.toFixed(2);
    const activePill = t < 4.4 ? 0 : t < 7.2 ? 1 : t < 9.2 ? 2 : 3;
    document.querySelectorAll(".phase-pill").forEach((b, i) => b.classList.toggle("active", i === activePill));
    ctx.onTickUpdate(t);
  }

  btnPlay.addEventListener("click", () => timeline.toggle());
  btnReplay.addEventListener("click", () => { timeline.replay(); announce("已从头重播当前插画"); });

  scrubber.addEventListener("input", e => {
    timeline.pause();
    timeline.seek(Number(e.target.value));
    syncTimeUI(timeline.time);
  });

  document.querySelectorAll(".speed-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const s = Number(btn.dataset.speed);
      timeline.setSpeed(s);
      document.querySelectorAll(".speed-btn").forEach(b => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".speed-btn")[0].classList.toggle("active", s === 0.5);
      // re-mark exact match
      document.querySelectorAll(".speed-btn").forEach(b => b.classList.toggle("active", Number(b.dataset.speed) === s));
      syncPlayUI();
    });
  });

  document.querySelectorAll(".phase-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      timeline.seek(Number(btn.dataset.seek));
      syncTimeUI(timeline.time);
      announce(`跳转至 ${btn.textContent}`);
    });
  });

  // Theme buttons
  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    document.querySelectorAll(".theme-btn").forEach(b => b.classList.toggle("active", b.dataset.themeChoice === theme));
    onThemeChange(theme);
    try { persist(); } catch (err) { /* ignore */ }
    announce(`已切换配色主题`);
  }
  document.querySelectorAll(".theme-btn").forEach(btn => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.themeChoice));
  });

  // Sliders -> params
  const sliderDefs = [
    ["rngInk", "outInk", "ink", v => Number(v).toFixed(1)],
    ["rngRough", "outRough", "rough", v => Number(v).toFixed(1)],
    ["rngWash", "outWash", "wash", v => `${Math.round(Number(v) * 100)}%`],
    ["rngSway", "outSway", "sway", v => Number(v).toFixed(1)],
    ["rngParticles", "outParticles", "particles", v => String(Math.round(Number(v)))],
    ["rngWave", "outWave", "wave", v => Number(v).toFixed(1)]
  ];
  const params = getParams();
  sliderDefs.forEach(([rngId, outId, key, fmt]) => {
    const input = el(rngId), output = el(outId);
    input.value = params[key];
    output.textContent = fmt(params[key]);
    input.addEventListener("input", () => {
      params[key] = Number(input.value);
      output.textContent = fmt(params[key]);
      onParamChange(key, params[key]);
      persist();
    });
  });

  function persist() {
    savePrefs({ theme: getTheme(), scene: getScene(), params: getParams(), pen: el("chkPen").checked, grid: el("chkGrid").checked });
  }

  el("btnResetParams").addEventListener("click", () => {
    const fresh = { ...DEFAULT_PARAMS };
    setParams(fresh);
    sliderDefs.forEach(([rngId, outId, key, fmt]) => {
      el(rngId).value = fresh[key];
      el(outId).textContent = fmt(fresh[key]);
    });
    onParamChange("*", fresh);
    persist();
    announce("参数已恢复默认");
  });

  el("chkGrid").addEventListener("change", e => {
    if (ctx.currentScene) ctx.currentScene.grid.setAttribute("opacity", e.target.checked ? "1" : "0");
    persist();
  });
  el("chkPen").addEventListener("change", e => {
    if (ctx.currentScene && ctx.currentScene.pen) ctx.currentScene.pen.style.display = e.target.checked ? "" : "none";
    persist();
  });

  btnExport.addEventListener("click", () => {
    exportSvg();
    announce("已导出独立 SVG 文件");
  });

  // Gallery cards (click or keyboard 1/2/3)
  function renderGalleryCards(makeThumb) {
    const host = el("sceneGallery");
    host.innerHTML = "";
    sceneMetaList.forEach((s, idx) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "scene-card" + (s.id === getScene() ? " active" : "");
      card.setAttribute("role", "option");
      card.setAttribute("aria-selected", String(s.id === getScene()));
      card.dataset.sceneId = s.id;
      card.innerHTML = `${makeThumb(s.id, getTheme())}<div class="scene-card-meta"><span>${s.title}</span><small>快捷键 ${idx + 1}</small></div>`;
      card.addEventListener("click", () => { onSceneChange(s.id); persist(); });
      host.appendChild(card);
    });
  }

  function markGalleryActive() {
    document.querySelectorAll(".scene-card").forEach(c => {
      const active = c.dataset.sceneId === getScene();
      c.classList.toggle("active", active);
      c.setAttribute("aria-selected", String(active));
    });
  }

  // Tooltip delegation on [data-tip] inside SVG
  function positionTooltip(evt, text) {
    const rect = canvasFrame.getBoundingClientRect();
    tooltip.hidden = false;
    tooltip.textContent = text;
    const x = Math.min(rect.width - 250, Math.max(8, evt.clientX - rect.left + 14));
    const y = Math.min(rect.height - 50, Math.max(8, evt.clientY - rect.top - 36));
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  canvasFrame.addEventListener("pointerover", e => {
    const target = e.target.closest && e.target.closest("[data-tip]");
    if (target) positionTooltip(e, target.getAttribute("data-tip"));
  });
  canvasFrame.addEventListener("pointermove", e => {
    const target = e.target.closest && e.target.closest("[data-tip]");
    if (target && !tooltip.hidden) positionTooltip(e, target.getAttribute("data-tip"));
  });
  canvasFrame.addEventListener("pointerout", e => {
    const to = e.relatedTarget;
    if (!to || !to.closest || !to.closest("[data-tip]")) tooltip.hidden = true;
  });
  canvasFrame.addEventListener("focusin", e => {
    const target = e.target.closest && e.target.closest("[data-tip]");
    if (target) {
      const r = target.getBoundingClientRect();
      positionTooltip({ clientX: r.left + r.width / 2, clientY: r.top }, target.getAttribute("data-tip"));
    }
  });
  canvasFrame.addEventListener("focusout", () => { tooltip.hidden = true; });

  // Layer list highlight
  function renderLayerList(layers) {
    const list = el("layerList");
    list.innerHTML = "";
    layers.forEach(layer => {
      const li = document.createElement("li");
      li.innerHTML = `<span>${layer.getAttribute("data-layer")}</span><small>${layer.childNodes.length} 节点</small>`;
      li.tabIndex = 0;
      li.addEventListener("mouseenter", () => highlightLayer(layer, true));
      li.addEventListener("mouseleave", () => highlightLayer(layer, false));
      list.appendChild(li);
    });
  }
  function highlightLayer(layer, on) {
    layer.style.filter = on ? "drop-shadow(0 0 0.6rem rgba(194,84,54,0.55))" : "";
  }

  // Global keyboard shortcuts (ignore while typing in inputs except space toggle check)
  window.addEventListener("keydown", e => {
    if (e.target && (e.target.tagName === "INPUT" && e.target.type !== "range")) return;
    const key = e.key.toLowerCase();
    if (e.code === "Space") { e.preventDefault(); timeline.toggle(); syncPlayUI(); return; }
    if (key === "r") { timeline.replay(); announce("重播"); }
    else if (key === "arrowright") { e.preventDefault(); timeline.nudge(0.5); syncTimeUI(timeline.time); }
    else if (key === "arrowleft") { e.preventDefault(); timeline.nudge(-0.5); syncTimeUI(timeline.time); }
    else if (key === "1" || key === "2" || key === "3") onSceneChange(sceneMetaList[Number(key) - 1].id);
    else if (key === "t") {
      const order = ["paper", "indigo", "midnight"];
      applyTheme(order[(order.indexOf(getTheme()) + 1) % order.length]);
    } else if (key === "e") { exportSvg(); announce("已导出 SVG"); }
    persist();
  });

  return {
    prefs, syncPlayUI, syncTimeUI, renderGalleryCards, markGalleryActive,
    renderLayerList, applyTheme, announce, hudStats, el, persist
  };
}
