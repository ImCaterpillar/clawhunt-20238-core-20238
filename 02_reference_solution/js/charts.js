// charts.js — Pure native SVG chart builders (zero external chart libraries)
const NS = "http://www.w3.org/2000/svg";

function fmtWan(v) {
  return Number(v).toLocaleString("zh-CN", { maximumFractionDigits: 1 });
}

export function districtBarChart(districts, listings) {
  const items = districts.map((d) => {
    const onSale = listings.filter((l) => l.district === d.name && l.status === "在售");
    const pool = onSale.length ? onSale : listings.filter((l) => l.district === d.name);
    const avg = pool.length ? pool.reduce((s, l) => s + l.unitPrice, 0) / pool.length : d.avgUnit;
    return { name: d.name, value: Math.round(avg), count: onSale.length, hot: d.hot };
  });
  const max = Math.max(...items.map((i) => i.value), 1);
  const rows = items.map((it, i) => {
    const y = 20 + i * 33;
    const w = Math.max(8, (it.value / max) * 245);
    return `
      <g class="bar-row" data-district="${it.name}">
        <text x="0" y="${y + 15}" class="svg-label">${it.name}</text>
        <rect x="96" y="${y}" width="245" height="22" rx="5" fill="#F0EDE5"/>
        <rect x="96" y="${y}" width="${w.toFixed(1)}" height="22" rx="5" fill="${i === 0 ? '#C28E3B' : '#1F5C4D'}"/>
        <text x="${(108 + w).toFixed(1)}" y="${y + 15}" class="svg-value">¥${it.value.toLocaleString()}/㎡ · ${it.count}套在售</text>
      </g>`;
  }).join("");
  return `<svg viewBox="0 0 440 224" width="100%" height="224" role="img" aria-label="板块平均挂牌单价对比">${rows}</svg>`;
}

export function statusDonutChart(listings) {
  const statuses = [
    { key: "在售", color: "#1F5C4D" },
    { key: "已预定", color: "#C28E3B" },
    { key: "已成交", color: "#3A6B8C" },
    { key: "下架", color: "#B5B0A4" },
  ];
  const counts = statuses.map((s) => ({ ...s, n: listings.filter((l) => l.status === s.key).length }));
  const total = Math.max(1, counts.reduce((a, c) => a + c.n, 0));
  const cx = 92, cy = 96, r = 66, stroke = 24;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const circles = counts.filter((c) => c.n > 0).map((c) => {
    const len = (c.n / total) * circ;
    const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.color}" stroke-width="${stroke}" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${c.key}: ${c.n}套</title></circle>`;
    offset += len;
    return el;
  }).join("");
  const legend = counts.map((c, i) => `
    <g transform="translate(192, ${28 + i * 36})">
      <rect width="11" height="11" rx="3" fill="${c.color}"/>
      <text x="19" y="10" class="svg-label">${c.key}</text>
      <text x="70" y="10" class="svg-value">${c.n} 套 (${((c.n / total) * 100).toFixed(1)}%)</text>
    </g>`).join("");
  return `<svg viewBox="0 0 360 196" width="100%" height="196" role="img" aria-label="房源交易状态结构环形图">
    ${circles}
    <text x="${cx}" y="${cy - 2}" text-anchor="middle" class="svg-big">${total}</text>
    <text x="${cx}" y="${cy + 18}" text-anchor="middle" class="svg-label">总房源</text>
    ${legend}
  </svg>`;
}

export function priceHistogram(listings) {
  const bands = [
    { label: "<300万", min: 0, max: 300 },
    { label: "300-450万", min: 300, max: 450 },
    { label: "450-600万", min: 450, max: 600 },
    { label: "600-800万", min: 600, max: 800 },
    { label: "800万+", min: 800, max: Infinity },
  ];
  const pool = listings.filter((l) => l.status === "在售");
  const counts = bands.map((b) => ({ ...b, n: pool.filter((l) => l.totalPrice >= b.min && l.totalPrice < b.max).length }));
  const max = Math.max(...counts.map((c) => c.n), 1);
  const bars = counts.map((c, i) => {
    const h = Math.max(4, (c.n / max) * 116);
    const x = 28 + i * 76;
    const y = 148 - h;
    return `
      <rect x="${x}" y="${y.toFixed(1)}" width="48" height="${h.toFixed(1)}" rx="6" fill="${i === 2 ? '#C28E3B' : '#2E6B5A'}"/>
      <text x="${x + 24}" y="${(y - 7).toFixed(1)}" text-anchor="middle" class="svg-value">${c.n}</text>
      <text x="${x + 24}" y="168" text-anchor="middle" class="svg-tiny">${c.label}</text>`;
  }).join("");
  return `<svg viewBox="0 0 420 182" width="100%" height="182" role="img" aria-label="在售房源总价段分布">${bars}</svg>`;
}

