// exportSvg.js — Serialize the current frame into a standalone, self-contained .svg file
// Bakes computed styles (stroke-dashoffset, opacity, transforms) into presentation attributes
// and inlines CSS keyframes so the exported vector artwork renders identically anywhere.

import { DURATION } from "./sceneData.js";

const INLINE_KEYFRAMES = `
@keyframes floatBob { 0%,100%{transform:translateY(0px) rotate(-1.2deg)} 50%{transform:translateY(-9px) rotate(1.4deg)} }
@keyframes pulseGlow { 0%,100%{opacity:.45} 50%{opacity:1} }
.css-bob{animation:floatBob 4.4s ease-in-out infinite}
.css-glow{animation:pulseGlow 2.8s ease-in-out infinite}
.ink-stroke{fill:none;stroke-linecap:round;stroke-linejoin:round}
`;

export function serializeStandaloneSvg(sourceSvg, meta = {}) {
  const clone = sourceSvg.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", "1200");
  clone.setAttribute("height", "760");
  clone.setAttribute("viewBox", "0 0 1200 760");

  // Ensure accessibility title/desc exist at top of standalone file
  const titleNode = clone.querySelector("title");
  const descNode = clone.querySelector("desc");
  const descText = descNode ? descNode.textContent : "InkTide Studio exported hand-drawn SVG illustration.";
  const metaDesc = meta.description || `Exported from InkTide Studio at t=${(meta.time || 0).toFixed(2)}s of ${DURATION}s. Theme: ${meta.theme || "paper"}.`;
  if (descNode) descNode.textContent = `${descText} — ${metaDesc}`;

  // Inline computed animation-critical styles into attributes for cross-viewer fidelity
  const origPaths = sourceSvg.querySelectorAll(".ink-stroke");
  const clonedPaths = clone.querySelectorAll(".ink-stroke");
  origPaths.forEach((orig, i) => {
    const target = clonedPaths[i];
    if (!target) return;
    const cs = getComputedStyle(orig);
    target.setAttribute("stroke-dasharray", cs.strokeDasharray || orig.style.strokeDasharray || "none");
    target.setAttribute("stroke-dashoffset", cs.strokeDashoffset || orig.style.strokeDashoffset || "0");
    target.setAttribute("opacity", cs.opacity || "1");
    target.setAttribute("stroke-width", orig.getAttribute("stroke-width") || "2.2");
    target.style.strokeDasharray = target.getAttribute("stroke-dasharray");
    target.style.strokeDashoffset = target.getAttribute("stroke-dashoffset");
    target.style.opacity = target.getAttribute("opacity");
  });

  const origWash = sourceSvg.querySelectorAll(".wash-shape");
  const cloneWash = clone.querySelectorAll(".wash-shape");
  origWash.forEach((orig, i) => {
    const target = cloneWash[i];
    if (!target) return;
    const cs = getComputedStyle(orig);
    target.setAttribute("opacity", cs.opacity || "1");
    target.style.opacity = cs.opacity || "1";
    if (orig.style.transform) target.style.transform = orig.style.transform;
  });

  // Remove interactive-only overlays for clean artwork
  clone.querySelectorAll(".grid-overlay").forEach(n => n.remove());
  const pen = clone.querySelector("#pen-cursor");
  if (pen) pen.remove();

  // Inline a <style> block so keyframe classes & stroke rules survive standalone opening
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.setAttribute("type", "text/css");
  style.textContent = INLINE_KEYFRAMES;
  clone.insertBefore(style, clone.children[0] && clone.children[0].tagName === "desc" ? clone.children[1] : clone.firstChild);

  const xml = new XMLSerializer().serializeToString(clone);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- ${meta.title || "InkTide Studio artwork"} — MIT Licensed Original -->\n${xml}`;
}

export function downloadStandaloneSvg(sourceSvg, meta, filename) {
  const markup = serializeStandaloneSvg(sourceSvg, meta);
  const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { filename, bytes: blob.size, markup };
}
