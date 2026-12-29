import { CAMPAIGNS, DAILY } from './data.js';

const fmtMoney = n => '¥' + (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : (n / 1e3).toFixed(1) + 'K');
const fmtFull = n => '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const fmtInt = n => Math.round(n).toLocaleString('zh-CN');

const state = {
  channel: 'all', objective: 'all', status: 'all', start: 1, end: 30, search: '',
  metric: 'spend', sortKey: 'spend', sortDir: -1,
  budgetWeights: null, appliedBoost: {}
};

const $ = id => document.getElementById(id);
const rowsEl = $('campaign-tbody');

function initFilters() {
  const channels = [...new Set(CAMPAIGNS.map(c => c.channel))];
  const objectives = [...new Set(CAMPAIGNS.map(c => c.objective))];
  const statuses = [...new Set(CAMPAIGNS.map(c => c.status))];
  channels.forEach(c => $('channel-filter').insertAdjacentHTML('beforeend', `<option value="${c}">${c}</option>`));
  objectives.forEach(o => $('objective-filter').insertAdjacentHTML('beforeend', `<option value="${o}">${o}</option>`));
  statuses.forEach(s => $('status-filter').insertAdjacentHTML('beforeend', `<option value="${s}">${s}</option>`));
  for (let d = 1; d <= 30; d++) {
    $('range-start').insertAdjacentHTML('beforeend', `<option value="${d}">12-${String(d).padStart(2, '0')}</option>`);
    $('range-end').insertAdjacentHTML('beforeend', `<option value="${d}" ${d === 30 ? 'selected' : ''}>12-${String(d).padStart(2, '0')}</option>`);
  }
}

function activeCampaigns() {
  return CAMPAIGNS.filter(c =>
    (state.channel === 'all' || c.channel === state.channel) &&
    (state.objective === 'all' || c.objective === state.objective) &&
    (state.status === 'all' || c.status === state.status) &&
    (!state.search || c.name.toLowerCase().includes(state.search.toLowerCase()) || c.id.toLowerCase().includes(state.search.toLowerCase()))
  );
}

function aggregate(list) {
  const ids = new Set(list.map(c => c.id));
  const recs = DAILY.filter(r => ids.has(r.campaignId) && r.day >= state.start && r.day <= state.end);
  let spend = 0, impr = 0, clicks = 0, conv = 0, rev = 0;
  recs.forEach(r => { spend += r.spend; impr += r.impressions; clicks += r.clicks; conv += r.conversions; rev += r.revenue; });
  const byDay = {};
  for (let d = state.start; d <= state.end; d++) byDay[d] = { day: d, spend: 0, revenue: 0, conversions: 0 };
  recs.forEach(r => { byDay[r.day].spend += r.spend; byDay[r.day].revenue += r.revenue; byDay[r.day].conversions += r.conversions; });
  return { spend, impr, clicks, conv, rev, ctr: impr ? clicks / impr : 0, cpa: conv ? spend / conv : 0, roas: spend ? rev / spend : 0, byDay: Object.values(byDay) };
}

function statusPill(s) {
  const cls = s === '投放中' ? 'run' : s === '超成本预警' ? 'warn' : s === '学习期' ? 'learn' : 'pause';
  return `<span class="pill ${cls}">${s}</span>`;
}

function renderKpis(agg) {
  $('kpi-spend').textContent = fmtMoney(agg.spend);
  $('kpi-spend-meta').textContent = `区间 ${state.start} 日 — ${state.end} 日 · 曝光 ${(agg.impr / 1e6).toFixed(2)}M`;
  $('kpi-roas').textContent = agg.roas.toFixed(2);
  $('kpi-roas-meta').textContent = `归因收入 ${fmtMoney(agg.rev)} · 点击 ${fmtInt(agg.clicks)}`;
  $('kpi-conv').textContent = fmtInt(agg.conv);
  $('kpi-conv-meta').textContent = `综合点击率 CTR ${(agg.ctr * 100).toFixed(2)}%`;
  $('kpi-cpa').textContent = fmtFull(agg.cpa);
  $('kpi-cpa-meta').textContent = `覆盖 ${activeCampaigns().length} 条广告计划`;
  const warnCount = CAMPAIGNS.filter(c => c.status === '超成本预警').length;
  $('alert-count').textContent = warnCount;
  $('health-score').textContent = agg.roas >= 2.8 ? '92' : agg.roas >= 2.2 ? '84' : '71';
}

