// particles.js — Deterministic stateless particle field (seeded hash of particle index + time bucket)
// Because positions are pure functions of (ms, index), __renderAt(ms) never depends on prior frames.
function hash(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function drawParticleField(ctx, cx, cy, ms, audio, palette, params, section) {
  const count = Math.round(params.density);
  const t = ms / 1000;
  const bloom = params.bloom;
  const maxR = Math.hypot(ctx.canvas.width, ctx.canvas.height) * 0.58;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const seed = i * 7.13;
    const lifeSpan = section.id === 'break' ? 9 : 4.5;
    const cycle = (t + hash(i + 11) * lifeSpan) / lifeSpan;
    const age = cycle - Math.floor(cycle);
    const angle = hash(i * 3 + 1) * Math.PI * 2 + t * (section.id === 'break' ? 0.06 : 0.22) * (hash(i + 5) - 0.3);
    const speed = 0.35 + hash(i * 5 + 2) * 0.95;
    const baseRadius = 90 + audio.bass * 120 * params.sensitivity;
    const r = baseRadius + Math.pow(age, 0.75) * maxR * speed * (0.55 + audio.mid * params.sensitivity * 0.7);
    // Beat burst scatter on strong beats
    const beatKick = Math.exp(-audio.beatFrac * 10) * (section.id === 'break' ? 0.2 : 1);
    const x = cx + Math.cos(angle) * (r + beatKick * 26 * hash(i + 9));
    const y = cy + Math.sin(angle) * (r * 0.92 + beatKick * 26 * hash(i + 13));
    const fade = Math.sin(age * Math.PI) * (1 - age * 0.35);
    const size = (0.8 + hash(seed | 0) * 2.4) * (1 + audio.treble * 0.9) * (0.7 + bloom * 0.6);
    const useAlt = (i % 3 === 0);
    const col = useAlt ? palette.secondaryRgb : (i % 7 === 0 ? palette.accentRgb : palette.primaryRgb);
    ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(fade * (0.35 + bloom * 0.55)).toFixed(3)})`;
    if (section.id === 'break') {
      // Ice crystal diamonds during break section
      ctx.beginPath();
      ctx.moveTo(x, y - size * 1.8);
      ctx.lineTo(x + size, y);
      ctx.lineTo(x, y + size * 1.8);
      ctx.lineTo(x - size, y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Radial starburst streaks driven by treble energy
  const streaks = 48;
  for (let i = 0; i < streaks; i++) {
    const a = (i / streaks) * Math.PI * 2 + t * 0.15;
    const bandVal = audio.spec[(i * 2) % 64];
    const inner = 280 + bandVal * 60;
    const outer = inner + 30 + bandVal * params.sensitivity * 220 * (0.5 + audio.beatFrac * -0.3 + 0.6);
    const g = ctx.createLinearGradient(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner, cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    g.addColorStop(0, `rgba(${palette.accentRgb},0)`);
    g.addColorStop(0.6, `rgba(${palette.secondaryRgb},${(0.18 * bloom * bandVal).toFixed(3)})`);
    g.addColorStop(1, `rgba(${palette.primaryRgb},0)`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();
}
