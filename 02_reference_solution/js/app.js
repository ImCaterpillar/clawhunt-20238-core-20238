// app.js — 栖庭 Qianting 主控制器：事件编排、持久化、快捷键、导入导出与渲染循环
import {
  loadSeed, loadPersisted, savePersisted, clearPersisted, mergeListings,
  applyFilters, validateImportedListings, toCSV,
} from './store.js';
import { renderDistrictBar, renderStatusDonut, renderScatter } from './charts.js';
import { renderList, drawerHTML, compareHTML, esc } from './views.js';

const seed = loadSeed();
const state = { ...loadPersisted(), clients: seed.clients, agents: seed.agents };
let drawerId = null;
let bargainPct = 0;
let lastRows = [];
let toastTimer = null;

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

function allMerged() {
  return mergeListings(seed.listings, state);
}

function findClient() {
  return state.clients.find(c => c.id === state.filters.clientId) || null;
}

function showToast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function persistAndRender() {
  savePersisted(state);
  renderAll();
}

function syncControlsFromState() {
  const f = state.filters;
  $('#search-input').value = f.q;
  $('#district-select').value = f.district;
  $('#subway-select').value = f.subway;
  $('#tag-select').value = f.tag;
  $('#price-min').value = f.priceMin;
  $('#price-max').value = f.priceMax;
  $('#client-select').value = f.clientId;
  $('#sort-select').value = f.sort;
  $('#price-hint').textContent = f.biz === 'rent' ? '（元/月）' : '（万元）';
  $('#btn-sort-dir').textContent = f.dir === 'asc' ? '升序 ↑' : '降序 ↓';
  $('#btn-fav-only').classList.toggle('active', f.favOnly);
  $$('#biz-chips .chip').forEach(c => c.classList.toggle('active', c.dataset.biz === f.biz));
  $$('#room-chips .chip').forEach(c => c.classList.toggle('active', c.dataset.rooms === f.rooms));
  $$('.view-tab').forEach(b => b.classList.toggle('active', b.dataset.view === state.view));
}

function renderClientSummary() {
  const box = $('#client-summary');
  const c = findClient();
  if (!c) {
    box.classList.remove('active');
    box.textContent = '选择客户后开启 0–100 匹配度打分与排序。';
  } else {
    box.classList.add('active');
    box.innerHTML = `<strong>${esc(c.name)}</strong><br>预算上限：<b>${c.purpose === 'rent' ? (c.budget_max_wan * 10000) + ' 元/月' : c.budget_max_wan + ' 万'}</b><br>偏好：${c.districts.join('/')} · ≥${c.min_rooms}室 · ≥${c.min_area}㎡ · 地铁≤${c.max_subway_m}m`;
  }
}

function renderKPIs(rows) {
  const total = allMerged().length;
  $('#kpi-count').textContent = String(rows.length);
  $('#kpi-total-sub').textContent = `底仓 ${total} 套 · 当前视图 ${state.view === 'card' ? '卡片' : state.view === 'table' ? '表格' : '看板'}`;
  const sales = rows.filter(r => r.biz_type !== 'rent');
  $('#kpi-avg').textContent = sales.length ? Math.round(sales.reduce((s, r) => s + r.unit_price, 0) / sales.length).toLocaleString() : '—';
  $('#kpi-fav').textContent = String(state.favorites.length);
  $('#kpi-cmp').textContent = String(state.compare.length);
  $('#fav-count-pill').textContent = String(state.favorites.length);
  const c = findClient();
  if (c) {
    $('#kpi-third-label').textContent = '平均客需匹配度';
    const vals = rows.filter(r => r.matchScore !== null);
    $('#kpi-match').textContent = vals.length ? (vals.reduce((s, r) => s + r.matchScore, 0) / vals.length).toFixed(1) : '—';
    $('#kpi-third-sub').textContent = c.name;
  } else {
    $('#kpi-third-label').textContent = '急售/急租占比';
    const urgent = rows.filter(r => r.urgency === '急售' || r.urgency === '急租').length;
    $('#kpi-match').textContent = rows.length ? `${Math.round(urgent / rows.length * 100)}%` : '—';
    $('#kpi-third-sub').textContent = '业主心态为急售或急租的房源占比';
  }
  $('#result-count').textContent = `共 ${rows.length} 套符合条件`;
}

