const ACTS = [
  "第 01 幕 · 傍晚的绘本馆，铜壶在炉上冒着热气。",
  "第 02 幕 · 黑猫蜷在木柜台边打盹，尾巴轻轻拍动。",
  "第 03 幕 · 晚风从窗缝溜进来，把摊开的速写本吹得翻页。",
  "第 04 幕 · 窗外落下细雨，吊灯把水彩染成琥珀色。"
];

const state = {
  playing: true,
  speed: 1,
  night: false,
  rain: false,
  purrCount: 0,
  frame: 0,
  elapsed: 0,
  introDrawn: false,
  themeColor: null,
  inkBefore: null,
  washBefore: null
};

let svg = null;
let inkPaths = [];
let washBlobs = [];
let steamCurls = [];
let lampRays = [];
let catTail = null;
let flutterPage = null;
let rainLayer = null;
let paperBg = null;
let lampBulb = null;
const rainDrops = [];

function $(id) { return document.getElementById(id); }

function prepareInkDraw() {
  inkPaths = Array.from(svg.querySelectorAll("#ink-layer path"));
  inkPaths.forEach((p, i) => {
    const len = 90 + (i % 9) * 26;
    p.style.strokeDasharray = `${len}`;
    p.style.strokeDashoffset = state.introDrawn ? "0" : `${len}`;
    p.dataset.len = len;
  });
  washBlobs = Array.from(svg.querySelectorAll(".wash-blob"));
  steamCurls = Array.from(svg.querySelectorAll(".steam-curl"));
  lampRays = Array.from(svg.querySelectorAll(".lamp-ray"));
  catTail = svg.querySelector("#cat-tail");
  flutterPage = svg.querySelector("#flutter-page");
  rainLayer = svg.querySelector("#rain-layer");
  paperBg = svg.querySelector("#paper-bg");
  lampBulb = svg.querySelector("#lamp-bulb");
  $("metric-ink").textContent = String(inkPaths.length);
  $("metric-wash").textContent = String(washBlobs.length);

  // Build rain streaks once
  for (let i = 0; i < 64; i++) {
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    const x = 160 + ((i * 137) % 950);
    const y = 110 + ((i * 53) % 440);
    line.setAttribute("x1", x);
    line.setAttribute("y1", y);
    line.setAttribute("x2", x - 8);
    line.setAttribute("y2", y + 26);
    line.setAttribute("stroke-width", (1.2 + (i % 3) * 0.5).toFixed(1));
    line.dataset.baseX = x;
    line.dataset.baseY = y;
    rainLayer.appendChild(line);
    rainDrops.push(line);
  }
  rainLayer.style.display = "none";
}

function replayIntro() {
  state.introDrawn = false;
  state.introProgress = 0;
  state.introStart = state.elapsed;
  inkPaths.forEach((p) => { p.style.strokeDashoffset = p.dataset.len; });
}

let lastTs = performance.now();
let lastPaint = 0;
function tick(ts) {
  const dt = Math.min(0.08, (ts - lastTs) / 1000);
  lastTs = ts;
  if (state.playing) {
    state.elapsed += dt * state.speed;
    state.frame += 1;
  }
  const t = state.elapsed;

  if (!state.introDrawn && inkPaths.length) {
    const prog = Math.min(1, (t - (state.introStart || 0)) / 2.2);
    inkPaths.forEach((p, i) => {
      const local = Math.max(0, Math.min(1, prog * 1.45 - (i % 7) * 0.04));
      p.style.strokeDashoffset = String(Number(p.dataset.len) * (1 - local));
    });
    if (prog >= 1) state.introDrawn = true;
  }

  // Steam rise loop
  steamCurls.forEach((p, i) => {
    const ph = (t * 0.65 + i * 0.33) % 1;
    p.style.opacity = String(0.75 * Math.sin(ph * Math.PI));
    p.setAttribute("transform", `translate(${Math.sin(t * 2 + i) * 6}, ${-ph * 38})`);
  });

  // Cat tail & breathing & flutter page
  if (catTail) catTail.setAttribute("transform", `rotate(${Math.sin(t * 1.8) * 9}, 990, 542)`);
  if (flutterPage) flutterPage.setAttribute("transform", `rotate(${Math.max(0, Math.sin(t * 1.3)) * 14}, 760, 504)`);
  lampRays.forEach((r, i) => { r.style.opacity = String(0.55 + 0.45 * Math.sin(t * 3 + i * 0.6)); });

  if (state.rain) {
    rainDrops.forEach((line, i) => {
      const y0 = Number(line.dataset.baseY);
      const off = (t * 260 + i * 17) % 470;
      const dy = ((y0 + off - 110) % 470) - (y0 - 110);
      line.setAttribute("transform", `translate(0, ${dy.toFixed(1)})`);
    });
  }

  // Update act index every 4 seconds (or manual override)
  const actIdx = state.manualAct !== undefined ? state.manualAct : Math.floor(t / 4) % 4;
  document.querySelectorAll("#act-list li").forEach((li) => {
    li.classList.toggle("active", Number(li.dataset.act) === actIdx);
  });
  if (ts - lastPaint > 250) {
    $("caption").textContent = ACTS[actIdx];
    $("metric-frame").textContent = String(state.frame);
    const bar = $("timeline-bar");
    if (bar) bar.style.width = `${(((t % 16) / 16) * 100).toFixed(1)}%`;
    lastPaint = ts;
  }
  requestAnimationFrame(tick);
}

