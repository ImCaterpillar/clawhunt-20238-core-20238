// charts.js — 原生内联 SVG 图表：城区均价横向柱状图、状态分布环形图、价格-面积散点图
const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text = '') {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text) node.textContent = text;
  return node;
}

export function renderDistrictBar(container, rows, onPickDistrict) {
  container.innerHTML = '';
  const districts = ['滨江区', '西湖区', '拱墅区', '上城区', '余杭区', '萧山区'];
  const data = districts.map(d => {
    const items = rows.filter(r => r.district === d);
    const sale = items.filter(r => r.biz_type !== 'rent');
    const avg = sale.length ? Math.round(sale.reduce((s, r) => s + r.unit_price, 0) / sale.length) : 0;
    return { d, avg, count: items.length };
  });
  const max = Math.max(...data.map(x => x.avg), 1);
  const W = 560, rowH = 30, padL = 64, padR = 78;
  const svg = el('svg', { viewBox: `0 0 ${W} ${data.length * rowH + 18}`, class: 'chart-svg', role: 'img', 'aria-label': '城区挂牌均价柱状图' });
  data.forEach((item, i) => {
    const y = i * rowH + 8;
    const bw = item.avg ? Math.max(12, (item.avg / max) * (W - padL - padR)) : 4;
    svg.appendChild(el('text', { x: padL - 10, y: y + 15, 'text-anchor': 'end', class: 'chart-label' }, item.d));
    const bg = el('rect', { x: padL, y: y + 3, width: W - padL - padR, height: 18, rx: 5, fill: '#F2EFE7' });
    svg.appendChild(bg);
    const bar = el('rect', {
      x: padL, y: y + 3, width: bw, height: 18, rx: 5,
      fill: item.count ? 'url(#barGrad)' : '#DDD6C7', class: 'bar-rect', 'data-district': item.d,
    });
    bar.addEventListener('click', () => onPickDistrict && onPickDistrict(item.d));
    svg.appendChild(bar);
    svg.appendChild(el('text', { x: padL + bw + 8, y: y + 16, class: 'chart-value' }, item.avg ? `¥${item.avg.toLocaleString()}` : '—'));
  });
  const defs = el('defs');
  const lg = el('linearGradient', { id: 'barGrad', x1: 0, y1: 0, x2: 1, y2: 0 });
  lg.appendChild(el('stop', { offset: '0%', 'stop-color': '#1E4D3B' }));
  lg.appendChild(el('stop', { offset: '100%', 'stop-color': '#5E9A7E' }));
  defs.appendChild(lg);
  svg.prepend(defs);
  container.appendChild(svg);
}

export function renderStatusDonut(container, rows, onPickStatus) {
  container.innerHTML = '';
  const cats = [
    { key: 'active', label: '在架', color: '#2E7D5B' },
    { key: 'negotiating', label: '洽谈', color: '#C58B3C' },
    { key: 'contracted', label: '签约', color: '#4A6FA5' },
    { key: 'archived', label: '归档', color: '#B6B0A2' },
  ];
  const counts = cats.map(c => ({ ...c, n: rows.filter(r => r.status === c.key).length }));
  const total = counts.reduce((s, c) => s + c.n, 0) || 1;
  const wrap = document.createElement('div');
  wrap.className = 'donut-layout';
  const svg = el('svg', { viewBox: '0 0 180 180', class: 'donut-svg' });
  const cx = 90, cy = 90, r = 62, circ = 2 * Math.PI * r;
  let offset = 0;
  counts.forEach(c => {
    if (!c.n) return;
    const len = (c.n / total) * circ;
    const seg = el('circle', {
      cx, cy, r, fill: 'none', stroke: c.color, 'stroke-width': 24,
      'stroke-dasharray': `${Math.max(0, len - 2)} ${circ}`, 'stroke-dashoffset': -offset,
      class: 'donut-seg', 'data-status': c.key,
    });
    seg.style.transform = 'rotate(-90deg)';
    seg.style.transformOrigin = '90px 90px';
    seg.addEventListener('click', () => onPickStatus && onPickStatus(c.key));
    svg.appendChild(seg);
    offset += len;
  });
  svg.appendChild(el('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', class: 'donut-num' }, String(total)));
  svg.appendChild(el('text', { x: cx, y: cy + 20, 'text-anchor': 'middle', class: 'donut-sub' }, '筛选房源'));
  wrap.appendChild(svg);
  const legend = document.createElement('div');
  legend.className = 'donut-legend';
  legend.innerHTML = counts.map(c =>
    `<div class="legend-row" data-status="${c.key}"><span class="legend-dot" style="background:${c.color}"></span><span>${c.label}</span><strong>${c.n}</strong><em>${Math.round(c.n / total * 100)}%</em></div>`
  ).join('');
  wrap.appendChild(legend);
  container.appendChild(wrap);
}

export function renderScatter(container, rows, onOpen) {
  container.innerHTML = '';
  const W = 540, H = 236, L = 48, R = 20, T = 18, B = 34;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg scatter-svg' });
  const pts = rows.slice(0, 48);
  const maxA = Math.max(...pts.map(p => p.area_sqm), 100) * 1.08;
  const maxP = Math.max(...pts.filter(p => p.biz_type !== 'rent').map(p => p.price_wan), 200) * 1.12;
  for (let i = 0; i <= 4; i++) {
    const y = T + (H - T - B) * i / 4;
    svg.appendChild(el('line', { x1: L, y1: y, x2: W - R, y2: y, stroke: '#ECE7DC', 'stroke-width': 1 }));
    svg.appendChild(el('text', { x: L - 6, y: y + 4, 'text-anchor': 'end', class: 'chart-tick' }, `${Math.round(maxP * (4 - i) / 4)}万`));
  }
  pts.forEach(p => {
    const x = L + (Math.min(p.area_sqm, maxA) / maxA) * (W - L - R);
    let y;
    let color;
    if (p.biz_type === 'rent') {
      y = H - B - (p.area_sqm / maxA) * (H - T - B) * 0.32 - 8;
      color = '#4A6FA5';
    } else {
      y = H - B - (p.price_wan / maxP) * (H - T - B);
      color = p.isFav ? '#C58B3C' : '#1E4D3B';
    }
    const c = el('circle', {
      cx: x.toFixed(1), cy: y.toFixed(1), r: p.isFav ? 6.5 : 5,
      fill: color, 'fill-opacity': 0.78, stroke: '#fff', 'stroke-width': 1.5,
      class: 'scatter-dot', 'data-id': p.id,
    });
    const title = el('title', {}, `${p.id} ${p.title} ${p.price_unit_label}`);
    c.appendChild(title);
    c.addEventListener('click', () => onOpen && onOpen(p.id));
    svg.appendChild(c);
  });
  svg.appendChild(el('text', { x: (L + W - R) / 2, y: H - 6, 'text-anchor': 'middle', class: 'chart-tick' }, '建筑面积（㎡）'));
  container.appendChild(svg);
}