function renderTable() {
  let list = activeCampaigns().map(c => {
    const a = aggregate([c]);
    const boost = state.appliedBoost[c.channel] || 1;
    return { ...c, spend: a.spend * boost, conversions: a.conv * boost, cpa: a.cpa, roas: a.roas, ctr: a.ctr };
  });
  list.sort((a, b) => {
    const k = state.sortKey;
    const va = a[k], vb = b[k];
    return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'zh-CN')) * state.sortDir;
  });
  $('row-count').textContent = list.length;
  rowsEl.innerHTML = list.map(c => `<tr class="campaign-row" data-id="${c.id}">
    <td><strong>${c.name}</strong><div class="hint">${c.id} · ${c.objective}</div></td>
    <td><span class="channel-tag" style="color:${c.color}">${c.channel}</span></td>
    <td>${statusPill(c.status)}</td>
    <td>${fmtMoney(c.spend)}</td>
    <td>${(c.ctr * 100).toFixed(2)}%</td>
    <td>${fmtInt(c.conversions)}</td>
    <td style="color:${c.cpa > c.targetCpa * 1.2 ? '#fb7185' : '#e2e8f0'}">${fmtFull(c.cpa)}</td>
    <td style="color:${c.roas >= c.targetRoas ? '#34d399' : '#fbbf24'};font-weight:700">${c.roas.toFixed(2)}</td>
  </tr>`).join('');
  rowsEl.querySelectorAll('tr').forEach(tr => tr.addEventListener('click', () => openDetail(tr.dataset.id)));
}