function setPlaying(val) {
  state.playing = val;
  document.body.dataset.playing = String(val);
  $("btn-play").textContent = val ? "暂停动画" : "继续动画";
  $("status-pill").textContent = `${val ? "动画播放中" : "动画已暂停"} · ${state.speed.toFixed(2).replace(/0$/, "")}×`;
}

function setNight(on) {
  state.night = on;
  document.body.dataset.theme = on ? "night" : "day";
  if (!svg) return;
  if (paperBg) paperBg.setAttribute("fill", on ? "#2b2432" : "#f6efe2");
  const inkLayer = svg.querySelector("#ink-layer");
  if (inkLayer) inkLayer.setAttribute("stroke", on ? "#f3e6cf" : "#3e2b22");
  if (lampBulb) lampBulb.setAttribute("r", on ? "14" : "11");
  $("btn-theme").textContent = on ? "切换日间暖阳" : "切换夜灯模式";
}

function setRain(on) {
  state.rain = on;
  document.body.dataset.rain = on ? "on" : "off";
  if (rainLayer) rainLayer.style.display = on ? "inline" : "none";
  $("btn-rain").setAttribute("aria-pressed", String(on));
  $("btn-rain").textContent = on ? "关闭窗外夜雨" : "开启窗外夜雨";
}

function triggerPurr() {
  state.purrCount += 1;
  $("metric-purr").textContent = String(state.purrCount);
  $("cat-badge").hidden = false;
  $("cat-badge-count").textContent = String(state.purrCount);
  if (svg) {
    const cat = svg.querySelector("#cat-actor");
    if (cat) {
      cat.style.transformOrigin = "960px 510px";
      cat.animate(
        [{ transform: "rotate(0deg)" }, { transform: "rotate(-5deg)" }, { transform: "rotate(3deg)" }, { transform: "rotate(0deg)" }],
        { duration: 460, easing: "ease-out" }
      );
    }
  }
}

const STORAGE_KEY = "hearthlight-sketchbook-prefs-v1";
const layerState = { ink: true, wash: true, steam: true };

function savePrefs() {
  try {
    const payload = { speed: state.speed, night: state.night, rain: state.rain, layers: layerState };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (_err) {
    return false;
  }
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    return data;
  } catch (_err) {
    return null;
  }
}

function setLayer(name, visible) {
  layerState[name] = Boolean(visible);
  const targetMap = { ink: "ink-layer", wash: "wash-layer", steam: "steam-layer" };
  const g = svg && svg.querySelector(`#${targetMap[name]}`);
  if (g) g.style.display = layerState[name] ? "inline" : "none";
  if (name === "steam" && rainLayer) {
    rainLayer.style.display = layerState.steam && state.rain ? "inline" : "none";
  }
  savePrefs();
}

function applyPrefs(data) {
  if (!data) return;
  if (typeof data.speed === "number" && data.speed >= 0.25 && data.speed <= 2.5) {
    state.speed = data.speed;
    $("speed-range").value = String(data.speed);
    $("speed-out").textContent = `${state.speed.toFixed(2).replace(/0$/, "")}×`;
  }
  if (typeof data.night === "boolean") setNight(data.night);
  if (typeof data.rain === "boolean") setRain(data.rain);
  if (data.layers) {
    if (typeof data.layers.ink === "boolean") { $("layer-ink").checked = data.layers.ink; setLayer("ink", data.layers.ink); }
    if (typeof data.layers.wash === "boolean") { $("layer-wash").checked = data.layers.wash; setLayer("wash", data.layers.wash); }
    if (typeof data.layers.steam === "boolean") { $("layer-steam").checked = data.layers.steam; setLayer("steam", data.layers.steam); }
  }
  setPlaying(state.playing);
}

