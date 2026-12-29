// views.js — 卡片、表格、经纪人看板、详情抽屉、对比弹窗、SVG 建筑与户型图渲染
import { statusLabel } from './store.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

const PALETTES = [
  ['#DCEAE2', '#2E5D49', '#C58B3C'],
  ['#E8E4D8', '#3E5C50', '#B0742A'],
  ['#DCE6F0', '#2C4A6E', '#C58B3C'],
  ['#EFE4D4', '#5A4632', '#3A6B54'],
];

export function buildingArt(l) {
  const idx = Number(l.id.replace(/\D/g, '')) % PALETTES.length || 0;
  const [bg, wall, accent] = PALETTES[idx];
  const h1 = 34 + (l.floor % 4) * 6;
  const h2 = 46 + (l.total_floors % 5) * 4;
  let windows = '';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      windows += `<rect x="${54 + c * 16}" y="${h2 - 28 + r * 12}" width="9" height="6" rx="1" fill="${r === l.rooms % 4 && c === 1 ? accent : '#F6F1E6'}" opacity="0.9"/>`;
    }
  }
  return `<svg viewBox="0 0 320 150" class="building-svg" aria-hidden="true">
    <rect width="320" height="150" fill="${bg}"/>
    <circle cx="272" cy="32" r="17" fill="${accent}" opacity="0.28"/>
    <path d="M0 126 Q80 108 160 122 T320 118 L320 150 L0 150 Z" fill="${wall}" opacity="0.14"/>
    <rect x="24" y="${h1 + 24}" width="52" height="${112 - h1}" fill="${wall}" opacity="0.85"/>
    <rect x="48" y="${h2 - 30}" width="74" height="${104 - h2 + 30}" fill="${wall}"/>
    <polygon points="42,${h2 - 30} 85,${h2 - 46} 128,${h2 - 30}" fill="${accent}" opacity="0.85"/>
    ${windows}
    <rect x="138" y="52" width="92" height="74" rx="3" fill="${wall}" opacity="0.78"/>
    <rect x="150" y="64" width="20" height="14" fill="#F6F1E6"/><rect x="180" y="64" width="20" height="14" fill="#F6F1E6"/>
    <rect x="150" y="88" width="20" height="14" fill="#F6F1E6"/><rect x="180" y="88" width="20" height="14" fill="${accent}"/>
    <rect x="76" y="114" width="20" height="14" fill="${accent}"/>
    <circle cx="244" cy="112" r="14" fill="#5D8C74" opacity="0.65"/><rect x="242" y="122" width="4" height="8" fill="${wall}"/>
  </svg>`;
}

export function floorPlanSvg(l) {
  const r = Math.min(Math.max(l.rooms, 1), 4);
  const w2 = r >= 2 ? 112 : 0;
  const w3 = r >= 3 ? 92 : 0;
  const extra = r >= 4 ? `<rect x="112" y="128" width="92" height="48" fill="#EDE6D6" stroke="#7A6C56" stroke-width="1.5"/><text x="158" y="155" text-anchor="middle" class="fp-text">卧室 D</text>` : '';
  return `<svg viewBox="0 0 340 196" class="floorplan-svg" role="img" aria-label="户型平面示意图">
    <rect x="10" y="12" width="318" height="172" rx="6" fill="#FBF9F4" stroke="#2C4A3E" stroke-width="4"/>
    <rect x="18" y="20" width="88" height="104" fill="#E4EFE9" stroke="#7A6C56" stroke-width="1.5"/>
    <text x="62" y="66" text-anchor="middle" class="fp-title">客厅</text>
    <text x="62" y="86" text-anchor="middle" class="fp-text">${l.halls}厅 · ${l.orientation}</text>
    <rect x="112" y="20" width="${w2}" height="56" fill="#F2EAD8" stroke="#7A6C56" stroke-width="1.5"/>
    <text x="${112 + w2 / 2}" y="52" text-anchor="middle" class="fp-text">主卧</text>
    ${w2 ? `<rect x="112" y="80" width="${w2}" height="44" fill="#EFE9DC" stroke="#7A6C56" stroke-width="1.5"/><text x="${112 + w2 / 2}" y="106" text-anchor="middle" class="fp-text">餐厅/次卧</text>` : ''}
    ${w3 ? `<rect x="208" y="20" width="112" height="62" fill="#F2EAD8" stroke="#7A6C56" stroke-width="1.5"/><text x="264" y="56" text-anchor="middle" class="fp-text">卧室 B</text>` : ''}
    ${w3 ? `<rect x="208" y="86" width="54" height="46" fill="#E5EDF3" stroke="#7A6C56" stroke-width="1.5"/><text x="235" y="114" text-anchor="middle" class="fp-text">卫</text>` : ''}
    <rect x="18" y="128" width="88" height="48" fill="#ECE8DE" stroke="#7A6C56" stroke-width="1.5"/>
    <text x="62" y="156" text-anchor="middle" class="fp-text">厨房</text>
    ${extra}
    <rect x="272" y="134" width="48" height="40" fill="#E4EFE9" stroke="#7A6C56" stroke-width="1.5"/>
    <text x="296" y="158" text-anchor="middle" class="fp-text">阳台</text>
    <path d="M262 180 L296 180" stroke="#C58B3C" stroke-width="3"/>
    <text x="279" y="173" class="fp-text" fill="#C58B3C">南 ↓</text>
  </svg>`;
}