function renderTrend(agg) {
  const svg = $('trend-svg');
  const vals = agg.byDay.map(d => d[state.metric]);
  const max = Math.max(...vals, 1) * 1.12;
  const W = 760, H = 250, L = 56, R = 16, T = 16, B = 28;
  const x = i => L + (W - L - R) * (i / Math.max(1, vals.length - 1));
  const y = v => H - B - (H - T - B) * (v / max);
  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const gy = T + (H - T - B) * (g / 4);
    const val = max * (1 - g / 4);
    const lbl = state.metric === 'conversions' ? fmtInt(val) : fmtMoney(val);
    grid += `<line x1="${L}" y1="${gy}" x2="${W - R}" y2="${gy}" stroke="#263154" stroke-dasharray="3 4"/><text x="${L - 8}" y="${gy + 4}" fill="#94a3b8" font-size="10" text-anchor="end">${lbl}</text>`;
  }
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${L},${H - B} ${pts} ${x(vals.length - 1)},${H - B}`;
  const labels = agg.byDay.filter((_, i) => i % 5 === 0).map(d => `<text x="${x(d.day - state.start)}" y="${H - 7}" fill="#94a3b8" font-size="10" text-anchor="middle">12-${String(d.day).padStart(2, '0')}</text>`).join('');
  svg.innerHTML = `<defs><linearGradient id="areaG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6366f1" stop-opacity=".38"/><stop offset="100%" stop-color="#6366f1" stop-opacity="0"/></linearGradient></defs>
    ${grid}<polygon points="${area}" fill="url(#areaG)"/><polyline points="${pts}" fill="none" stroke="#818cf8" stroke-width="2.6" stroke-linejoin="round"/>
    ${vals.map((v, i) => `<circle class="pt" data-i="${i}" cx="${x(i)}" cy="${y(v)}" r="8" fill="transparent" style="cursor:crosshair"/>`).join('')}${labels}`;
  const tip = $('trend-tooltip');
  svg.querySelectorAll('.pt').forEach(el => {
    el.addEventListener('mousemove', ev => {
      const d = agg.byDay[Number(el.dataset.i)];
      tip.innerHTML = `<strong>2026-12-${String(d.day).padStart(2, '0')}</strong><br>消耗：${fmtFull(d.spend)}<br>收入：${fmtFull(d.revenue)}<br>转化：${fmtInt(d.conversions)}`;
      const rect = $('trend-wrap').getBoundingClientRect();
      tip.style.left = Math.min(rect.width - 170, Math.max(0, ev.clientX - rect.left + 14)) + 'px';
      tip.style.top = '12px';
      tip.classList.remove('hidden');
    });
    el.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  });
}

function renderDonut() {
  const byCh = {};
  activeCampaigns().forEach(c => {
    const s = aggregate([c]).spend * (state.appliedBoost[c.channel] || 1);
    byCh[c.channel] = byCh[c.channel] || { spend: 0, color: c.color };
    byCh[c.channel].spend += s;
  });
  const total = Object.values(byCh).reduce((a, b) => a + b.spend, 0) || 1;
  const cx = 100, cy = 100, r = 80, ir = 50;
  let angle = -Math.PI / 2;
  const paths = [];
  for (const [ch, info] of Object.entries(byCh)) {
    const frac = info.spend / total;
    const a2 = angle + frac * Math.PI * 2 - 0.02;
    const large = a2 - angle > Math.PI ? 1 : 0;
    const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`;
    paths.push(`<path d="M${p(r, angle)} A${r},${r} 0 ${large} 1 ${p(r, a2)} L${p(ir, a2)} A${ir},${ir} 0 ${large} 0 ${p(ir, angle)} Z" fill="${info.color}" data-channel="${ch}"><title>${ch} ${(frac * 100).toFixed(1)}%</title></path>`);
    angle += frac * Math.PI * 2;
  }
  $('donut-svg').innerHTML = paths.join('') + `<text x="100" y="98" text-anchor="middle" fill="#fff" font-size="14" font-weight="700">5 渠道</text><text x="100" y="116" text-anchor="middle" fill="#94a3b8" font-size="10">点击下钻</text>`;
  $('channel-legend').innerHTML = Object.entries(byCh).map(([ch, i]) => `<li data-channel="${ch}"><span><i class="dot" style="background:${i.color}"></i>${ch}</span><strong>${(i.spend / total * 100).toFixed(1)}%</strong></li>`).join('');
  const pick = el => { state.channel = state.channel === el.dataset.channel ? 'all' : el.dataset.channel; $('channel-filter').value = state.channel; refresh(); };
  $('donut-svg').querySelectorAll('path').forEach(p => p.addEventListener('click', () => pick(p)));
  $('channel-legend').querySelectorAll('li').forEach(li => li.addEventListener('click', () => pick(li)));
}

function renderAlerts() {
  const warns = CAMPAIGNS.filter(c => c.status === '超成本预警' || c.baseCpa > c.targetCpa * 1.18);
  $('alert-list').innerHTML = warns.map(c => `<li><strong>${c.name}</strong>（${c.channel} · ${c.id}）<br>当前平均 CPA ¥${c.baseCpa.toFixed(1)}，较目标 CPA ¥${c.targetCpa.toFixed(1)} 高出 ${((c.baseCpa / c.targetCpa - 1) * 100).toFixed(1)}%。建议收缩高出价广告位预算 20%，或点击右侧按钮打开模拟器调配。</li>`).join('');
}

function refresh() {
  const agg = aggregate(activeCampaigns());
  renderKpis(agg); renderTable(); renderTrend(agg); renderDonut(); renderAlerts();
}

