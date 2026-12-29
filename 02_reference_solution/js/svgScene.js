// svgScene.js — Pure SVG DOM builder for all 3 hand-drawn illustration scenes
// Exposes native <svg> with <title>, <desc>, <defs> (linearGradient, radialGradient,
// filter feTurbulence watercolor bleed, feDropShadow, clipPath), semantic <g> layers,
// .ink-stroke paths (stroke-dashoffset driven), .wash-shape fills, and motion guides.

import { PALETTES } from "./sceneData.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export function el(tag, attrs = {}, parent = null, text = "") {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// Deterministic pseudo-random so sketches are organic yet reproducible
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Convert a polyline into a gently wobbling hand-drawn cubic path string
export function handPath(points, wobble = 2.2, seed = 7) {
  const rnd = seeded(seed);
  if (!points.length) return "";
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const dx = x1 - x0, dy = y1 - y0;
    const n1 = (rnd() - 0.5) * wobble * 2, n2 = (rnd() - 0.5) * wobble * 2;
    const c1x = x0 + dx * 0.33 + dy * 0.06 + n1, c1y = y0 + dy * 0.33 - dx * 0.06 + n2;
    const c2x = x0 + dx * 0.66 - n2, c2y = y0 + dy * 0.66 + n1;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

function hatching(cx, cy, w, h, count, angle = -0.4) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const x = cx + (i / count - 0.5) * w;
    pts.push([[x, cy + h * 0.45], [x + Math.cos(angle) * 26, cy - h * 0.45]]);
  }
  return pts.map(p => handPath(p, 1.1, 90 + Math.round(xOff(p)))).join(" ");
}
function xOff(p) { return p[0][0]; }