export function matchBadge(l, active) {
  if (!active || l.matchScore === null || l.matchScore === undefined) return '';
  const cls = l.matchScore >= 80 ? 'score-high' : l.matchScore >= 55 ? 'score-mid' : 'score-low';
  return `<span class="match-pill ${cls}" title="客需匹配分">匹配 ${l.matchScore.toFixed(1)}</span>`;
}

export function cardHTML(l, opts) {
  const tags = l.tags.map(t => `<span class="tag-chip">${esc(t)}</span>`).join('');
  return `<article class="listing-card ${l.isFav ? 'is-fav' : ''}" data-id="${esc(l.id)}" data-testid="listing-card">
    <div class="card-media" data-open="${esc(l.id)}">
      ${buildingArt(l)}
      <div class="media-top">
        <span class="biz-badge biz-${l.biz_type}">${esc(l.biz_label)}</span>
        <span class="status-badge st-${l.status}">${statusLabel(l.status)}</span>
      </div>
      ${matchBadge(l, opts.matchActive)}
    </div>
    <div class="card-body">
      <div class="card-title-row">
        <h3 class="card-title" data-open="${esc(l.id)}" title="${esc(l.title)}">${esc(l.title)}</h3>
        <button class="icon-btn fav-btn ${l.isFav ? 'active' : ''}" data-fav="${esc(l.id)}" aria-label="收藏 ${esc(l.id)}" title="收藏/取消收藏">★</button>
      </div>
      <p class="card-sub">${esc(l.community)} · ${esc(l.district)} · ${esc(l.layout)}</p>
      <div class="tag-row">${tags}</div>
      <div class="card-price-row">
        <div><span class="price-num">${l.biz_type === 'rent' ? l.display_price.toLocaleString() : l.price_wan}</span><span class="price-unit">${l.biz_type === 'rent' ? '元/月' : '万'}</span>
        <span class="unit-sub">${l.biz_type === 'rent' ? l.unit_price.toFixed(1) + ' 元/㎡·月' : l.unit_price.toLocaleString() + ' 元/㎡'}</span></div>
        <div class="card-actions">
          <label class="compare-check" title="加入并排对比（最多4套）"><input type="checkbox" data-compare="${esc(l.id)}" ${l.inCompare ? 'checked' : ''}> 对比</label>
          <button class="btn btn-sm btn-outline" data-open="${esc(l.id)}">详情</button>
        </div>
      </div>
    </div>
  </article>`;
}