function resetParameters() {
  state.speed = 1;
  state.manualAct = undefined;
  $("speed-range").value = "1";
  $("speed-out").textContent = "1×";
  ["ink", "wash", "steam"].forEach((k) => {
    $(`layer-${k}`).checked = true;
    setLayer(k, true);
  });
  setNight(false);
  setRain(false);
  try { localStorage.removeItem(STORAGE_KEY); } catch (_err) { /* ignore */ }
  setPlaying(true);
  $("save-hint").textContent = "已重置为默认参数并清空本地保存偏好。";
}

function exportSceneSvg() {
  if (!svg) return false;
  try {
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const source = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hearthlight-scene-${state.night ? "night" : "day"}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $("export-status").textContent = `已导出 SVG（${source.length} 字节，${state.night ? "夜灯" : "日间"}）`;
    return true;
  } catch (err) {
    $("export-status").textContent = `导出失败：${String(err)}`;
    return false;
  }
}

function bindEvents() {
  $("btn-play").addEventListener("click", () => setPlaying(!state.playing));
  $("btn-reset").addEventListener("click", resetParameters);
  $("btn-export").addEventListener("click", exportSceneSvg);
  $("btn-replay").addEventListener("click", () => {
    replayIntro();
    setPlaying(true);
  });
  $("speed-range").addEventListener("input", (e) => {
    state.speed = Number(e.target.value);
    $("speed-out").textContent = `${state.speed.toFixed(2).replace(/0$/, "")}×`;
    setPlaying(state.playing);
    savePrefs();
  });
  $("btn-theme").addEventListener("click", () => { setNight(!state.night); savePrefs(); });
  $("btn-rain").addEventListener("click", () => { setRain(!state.rain); savePrefs(); });

  const layerMap = [
    ["layer-ink", "ink-layer"],
    ["layer-wash", "wash-layer"],
    ["layer-steam", "steam-layer"]
  ];
  layerMap.forEach(([inputId, groupId]) => {
    $(inputId).addEventListener("change", (e) => {
      const name = groupId.replace("-layer", "");
      setLayer(name, e.target.checked);
    });
  });

  document.querySelectorAll("#act-list li").forEach((li) => {
    li.addEventListener("click", () => {
      const idx = Number(li.dataset.act);
      state.manualAct = idx;
      state.elapsed = idx * 4 + 0.1;
      $("caption").textContent = ACTS[idx];
      if (idx === 3) setRain(true);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.code === "Space") {
      e.preventDefault();
      setPlaying(!state.playing);
    } else if (["Digit1", "Digit2", "Digit3", "Digit4"].includes(e.code)) {
      const idx = Number(e.code.slice(-1)) - 1;
      document.querySelector(`#act-list li[data-act="${idx}"]`)?.click();
    } else if (e.code === "KeyR") {
      replayIntro();
      setPlaying(true);
    } else if (e.code === "KeyN") {
      setNight(!state.night);
      savePrefs();
    }
  });
}

async function init() {
  const res = await fetch("scene.svg");
  const text = await res.text();
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const node = doc.documentElement;
  const wrapper = document.createElement("div");
  wrapper.style.width = "100%";
  wrapper.style.height = "100%";
  wrapper.style.cursor = "pointer";
  wrapper.appendChild(document.importNode(node, true));
  const stageObj = $("scene-object");
  stageObj.replaceWith(wrapper);
  svg = wrapper.querySelector("svg");
  svg.querySelectorAll("g.clickable").forEach((g) => g.style.cursor = "pointer");
  svg.addEventListener("click", (e) => {
    const isCat = e.target.closest && e.target.closest("#cat-actor");
    triggerPurr();
    if (!isCat) {
      // clicking anywhere on canvas gives gentle purr feedback too, labeled clearly
    }
  });
  prepareInkDraw();
  applyPrefs(loadPrefs());
  state.introStart = 0;
  replayIntro();
  bindEvents();
  window.__HEARTHLIGHT__ = {
    state, layerState, setPlaying, setNight, setRain, setLayer,
    replayIntro, triggerPurr, savePrefs, loadPrefs, applyPrefs,
    resetParameters, exportSceneSvg, STORAGE_KEY
  };
  window.__SCENE_READY__ = true;
  requestAnimationFrame(tick);
}

init().catch((err) => {
  console.error("Scene init failed", err);
});