function buildDefs(svg, P, id) {
  const defs = el("defs", {}, svg);
  const sky = el("linearGradient", { id: `${id}-skyGrad`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el("stop", { offset: "0%", "stop-color": P.skyTop }, sky);
  el("stop", { offset: "100%", "stop-color": P.skyBottom }, sky);
  const sea = el("linearGradient", { id: `${id}-seaGrad`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el("stop", { offset: "0%", "stop-color": P.seaLight }, sea);
  el("stop", { offset: "100%", "stop-color": P.sea }, sea);
  const wash = el("radialGradient", { id: `${id}-washGrad`, cx: "50%", cy: "45%", r: "60%" }, defs);
  el("stop", { offset: "0%", "stop-color": P.accent2, "stop-opacity": 0.88 }, wash);
  el("stop", { offset: "100%", "stop-color": P.accent, "stop-opacity": 0.55 }, wash);
  const glow = el("radialGradient", { id: `${id}-glowGrad` }, defs);
  el("stop", { offset: "0%", "stop-color": P.glow, "stop-opacity": 0.95 }, glow);
  el("stop", { offset: "100%", "stop-color": P.glow, "stop-opacity": 0 }, glow);

  // Watercolor paper bleed filter + soft pencil shadow
  const bleed = el("filter", { id: `${id}-watercolor`, x: "-8%", y: "-8%", width: "116%", height: "116%" }, defs);
  el("feTurbulence", { type: "fractalNoise", baseFrequency: "0.018", numOctaves: 2, seed: 4, result: "noise" }, bleed);
  el("feDisplacementMap", { in: "SourceGraphic", in2: "noise", scale: 7, xChannelSelector: "R", yChannelSelector: "G" }, bleed);
  const shadow = el("filter", { id: `${id}-softShadow`, x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs);
  el("feDropShadow", { dx: 0, dy: 6, stdDeviation: 6, "flood-color": P.cliffDark, "flood-opacity": 0.22 }, shadow);

  // Scene frame clipPath
  const clip = el("clipPath", { id: `${id}-frameClip` }, defs);
  el("rect", { x: 36, y: 32, width: 1128, height: 696, rx: 26 }, clip);
  return defs;
}

class SceneBuilder {
  constructor(svg, id, P) {
    this.svg = svg;
    this.id = id;
    this.P = P;
    this.defs = buildDefs(svg, P, id);
    this.bg = el("g", { id: `${id}-layer-bg`, class: "layer-bg", "data-layer": "背景纸纹" }, svg);
    this.washGroup = el("g", { id: `${id}-layer-wash`, class: "layer-wash", "data-layer": "水彩晕染" }, svg);
    this.inkGroup = el("g", { id: `${id}-layer-ink`, class: "layer-ink", "data-layer": "钢笔勾线" }, svg);
    this.detailGroup = el("g", { id: `${id}-layer-detail`, class: "layer-detail", "data-layer": "光影细节" }, svg);
    this.lifeGroup = el("g", { id: `${id}-layer-life`, class: "layer-life", "data-layer": "动态生命" }, svg);
    this.motionGroup = el("g", { id: `${id}-layer-motion`, class: "layer-motion", "data-layer": "运动轨迹" }, svg);
    this.overlayGroup = el("g", { id: `${id}-layer-overlay`, class: "layer-overlay", "data-layer": "辅助叠加" }, svg);
    this.inkOrder = 0;
    this.washOrder = 0;
  }
  base() {
    const { id, P } = this;
    el("rect", { x: 0, y: 0, width: 1200, height: 760, fill: P.paper }, this.bg);
    el("rect", { x: 36, y: 32, width: 1128, height: 696, rx: 26, fill: `url(#${id}-skyGrad)`, stroke: P.inkSoft, "stroke-opacity": 0.35, "stroke-width": 1.4 }, this.bg);
    // Wash vignette
    el("ellipse", { cx: 600, cy: 360, rx: 540, ry: 310, fill: `url(#${id}-glowGrad)`, opacity: 0.32, class: "wash-shape" }, this.washGroup);
  }
  ink(d, opts = {}) {
    const stroke = opts.color || this.P.ink;
    const p = el("path", {
      d, class: `ink-stroke ${opts.cls || ""}`.trim(), stroke, fill: opts.fill || "none",
      "stroke-width": opts.width || 2.4, "data-ink-order": this.inkOrder++,
      "data-tip": opts.tip || undefined, tabindex: opts.tip ? 0 : undefined,
      opacity: opts.opacity || 1
    }, opts.parent || this.inkGroup);
    return p;
  }
  wash(tag, attrs, tip) {
    const node = el(tag, {
      ...attrs, class: `wash-shape ${attrs.class || ""}`.trim(), filter: `url(#${this.id}-watercolor)`,
      "data-wash-order": this.washOrder++, "data-tip": tip || undefined, tabindex: tip ? 0 : undefined
    }, this.washGroup);
    return node;
  }
  finishMeta(title, desc) {
    // Insert <title> & <desc> first for accessibility
    const t = el("title", { id: `${this.id}-title` }, null, title);
    const d = el("desc", { id: `${this.id}-desc` }, null, desc);
    this.svg.insertBefore(d, this.svg.firstChild);
    this.svg.insertBefore(t, this.svg.firstChild);
    this.svg.setAttribute("role", "img");
    this.svg.setAttribute("aria-labelledby", `${this.id}-title ${this.id}-desc`);
    // Grid overlay
    const grid = el("g", { class: "grid-overlay", opacity: 0, "pointer-events": "none" }, this.overlayGroup);
    for (let x = 60; x < 1160; x += 60) el("line", { x1: x, y1: 32, x2: x, y2: 728, stroke: "#3b82f6", "stroke-opacity": 0.28, "stroke-dasharray": "4 6" }, grid);
    for (let y = 60; y < 730; y += 60) el("line", { x1: 36, y1: y, x2: 1164, y2: y, stroke: "#3b82f6", "stroke-opacity": 0.28, "stroke-dasharray": "4 6" }, grid);
    return grid;
  }
}

/* ===================== SCENE 1: LIGHTHOUSE ===================== */
export function buildLighthouseScene(svg, P, sceneMeta) {
  const B = new SceneBuilder(svg, "lh", P);
  B.base();
  // Sun / moon glow wash
  B.wash("circle", { cx: 900, cy: 175, r: 68, fill: `url(#lh-glowGrad)`, opacity: 0.9 }, "落日余晖 · 水彩暖光");
  // Sky cloud washes
  B.wash("ellipse", { cx: 280, cy: 130, rx: 150, ry: 36, fill: P.foam, opacity: 0.72 }, "海雾云团晕染");
  B.wash("ellipse", { cx: 720, cy: 110, rx: 120, ry: 28, fill: P.accent2, opacity: 0.28 }, "晚霞橘粉罩染");
  // Sea wash + cliffs
  B.wash("path", { d: "M36 480 Q360 462 660 482 T1164 476 L1164 728 L36 728 Z", fill: "url(#lh-seaGrad)", opacity: 0.94 }, "海面蓝绿渐变晕染");
  B.wash("path", { d: "M80 728 L170 470 L310 438 L430 486 L520 728 Z", fill: P.cliff, opacity: 0.92 }, "白垩岩崖暖灰水彩");
  B.wash("path", { d: "M210 470 L310 438 L380 462 L270 560 Z", fill: P.shadow, opacity: 0.45 }, "岩壁受光面");
  // Lighthouse red bands wash
  B.wash("rect", { x: 238, y: 245, width: 84, height: 34, fill: P.accent, opacity: 0.86 }, "灯塔朱红环带");
  B.wash("rect", { x: 230, y: 320, width: 98, height: 34, fill: P.accent, opacity: 0.86 }, "灯塔朱红环带");
  B.wash("path", { d: "M222 212 L280 168 L338 212 Z", fill: P.accent, opacity: 0.95 }, "铜红塔顶");

  // Motion paths (visible faint dashed guides + referenced by movers)
  const sailRoute = el("path", { id: "lh-sail-route", d: "M 1050 560 C 880 520, 740 640, 560 600 S 260 560, 140 615", fill: "none", stroke: P.foam, "stroke-width": 1.6, "stroke-dasharray": "5 8", opacity: 0.55 }, B.motionGroup);
  const gullRoute = el("path", { id: "lh-gull-route", d: "M 180 190 C 380 80, 620 240, 830 130 S 1060 160, 980 230", fill: "none", stroke: P.inkSoft, "stroke-width": 1.2, "stroke-dasharray": "4 9", opacity: 0.32 }, B.motionGroup);

  // Ink linework: horizon & waves (many wave crests = rich stroke animation)
  B.ink(handPath([[40, 480], [320, 474], [640, 480], [920, 472], [1160, 478]], 2.5, 11), { tip: "海平线 · 一次长线条拉墨" });
  for (let i = 0; i < 16; i++) {
    const y = 505 + i * 13.5, x0 = 60 + (i % 3) * 37;
    const pts = [];
    for (let x = x0; x < 1150; x += 90) pts.push([x, y + Math.sin(x * 0.03 + i) * 6], [x + 45, y - Math.cos(x * 0.02) * 7]);
    B.ink(handPath(pts.slice(0, 10), 2.2, 40 + i), { color: i % 2 ? P.inkSoft : P.sea, width: 1.7, opacity: 0.8 });
  }
  // Cliff contour & rock hatching
  B.ink(handPath([[78, 728], [122, 600], [170, 470], [236, 450], [310, 438], [388, 468], [438, 490], [482, 610], [522, 728]], 2.8, 5), { width: 3.1, tip: "悬崖外轮廓 · 钢笔主墨线" });
  B.ink(hatching(265, 585, 210, 220, 18, -0.9), { color: P.cliffDark, width: 1.4, opacity: 0.75 });
  B.ink(handPath([[185, 490], [240, 525], [210, 610], [270, 680]], 2, 77), { width: 1.8 });
  // Lighthouse tower body, bricks, balcony, lantern, dome
  B.ink("M238 438 L250 210 L310 210 L322 438", { width: 3.2, tip: "灯塔塔身双线" });
  B.ink("M228 212 L332 212 L332 224 L228 224 Z M226 212 L226 198 M334 212 L334 198 M226 198 L334 198", { width: 2.4 });
  for (let i = 0; i < 7; i++) {
    const y = 236 + i * 28;
    B.ink(`M ${243 - i * 0.7} ${y} L ${317 + i * 0.7} ${y}`, { width: 1.3, color: P.inkSoft, opacity: 0.7 });
  }
  B.ink("M255 210 L255 172 L305 172 L305 210 Z", { width: 2.5 });
  B.ink("M222 172 Q280 138 338 172", { width: 3 });
  B.ink("M280 148 L280 124", { width: 2.2 });
  // Spiral flag on top
  B.ink(handPath([[280, 126], [316, 118], [306, 134], [280, 136]], 1.5, 91), { width: 2 });
  // Door & window arches
  B.ink("M267 438 L267 404 A13 13 0 0 1 293 404 L293 438", { width: 2.2 });
  B.ink("M271 290 L271 268 A9 9 0 0 1 289 268 L289 290 Z", { width: 1.8 });
  // Foam curls at base & clouds contours
  for (let k = 0; k < 6; k++) {
    B.ink(handPath([[95 + k * 65, 672 + (k % 2) * 14], [130 + k * 65, 660], [165 + k * 65, 676], [198 + k * 65, 666]], 4, 300 + k), { color: P.foam, width: 2.2, opacity: 0.9 });
  }
  B.ink(handPath([[160, 132], [220, 110], [290, 118], [350, 108], [408, 128], [360, 146], [210, 148], [160, 132]], 3.5, 61), { color: P.inkSoft, width: 1.5, opacity: 0.65 });

  // Rotating lighthouse beam group (transform-origin in JS around lantern)
  const beam = el("g", { id: "lh-beam-group", opacity: 0.0 }, B.detailGroup);
  el("path", { d: "M280 182 L1180 30 L1180 330 Z", fill: `url(#lh-glowGrad)`, opacity: 0.7 }, beam);
  el("path", { d: "M280 182 L-900 40 L-900 320 Z", fill: `url(#lh-glowGrad)`, opacity: 0.55 }, beam);
  el("circle", { cx: 280, cy: 182, r: 15, fill: P.glow, class: "css-glow" }, B.detailGroup);

  // Sailing boat mover (follows lh-sail-route via getPointAtLength)
  const boat = el("g", { id: "mover-boat", class: "mover", "data-motion-path": "lh-sail-route", "data-tip": "归帆船 · 沿 getPointAtLength 航道巡游", tabindex: 0 }, B.lifeGroup);
  el("path", { d: "M-48 12 Q0 30 48 12 L38 28 Q0 42 -38 28 Z", fill: P.cliffDark, stroke: P.ink, "stroke-width": 2, filter: "url(#lh-softShadow)" }, boat);
  el("path", { d: "M0 10 L0 -72 L52 4 Z", fill: P.foam, stroke: P.ink, "stroke-width": 2 }, boat);
  el("path", { d: "M-5 -60 L-5 6 L-44 6 Z", fill: P.accent, "fill-opacity": 0.88, stroke: P.ink, "stroke-width": 1.8 }, boat);
  el("path", { d: "M-70 32 Q-40 24 -15 32 T40 32", fill: "none", stroke: P.foam, "stroke-width": 3, "stroke-linecap": "round", class: "wake-line" }, boat);

  // Seagulls movers along gull route
  for (let i = 0; i < 3; i++) {
    const g = el("g", { id: `mover-gull-${i}`, class: "mover gull-mover", "data-motion-path": "lh-gull-route", "data-offset": String(i * 0.22), "data-tip": `海鸥 ${i + 1} · 迁徙轨迹`, tabindex: 0 }, B.lifeGroup);
    el("path", { d: "M-18 0 Q-8 -12 0 -2 Q8 -12 18 0", fill: "none", stroke: P.ink, "stroke-width": 2.6, "stroke-linecap": "round", class: "gull-wing" }, g);
  }

  // Pen nib overlay (positioned at active drawing path endpoint)
  const pen = buildPenCursor(B.overlayGroup, P);
  const grid = B.finishMeta("潮汐灯塔与归帆 — 手绘钢笔与水彩动态插画", "钢笔逐笔勾勒悬崖灯塔与海浪，水彩晕染蓝绿海面，归帆沿S形航道驶回港湾，灯塔光束旋转，海鸥沿曲线掠过。");
  return finalizeScene(svg, B, [sailRoute, gullRoute], pen, grid, sceneMeta);
}

/* ===================== SCENE 2: GARDEN ===================== */
export function buildGardenScene(svg, P, sceneMeta) {
  const B = new SceneBuilder(svg, "gd", P);
  B.base();
  // Wall + window light washes
  B.wash("rect", { x: 60, y: 50, width: 1080, height: 480, fill: P.accent2, opacity: 0.14 }, "午后蜜桃墙面水彩");
  B.wash("path", { d: "M150 80 L580 80 L820 610 L360 610 Z", fill: P.glow, opacity: 0.24 }, "斜射窗光光斑");
  B.wash("rect", { x: 70, y: 528, width: 1060, height: 165, fill: P.cliff, opacity: 0.55 }, "原木窗台木纹罩染");
  // Terracotta pots washes
  const pots = [[240, 420, 118, 118], [510, 442, 104, 96], [790, 408, 126, 130]];
  pots.forEach(([x, y, w, h], idx) => {
    B.wash("path", { d: `M${x - w / 2} ${y} L${x + w / 2} ${y} L${x + w * 0.4} ${y + h} L${x - w * 0.4} ${y + h} Z`, fill: idx === 1 ? P.accent2 : P.accent, opacity: 0.86 }, "赤陶花盆水彩晕染");
  });
  // Foliage washes
  const leafSpots = [[205, 340], [268, 315], [240, 275], [485, 355], [535, 340], [555, 385], [760, 290], [825, 270], [790, 230]];
  leafSpots.forEach(([x, y], i) => {
    B.wash("ellipse", { cx: x, cy: y, rx: 44, ry: 26, transform: `rotate(${i * 37 % 160 - 80} ${x} ${y})`, fill: i % 2 ? P.leafLight : P.leaf, opacity: 0.85 }, "香草叶片水彩");
  });
  // Sleeping orange cat wash
  B.wash("ellipse", { cx: 975, cy: 506, rx: 92, ry: 44, fill: P.accent2, opacity: 0.92 }, "橘猫慵懒背影");

  // Motion guides: butterfly loop + water droplets fall line
  const flyRoute = el("path", { id: "gd-fly-route", d: "M 200 250 C 320 110, 470 300, 600 170 S 860 110, 840 260 S 540 360, 360 210 S 120 260, 200 250", fill: "none", stroke: P.accent, "stroke-width": 1.4, "stroke-dasharray": "4 7", opacity: 0.38 }, B.motionGroup);
  const dropRoute = el("path", { id: "gd-drop-route", d: "M 655 265 C 662 340, 636 390, 560 455", fill: "none", stroke: P.sea, "stroke-width": 1.4, "stroke-dasharray": "3 6", opacity: 0.45 }, B.motionGroup);

  // Window frame & wooden sill ink
  B.ink("M110 74 L580 74 L580 510 L110 510 Z M345 74 L345 510 M110 290 L580 290", { width: 3.2, tip: "老木窗格框线" });
  B.ink("M70 528 L1130 528 L1130 566 L70 566 Z", { width: 3.4, tip: "窗台前沿厚木板" });
  for (let i = 0; i < 14; i++) {
    const y = 575 + i * 11;
    B.ink(handPath([[80, y], [420, y + 4], [800, y - 3], [1120, y + 2]], 3.2, 400 + i), { color: P.cliffDark, width: 1.1, opacity: 0.45 });
  }
  // Pots ink outlines & rims
  pots.forEach(([x, y, w, h]) => {
    B.ink(`M${x - w / 2} ${y} L${x + w / 2} ${y} L${x + w * 0.4} ${y + h} L${x - w * 0.4} ${y + h} Z`, { width: 2.8, tip: "陶盆轮廓" });
    B.ink(`M${x - w / 2 - 8} ${y - 14} L${x + w / 2 + 8} ${y - 14} L${x + w / 2 + 8} ${y + 4} L${x - w / 2 - 8} ${y + 4} Z`, { width: 2.3 });
  });
  // Herb stems & veined leaves — rich stroke growth
  const rnd = seeded(22);
  for (let s = 0; s < 26; s++) {
    const baseX = [240, 510, 790][s % 3] + (rnd() - 0.5) * 50;
    const baseY = s % 3 === 1 ? 428 : 406;
    const topX = baseX + (rnd() - 0.5) * 110, topY = baseY - 90 - rnd() * 125;
    B.ink(handPath([[baseX, baseY], [(baseX + topX) / 2 + 10, (baseY + topY) / 2], [topX, topY]], 3, 700 + s), { color: P.leaf, width: 1.8 });
    for (let l = 0; l < 3; l++) {
      const t = 0.4 + l * 0.25, lx = baseX + (topX - baseX) * t, ly = baseY + (topY - baseY) * t, side = l % 2 ? 1 : -1;
      B.ink(`M${lx.toFixed(1)} ${ly.toFixed(1)} Q${(lx + 22 * side).toFixed(1)} ${(ly - 22).toFixed(1)} ${(lx + 30 * side).toFixed(1)} ${(ly - 4).toFixed(1)} Q${(lx + 14 * side).toFixed(1)} ${(ly + 4).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)}`, { color: P.ink, width: 1.5 });
    }
  }
  // Watering can & spout
  B.ink("M590 370 L675 370 L685 456 L582 456 Z M675 382 L718 290 L736 296 L690 405", { width: 2.8, tip: "复古浇水壶" });
  B.ink("M590 370 Q555 320 596 318 Q622 322 610 370", { width: 2.2 });
  // Cat outline, ears, stripes, face
  B.ink(handPath([[895, 522], [905, 474], [930, 452], [956, 468], [1005, 464], [1042, 480], [1058, 522], [980, 532], [895, 522]], 2, 888), { width: 3, tip: "窗台午睡橘猫" });
  B.ink("M924 466 L926 442 L945 458 M952 458 L968 442 L972 468", { width: 2.4 });
  B.ink("M932 484 Q938 490 944 484 M950 484 Q956 490 962 484 M940 496 Q946 502 954 496", { width: 1.8 });

  // Cat tail (animated rotation by JS) — separate group anchored at rump
  const tail = el("g", { id: "cat-tail-group", transform: "translate(1050 514)" }, B.lifeGroup);
  el("path", { d: "M0 0 C36 -6, 62 -32, 48 -62 C40 -78, 24 -74, 28 -60", fill: "none", stroke: P.accent2, "stroke-width": 15, "stroke-linecap": "round" }, tail);
  el("path", { d: "M0 0 C36 -6, 62 -32, 48 -62 C40 -78, 24 -74, 28 -60", fill: "none", stroke: P.ink, "stroke-width": 1.6, "stroke-dasharray": "4 14" }, tail);

  // Butterfly mover along gd-fly-route
  const fly = el("g", { id: "mover-butterfly", class: "mover", "data-motion-path": "gd-fly-route", "data-tip": "凤蝶 · 沿闭合采蜜曲线飞舞", tabindex: 0 }, B.lifeGroup);
  el("path", { d: "M0 0 C-26 -28, -38 4, -4 8 Z", fill: P.gold, stroke: P.ink, "stroke-width": 1.5, class: "wing-left" }, fly);
  el("path", { d: "M0 0 C26 -28, 38 4, 4 8 Z", fill: P.gold, stroke: P.ink, "stroke-width": 1.5, class: "wing-right" }, fly);
  el("ellipse", { cx: 0, cy: 4, rx: 2.5, ry: 10, fill: P.ink }, fly);

  // Water droplets movers along gd-drop-route
  const droplets = [];
  for (let i = 0; i < 4; i++) {
    const d = el("g", { id: `mover-drop-${i}`, class: "mover drop-mover", "data-motion-path": "gd-drop-route", "data-offset": String(i * 0.25), "data-tip": "灌溉水珠 · 轨迹滴水", tabindex: 0 }, B.lifeGroup);
    el("path", { d: "M0 -10 C6 -2, 8 6, 0 8 C-8 6, -6 -2, 0 -10 Z", fill: P.seaLight, stroke: P.sea, "stroke-width": 1.4 }, d);
    droplets.push(d);
  }
  const pen = buildPenCursor(B.overlayGroup, P);
  const grid = B.finishMeta("窗台香草与午后猫 — 手绘植物水彩动画", "墨线勾画木窗陶盆与迷迭香薄荷，水彩由淡转浓层层叠色，蝴蝶沿采蜜曲线振翅，猫尾轻摆，水滴沿壶嘴轨迹落下。");
  return finalizeScene(svg, B, [flyRoute, dropRoute], pen, grid, sceneMeta, { tail, droplets });
}

/* ===================== SCENE 3: KOI POND ===================== */
export function buildKoiScene(svg, P, sceneMeta) {
  const B = new SceneBuilder(svg, "kp", P);
  B.base();
  B.wash("ellipse", { cx: 610, cy: 420, rx: 520, ry: 290, fill: "url(#kp-seaGrad)", opacity: 0.9 }, "深潭靛青池水晕染");
  // Taihu scholar rocks washes
  B.wash("path", { d: "M90 560 Q60 360 170 280 Q230 220 260 310 Q330 350 290 460 L340 590 Z", fill: P.cliff, opacity: 0.88 }, "太湖石皴擦水彩");
  B.wash("path", { d: "M940 610 Q900 450 990 390 Q1080 350 1120 460 L1140 640 Z", fill: P.cliffDark, opacity: 0.75 }, "岸边远石淡墨");

  // Closed koi swimming loop paths (3 distinct loops)
  const routes = [
    el("path", { id: "kp-koi-1", d: "M 380 440 C 380 320, 820 310, 840 430 C 860 560, 380 570, 380 440", fill: "none", stroke: P.foam, "stroke-width": 1.3, "stroke-dasharray": "4 9", opacity: 0.35 }, B.motionGroup),
    el("path", { id: "kp-koi-2", d: "M 520 520 C 420 430, 650 350, 770 440 C 880 525, 620 610, 520 520", fill: "none", stroke: P.foam, "stroke-width": 1.3, "stroke-dasharray": "4 9", opacity: 0.3 }, B.motionGroup),
    el("path", { id: "kp-koi-3", d: "M 310 370 C 440 290, 680 480, 920 390 C 860 500, 480 360, 310 370", fill: "none", stroke: P.foam, "stroke-width": 1.2, "stroke-dasharray": "4 9", opacity: 0.3 }, B.motionGroup)
  ];

  // Water ripple rings & lotus stems ink
  for (let i = 0; i < 10; i++) {
    const cx = 250 + (i * 97) % 760, cy = 300 + (i * 61) % 330;
    B.ink(`M${cx - 46} ${cy} A46 13 0 0 0 ${cx + 46} ${cy} M${cx - 30} ${cy + 4} A32 9 0 0 0 ${cx + 30} ${cy + 4}`, { color: P.seaLight, width: 1.5, opacity: 0.8, tip: i === 0 ? "水面涟漪弧" : undefined });
  }
  // Rock contour + texture
  B.ink("M90 560 Q60 360 170 280 Q230 220 260 310 Q330 350 290 460 L340 590", { width: 3.4, tip: "太湖石外轮廓" });
  B.ink("M160 340 C135 370, 150 420, 180 410 C205 400, 190 350, 160 340 Z M225 455 C205 470, 210 505, 238 500 C255 492, 248 460, 225 455 Z", { width: 2 });
  B.ink("M940 610 Q900 450 990 390 Q1080 350 1120 460", { width: 2.6 });
  // Willow hanging strands (animated gentle sway via class + JS)
  for (let i = 0; i < 22; i++) {
    const x0 = 640 + i * 24;
    B.ink(handPath([[x0, 34], [x0 - 22, 120 + (i % 4) * 18], [x0 - 34, 210 + (i % 5) * 20]], 3.5, 1200 + i), { color: i % 2 ? P.leaf : P.inkSoft, width: 1.4, cls: "willow-line" });
  }

  // Lotus pads washes
  const pads = [[470, 540, 78], [760, 310, 62], [905, 505, 66], [335, 590, 54]];
  pads.forEach(([x, y, r]) => {
    B.wash("path", { d: `M${x} ${y} L${x + r * Math.cos(0.4)} ${y + r * 0.45} A${r} ${r * 0.55} 0 1 1 ${x - r * 0.7} ${y - r * 0.38} Z`, fill: P.leaf, opacity: 0.88 }, "圆荷叶水彩晕染");
  });
  // Lotus blossoms ink + petals group for bloom animation
  const lotusGroups = [];
  [[470, 520, 1], [760, 292, 0.8], [905, 486, 0.9]].forEach(([cx, cy, s], li) => {
    const lg = el("g", { id: `lotus-bloom-${li}`, class: "lotus-bloom", transform: `translate(${cx} ${cy}) scale(${s})` }, B.lifeGroup);
    for (let p = 0; p < 8; p++) {
      const ang = (p - 3.5) * 20;
      const petal = el("g", { class: "lotus-petal", "data-angle": String(ang), transform: `rotate(${ang})` }, lg);
      el("path", { d: "M0 4 C-20 -16, -18 -52, 0 -68 C18 -52, 20 -16, 0 4 Z", fill: p % 2 ? P.foam : P.accent2, "fill-opacity": 0.92, stroke: P.ink, "stroke-width": 1.6 }, petal);
    }
    el("circle", { cx: 0, cy: -6, r: 9, fill: P.gold, stroke: P.ink, "stroke-width": 1.4 }, lg);
    lotusGroups.push(lg);
  });

  // 3 Koi fish movers along closed loops
  const koiColors = [P.accent, P.foam, P.gold];
  routes.forEach((r, i) => {
    const k = el("g", { id: `mover-koi-${i}`, class: "mover koi-mover", "data-motion-path": r.id, "data-offset": String(i * 0.31), "data-tip": `锦鲤 ${i + 1} 号 · 闭合游弋轨迹`, tabindex: 0 }, B.lifeGroup);
    el("ellipse", { cx: 0, cy: 0, rx: 34, ry: 14, fill: koiColors[i], stroke: P.ink, "stroke-width": 2, filter: "url(#kp-softShadow)" }, k);
    el("circle", { cx: 8, cy: -3, r: 6, fill: i === 1 ? P.accent : P.foam, opacity: 0.85 }, k);
    el("circle", { cx: 24, cy: -5, r: 2.2, fill: P.ink }, k);
    const tailG = el("path", { d: "M-32 0 L-56 -15 Q-48 0 -56 15 Z", fill: koiColors[i], stroke: P.ink, "stroke-width": 1.6, class: "koi-tail" }, k);
    k.dataset.tail = "1";
    void tailG;
  });

  // Floating lotus lanterns / firefly glows
  const glows = [];
  for (let i = 0; i < 8; i++) {
    const c = el("circle", { cx: 320 + i * 88, cy: 240 + (i % 3) * 90, r: 4.5, fill: P.glow, class: "css-glow" }, B.detailGroup);
    glows.push(c);
  }
  const pen = buildPenCursor(B.overlayGroup, P);
  const grid = B.finishMeta("浮世莲池与锦鲤 — 东方水墨手绘动画", "枯笔勾画太湖石与垂柳，青绿罩染池水荷叶，三尾锦鲤沿闭合轨迹摆尾游弋，莲瓣次第舒展绽放，流萤明灭。");
  return finalizeScene(svg, B, routes, pen, grid, sceneMeta, { lotusGroups, glows });
}

function buildPenCursor(parent, P) {
  const g = el("g", { id: "pen-cursor", class: "pen-cursor" }, parent);
  el("path", { d: "M0 0 L10 -14 L20 -24 L26 -18 L16 -8 Z", fill: "#d9c49b", stroke: P.ink, "stroke-width": 1.4 }, g);
  el("path", { d: "M20 -24 L46 -52 L56 -42 L26 -18 Z", fill: "#2f3b46", stroke: P.ink, "stroke-width": 1.5 }, g);
  el("path", { d: "M0 0 L4 -7 L7 -4 Z", fill: P.accent }, g);
  return g;
}

function finalizeScene(svg, B, motionPaths, pen, grid, sceneMeta, extra = {}) {
  const inkPaths = Array.from(svg.querySelectorAll(".ink-stroke"));
  const washNodes = Array.from(svg.querySelectorAll(".wash-shape"));
  // Precompute stroke lengths for dashoffset animation
  inkPaths.forEach(p => {
    let len = 300;
    try { len = Math.max(1, p.getTotalLength()); } catch (e) { /* fallback */ }
    p.dataset.pathLength = String(Math.round(len * 10) / 10);
  });
  return {
    svg, sceneMeta, palette: B.P,
    layers: [B.bg, B.washGroup, B.inkGroup, B.detailGroup, B.lifeGroup, B.motionGroup],
    inkPaths, washNodes, motionPaths, pen, grid,
    beam: svg.querySelector("#lh-beam-group") || null,
    boat: svg.querySelector("#mover-boat"),
    movers: Array.from(svg.querySelectorAll(".mover")),
    extras: extra
  };
}

export function buildScene(svg, sceneId, themeKey = "paper") {
  const meta = sceneMetaFor(sceneId);
  const P = PALETTES[themeKey] || PALETTES.paper;
  svg.setAttribute("viewBox", "0 0 1200 760");
  svg.setAttribute("class", "scene-svg");
  svg.dataset.scene = sceneId;
  svg.dataset.theme = themeKey;
  if (sceneId === "garden") return buildGardenScene(svg, P, meta);
  if (sceneId === "koi") return buildKoiScene(svg, P, meta);
  return buildLighthouseScene(svg, P, meta);
}

function sceneMetaFor(id) {
  return { lighthouse: "潮汐灯塔与归帆", garden: "窗台香草与午后猫", koi: "浮世莲池与锦鲤" }[id] || "手绘插画";
}

// Generate a static mini thumbnail SVG string for gallery cards
export function thumbnailMarkup(sceneId, themeKey = "paper") {
  const P = PALETTES[themeKey] || PALETTES.paper;
  if (sceneId === "garden") {
    return `<svg viewBox="0 0 240 70" aria-hidden="true"><rect width="240" height="70" fill="${P.paper}"/><rect x="0" y="46" width="240" height="24" fill="${P.cliff}" opacity="0.5"/><path d="M40 38 L56 38 L52 58 L44 58 Z M96 40 L112 40 L108 58 L100 58 Z" fill="${P.accent}"/><path d="M48 38 Q40 18 34 22 M48 38 Q54 14 62 18 M104 40 Q110 16 118 20" stroke="${P.leaf}" stroke-width="2.5" fill="none"/><ellipse cx="180" cy="46" rx="26" ry="12" fill="${P.accent2}"/><path d="M202 46 Q222 40 214 24" stroke="${P.accent2}" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
  }
  if (sceneId === "koi") {
    return `<svg viewBox="0 0 240 70" aria-hidden="true"><rect width="240" height="70" fill="${P.paper}"/><ellipse cx="120" cy="38" rx="108" ry="28" fill="${P.sea}" opacity="0.85"/><ellipse cx="90" cy="36" rx="18" ry="8" fill="${P.accent}"/><ellipse cx="150" cy="46" rx="16" ry="7" fill="${P.gold}"/><circle cx="58" cy="40" r="14" fill="${P.leaf}" opacity="0.85"/><circle cx="184" cy="30" r="12" fill="${P.leafLight}" opacity="0.85"/></svg>`;
  }
  return `<svg viewBox="0 0 240 70" aria-hidden="true"><rect width="240" height="70" fill="${P.skyBottom}"/><path d="M0 48 Q120 42 240 48 L240 70 L0 70 Z" fill="${P.sea}"/><path d="M24 70 L46 44 L78 48 L96 70 Z" fill="${P.cliff}"/><path d="M52 44 L56 14 L68 14 L72 44 Z" fill="${P.paper}" stroke="${P.ink}" stroke-width="1.4"/><path d="M56 24 L69 24 M55 33 L70 33" stroke="${P.accent}" stroke-width="5"/><path d="M172 52 L184 34 L184 52 Z" fill="${P.foam}"/><path d="M166 54 Q182 62 196 54" stroke="${P.cliffDark}" stroke-width="4" fill="none"/></svg>`;
}