export function tableHTML(rows, opts) {
  if (!rows.length) return emptyHTML();
  return `<div class="table-wrap"><table class="data-table" id="listing-table"><thead><tr>
    <th>房源编号 / 小区</th><th>类型</th><th>城区</th><th>户型</th><th>面积</th><th>价格</th><th>单价</th><th>地铁</th><th>状态</th>${opts.matchActive ? '<th>匹配分</th>' : ''}<th>收藏 / 详情</th>
    </tr></thead><tbody>${rows.map(l => `<tr data-id="${esc(l.id)}" class="table-row">
      <td><strong>${esc(l.code)}</strong><div class="cell-sub">${esc(l.community)}</div></td>
      <td><span class="biz-badge biz-${l.biz_type}">${esc(l.biz_label)}</span></td>
      <td>${esc(l.district)}</td><td>${esc(l.layout)}</td><td>${l.area_sqm}㎡</td>
      <td class="price-cell">${l.biz_type === 'rent' ? l.display_price + '元/月' : l.price_wan + '万'}</td>
      <td>${l.unit_price.toLocaleString()}</td><td>${l.subway_dist_m}m</td>
      <td><span class="status-badge st-${l.status}">${statusLabel(l.status)}</span></td>
      ${opts.matchActive ? `<td><strong>${l.matchScore}</strong></td>` : ''}
      <td class="row-actions"><button class="icon-btn fav-btn ${l.isFav ? 'active' : ''}" data-fav="${esc(l.id)}">★</button><button class="btn btn-xs btn-outline" data-open="${esc(l.id)}">查看</button></td>
    </tr>`).join('')}</tbody></table></div>`;
}

export function kanbanHTML(rows, agents, opts) {
  return `<div class="kanban-board" id="kanban-board">${agents.map(a => {
    const list = rows.filter(r => r.agent_id === a.id);
    return `<section class="kanban-col" data-agent="${a.id}">
      <header class="kanban-head"><div><h4>${esc(a.name)}</h4><p>${esc(a.title)} · ${list.length} 套</p></div><span class="agent-deal">${a.deals}单</span></header>
      <div class="kanban-list">${list.map(l => `<div class="kanban-mini" data-id="${esc(l.id)}">
        <div class="mini-top"><strong>${esc(l.code)}</strong><button class="icon-btn fav-btn ${l.isFav ? 'active' : ''}" data-fav="${esc(l.id)}">★</button></div>
        <p class="mini-title" data-open="${esc(l.id)}">${esc(l.title)}</p>
        <div class="mini-meta">${esc(l.district)} · ${l.area_sqm}㎡ · <b>${l.biz_type === 'rent' ? l.display_price + '元/月' : l.price_wan + '万'}</b></div>
        <div class="mini-foot"><span class="status-badge st-${l.status}">${statusLabel(l.status)}</span>${matchBadge(l, opts.matchActive)}<button class="btn btn-xs btn-ghost" data-open="${esc(l.id)}">跟进</button></div>
      </div>`).join('') || '<p class="kanban-empty">当前筛选暂无负责房源</p>'}</div>
    </section>`;
  }).join('')}</div>`;
}

export function emptyHTML() {
  return `<div class="empty-state" id="empty-state" data-testid="empty-state">
    <svg viewBox="0 0 160 120" width="150" height="112" aria-hidden="true">
      <rect x="30" y="42" width="100" height="62" rx="6" fill="#E7EFE9" stroke="#1E4D3B" stroke-width="2"/>
      <polygon points="22,46 80,14 138,46" fill="#C58B3C" opacity="0.85"/>
      <rect x="68" y="72" width="24" height="32" rx="2" fill="#1E4D3B"/>
      <circle cx="116" cy="36" r="14" fill="none" stroke="#C58B3C" stroke-width="3"/>
      <line x1="126" y1="46" x2="138" y2="58" stroke="#C58B3C" stroke-width="4" stroke-linecap="round"/>
    </svg>
    <h3>没有找到符合条件的房源</h3>
    <p>尝试放宽价格区间、城区或标签条件，或切换查看全部业务类型。</p>
    <button class="btn btn-primary" id="btn-empty-reset" data-testid="empty-reset">一键重置筛选条件</button>
  </div>`;
}

