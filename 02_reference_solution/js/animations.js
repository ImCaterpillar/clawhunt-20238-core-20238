// animations.js — Per-frame scene choreography driven by timeline t (seconds)
// Implements: stroke-dashoffset ink growth, watercolor wash reveals, gradient/glow fades,
// getPointAtLength motion following, breathing sway, butterflies, koi tails, beam rotation.
// Also exposes reduceMotion + live parameter overrides from the property panel.

import { PHASES } from "./sceneData.js";

const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = v => { const x = clamp01(v); return x * x * (3 - 2 * x); };
const easeOutBack = v => { const c1 = 1.70158, c3 = c1 + 1, x = clamp01(v); return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

export function createAnimator(scene, params, opts = {}) {
  const p = { ink: 2.2, rough: 1, wash: 0.85, sway: 1, particles: 28, wave: 1, ...params };
  const svg = scene.svg;
  const inkPaths = scene.inkPaths;
  const total = inkPaths.length;

  // Precompute dash arrays so stroke-dashoffset reveals each path along its arc length
  inkPaths.forEach(path => {
    const len = Number(path.dataset.pathLength) || 300;
    path.style.strokeDasharray = `${len} ${len}`;
    path.dataset.baseWidth = path.getAttribute("stroke-width") || "2.4";
  });

  // Cache original wash transforms / base opacity
  scene.washNodes.forEach(n => {
    n.dataset.baseOpacity = n.getAttribute("opacity") || "1";
    n.dataset.baseTransform = n.getAttribute("transform") || "";
  });

  const motionCache = new Map();
  function getLengthInfo(pathEl) {
    if (!motionCache.has(pathEl)) motionCache.set(pathEl, { len: pathEl.getTotalLength() });
    return motionCache.get(pathEl);
  }

  const dispMap = svg.querySelector("filter feDisplacementMap");

  function renderAt(t, { staticExport = false } = {}) {
    // 0) Hand-drawn roughness slider controls watercolor paper displacement amplitude
    if (dispMap) dispMap.setAttribute("scale", (3 + p.rough * 4.5).toFixed(1));

    // 1) Ink stroke growth: 0 -> 4.2s, each path staggered by ink order
    const inkProgressAll = clamp01(t / 3.9);
    for (let i = 0; i < total; i++) {
      const path = inkPaths[i];
      const len = Number(path.dataset.pathLength) || 300;
      const delay = (i / Math.max(1, total)) * 2.6;
      const local = clamp01((t - delay) / 1.2);
      const eased = smooth(local);
      path.style.strokeDashoffset = String(len * (1 - eased));
      path.style.opacity = local > 0 ? "1" : "0";
      const baseW = Number(path.dataset.baseWidth) || 2.4;
      path.setAttribute("stroke-width", (baseW * (p.ink / 2.2) * (1 + (1 - eased) * 0.35)).toFixed(2));
    }

    // 2) Watercolor wash reveal: starts 4.2s, staggered, with ink-bleed scale + opacity
    const washStart = 4.2, washSpan = 2.6;
    for (let i = 0; i < scene.washNodes.length; i++) {
      const node = scene.washNodes[i];
      const stagger = (i / Math.max(1, scene.washNodes.length)) * 1.4;
      const local = clamp01((t - washStart - stagger) / 1.6);
      const eased = smooth(local);
      const baseOp = Number(node.dataset.baseOpacity) || 1;
      node.style.opacity = (baseOp * eased * p.wash).toFixed(3);
      const baseTr = node.dataset.baseTransform;
      const scale = 0.92 + 0.08 * eased;
      if (baseTr) {
        node.setAttribute("transform", `${baseTr} scale(${scale.toFixed(3)})`);
      } else {
        node.style.transformOrigin = "center";
        node.style.transform = `scale(${scale.toFixed(3)})`;
      }
    }

    // 3) Detail light growth: beam + glow after 7.2s
    if (scene.beam) {
      const beamOn = smooth((t - 7.0) / 1.6);
      scene.beam.setAttribute("opacity", (beamOn * 0.92).toFixed(3));
      const angle = (t - 7.0) * 38 * p.wave;
      scene.beam.setAttribute("transform", `rotate(${angle.toFixed(2)} 280 182)`);
    }

    // 4) Motion along paths via getPointAtLength (starts as life phase approaches)
    const motionStart = 8.6;
    const motionBlend = smooth((t - motionStart) / 1.2);
    scene.movers.forEach((mover, mi) => {
      const routeId = mover.getAttribute("data-motion-path");
      const route = svg.getElementById(routeId);
      if (!route) return;
      const { len } = getLengthInfo(route);
      const offset = Number(mover.getAttribute("data-offset") || 0);
      const loops = 1;
      const cycle = ((t - motionStart) * 0.052 * p.wave + offset + mi * 0.04) % 1;
      const dist = ((cycle + 1) % 1) * len;
      const pt = route.getPointAtLength(dist);
      const pt2 = route.getPointAtLength(Math.min(len, dist + 2));
      const ang = Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180 / Math.PI;
      // Mover local art faces +X
      mover.setAttribute("transform", `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)}) rotate(${ang.toFixed(2)})`);
      let scale = 0.55 + 0.45 * motionBlend;
      if (mover.classList.contains("gull-mover")) scale *= 1.0;
      if (mover.classList.contains("drop-mover")) scale *= 0.9;
      mover.setAttribute("opacity", motionBlend.toFixed(3));
      mover.setAttribute("data-x", pt.x.toFixed(1));
      mover.setAttribute("data-y", pt.y.toFixed(1));
      // Koi / boat sway
      if (mover.classList.contains("koi-mover")) {
        mover.style.transformBox = "fill-box";
      }
      mover.dataset.scale = scale.toFixed(2);
      void loops;
    });

    // 5) Breathing life phase (9.2s -> end): organic sways & wing flaps
    const life = smooth((t - 9.2) / 2.0);
    const breath = Math.sin(t * 2.1) * life * p.sway;

    // Cat tail sway (garden)
    if (scene.extras.tail) {
      const tailAngle = Math.sin(t * 2.4) * 9 * p.sway * life;
      scene.extras.tail.setAttribute("transform", `translate(1050 514) rotate(${tailAngle.toFixed(2)})`);
    }
    // Lotus bloom (koi)
    if (scene.extras.lotusGroups) {
      scene.extras.lotusGroups.forEach((lg, li) => {
        const bloom = 0.62 + 0.38 * easeOutBack((t - 9.2 - li * 0.25) / 2.2) * (0.8 + 0.2 * life);
        lg.style.transformBox = "fill-box";
        lg.style.transformOrigin = "center bottom";
        lg.style.transform = `scale(${clamp01(bloom).toFixed(3)})`;
        lg.querySelectorAll(".lotus-petal").forEach((petal, pi) => {
          const baseAng = Number(petal.dataset.angle || 0);
          const enlarge = 1 + Math.sin(t * 1.6 + pi * 0.4) * 0.06 * life * p.sway;
          petal.setAttribute("transform", `rotate(${baseAng.toFixed(1)}) scale(${enlarge.toFixed(3)})`);
        });
      });
    }
    // Koi tail wag + body bend
    if (scene.sceneMeta && svg.dataset.scene === "koi") {
      scene.movers.forEach((mover, mi) => {
        if (!mover.classList.contains("koi-mover")) return;
        const wag = Math.sin(t * 6.5 + mi * 1.3) * 18 * p.sway;
        const tail = mover.querySelector(".koi-tail");
        if (tail) tail.setAttribute("transform", `rotate(${wag.toFixed(1)} -30 0)`);
      });
    }
    // Butterfly wings
    const bf = svg.querySelector("#mover-butterfly");
    if (bf) {
      const flap = 0.35 + Math.abs(Math.sin(t * 9)) * 0.9;
      const wl = bf.querySelector(".wing-left");
      const wr = bf.querySelector(".wing-right");
      if (wl) wl.style.transform = `scaleX(${flap.toFixed(3)})`;
      if (wr) wr.style.transform = `scaleX(${flap.toFixed(3)})`;
    }
    // Lighthouse beam pulse & seagull wing bob
    if (scene.beam) {
      scene.beam.style.opacity = (Number(scene.beam.getAttribute("opacity")) * (0.86 + 0.14 * Math.sin(t * 3.2))).toFixed(3);
    }
    svg.querySelectorAll(".gull-mover .gull-wing").forEach((w, i) => {
      const flap = Math.sin(t * 5.5 + i * 1.7) * 5 * p.sway;
      w.setAttribute("transform", `rotate(${flap.toFixed(1)} 0 -2)`);
    });

    // Boat wake visibility + gentle rock
    scene.movers.forEach(m => {
      if (m.id === "mover-boat") {
        const rock = Math.sin(t * 2.6) * 4 * life;
        const cur = m.getAttribute("transform") || "";
        const match = cur.match(/translate\(([^)]+)\) rotate\(([-\d.]+)\)/);
        if (match) m.setAttribute("transform", `translate(${match[1]}) rotate(${(Number(match[2]) + rock).toFixed(2)})`);
      }
    });

    // 6) Pen cursor tracks the most recent active ink path during sketch phase
    if (scene.pen) {
      const penOn = t < 4.4;
      scene.pen.setAttribute("opacity", penOn ? "1" : "0");
      if (penOn) {
        let active = null, activeLocal = 0;
        for (let i = 0; i < total; i++) {
          const delay = (i / Math.max(1, total)) * 2.6;
          const local = (t - delay) / 1.2;
          if (local > 0 && local < 1) { active = inkPaths[i]; activeLocal = local; break; }
        }
        if (active) {
          try {
            const len = active.getTotalLength();
            const pt = active.getPointAtLength(len * activeLocal);
            scene.pen.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(-8)`);
          } catch (e) { /* ignore */ }
        } else {
          scene.pen.setAttribute("opacity", "0");
        }
      }
    }

    // 7) Particles / fireflies density from slider
    if (scene.extras.glows) {
      scene.extras.glows.forEach((g, i) => {
        const visible = i < Math.round((p.particles / 60) * scene.extras.glows.length);
        g.style.display = visible ? "" : "none";
        if (visible && life > 0) {
          const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.8 + i * 1.1));
          g.setAttribute("opacity", (life * pulse).toFixed(3));
          g.setAttribute("r", (3 + pulse * 3).toFixed(2));
        }
      });
    } else {
      // Generic CSS-glow particles per scene: tint via density
      const dots = svg.querySelectorAll(".css-glow");
      dots.forEach((d, i) => {
        const show = i < Math.round((p.particles / 60) * dots.length);
        d.style.display = show ? "" : "none";
      });
    }

    // 8) Phase label & SVG animation state
    if (!staticExport) {
      svg.dataset.phase = phaseFor(t);
      svg.dataset.time = t.toFixed(3);
      svg.style.setProperty("--breath", breath.toFixed(3));
    }
    void PHASES;
    return t;
  }

  function phaseFor(t) {
    for (const ph of PHASES) if (t >= ph.start && t < ph.end) return ph.id;
    return "life";
  }

  return { renderAt, get elapsed() { return 0; } };
}