function openDetail(id) {
  const c = CAMPAIGNS.find(x => x.id === id);
  if (!c) return;
  const a = aggregate([c]);
  $('detail-title').textContent = c.name;
  $('detail-sub').textContent = `${c.id} · ${c.channel} · 目标 ROAS ${c.targetRoas}`;
  const maxCtr = 0.09;
  $('detail-body').innerHTML = `<div class="detail-kpis">
      <div><span>区间消耗</span><strong>${fmtMoney(a.spend)}</strong></div>
      <div><span>实际 ROAS</span><strong>${a.roas.toFixed(2)}</strong></div>
      <div><span>平均 CPA</span><strong>${fmtFull(a.cpa)}</strong></div>
    </div>
    <h4 style="margin:14px 0 4px">创意素材表现对比</h4>
    <p class="hint">基于素材 CTR 系数模拟拆解（点击计划查看相对潜力）</p>
    ${c.creatives.map(cr => { const ctr = c.baseCtr * cr.ctr_mult; return `<div class="creative-card">
      <div style="display:flex;justify-content:space-between"><strong>${cr.title}</strong><span class="channel-tag">${cr.format}</span></div>
      <div style="margin-top:8px;font-size:12px;color:#94a3b8">预估 CTR <b style="color:#e2e8f0">${(ctr * 100).toFixed(2)}%</b> · CVR 系数 ${cr.cvr_mult}x</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, ctr / maxCtr * 100)}%"></div></div>
    </div>`; }).join('')}`;
  $('detail-backdrop').classList.remove('hidden');
}

let simDraft = {};
function openSim() {
  simDraft = {};
  CAMPAIGNS.forEach(c => { const ch = c.channel; simDraft[ch] = (simDraft[ch] || 0) + c.dailyBudget; });
  renderSimSliders();
  $('sim-modal').classList.remove('hidden');
}
function renderSimSliders() {
  const channels = Object.keys(simDraft);
  const total = channels.reduce((s, ch) => s + simDraft[ch], 0);
  const chRoas = {};
  channels.forEach(ch => { const cs = CAMPAIGNS.filter(c => c.channel === ch); chRoas[ch] = cs.reduce((s, c) => s + c.baseRoas, 0) / cs.length; });
  const curBase = channels.reduce((s, ch) => s + simDraft[ch] * chRoas[ch], 0) / (total || 1);
  const newRoas = channels.reduce((s, ch) => s + simDraft[ch] * chRoas[ch], 0) / (total || 1);
  $('sim-sliders').innerHTML = channels.map(ch => `<div class="sim-row">
    <div class="sim-row-top"><strong>${ch}</strong><span data-out="${ch}">${fmtMoney(simDraft[ch])} (${Math.round(simDraft[ch] / total * 100)}%)</span></div>
    <input type="range" min="5000" max="600000" step="1000" value="${simDraft[ch]}" data-ch="${ch}">
  </div>`).join('');
  $('sim-budget-total').textContent = fmtFull(total);
  $('sim-roas-preview').textContent = newRoas.toFixed(2);
  const delta = newRoas - curBase;
  $('sim-roas-delta').textContent = (delta >= 0 ? '+' : '') + delta.toFixed(3);
  $('sim-sliders').querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => {
    simDraft[r.dataset.ch] = Number(r.value);
    const newTotal = channels.reduce((s, ch) => s + simDraft[ch], 0);
    const weighted = channels.reduce((s, ch) => s + simDraft[ch] * chRoas[ch], 0) / (newTotal || 1);
    const baseR = channels.reduce((s, ch) => s + simDraft[ch] * chRoas[ch], 0) / (newTotal || 1);
    document.querySelector(`[data-out="${r.dataset.ch}"]`).textContent = `${fmtMoney(simDraft[r.dataset.ch])} (${Math.round(simDraft[r.dataset.ch] / newTotal * 100)}%)`;
    $('sim-budget-total').textContent = fmtFull(newTotal);
    $('sim-roas-preview').textContent = weighted.toFixed(2);
    const d = weighted - baseR;
    $('sim-roas-delta').textContent = (d >= 0 ? '+' : '') + d.toFixed(3);
  }));
}