export function renderList(container, rows, state, agents) {
  const opts = { matchActive: Boolean(state.filters.clientId) };
  if (state.view === 'card') {
    container.innerHTML = rows.length ? `<div class="card-grid">${rows.map(l => cardHTML(l, opts)).join('')}</div>` : emptyHTML();
  } else if (state.view === 'table') {
    container.innerHTML = tableHTML(rows, opts);
  } else {
    container.innerHTML = kanbanHTML(rows, agents, opts);
  }
}

export function drawerHTML(l, agent, client, bargainPct = 0) {
  const factor = 1 - bargainPct / 100;
  const dealWan = l.price_wan * factor;
  const dealDisp = l.biz_type === 'rent' ? Math.round(l.display_price * factor) : Math.round(dealWan * 10) / 10;
  const saveWan = l.price_wan - dealWan;
  const commission = l.biz_type === 'rent'
    ? (l.display_price * factor * 0.5 / 10000)
    : (dealWan * (l.commission_rate || 0.02));
  const notes = (l.notes || []).map(n => `<li class="timeline-item"><div class="tl-time">${esc(n.time)} · ${esc(n.author || '我')}</div><div class="tl-body">${esc(n.text)}</div></li>`).join('');
  return `
    <div class="drawer-header">
      <div><span class="biz-badge biz-${l.biz_type}">${esc(l.biz_label)}</span><span class="status-badge st-${l.status}">${statusLabel(l.status)}</span><h2>${esc(l.title)}</h2><p>${esc(l.id)} · ${esc(l.community)} · ${esc(l.district)}</p></div>
      <button class="icon-btn close-btn" id="btn-close-drawer" aria-label="关闭详情">✕</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-price-band">
        <div><span class="dp-num" id="drawer-price">${l.biz_type === 'rent' ? l.display_price.toLocaleString() : l.price_wan}</span><span class="price-unit">${l.biz_type === 'rent' ? '元/月' : '万元'}</span></div>
        <div class="dp-meta">${esc(l.layout)} · ${l.area_sqm}㎡ · 单价 ${l.unit_price.toLocaleString()} ${l.biz_type === 'rent' ? '元/㎡·月' : '元/㎡'}</div>
      </div>
      <div id="drawer-match-box">${client ? `<div class="match-detail">当前客户：<strong>${esc(client.name)}</strong>，综合匹配分 <b id="drawer-score">${l.matchScore}</b> / 100（预算上限 ${client.budget_max_wan} 万元口径）</div>` : ''}</div>
      <section class="drawer-section"><h4>户型平面与实拍示意（原创 SVG）</h4>${floorPlanSvg(l)}<div class="spec-grid">
        <div><span>楼层</span><strong>${l.floor} / ${l.total_floors}层</strong></div>
        <div><span>朝向</span><strong>${esc(l.orientation)}</strong></div>
        <div><span>装修</span><strong>${esc(l.decoration)}</strong></div>
        <div><span>建成年代</span><strong>${l.build_year} 年</strong></div>
        <div><span>电梯</span><strong>${l.elevator ? '有电梯' : '无电梯'}</strong></div>
        <div><span>距地铁</span><strong>${l.subway_dist_m} 米</strong></div>
        <div><span>钥匙情况</span><strong>${esc(l.key_hold)}</strong></div>
        <div><span>业主心态</span><strong>${esc(l.urgency)}</strong></div>
      </div></section>
      <section class="drawer-section"><h4>议价与佣金测算器</h4>
        <div class="bargain-box">
          <div class="bargain-row"><label for="bargain-range">议价幅度 <b id="bargain-pct-label">${bargainPct}%</b></label><input type="range" id="bargain-range" min="0" max="8" step="0.5" value="${bargainPct}" data-testid="bargain-slider"></div>
          <div class="bargain-results">
            <div><span>折后${l.biz_type === 'rent' ? '月租' : '总价'}</span><strong id="deal-price">${dealDisp}${l.biz_type === 'rent' ? ' 元' : ' 万'}</strong></div>
            <div><span>节省${l.biz_type === 'rent' ? '月租' : '总价'}</span><strong id="deal-save">${l.biz_type === 'rent' ? Math.round(l.display_price - l.display_price * factor) + ' 元' : (Math.round(saveWan * 100) / 100) + ' 万'}</strong></div>
            <div><span>预估佣金</span><strong id="deal-commission">${(Math.round(commission * 10000) / 10000).toFixed(l.biz_type === 'rent' ? 4 : 2)} 万</strong></div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-save-bargain" data-bargain-id="${esc(l.id)}" data-bargain-text="议价${bargainPct}%方案：折后${dealDisp}${l.biz_type === 'rent' ? '元/月' : '万'}，预估佣金${commission.toFixed(4)}万">保存议价方案到跟进</button>
        </div>
      </section>
      <section class="drawer-section"><h4>状态流转与经纪人</h4>
        <p class="agent-line">负责经纪人：<strong>${esc(agent ? agent.name : l.agent_id)}</strong>（${esc(agent ? agent.title : '')} · 评分 ${agent ? agent.rating : '-'}）</p>
        <div class="status-actions">
          <button class="btn btn-sm ${l.status === 'active' ? 'btn-primary' : 'btn-outline'}" data-set-status="active" data-id="${esc(l.id)}">在架可带看</button>
          <button class="btn btn-sm ${l.status === 'negotiating' ? 'btn-primary' : 'btn-outline'}" data-set-status="negotiating" data-id="${esc(l.id)}">转洽谈中</button>
          <button class="btn btn-sm ${l.status === 'contracted' ? 'btn-primary' : 'btn-outline'}" data-set-status="contracted" data-id="${esc(l.id)}">标记已签约</button>
          <button class="btn btn-sm ${l.status === 'archived' ? 'btn-primary' : 'btn-outline'}" data-set-status="archived" data-id="${esc(l.id)}">归档</button>
        </div>
      </section>
      <section class="drawer-section"><h4>带看与跟进记录（${(l.notes || []).length}）</h4>
        <div class="note-form"><input type="text" id="note-input" placeholder="记录带看反馈，例如：客户对采光满意，希望再谈 3% 价格…" maxlength="200"><button class="btn btn-primary btn-sm" id="btn-add-note" data-id="${esc(l.id)}">添加</button></div>
        <ul class="timeline">${notes || '<li class="timeline-empty">暂无跟进记录，添加第一条带看反馈吧。</li>'}</ul>
      </section>
    </div>`;
}

