// keyframes.js — Pure deterministic interpolation curves, camera rig, palette blending
export const PALETTES = {
  nebula:  { name: 'NEBULA // 星云紫蓝', bg0: '#07051a', bg1: '#1b1048', primary: '#a855f7', secondary: '#22d3ee', accent: '#f0abfc', hex: [168, 85, 247] },
  inferno: { name: 'INFERNO // 熔岩赤金', bg0: '#140503', bg1: '#42110a', primary: '#fb923c', secondary: '#ef4444', accent: '#fde047', hex: [251, 146, 60] },
  glacier: { name: 'GLACIER // 冰川青蓝', bg0: '#021018', bg1: '#0a2e44', primary: '#38bdf8', secondary: '#2dd4bf', accent: '#e0f2fe', hex: [56, 189, 248] },
  aurora:  { name: 'AURORA // 极光翡翠', bg0: '#03150f', bg1: '#0b3b2e', primary: '#34d399', secondary: '#a3e635', accent: '#67e8f9', hex: [52, 211, 153] },
};

export function clamp01(x) { return Math.max(0, Math.min(1, x)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function easeInOutCubic(t) { t = clamp01(t); return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2; }
export function easeOutBack(t) { t = clamp01(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
export function smoothstep(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function rgba(rgb, a) { return `rgba(${rgb[0]|0},${rgb[1]|0},${rgb[2]|0},${a})`; }
export function mixRgb(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }

export function getPaletteForSection(secId) { return PALETTES[secId] ? PALETTES[secId] : PALETTES.nebula; }

export function resolvePalette(params, section, transition) {
  // Manual override palette takes precedence; otherwise section palette (blended during transitions)
  const name = params.palette === 'auto' ? section.palette : params.palette;
  const p = PALETTES[name] || PALETTES.nebula;
  return {
    ...p,
    bg0Rgb: hexToRgb(p.bg0), bg1Rgb: hexToRgb(p.bg1),
    primaryRgb: hexToRgb(p.primary), secondaryRgb: hexToRgb(p.secondary), accentRgb: hexToRgb(p.accent),
  };
}

// Camera keyframe spline evaluated deterministically from absolute ms + beat pulse + audio bass
export function evaluateCamera(ms, section, audio, params) {
  const t = ms / 1000;
  const zStrength = params.zoomAmt;
  const beatPulse = Math.exp(-audio.beatFrac * 8);
  let baseZoom = 1.0, panX = 0, panY = 0, rot = 0;
  if (section.id === 'intro') {
    baseZoom = lerp(0.88, 1.18, easeInOutCubic(section.localProgress));
    rot = Math.sin(t * 0.45) * 0.08 * zStrength;
  } else if (section.id === 'drop1') {
    baseZoom = 1.08 + 0.16 * Math.sin(section.localProgress * Math.PI) + beatPulse * 0.075 * zStrength * 2.5;
    panX = Math.cos(t * 1.4) * 22 * zStrength;
    panY = Math.sin(t * 1.9) * 16 * zStrength;
    rot = Math.sin(t * 1.1) * 0.12 * zStrength;
  } else if (section.id === 'break') {
    baseZoom = 1.02 + Math.sin(t * 0.8) * 0.06 * zStrength;
    panX = Math.sin(t * 0.55) * 38 * zStrength;
    panY = Math.cos(t * 0.4) * 22 * zStrength;
    rot = Math.sin(t * 0.3) * 0.18 * zStrength;
  } else {
    baseZoom = 1.12 + beatPulse * 0.11 * zStrength * 2.5 + section.localProgress * 0.22 * zStrength;
    rot = Math.sin(t * 2.2) * 0.09 * zStrength;
    panX = Math.cos(t * 2.4) * 18 * zStrength;
  }
  const breathe = (audio.bass - 0.3) * 0.22 * zStrength;
  return { zoom: baseZoom + breathe, panX, panY, rotation: rot, beatPulse };
}