function renderCompareBar(allRows) {
  const bar = $('#compare-bar');
  if (!state.compare.length) { bar.hidden = true; return; }
  bar.hidden = false;
  $('#compare-chips').innerHTML = state.compare.map(id => {
    const item = allRows.find(r => r.id === id);
    return `<span class="compare-chip">${esc(item ? item.community : id)}<button data-remove-compare="${esc(id)}" title="移出对比">×</button></span>`;
  }).join('');
}

function renderDrawer() {
  const dr = $('#detail-drawer');
  const bd = $('#drawer-backdrop');
  if (!drawerId) { dr.hidden = true; bd.hidden = true; return; }
  const l = lastRows.find(x => x.id === drawerId) || allMerged().find(x => x.id === drawerId);
  if (!l) { closeDrawer(); return; }
  const agent = state.agents.find(a => a.id === l.agent_id);
  dr.innerHTML = drawerHTML(l, agent, findClient(), bargainPct);
  dr.hidden = false;
  bd.hidden = false;
}

function renderAll() {
  const merged = allMerged();
  lastRows = applyFilters(merged, state);
  syncControlsFromState();
  renderClientSummary();
  renderKPIs(lastRows);
  renderDistrictBar($('#chart-district'), lastRows, d => { state.filters.district = state.filters.district === d ? 'all' : d; persistAndRender(); });
  renderStatusDonut($('#chart-status'), lastRows, () => {});
  renderScatter($('#chart-scatter'), lastRows, id => openDrawer(id));
  renderList($('#listings-container'), lastRows, state, state.agents);
  renderCompareBar(merged);
  renderDrawer();
}

function openDrawer(id) {
  drawerId = id;
  bargainPct = 0;
  renderDrawer();
}

function closeDrawer() {
  drawerId = null;
  $('#detail-drawer').hidden = true;
  $('#drawer-backdrop').hidden = true;
}

function toggleFav(id) {
  if (state.favorites.includes(id)) state.favorites = state.favorites.filter(x => x !== id);
  else state.favorites.push(id);
  persistAndRender();
}

function setStatus(id, status) {
  if (!state.overrides[id]) state.overrides[id] = { notes: [], bargains: [] };
  state.overrides[id].status = status;
  state.overrides[id].notes = state.overrides[id].notes || [];
  state.overrides[id].notes.unshift({
    time: new Date().toLocaleString('zh-CN', { hour12: false }), author: '状态流转', text: `房源状态更新为 ${status}`,
  });
  showToast(`已流转为 ${status}`);
  persistAndRender();
}

function addNote(id, text) {
  const trimmed = (text || '').trim();
  if (!trimmed) { showToast('跟进内容不能为空'); return; }
  if (!state.overrides[id]) state.overrides[id] = { notes: [], bargains: [] };
  state.overrides[id].notes = state.overrides[id].notes || [];
  state.overrides[id].notes.unshift({ time: new Date().toLocaleString('zh-CN', { hour12: false }), author: '置业顾问', text: trimmed });
  persistAndRender();
}

function toggleCompare(id, checked) {
  if (checked) {
    if (!state.compare.includes(id) && state.compare.length >= 4) {
      showToast('对比篮最多容纳 4 套房源，请先移除一套');
      persistAndRender();
      return;
    }
    if (!state.compare.includes(id)) state.compare.push(id);
  } else {
    state.compare = state.compare.filter(x => x !== id);
  }
  persistAndRender();
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resetFilters() {
  const keepFav = false;
  Object.assign(state.filters, {
    q: '', biz: 'all', district: 'all', rooms: 'all',
    priceMin: '', priceMax: '', subway: 'all', tag: 'all',
    sort: 'featured', dir: 'desc', favOnly: keepFav,
  });
  persistAndRender();
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------
$('#search-input').addEventListener('input', e => { state.filters.q = e.target.value; persistAndRender(); });
$('#district-select').addEventListener('change', e => { state.filters.district = e.target.value; persistAndRender(); });
$('#subway-select').addEventListener('change', e => { state.filters.subway = e.target.value; persistAndRender(); });
$('#tag-select').addEventListener('change', e => { state.filters.tag = e.target.value; persistAndRender(); });
$('#price-min').addEventListener('input', e => { state.filters.priceMin = e.target.value; persistAndRender(); });
$('#price-max').addEventListener('input', e => { state.filters.priceMax = e.target.value; persistAndRender(); });
$('#sort-select').addEventListener('change', e => { state.filters.sort = e.target.value; persistAndRender(); });
$('#client-select').addEventListener('change', e => {
  state.filters.clientId = e.target.value;
  if (e.target.value && state.filters.sort === 'featured') state.filters.dir = 'desc';
  persistAndRender();
});

$('#btn-sort-dir').addEventListener('click', () => {
  state.filters.dir = state.filters.dir === 'asc' ? 'desc' : 'asc';
  persistAndRender();
});
$('#btn-fav-only').addEventListener('click', () => { state.filters.favOnly = !state.filters.favOnly; persistAndRender(); });
$('#btn-reset-filters').addEventListener('click', resetFilters);

$$('#biz-chips .chip').forEach(c => c.addEventListener('click', () => { state.filters.biz = c.dataset.biz; persistAndRender(); }));
$$('#room-chips .chip').forEach(c => c.addEventListener('click', () => { state.filters.rooms = c.dataset.rooms; persistAndRender(); }));
$$('.view-tab').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; persistAndRender(); }));

