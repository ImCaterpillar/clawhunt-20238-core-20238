// Procedural hand-drawn SVG generator. All geometry is original code with seeded ink jitter.

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function jitterPoly(points, amp, rand, close = false) {
  const out = points.map(([x, y]) => `${(x + (rand() - 0.5) * amp).toFixed(1)},${(y + (rand() - 0.5) * amp).toFixed(1)}`);
  return (close ? 'M' : 'M') + out.join(' L ') + (close ? ' Z' : '');
}

function smoothPath(points, close = false) {
  if (points.length < 3) return 'M' + points.map(p => p.join(' ')).join(' L ');
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i][0] + points[i + 1][0]) / 2;
    const yc = (points[i][1] + points[i + 1][1]) / 2;
    d += ` Q ${points[i][0]} ${points[i][1]} ${xc} ${yc}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last[0]} ${last[1]}`;
  return close ? d + ' Z' : d;
}

function roughStroke(points, stroke, width, opacity, seed, fill = 'none') {
  const r = rng(seed);
  const rough = points.map(([x, y]) => [x + (r() - .5) * 3.2, y + (r() - .5) * 3.2]);
  return `<path class="draw-path" d="${smoothPath(rough, fill !== 'none')}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round" filter="url(#inkRough)"/>`;
}

function mountainBand(seed, baseY, amp, fill, stroke, opacity) {
  const r = rng(seed);
  const pts = [];
  for (let x = -40; x <= 980; x += 45) {
    const ridge = baseY - Math.abs(Math.sin(x * 0.009 + seed)) * amp - r() * 26;
    pts.push([x, ridge]);
  }
  const area = smoothPath(pts) + ` L 980 ${baseY + 180} L -40 ${baseY + 180} Z`;
  let d = `<path d="${area}" fill="${fill}" fill-opacity="${opacity}" filter="url(#inkRough)"/>`;
  d += `<path class="draw-path" d="${smoothPath(pts.map(([x, y]) => [x + (r() - .5) * 4, y + (r() - .5) * 4]))}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-opacity=".85" filter="url(#inkRough)"/>`;
  // texture strokes (cun-fa)
  for (let i = 0; i < 12; i++) {
    const idx = 1 + Math.floor(r() * (pts.length - 3));
    const [x, y] = pts[idx];
    d += `<path d="M ${x.toFixed(1)} ${y.toFixed(1)} l ${(r() * 22 - 11).toFixed(1)} ${(24 + r() * 30).toFixed(1)}" stroke="${stroke}" stroke-width="1.2" stroke-opacity=".32" fill="none" stroke-linecap="round"/>`;
  }
  return d;
}