export function priceHistoryChart(listing) {
  const hist = listing.priceHistory || [];
  if (!hist.length) return `<svg viewBox="0 0 360 120" width="100%" height="120"></svg>`;
  const vals = hist.map((h) => h.priceWan);
  const min = Math.min(...vals) * 0.97;
  const max = Math.max(...vals) * 1.03;
  const span = Math.max(1, max - min);
  const W = 360, H = 132, padX = 34, padY = 20;
  const pts = vals.map((v, i) => {
    const x = padX + (i / Math.max(1, vals.length - 1)) * (W - padX * 2);
    const y = H - padY - ((v - min) / span) * (H - padY * 2);
    return { x, y, v };
  });
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${H - padY} L${pts[0].x.toFixed(1)},${H - padY} Z`;
  const dots = pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 3}" fill="${i === pts.length - 1 ? '#C28E3B' : '#1F5C4D'}"/><text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" class="svg-tiny">${Math.round(p.v)}</text>`).join("");
  const labels = hist.map((h, i) => {
    const x = padX + (i / Math.max(1, hist.length - 1)) * (W - padX * 2);
    const lab = h.monthOffset === 0 ? "本月" : `${h.monthOffset}月`;
    return `<text x="${x.toFixed(1)}" y="127" text-anchor="middle" class="svg-tiny">${lab}</text>`;
  }).join("");
  return `<svg id="price-history-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${listing.title} 近6个月价格走势">
    <defs><linearGradient id="pg-${listing.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1F5C4D" stop-opacity="0.24"/><stop offset="100%" stop-color="#1F5C4D" stop-opacity="0.01"/></linearGradient></defs>
    <path d="${area}" fill="url(#pg-${listing.id})"/>
    <path d="${line}" fill="none" stroke="#1F5C4D" stroke-width="2.5" stroke-linecap="round"/>
    ${dots}${labels}
  </svg>`;
}

export function mortgageCurveChart(calcRes, totalPriceWan) {
  const curve = calcRes.curve;
  const maxRem = totalPriceWan || Math.max(...curve.map((p) => p.remainingWan), 1);
  const W = 640, H = 250, left = 56, right = 24, top = 22, bottom = 38;
  const maxM = Math.max(...curve.map((p) => p.month), 12);
  const pts = curve.map((p) => {
    const x = left + (p.month / maxM) * (W - left - right);
    const y = top + (1 - p.remainingWan / maxRem) * (H - top - bottom);
    return { x, y, ...p };
  });
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${path} L${pts[pts.length - 1].x.toFixed(1)},${H - bottom} L${pts[0].x.toFixed(1)},${H - bottom} Z`;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = top + t * (H - top - bottom);
    const val = maxRem * (1 - t);
    return `<line x1="${left}" y1="${y}" x2="${W - right}" y2="${y}" stroke="#EAE6DC" stroke-dasharray="3 4"/>
      <text x="${left - 8}" y="${y + 4}" text-anchor="end" class="svg-tiny">${Math.round(val)}万</text>`;
  }).join("");
  const yearMarks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const x = left + t * (W - left - right);
    return `<text x="${x.toFixed(1)}" y="${H - 12}" text-anchor="middle" class="svg-tiny">${Math.round((maxM / 12) * t)}年</text>`;
  }).join("");
  return `<svg id="mortgage-curve-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="贷款剩余本金曲线">
    <defs><linearGradient id="mg-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#C28E3B" stop-opacity="0.3"/><stop offset="100%" stop-color="#C28E3B" stop-opacity="0.02"/></linearGradient></defs>
    ${grid}
    <path d="${area}" fill="url(#mg-grad)"/>
    <path d="${path}" fill="none" stroke="#B07828" stroke-width="3" stroke-linecap="round"/>
    ${yearMarks}
  </svg>`;
}

export { NS, fmtWan };