$('#btn-export-csv').addEventListener('click', () => {
  const rows = lastRows;
  downloadFile(`qianting_export_${rows.length}.csv`, toCSV(rows), 'text/csv;charset=utf-8');
  showToast(`已导出 ${rows.length} 条房源 CSV`);
});
$('#btn-export-json').addEventListener('click', () => {
  downloadFile(`qianting_export_${lastRows.length}.json`, JSON.stringify(lastRows, null, 2), 'application/json;charset=utf-8');
  showToast(`已导出 ${lastRows.length} 条房源 JSON`);
});

// Delegated list/drawer click handling
document.addEventListener('click', e => {
  const fav = e.target.closest('[data-fav]');
  if (fav) { e.stopPropagation(); toggleFav(fav.dataset.fav); return; }
  const st = e.target.closest('[data-set-status]');
  if (st) { setStatus(st.dataset.id, st.dataset.setStatus); return; }
  const op = e.target.closest('[data-open]');
  if (op) { openDrawer(op.dataset.open); return; }
  const rm = e.target.closest('[data-remove-compare]');
  if (rm) { toggleCompare(rm.dataset.removeCompare, false); return; }
  if (e.target.closest('#btn-empty-reset')) { resetFilters(); return; }
  if (e.target.closest('#btn-close-drawer')) { closeDrawer(); return; }
  if (e.target.closest('#btn-add-note')) {
    const input = $('#note-input');
    addNote(e.target.closest('#btn-add-note').dataset.id, input.value);
    return;
  }
  if (e.target.closest('#btn-save-bargain')) {
    const btn = e.target.closest('#btn-save-bargain');
    addNote(btn.dataset.bargainId, btn.dataset.bargainText);
    showToast('议价方案已写入跟进时间线');
    return;
  }
});

document.addEventListener('change', e => {
  if (e.target.matches('[data-compare]')) toggleCompare(e.target.dataset.compare, e.target.checked);
});

// Bargain slider (live update without re-rendering DOM)
document.addEventListener('input', e => {
  if (e.target.id !== 'bargain-range') return;
  bargainPct = Number(e.target.value);
  $('#bargain-pct-label').textContent = `${bargainPct}%`;
  const l = allMerged().find(x => x.id === drawerId);
  if (!l) return;
  const factor = 1 - bargainPct / 100;
  const dealWan = l.price_wan * factor;
  const dealDisp = l.biz_type === 'rent' ? Math.round(l.display_price * factor) : Math.round(dealWan * 10) / 10;
  const commission = l.biz_type === 'rent' ? l.display_price * factor * 0.5 / 10000 : dealWan * (l.commission_rate || 0.02);
  $('#deal-price').textContent = `${dealDisp}${l.biz_type === 'rent' ? ' 元' : ' 万'}`;
  $('#deal-save').textContent = l.biz_type === 'rent'
    ? `${Math.round(l.display_price - l.display_price * factor)} 元`
    : `${(Math.round((l.price_wan - dealWan) * 100) / 100)} 万`;
  $('#deal-commission').textContent = `${commission.toFixed(l.biz_type === 'rent' ? 4 : 2)} 万`;
  $('#btn-save-bargain').dataset.bargainText = `议价${bargainPct}%方案：折后${dealDisp}${l.biz_type === 'rent' ? '元/月' : '万'}，预估佣金${commission.toFixed(4)}万`;
});

$('#drawer-backdrop').addEventListener('click', closeDrawer);

