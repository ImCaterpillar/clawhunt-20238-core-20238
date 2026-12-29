// icons.js — Inline original SVG icon set (24x24 stroke icons, zero external icon fonts)
const PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h3a1 1 0 0 1 1 1v11"/><path d="M2 21h20"/><path d="M8 7h2M8 11h2M8 15h2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6 6 0 0 1 3.5 5.5"/>',
  calculator: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8 7h8"/><path d="M8 12h1M12 12h1M16 12h1M8 16h1M12 16h1M16 16h1"/>',
  star: '<polygon points="12 2.5 15 8.5 21.6 9.5 16.8 14.2 17.9 20.8 12 17.7 6.1 20.8 7.2 14.2 2.4 9.5 9 8.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 19h16"/>',
  upload: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 19h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.3-9.2C1.4 7.5 3.6 4 7.2 4c2.2 0 3.6 1.2 4.8 2.8C13.2 5.2 14.6 4 16.8 4c3.6 0 5.8 3.5 4.5 6.8C19.5 15.4 12 20 12 20Z"/>',
  spark: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
};

export function icon(name, size = 18, extra = "") {
  return `<svg class="ic ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.building}</svg>`;
}

export function starIcon(active) {
  return `<svg width="17" height="17" viewBox="0 0 24 24" fill="${active ? '#C28E3B' : 'none'}" stroke="${active ? '#C28E3B' : 'currentColor'}" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.5 15 8.5 21.6 9.5 16.8 14.2 17.9 20.8 12 17.7 6.1 20.8 7.2 14.2 2.4 9.5 9 8.5"/></svg>`;
}

export function houseThumb(listing) {
  // Deterministic procedural architectural facade SVG per listing (no external images)
  let seed = 0;
  for (const ch of listing.id) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const palettes = [
    ["#DCE9E3", "#2B5D50", "#C28E3B"],
    ["#EFE6D5", "#5A4832", "#1F5C4D"],
    ["#DCE5EE", "#334F68", "#B98A44"],
    ["#E7E2EC", "#4B4260", "#C28E3B"],
  ];
  const [bg, ink, accent] = palettes[seed % palettes.length];
  const w1 = 62 + (seed % 20), h1 = 56 + (seed % 24);
  const h2 = 38 + ((seed * 7) % 30);
  let windows = "";
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      windows += `<rect x="${40 + c * 16}" y="${28 + r * 14}" width="8" height="9" rx="1" fill="${r === 2 && c === 1 ? accent : '#F8F7F2'}" opacity="0.92"/>`;
    }
  }
  return `<svg viewBox="0 0 320 112" class="house-thumb" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="320" height="112" fill="${bg}"/>
    <circle cx="268" cy="26" r="18" fill="${accent}" opacity="0.25"/>
    <rect x="0" y="98" width="320" height="14" fill="${ink}" opacity="0.12"/>
    <rect x="${24 + (seed % 15)}" y="${112 - h2}" width="50" height="${h2}" rx="2" fill="${ink}" opacity="0.78"/>
    <rect x="${w1}" y="${108 - h1}" width="58" height="${h1}" rx="2" fill="${ink}"/>
    <rect x="${w1 - 4}" y="${103 - h1}" width="66" height="6" rx="2" fill="${accent}"/>
    ${windows}
    <rect x="190" y="42" width="74" height="66" rx="3" fill="${bg}" stroke="${ink}" stroke-width="1.5"/>
    <rect x="206" y="78" width="16" height="30" rx="2" fill="${ink}"/>
    <rect x="234" y="52" width="20" height="16" rx="2" fill="${accent}" opacity="0.7"/>
    <text x="240" y="27" text-anchor="middle" font-size="12" font-weight="700" fill="${ink}" opacity="0.75">${listing.district}</text>
  </svg>`;
}