function cloudRibbon(x, y, scale, stroke) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-opacity=".42" stroke-linecap="round">
    <path class="draw-path" d="M 0 0 C 18 -18, 42 -18, 52 -4 C 58 -20, 88 -22, 96 -2 C 114 -10, 132 -2, 128 8 C 120 18, 30 16, -12 12 C -26 10, -24 -4, -8 -6" filter="url(#inkRough)"/>
    <path d="M 18 4 C 28 -6, 44 -4, 44 5 C 44 12, 30 12, 30 7" stroke-width="1.1"/>
    <path d="M 70 2 C 80 -8, 96 -4, 94 5" stroke-width="1.1"/>
  </g>`;
}

function bambooOrPine(rand, ox, oy, lean, stroke) {
  let d = '';
  const topX = ox + lean * 120, topY = oy - 165;
  d += roughStroke([[ox, oy], [ox + lean * 40, oy - 60], [ox + lean * 85, oy - 115], [topX, topY]], stroke, 4, .85, 301);
  for (let i = 0; i < 7; i++) {
    const t = (i + 1) / 8;
    const bx = ox + (topX - ox) * t, by = oy + (topY - oy) * t;
    const dir = i % 2 === 0 ? 1 : -1;
    d += roughStroke([[bx, by], [bx + dir * 38, by - 22]], stroke, 1.6, .75, 320 + i);
    for (let k = 0; k < 5; k++) {
      const lx = bx + dir * (18 + k * 6), ly = by - 10 - k * 2;
      d += `<path d="M ${lx.toFixed(1)} ${ly.toFixed(1)} q ${(dir * 16).toFixed(1)} -12 ${(dir * 24).toFixed(1)} -8 q -12 8 ${(-dir * 24).toFixed(1)} 8 Z" fill="${stroke}" fill-opacity=".55"/>`;
    }
  }
  return d;
}

function baizeBody(P) {
  // White horse-like lion beast with antlers, flowing mane, flame tail, standing on waves
  return `
  <g id="beastMotionGroup" class="beast-body">
    <!-- flowing tail -->
    <path class="draw-path" d="M 345 345 C 265 320, 235 245, 285 225 C 245 260, 275 295, 350 312 C 285 285, 300 220, 332 215" fill="none" stroke="var(--accent)" stroke-width="7" stroke-linecap="round" filter="url(#inkRough)"/>
    <path d="M 345 345 C 280 325, 255 275, 280 245" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round"/>
    <!-- torso -->
    <path class="draw-path" d="M 335 315 C 380 272, 495 268, 560 292 C 595 302, 605 338, 575 362 C 525 392, 405 388, 352 366 C 322 352, 318 332, 335 315 Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4.2" filter="url(#inkRough)"/>
    <!-- dorsal flame crest -->
    <path d="M 360 294 Q 385 252 405 284 Q 430 240 452 278 Q 478 238 496 280 Q 525 248 542 288" fill="none" stroke="var(--accent)" stroke-width="4.5" stroke-linecap="round" filter="url(#inkRough)"/>
    <!-- hind legs -->
    <path class="draw-path" d="M 356 358 C 338 390, 320 415, 332 442 L 352 444 C 348 422, 372 398, 388 370" fill="var(--paper)" stroke="var(--ink)" stroke-width="4" filter="url(#inkRough)"/>
    <path class="draw-path" d="M 390 366 C 388 398, 372 426, 384 448 L 404 448 C 402 424, 418 398, 424 372" fill="var(--paper)" stroke="var(--ink)" stroke-width="3.6" filter="url(#inkRough)"/>
    <!-- front legs raised -->
    <path class="draw-path" d="M 542 352 C 566 370, 596 374, 620 362 L 626 378 C 598 398, 562 392, 530 372" fill="var(--paper)" stroke="var(--ink)" stroke-width="4" filter="url(#inkRough)"/>
    <path class="draw-path" d="M 556 342 C 588 346, 618 332, 636 308 L 650 320 C 632 352, 598 370, 560 364" fill="var(--paper)" stroke="var(--ink)" stroke-width="4" filter="url(#inkRough)"/>
    <!-- neck and head -->
    <path class="draw-path" d="M 538 306 C 548 268, 562 230, 594 212 C 622 196, 662 204, 674 226 C 680 240, 668 254, 646 258 C 626 264, 614 290, 604 322 Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4.4" filter="url(#inkRough)"/>
    <!-- mane curls -->
    <path d="M 548 250 C 515 228, 512 198, 542 186 C 518 186, 506 160, 536 152 C 530 176, 552 182, 566 202" fill="var(--accent)" fill-opacity=".18" stroke="var(--accent)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M 554 272 C 522 268, 508 242, 526 226 M 552 290 C 526 294, 512 278, 518 262" fill="none" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round"/>
    <!-- antlers -->
    <path class="draw-path" d="M 596 210 C 582 178, 556 166, 548 138 M 578 180 L 562 174 M 566 162 L 570 144 M 612 208 C 606 176, 590 152, 598 122 M 598 170 L 612 156" fill="none" stroke="var(--gold)" stroke-width="5" stroke-linecap="round" filter="url(#inkRough)"/>
    <path d="M 596 210 C 582 178, 556 166, 548 138" fill="none" stroke="var(--ink)" stroke-width="1.8"/>
    <!-- eye and markings -->
    <circle cx="636" cy="226" r="5" fill="var(--accent)" class="beast-eye"/>
    <circle cx="637" cy="225" r="1.6" fill="var(--paper)"/>
    <path d="M 654 238 Q 664 240 670 236 M 616 244 Q 628 254 640 250" fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/>
    <!-- cloud-spot body markings -->
    <path d="M 412 322 q 18 -14 34 0 q -16 12 -28 4 q 24 -18 46 4 M 470 342 q 14 -10 26 0" fill="none" stroke="var(--secondary)" stroke-width="2.2" stroke-opacity=".75" stroke-linecap="round"/>
    <!-- scale ticks -->
    ${Array.from({ length: 12 }, (_, i) => `<path d="M ${390 + (i % 6) * 22} ${308 + Math.floor(i / 6) * 24} q 8 -7 16 0" fill="none" stroke="var(--ink)" stroke-opacity=".28" stroke-width="1.4"/>`).join('')}
  </g>`;
}

function qingluanBody(P) {
  // Phoenix-like divine bird in flight with sweeping long tail feathers and branch
  return `
  <g id="beastMotionGroup" class="beast-body">
    <!-- trailing five long tail ribbons -->
    <path class="draw-path" d="M 450 330 C 380 370, 300 420, 165 445 C 255 405, 325 350, 430 305" fill="var(--accent)" fill-opacity=".22" stroke="var(--accent)" stroke-width="3.4" filter="url(#inkRough)"/>
    <path class="draw-path" d="M 455 338 C 395 400, 320 455, 215 478 C 305 438, 360 382, 442 318" fill="none" stroke="var(--secondary)" stroke-width="5" stroke-linecap="round" filter="url(#inkRough)"/>
    <path class="draw-path" d="M 462 342 C 430 420, 370 470, 295 492" fill="none" stroke="var(--gold)" stroke-width="4" stroke-linecap="round"/>
    <path class="draw-path" d="M 445 326 C 345 352, 250 380, 142 382" fill="none" stroke="var(--ink)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M 165 445 l -14 10 m 64 23 l -12 9 m 92 5 l -10 8 m -143 -108 l -14 1" stroke="var(--accent)" stroke-width="4" stroke-linecap="round"/>
    <!-- far wing -->
    <g class="wing-sway" style="transform-origin: 520px 290px;">
      <path class="draw-path" d="M 515 292 C 555 215, 640 152, 748 132 C 700 172, 715 176, 742 176 C 690 206, 695 216, 720 222 C 664 244, 620 276, 552 312 Z" fill="var(--secondary)" fill-opacity=".28" stroke="var(--ink)" stroke-width="3.6" filter="url(#inkRough)"/>
      <path d="M 555 278 Q 635 210 718 160 M 562 290 Q 642 236 708 198" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-opacity=".55"/>
    </g>
    <!-- body -->
    <path class="draw-path" d="M 432 316 C 468 286, 530 280, 568 298 C 586 306, 592 326, 574 338 C 536 358, 468 350, 432 330 Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4" filter="url(#inkRough)"/>
    <!-- near wing raised -->
    <g class="wing-sway" style="transform-origin: 495px 305px;">
      <path class="draw-path" d="M 492 308 C 466 232, 418 166, 338 124 C 366 176, 348 178, 330 172 C 366 218, 356 226, 340 224 C 384 266, 418 304, 466 330 Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4.2" filter="url(#inkRough)"/>
      <path d="M 472 300 C 442 240, 402 192, 356 152 M 478 312 C 444 268, 410 232, 368 202" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M 462 294 q -20 -42 -48 -72 M 456 306 q -28 -34 -56 -56" fill="none" stroke="var(--secondary)" stroke-width="3" stroke-opacity=".7"/>
    </g>
    <!-- neck, crest, head -->
    <path class="draw-path" d="M 556 304 C 580 276, 598 250, 624 242 C 646 236, 664 248, 658 264 C 652 276, 634 276, 624 286 C 610 300, 596 320, 580 330" fill="var(--paper)" stroke="var(--ink)" stroke-width="3.8" filter="url(#inkRough)"/>
    <path d="M 628 242 C 618 216, 596 206, 580 210 M 636 240 C 634 214, 620 198, 604 196 M 642 242 C 648 220, 640 202, 632 198" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx="644" cy="256" r="3.8" fill="var(--ink)"/><circle cx="645" cy="255" r="1.2" fill="var(--paper)"/>
    <!-- beak holding branch -->
    <path d="M 656 256 L 680 260 L 658 266 Z" fill="var(--gold)" stroke="var(--ink)" stroke-width="1.8"/>
    <path d="M 676 262 Q 704 274 726 300 M 698 276 q 12 -14 24 -8 M 706 284 q -4 14 -14 16" fill="none" stroke="var(--secondary)" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="724" cy="268" r="5" fill="var(--accent)"/><circle cx="690" cy="300" r="4" fill="var(--accent)"/>
    <!-- belly feather lines -->
    <path d="M 468 324 q 16 12 32 0 q 16 12 32 0 q 14 10 26 0" fill="none" stroke="var(--secondary)" stroke-width="2"/>
  </g>`;
}

function zhulongBody(P) {
  // Coiling serpentine dragon with fiery orb and mane
  return `
  <g id="beastMotionGroup" class="beast-body">
    <!-- coiling body ribbon -->
    <path class="draw-path" d="M 180 390 C 250 470, 420 475, 470 392 C 520 308, 390 285, 415 210 C 435 150, 540 165, 565 225" fill="none" stroke="var(--ink)" stroke-width="48" stroke-linecap="round" filter="url(#inkRough)"/>
    <path class="draw-path" d="M 180 390 C 250 470, 420 475, 470 392 C 520 308, 390 285, 415 210 C 435 150, 540 165, 565 225" fill="none" stroke="var(--secondary)" stroke-opacity=".32" stroke-width="34" stroke-linecap="round"/>
    <path d="M 185 382 C 255 458, 414 462, 460 386 C 508 306, 380 282, 408 206" fill="none" stroke="var(--gold)" stroke-width="2.4" stroke-dasharray="7 9" opacity=".85"/>
    <!-- dorsal flame spikes along body -->
    <path class="draw-path" d="M 222 428 l -6 24 l 24 -12 l 6 26 l 24 -16 l 12 24 l 22 -18 l 14 22 l 20 -20 M 488 372 l 24 4 l -10 -24 l 26 -2 l -14 -22" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
    <!-- dragon head -->
    <g>
      <path class="draw-path" d="M 548 218 C 560 182, 612 168, 654 184 C 682 194, 704 208, 700 226 C 694 244, 664 250, 640 252 C 616 268, 574 262, 556 246 Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4.4" filter="url(#inkRough)"/>
      <!-- open jaws -->
      <path class="draw-path" d="M 650 248 L 694 266 C 702 272, 692 282, 676 278 L 626 262" fill="var(--accent)" fill-opacity=".2" stroke="var(--ink)" stroke-width="3.4" filter="url(#inkRough)"/>
      <path d="M 672 252 l 4 8 m 8 -4 l 3 8" stroke="var(--paper)" stroke-width="2.4"/>
      <!-- antlers -->
      <path class="draw-path" d="M 586 182 C 570 146, 542 130, 536 104 M 564 148 L 548 144 M 612 180 C 604 142, 582 120, 590 92" fill="none" stroke="var(--gold)" stroke-width="5.5" stroke-linecap="round" filter="url(#inkRough)"/>
      <!-- whiskers -->
      <path class="draw-path" d="M 686 222 C 732 206, 756 176, 742 152 M 684 232 C 736 236, 774 214, 782 190" fill="none" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round"/>
      <!-- eye -->
      <circle cx="640" cy="208" r="7" fill="var(--accent)"/><circle cx="642" cy="206" r="2.2" fill="var(--paper)"/>
      <!-- mane flames -->
      <path d="M 558 200 C 526 182, 530 158, 548 156 M 554 232 C 520 232, 508 210, 524 198 M 570 256 C 546 272, 520 262, 524 246" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round"/>
    </g>
    <!-- sacred fire orb -->
    <g class="anim-fire">
      <circle cx="748" cy="330" r="38" fill="var(--accent)" fill-opacity=".14"/>
      <circle class="draw-path" cx="748" cy="330" r="24" fill="var(--accent)" fill-opacity=".35" stroke="var(--accent)" stroke-width="3.4" filter="url(#inkRough)"/>
      <path d="M 730 328 C 736 312, 752 304, 758 314 C 764 326, 748 342, 736 336" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round"/>
      <path d="M 748 278 Q 760 294 748 298 M 784 306 Q 798 314 790 324 M 722 366 Q 708 374 712 384" fill="none" stroke="var(--gold)" stroke-width="2.6" stroke-linecap="round"/>
    </g>
  </g>`;
}

function wavesAndFlora(P, seed) {
  let d = '';
  // stylized waves at bottom
  for (let row = 0; row < 3; row++) {
    const y = 448 + row * 22;
    let line = `M -20 ${y}`;
    for (let x = 0; x <= 960; x += 48) {
      line += ` q 12 -16 24 0 q 12 14 24 0`;
    }
    d += `<path class="draw-path" d="${line}" fill="none" stroke="var(--secondary)" stroke-width="${2.4 - row * 0.4}" stroke-opacity="${0.65 - row * 0.15}" stroke-linecap="round"/>`;
  }
  const r = rng(seed);
  d += bambooOrPine(r, 118, 452, -0.32, P.ink);
  d += bambooOrPine(r, 848, 458, 0.3, P.ink);
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 105 + r() * 30;
    d += `<path d="M ${x} 470 q -6 -24 -14 -34 M ${x} 470 q 4 -26 12 -38 M ${x} 470 q 0 -30 2 -42" fill="none" stroke="var(--secondary)" stroke-width="1.8" stroke-opacity=".65" stroke-linecap="round"/>`;
  }
  return d;
}

export function buildSceneSvg(sceneId, palette, jitter, paperTex) {
  const r = rng(sceneId === 'baize' ? 11846 : sceneId === 'qingluan' ? 2835 : 9042);
  const bodyMap = { baize: baizeBody, qingluan: qingluanBody, zhulong: zhulongBody };
  const bodyFn = bodyMap[sceneId] || baizeBody;
  const stars = Array.from({ length: 38 }, (_, i) => {
    const x = 40 + r() * 860, y = 35 + r() * 370, rad = (1.1 + r() * 2.6).toFixed(1);
    return `<circle class="firefly" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad}" fill="var(--gold)" fill-opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
  }).join('');

  return `<svg id="mainSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" style="--paper:${palette.paper};--ink:${palette.ink};--accent:${palette.accent};--secondary:${palette.secondary};--gold:${palette.gold};background:${palette.paper};" data-scene="${sceneId}">
    <defs>
      <filter id="inkRough" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" result="noise"/>
        <feDisplacementMap id="dispMap" in="SourceGraphic" in2="noise" scale="${jitter}" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="paperGrain">
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" stitchTiles="stitch"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.24  0 0 0 0.07 0"/>
      </filter>
      <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.32"/>
        <stop offset="65%" stop-color="var(--accent)" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="960" height="540" fill="${palette.paper}"/>
    ${paperTex ? '<rect width="960" height="540" filter="url(#paperGrain)" opacity=".9" pointer-events="none"/>' : ''}
    <g class="layer-g" data-layer="sky">
      <circle cx="742" cy="118" r="118" fill="url(#sunGlow)"/>
      <circle class="draw-path" cx="742" cy="118" r="46" fill="var(--accent)" fill-opacity="${sceneId === 'zhulong' ? '0.85' : '0.78'}" filter="url(#inkRough)"/>
      <circle cx="742" cy="118" r="54" fill="none" stroke="var(--gold)" stroke-width="1.5" stroke-dasharray="4 7" opacity=".8"/>
      <circle cx="165" cy="92" r="24" fill="none" stroke="var(--gold)" stroke-width="1.6" opacity=".55"/>
      <path d="M 70 78 Q 260 42 470 86 T 880 64" fill="none" stroke="var(--gold)" stroke-width="1" opacity=".25"/>
    </g>
    <g class="layer-g" data-layer="mountains">
      ${mountainBand(11, 340, 150, palette.secondary, palette.ink, 0.16)}
      ${mountainBand(23, 380, 115, palette.secondary, palette.ink, 0.25)}
      ${mountainBand(37, 418, 75, palette.ink, palette.ink, 0.18)}
    </g>
    <g class="layer-g" data-layer="beast">
      ${bodyFn(palette)}
    </g>
    <g class="layer-g" data-layer="flora">
      ${wavesAndFlora(palette, 77)}
    </g>
    <g class="layer-g" data-layer="clouds">
      ${cloudRibbon(110, 176, 1.15, palette.ink)}
      ${cloudRibbon(520, 128, 0.9, palette.ink)}
      ${cloudRibbon(250, 392, 1.3, palette.ink)}
      ${cloudRibbon(690, 355, 1.05, palette.ink)}
    </g>
    <g class="layer-g" data-layer="particles">
      ${stars}
    </g>
    <rect x="8" y="8" width="944" height="524" fill="none" stroke="${palette.ink}" stroke-opacity=".18" stroke-width="1.4"/>
  </svg>`;
}
