// store.js — 状态管理、本地持久化、筛选排序、客需匹配评分、导入导出逻辑
const STORAGE_KEY = 'qianting_workbench_v1_8626';

export function loadSeed() {
  const seed = window.SEED_DATA || { listings: [], agents: [], clients: [] };
  return {
    listings: JSON.parse(JSON.stringify(seed.listings)),
    agents: JSON.parse(JSON.stringify(seed.agents)),
    clients: JSON.parse(JSON.stringify(seed.clients)),
  };
}

export function defaultState() {
  return {
    filters: {
      q: '', biz: 'all', district: 'all', rooms: 'all',
      priceMin: '', priceMax: '', subway: 'all', tag: 'all',
      sort: 'featured', dir: 'desc', favOnly: false, clientId: '',
    },
    view: 'card',
    favorites: [],
    compare: [],
    overrides: {},   // id -> { status, notes: [], bargains: [] }
    customListings: [], // imported extra/replaced listings persisted
  };
}

export function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const def = defaultState();
    return {
      ...def, ...parsed,
      filters: { ...def.filters, ...(parsed.filters || {}) },
    };
  } catch (e) {
    return defaultState();
  }
}

export function savePersisted(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      filters: state.filters, view: state.view,
      favorites: state.favorites, compare: state.compare,
      overrides: state.overrides, customListings: state.customListings,
    }));
  } catch (e) { /* storage full or unavailable */ }
}

export function clearPersisted() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
}

export function mergeListings(seedListings, state) {
  const map = new Map(seedListings.map(l => [l.id, { ...l }]));
  for (const c of state.customListings) {
    if (c && c.id) map.set(c.id, { ...(map.get(c.id) || {}), ...c });
  }
  const out = [];
  for (const item of map.values()) {
    const ov = state.overrides[item.id];
    const merged = { ...item };
    if (ov) {
      merged.status = ov.status || item.status;
      merged.notes = ov.notes || [];
      merged.bargains = ov.bargains || [];
    } else {
      merged.notes = merged.notes || [];
      merged.bargains = merged.bargains || [];
    }
    merged.isFav = state.favorites.includes(item.id);
    merged.inCompare = state.compare.includes(item.id);
    out.push(merged);
  }
  return out;
}

// 匹配分：独立纯函数，与 Python 参考实现一致
export function computeMatchScore(listing, client) {
  if (!client) return null;
  const p = Number(listing.price_wan);
  const max = Number(client.budget_max_wan);
  let budget = 0;
  if (p <= max) budget = 40;
  else if (p <= max * 1.15 && max > 0) budget = 40 * (1 - (p - max) / (0.15 * max));
  const loc = client.districts.includes(listing.district) ? 20 : 0;
  const roomOk = listing.rooms >= client.min_rooms;
  const areaOk = listing.area_sqm >= client.min_area;
  const layout = (roomOk ? 10 : 0) + (areaOk ? 10 : 0);
  const d = listing.subway_dist_m;
  const lim = client.max_subway_m;
  let commute = 0;
  if (d <= lim) commute = 12;
  else if (d <= lim * 1.5 && lim > 0) commute = 12 * (1 - (d - lim) / (0.5 * lim));
  const decor = (client.decor_pref === '不限' || listing.decoration === client.decor_pref) ? 8 : 0;
  return Math.round((budget + loc + layout + commute + decor) * 10) / 10;
}

export function displayPriceValue(listing) {
  return listing.biz_type === 'rent' ? listing.display_price : listing.price_wan;
}

export function applyFilters(listings, state) {
  const f = state.filters;
  const client = state.clients.find(c => c.id === f.clientId) || null;
  let rows = listings.map(l => ({ ...l, matchScore: computeMatchScore(l, client) }));

  if (f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    rows = rows.filter(l =>
      l.title.toLowerCase().includes(q) ||
      l.community.toLowerCase().includes(q) ||
      l.id.toLowerCase().includes(q) ||
      l.district.toLowerCase().includes(q)
    );
  }
  if (f.biz !== 'all') rows = rows.filter(l => l.biz_type === f.biz);
  if (f.district !== 'all') rows = rows.filter(l => l.district === f.district);
  if (f.rooms !== 'all') {
    if (f.rooms === '4+') rows = rows.filter(l => l.rooms >= 4);
    else rows = rows.filter(l => l.rooms === Number(f.rooms));
  }
  if (f.priceMin !== '' && !Number.isNaN(Number(f.priceMin))) {
    const min = Number(f.priceMin);
    rows = rows.filter(l => f.biz === 'rent' ? l.display_price >= min : l.price_wan >= min);
  }
  if (f.priceMax !== '' && !Number.isNaN(Number(f.priceMax))) {
    const max = Number(f.priceMax);
    rows = rows.filter(l => f.biz === 'rent' ? l.display_price <= max : l.price_wan <= max);
  }
  if (f.subway !== 'all') rows = rows.filter(l => l.subway_dist_m <= Number(f.subway));
  if (f.tag !== 'all') rows = rows.filter(l => l.tags.includes(f.tag));
  if (f.favOnly) rows = rows.filter(l => l.isFav);

  const dir = f.dir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    if (f.sort === 'featured') {
      if (f.clientId) return ((b.matchScore || 0) - (a.matchScore || 0)) * dir;
      return ((b.views + b.favorites_base * 3) - (a.views + a.favorites_base * 3)) * dir;
    }
    if (f.sort === 'match') return ((a.matchScore ?? -1) - (b.matchScore ?? -1)) * dir;
    if (f.sort === 'price') return (displayPriceValue(a) - displayPriceValue(b)) * dir;
    if (f.sort === 'unit') return (a.unit_price - b.unit_price) * dir;
    if (f.sort === 'area') return (a.area_sqm - b.area_sqm) * dir;
    if (f.sort === 'subway') return (a.subway_dist_m - b.subway_dist_m) * dir;
    if (f.sort === 'views') return (a.views - b.views) * dir;
    return 0;
  });
  return rows;
}