export function compareHTML(items, client) {
  const cell = fn => items.map(i => `<td>${fn(i)}</td>`).join('');
  return `<div class="compare-grid-wrap"><table class="compare-table">
    <thead><tr><th>对比维度</th>${items.map(i => `<th>${esc(i.community)}<div class="cell-sub">${esc(i.id)}</div></th>`).join('')}</tr></thead>
    <tbody>
      <tr><td>价格</td>${cell(i => `<b class="price-num">${i.biz_type === 'rent' ? i.display_price + '元/月' : i.price_wan + '万'}</b>`)}</tr>
      <tr><td>户型 / 面积</td>${cell(i => `${i.layout} · ${i.area_sqm}㎡`)}</tr>
      <tr><td>单价</td>${cell(i => i.unit_price.toLocaleString())}</tr>
      <tr><td>楼层 / 电梯</td>${cell(i => `${i.floor}/${i.total_floors}层 · ${i.elevator ? '电梯' : '楼梯'}`)}</tr>
      <tr><td>装修 / 朝向</td>${cell(i => `${i.decoration} · ${i.orientation}`)}</tr>
      <tr><td>地铁距离</td>${cell(i => i.subway_dist_m + ' m')}</tr>
      <tr><td>当前状态</td>${cell(i => statusLabel(i.status))}</tr>
      ${client ? `<tr><td>客需匹配分</td>${cell(i => `<strong>${i.matchScore}</strong>`)}</tr>` : ''}
    </tbody></table></div>`;
}