// Compare modal
$('#btn-open-compare').addEventListener('click', () => {
  if (state.compare.length < 2) { showToast('请至少勾选 2 套房源进行并排对比'); return; }
  const items = applyFilters(allMerged().filter(x => state.compare.includes(x.id)), { ...state, filters: { ...state.filters, q: '', favOnly: false, biz: 'all', district: 'all', rooms: 'all', priceMin: '', priceMax: '', subway: 'all', tag: 'all', sort: 'featured' } });
  const ordered = state.compare.map(id => items.find(x => x.id === id)).filter(Boolean);
  $('#compare-content').innerHTML = compareHTML(ordered, findClient());
  $('#compare-modal').hidden = false;
});
$('#btn-clear-compare').addEventListener('click', () => { state.compare = []; persistAndRender(); });
$('#btn-close-compare').addEventListener('click', () => { $('#compare-modal').hidden = true; });
$('#compare-modal').addEventListener('click', e => { if (e.target.id === 'compare-modal') $('#compare-modal').hidden = true; });

// Import modal & validation
function openImport() { $('#import-modal').hidden = false; $('#import-msg').textContent = ''; $('#import-msg').className = 'import-msg'; }
function closeImport() { $('#import-modal').hidden = true; }
$('#btn-open-import').addEventListener('click', openImport);
$('#btn-close-import').addEventListener('click', closeImport);
$('#btn-cancel-import').addEventListener('click', closeImport);
$('#import-modal').addEventListener('click', e => { if (e.target.id === 'import-modal') closeImport(); });

$('#btn-load-sample').addEventListener('click', () => {
  const sample = [{
    id: 'IMP-9001', title: '江景臻品 · 3室2厅 南北通透 急售好房', community: '江景臻品', district: '滨江区',
    biz_type: 'resale', rooms: 3, halls: 2, baths: 2, area_sqm: 118.5, price_wan: 528,
    subway_dist_m: 380, decoration: '豪华装修', tags: ['近地铁', '南北通透', '业主急售'],
  }];
  $('#import-textarea').value = JSON.stringify(sample, null, 2);
});

$('#import-file').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { $('#import-textarea').value = String(reader.result || ''); };
  reader.readAsText(file, 'utf-8');
});

$('#btn-submit-import').addEventListener('click', () => {
  const msg = $('#import-msg');
  try {
    const rawText = $('#import-textarea').value.trim();
    if (!rawText) throw new Error('请粘贴 JSON 内容或选择本地文件后再导入');
    const parsed = JSON.parse(rawText);
    const clean = validateImportedListings(parsed);
    const byId = new Map(state.customListings.map(x => [x.id, x]));
    clean.forEach(c => byId.set(c.id, c));
    state.customListings = Array.from(byId.values());
    savePersisted(state);
    msg.className = 'import-msg ok';
    msg.textContent = `✓ 成功导入并合并 ${clean.length} 条房源，已自动持久化。`;
    showToast(`成功导入 ${clean.length} 条新房源`);
    setTimeout(() => { closeImport(); renderAll(); }, 650);
  } catch (err) {
    msg.className = 'import-msg error';
    msg.textContent = `导入失败：${err.message}`;
  }
});

// Global keyboard shortcuts
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  if (e.key === 'Escape') {
    closeDrawer();
    closeImport();
    $('#compare-modal').hidden = true;
    return;
  }
  if (e.key === '/' && !typing) {
    e.preventDefault();
    $('#search-input').focus();
    return;
  }
  if (!typing && (e.key === '1' || e.key === '2' || e.key === '3')) {
    state.view = e.key === '1' ? 'card' : e.key === '2' ? 'table' : 'kanban';
    persistAndRender();
  }
});

// Expose minimal read-only test hooks for verification
window.__QT_APP__ = {
  getState: () => JSON.parse(JSON.stringify({ filters: state.filters, view: state.view, favorites: state.favorites, overrides: state.overrides })),
  getVisibleCount: () => lastRows.length,
  clearStorage: () => clearPersisted(),
};

// Populate client profiles dropdown
const clientSelect = $('#client-select');
for (const c of state.clients) {
  const opt = document.createElement('option');
  opt.value = c.id;
  opt.textContent = `${c.name} · 预算 ${c.purpose === 'rent' ? (c.budget_max_wan * 10000) + '元/月' : c.budget_max_wan + '万'}`;
  clientSelect.appendChild(opt);
}

renderAll();