export function statusLabel(s) {
  return ({ active: '在架可带看', negotiating: '洽谈中', contracted: '已签约', archived: '已归档' })[s] || s;
}

export function validateImportedListings(payload) {
  const arr = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.listings) ? payload.listings : null);
  if (!arr) throw new Error('JSON 结构错误：应为房源数组，或包含 listings 数组的对象');
  if (arr.length === 0) throw new Error('导入列表为空：至少需要 1 条房源记录');
  const required = ['id', 'title', 'district', 'rooms', 'area_sqm', 'price_wan', 'biz_type'];
  const clean = arr.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') throw new Error(`第 ${idx + 1} 条不是有效对象`);
    for (const k of required) {
      if (raw[k] === undefined || raw[k] === null || raw[k] === '') {
        throw new Error(`第 ${idx + 1} 条缺少必填字段 ${k}`);
      }
    }
    if (typeof raw.rooms !== 'number' || typeof raw.area_sqm !== 'number' || typeof raw.price_wan !== 'number') {
      throw new Error(`第 ${idx + 1} 条 rooms / area_sqm / price_wan 必须为数值`);
    }
    const biz = ['resale', 'new', 'rent'].includes(raw.biz_type) ? raw.biz_type : 'resale';
    const disp = raw.display_price ?? (biz === 'rent' ? Math.round(raw.price_wan * 10000) : raw.price_wan);
    return {
      id: String(raw.id), code: String(raw.code || raw.id),
      title: String(raw.title), community: String(raw.community || raw.title.split(' ')[0]),
      district: String(raw.district), biz_type: biz,
      biz_label: biz === 'rent' ? '租赁' : biz === 'new' ? '新房' : '二手房',
      rooms: Number(raw.rooms), halls: Number(raw.halls || 1), baths: Number(raw.baths || 1),
      layout: raw.layout || `${raw.rooms}室${raw.halls || 1}厅${raw.baths || 1}卫`,
      area_sqm: Number(raw.area_sqm), price_wan: Number(raw.price_wan), display_price: Number(disp),
      price_unit_label: raw.price_unit_label || (biz === 'rent' ? `${disp} 元/月` : `${raw.price_wan} 万`),
      unit_price: Number(raw.unit_price || Math.round(disp * (biz === 'rent' ? 1 : 10000) / raw.area_sqm)),
      floor: Number(raw.floor || 8), total_floors: Number(raw.total_floors || 18),
      orientation: raw.orientation || '朝南', decoration: raw.decoration || '精装修',
      build_year: Number(raw.build_year || 2018), elevator: raw.elevator !== false,
      subway_dist_m: Number(raw.subway_dist_m || 800), tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 4) : ['近地铁'],
      agent_id: raw.agent_id || 'AG01', status: raw.status || 'active', urgency: raw.urgency || '正常',
      key_hold: raw.key_hold || '有钥匙', verified: raw.verified !== false,
      views: Number(raw.views || 320), favorites_base: Number(raw.favorites_base || 20),
      commission_rate: Number(raw.commission_rate || (biz === 'rent' ? 0.5 : 0.02)),
      ref_area: Number(raw.area_sqm),
    };
  });
  return clean;
}

export function toCSV(rows) {
  const head = ['房源编号', '标题', '城区', '业务类型', '户型', '面积㎡', '总价万_或月租元', '单价', '楼层', '地铁距离m', '装修', '状态', '是否收藏', '匹配分'];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map(r => [
    r.id, r.title, r.district, r.biz_label, r.layout, r.area_sqm, r.display_price,
    r.unit_price, `${r.floor}/${r.total_floors}`, r.subway_dist_m, r.decoration,
    statusLabel(r.status), r.isFav ? '是' : '否', r.matchScore === null || r.matchScore === undefined ? '' : r.matchScore,
  ].map(esc).join(','));
  return '\uFEFF' + head.map(esc).join(',') + '\n' + lines.join('\n');
}