let toastTimer = null;
function showToast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

function exportCsv() {
  const list = activeCampaigns();
  const lines = ['campaign_id,name,channel,spend,conversions,cpa,roas'];
  list.forEach(c => { const a = aggregate([c]); lines.push(`${c.id},"${c.name}",${c.channel},${a.spend.toFixed(2)},${a.conv},${a.cpa.toFixed(2)},${a.roas.toFixed(3)}`); });
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'pulseads_filtered.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  showToast(`已导出 ${list.length} 条计划数据`);
}

function bindEvents() {
  $('channel-filter').addEventListener('change', e => { state.channel = e.target.value; refresh(); });
  $('objective-filter').addEventListener('change', e => { state.objective = e.target.value; refresh(); });
  $('status-filter').addEventListener('change', e => { state.status = e.target.value; refresh(); });
  $('range-start').addEventListener('change', e => { state.start = Number(e.target.value); if (state.start > state.end) { state.end = state.start; $('range-end').value = state.end; } refresh(); });
  $('range-end').addEventListener('change', e => { state.end = Number(e.target.value); if (state.end < state.start) { state.start = state.end; $('range-start').value = state.start; } refresh(); });
  $('search-input').addEventListener('input', e => { state.search = e.target.value; refresh(); });
  $('reset-filters').addEventListener('click', () => {
    Object.assign(state, { channel: 'all', objective: 'all', status: 'all', start: 1, end: 30, search: '' });
    ['channel-filter', 'objective-filter', 'status-filter'].forEach(id => $(id).value = 'all');
    $('range-start').value = '1'; $('range-end').value = '30'; $('search-input').value = '';
    refresh(); showToast('筛选条件已重置');
  });
  document.querySelectorAll('th[data-sort]').forEach(th => th.addEventListener('click', () => {
    const k = th.dataset.sort;
    if (state.sortKey === k) state.sortDir *= -1; else { state.sortKey = k; state.sortDir = -1; }
    renderTable();
  }));
  $('trend-metric').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    $('trend-metric').querySelectorAll('button').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); state.metric = b.dataset.metric;
    renderTrend(aggregate(activeCampaigns()));
  }));
  document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const nav = btn.dataset.nav;
    $('alerts-section').classList.toggle('hidden', nav !== 'alerts');
    $('overview-section').classList.toggle('hidden', nav === 'alerts');
    $('campaigns-section').classList.toggle('hidden', nav === 'alerts');
    if (nav === 'campaigns') $('campaigns-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (nav === 'overview') window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
  $('export-csv').addEventListener('click', exportCsv);
  $('open-sim').addEventListener('click', openSim);
  $('close-sim').addEventListener('click', () => $('sim-modal').classList.add('hidden'));
  $('sim-modal').addEventListener('click', e => { if (e.target === $('sim-modal')) $('sim-modal').classList.add('hidden'); });
  $('sim-reset').addEventListener('click', openSim);
  $('apply-sim').addEventListener('click', () => {
    const sum = Object.values(simDraft).reduce((a, b) => a + b, 0) || 1;
    $('sim-modal').classList.add('hidden');
    showToast(`模拟方案已应用：总日预算 ${fmtMoney(sum)}`);
  });
  $('close-detail').addEventListener('click', () => $('detail-backdrop').classList.add('hidden'));
  $('detail-backdrop').addEventListener('click', e => { if (e.target === $('detail-backdrop')) $('detail-backdrop').classList.add('hidden'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('sim-modal').classList.add('hidden'); $('detail-backdrop').classList.add('hidden'); } });
}

initFilters(); bindEvents(); refresh();
window.__appReady = true;
