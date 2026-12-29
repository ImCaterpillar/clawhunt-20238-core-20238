// views.js — Template renderers for EstateAtlas views (Dashboard, Listings, Buyers, Calculator, Drawers, Modals)
import { icon, starIcon, houseThumb } from "./icons.js";
import { STAGES, matchScore, topMatches, commissionBreakdown, mortgageCalc, filterListings, NEXT_STATUS } from "./engine.js";
import { districtBarChart, statusDonutChart, priceHistogram, priceHistoryChart, mortgageCurveChart } from "./charts.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => Number(n).toLocaleString("zh-CN");

export function statusBadge(status) {
  const cls = { "在售": "st-sale", "已预定": "st-book", "已成交": "st-sold", "下架": "st-off" }[status] || "st-off";
  return `<span class="badge ${cls}">${esc(status)}</span>`;
}

export function renderNav(state) {
  const items = [
    ["dashboard", "经营驾驶舱", "dashboard"],
    ["listings", "房源库管理", "building"],
    ["buyers", "客源与智能匹配", "users"],
    ["calculator", "佣金与按揭沙盘", "calculator"],
  ];
  const onSale = state.listings.filter((l) => l.status === "在售").length;
  return items.map(([id, label, ic]) => `
    <button class="nav-item ${state.view === id ? "active" : ""}" data-nav="${id}" id="nav-${id}">
      ${icon(ic, 19)}<span>${label}</span>
      ${id === "listings" ? `<em class="nav-count">${onSale}</em>` : ""}
    </button>`).join("");
}

export function renderDashboard(state) {
  const onSale = state.listings.filter((l) => l.status === "在售");
  const totalValYi = onSale.reduce((s, l) => s + l.totalPrice, 0) / 10000;
  const avgUnit = onSale.length ? onSale.reduce((s, l) => s + l.unitPrice, 0) / onSale.length : 0;
  const expectedCommWan = onSale.reduce((s, l) => {
    const c = commissionBreakdown(l.totalPrice, l.negotiablePct * 100, l.commissionRate * 100, l.agentSplit);
    return s + c.grossWan * (l.dealProbability || 0.5);
  }, 0);

  const kpis = [
    { label: "在售有效房源", value: `${onSale.length}`, unit: ` / ${state.listings.length} 套总量`, note: "仅「在售」计入有效供给与匹配池", icon: "building", tone: "green" },
    { label: "在售挂牌总市值", value: totalValYi.toFixed(2), unit: " 亿元", note: `覆盖 6 大核心置业板块`, icon: "spark", tone: "gold" },
    { label: "在售平均挂牌单价", value: money(Math.round(avgUnit)), unit: " 元/㎡", note: "板块间均价差异驱动议价策略", icon: "dashboard", tone: "blue" },
    { label: "预期总佣金规模", value: expectedCommWan.toFixed(1), unit: " 万元", note: "按挂牌佣金率 × 预估成交概率加权", icon: "calculator", tone: "purple" },
  ];

  const recent = state.logs.slice(0, 5);
  return `
    <section class="hero-banner">
      <div>
        <div class="eyebrow">ESTATE ATLAS · 门店经营周报（基准日 2026-12-29）</div>
        <h2>把每一套好房，精准匹配给对的客户。</h2>
        <p>栖岸置业区域数字化操盘台：54 套仿真房源与 28 组真实需求模型已就绪，支持合规状态流转、客源匹配与佣金拆账。</p>
      </div>
      <button class="btn btn-gold" data-goto="listings">${icon("arrow", 16)} 进入房源操盘</button>
    </section>

    <section class="kpi-grid" id="kpi-grid">
      ${kpis.map((k) => `
        <article class="kpi-card tone-${k.tone}">
          <div class="kpi-top"><span>${k.label}</span><span class="kpi-ic">${icon(k.icon, 20)}</span></div>
          <div class="kpi-value" id="kpi-${k.tone}">${k.value}<small>${k.unit}</small></div>
          <div class="kpi-note">${k.note}</div>
        </article>`).join("")}
    </section>

    <section class="dash-charts">
      <article class="card chart-card wide">
        <header class="card-head"><div><h3>六大板块平均挂牌单价对比</h3><p>基于当前「在售」房源动态重算（元/㎡）</p></div><span class="chip-soft">实时联动房源状态</span></header>
        ${districtBarChart(state.districts, state.listings)}
      </article>
      <article class="card chart-card">
        <header class="card-head"><div><h3>交易状态结构</h3><p>库存流转健康度</p></div></header>
        ${statusDonutChart(state.listings)}
      </article>
    </section>

    <section class="dash-charts bottom">
      <article class="card chart-card wide">
        <header class="card-head"><div><h3>在售房源总价段分布</h3><p>万元预算带供给结构（优先预算匹配带）</p></div></header>
        ${priceHistogram(state.listings)}
      </article>
      <article class="card card-pad">
        <header class="card-head"><div><h3>最近业务动态</h3><p>状态变更、导入与客户跟进留痕</p></div></header>
        ${recent.length ? `<ul class="activity-list" id="activity-list">${recent.map((l) => `<li><span class="dot"></span><div><strong>${esc(l.id)}</strong> · ${esc(l.action)}<p>${esc(l.from)} → <b>${esc(l.to)}</b></p></div></li>`).join("")}</ul>` : `<div class="mini-empty">暂无操作记录。收藏、流转房源状态或推进客户阶段后将在此实时留痕。</div>`}
      </article>
    </section>
  `;
}

export function renderFilterBar(state) {
  const f = state.filters;
  const opts = (list, cur) => list.map(([v, lab]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(lab)}</option>`).join("");
  return `
    <div class="filter-bar card" id="filter-bar">
      <div class="filter-row">
        <label class="select-box">板块<select id="filter-district" data-filter="district">${opts([["all", "全部板块"], ...state.districts.map((d) => [d.id, d.name])], f.district)}</select></label>
        <label class="select-box">物业类型<select id="filter-type" data-filter="type">${opts([["all", "全部类型"], ["住宅", "住宅"], ["公寓", "公寓"], ["商铺", "商铺"], ["写字楼", "写字楼"]], f.type)}</select></label>
        <label class="select-box">交易状态<select id="filter-status" data-filter="status">${opts([["all", "全部状态"], ["在售", "在售"], ["已预定", "已预定"], ["已成交", "已成交"], ["下架", "下架"]], f.status)}</select></label>
        <label class="select-box">总价预算<select id="filter-price" data-filter="priceBand">${opts([["all", "不限总价"], ["0-300", "300万以下"], ["300-450", "300–450万"], ["450-600", "450–600万"], ["600-800", "600–800万"], ["800-9999", "800万以上"]], f.priceBand)}</select></label>
        <label class="select-box">最小户型<select id="filter-rooms" data-filter="rooms">${opts([["all", "不限室数"], ["2", "2室及以上"], ["3", "3室及以上"], ["4", "4室及以上"]], f.rooms)}</select></label>
        <label class="select-box">特色标签<select id="filter-tag" data-filter="tag">${opts([["all", "全部标签"], ["近地铁", "近地铁"], ["学区房", "学区房"], ["满五唯一", "满五唯一"], ["急售笋盘", "急售笋盘"], ["江景房", "江景房"], ["花园露台", "花园露台"]], f.tag)}</select></label>
        <label class="select-box">排序方式<select id="filter-sort" data-filter="sort">${opts([["default", "综合热度"], ["price_asc", "总价从低到高"], ["price_desc", "总价从高到低"], ["unit_asc", "单价从低到高"], ["area_desc", "面积从大到小"], ["days_asc", "最新挂牌优先"]], f.sort)}</select></label>
      </div>
      <div class="filter-bottom">
        <button class="toggle-pill ${f.onlyFav ? "on" : ""}" id="toggle-fav-only" data-action="toggle-fav-only">${icon("star", 15)} 只看我的收藏</button>
        <button class="text-btn" id="reset-filters" data-action="reset-filters">清空全部筛选</button>
        <div class="view-switch">
          <button class="${state.viewMode === "grid" ? "active" : ""}" id="view-grid" data-mode="grid" title="卡片视图">${icon("grid", 15)} 卡片</button>
          <button class="${state.viewMode === "table" ? "active" : ""}" id="view-table" data-mode="table" title="表格视图">${icon("list", 15)} 表格</button>
        </div>
      </div>
    </div>`;
}

export function listingCard(l, favs) {
  const fav = favs.has(l.id);
  const comm = commissionBreakdown(l.totalPrice, l.negotiablePct * 100, l.commissionRate * 100, l.agentSplit);
  return `
    <article class="listing-card card ${l.status !== "在售" ? "is-inactive" : ""}" data-listing-id="${esc(l.id)}">
      <div class="thumb-wrap" data-action="open-listing" data-id="${esc(l.id)}">
        ${houseThumb(l)}
        <div class="thumb-badges">${statusBadge(l.status)}<span class="verify-tag ${l.verification === "核验通过" ? "ok" : "warn"}">${esc(l.verification)}</span></div>
      </div>
      <button class="star-btn ${fav ? "fav" : ""}" data-action="toggle-fav" data-id="${esc(l.id)}" aria-label="收藏房源 ${esc(l.id)}" title="${fav ? "取消收藏" : "加入收藏"}">${starIcon(fav)}</button>
      <div class="listing-body">
        <div class="code-line">${esc(l.code)} · ${esc(l.shop)}</div>
        <h4 class="listing-title" data-action="open-listing" data-id="${esc(l.id)}">${esc(l.title)}</h4>
        <div class="spec-line">${esc(l.layoutText)} · ${l.area}㎡ · ${esc(l.orientation)}</div>
        <div class="tag-line">${(l.tags || []).slice(0, 3).map((t) => `<span>${esc(t)}</span>`).join("")}</div>
        <div class="price-row">
          <div class="price-box"><strong>${money(l.totalPrice)}</strong><small> 万</small><em>${money(l.unitPrice)} 元/㎡</em></div>
          <div class="agent-box"><span>${esc(l.agent)} · ${esc(l.agentTier)}</span><small>预估佣金 ${comm.grossWan} 万</small></div>
        </div>
      </div>
    </article>`;
}

export function renderListings(state) {
  const list = filterListings(state.listings, state.filters);
  return `
    ${renderFilterBar(state)}
    <div class="result-meta">
      <span>共找到 <strong id="result-count">${list.length}</strong> 套房源 ${state.filters.onlyFav ? "（仅收藏）" : ""}</span>
      <span class="muted">星标收藏 ${state.favorites.size} 套 · 点击卡片查看价格走势与佣金测算</span>
    </div>
    ${list.length === 0 ? `
      <div class="empty-state card" id="empty-state">
        <div class="empty-ic">${icon("search", 34)}</div>
        <h3>没有找到符合条件的房源</h3>
        <p>尝试放宽总价预算、减少标签限制或关闭「只看我的收藏」。</p>
        <button class="btn btn-primary" data-action="reset-filters" id="empty-reset">清空筛选条件</button>
      </div>` : state.viewMode === "grid" ? `
      <div class="listing-grid" id="listing-grid">${list.map((l) => listingCard(l, state.favorites)).join("")}</div>` : `
      <div class="table-wrap card" id="listing-table-wrap"><table class="data-table" id="listing-table">
        <thead><tr><th>房源编号 / 小区</th><th>板块</th><th>户型 / 面积</th><th>挂牌总价</th><th>单价</th><th>状态</th><th>维护人</th><th>操作</th></tr></thead>
        <tbody>${list.map((l) => `<tr>
          <td><strong>${esc(l.title.split(" · ")[0])}</strong><small>${esc(l.code)}</small></td>
          <td>${esc(l.district)}</td><td>${esc(l.layoutText)} · ${l.area}㎡</td>
          <td class="price-td">${money(l.totalPrice)} 万</td><td>${money(l.unitPrice)}</td><td>${statusBadge(l.status)}</td>
          <td>${esc(l.agent)}</td><td><button class="link-btn" data-action="open-listing" data-id="${esc(l.id)}">详情 →</button></td></tr>`).join("")}</tbody>
      </table></div>`}
  `;
}

export function renderBuyers(state) {
  const stageTabs = [["all", `全部 (${state.buyers.length})`], ...STAGES.map((s) => [s, `${s} (${state.buyers.filter((b) => b.stage === s).length})`])];
  const list = state.buyers.filter((b) => state.buyerStageFilter === "all" || b.stage === state.buyerStageFilter);
  return `
    <section class="section-intro">
      <div><h2>客源库与五阶段漏斗</h2><p>按五维匹配模型（预算30+板块25+户型15+面积15+标签15）为每位客户实时计算在售房源 Top 3。</p></div>
      <div class="funnel-strip">${STAGES.map((s, i) => `<div class="funnel-step"><small>0${i + 1}</small><span>${s}</span><b>${state.buyers.filter((b) => b.stage === s).length}</b></div>`).join("")}</div>
    </section>
    <div class="chip-tabs" id="buyer-stage-tabs">
      ${stageTabs.map(([v, lab]) => `<button class="chip-tab ${state.buyerStageFilter === v ? "active" : ""}" data-stage="${esc(v)}">${esc(lab)}</button>`).join("")}
    </div>
    <div class="buyer-grid" id="buyer-grid">
      ${list.map((b) => {
        const top3 = topMatches(b, state.listings, 3);
        return `<article class="buyer-card card" data-buyer-id="${b.id}">
          <div class="buyer-head">
            <div class="avatar">${esc(b.name[0])}</div>
            <div><h4>${esc(b.name)} <span class="purpose-tag">${esc(b.purpose)}</span></h4><small>${esc(b.phoneMasked)} · ${esc(b.source)} · 紧急度 ${esc(b.urgency)}</small></div>
            <span class="stage-pill">${esc(b.stage)}</span>
          </div>
          <div class="buyer-req">
            <span>预算 <b>${b.budgetMinWan}–${b.budgetMaxWan}万</b></span>
            <span>${b.minRooms}室起 · ${b.areaMin}–${b.areaMax}㎡</span>
            <span>偏好：${b.preferredDistricts.map(esc).join(" / ")}</span>
          </div>
          <div class="top3-box">
            <div class="top3-title">智能推荐 Top 3（仅匹配在售房源）</div>
            ${top3.length ? top3.map(({ listing, score }, idx) => `
              <div class="top3-row" data-action="open-listing" data-id="${esc(listing.id)}">
                <span class="rank">TOP ${idx + 1}</span>
                <span class="t-name">${esc(listing.title)}</span>
                <span class="t-price">${listing.totalPrice}万</span>
                <b class="t-score">${score.total}分</b>
              </div>`).join("") : `<div class="mini-empty">当前无满足条件的在售房源</div>`}
          </div>
          <div class="buyer-actions">
            <button class="btn btn-sm btn-ghost" data-action="buyer-prev" data-id="${b.id}">← 回退阶段</button>
            <button class="btn btn-sm btn-outline" data-action="open-buyer" data-id="${b.id}">匹配明细</button>
            <button class="btn btn-sm btn-primary" data-action="buyer-next" data-id="${b.id}">推进阶段 →</button>
          </div>
        </article>`;
      }).join("")}
    </div>
  `;
}

export function renderCalculator(state) {
  const c = state.calc;
  const listing = state.listings.find((x) => x.id === c.listingId) || state.listings[0];
  const split = listing.agentSplit || 0.4;
  const comm = commissionBreakdown(listing.totalPrice, c.discountPct, c.ratePct, split);
  const mg = mortgageCalc({ totalPriceWan: comm.dealWan, downRatio: c.downRatio, ratePct: c.rateLoanPct, years: c.years, method: c.method });
  const options = state.listings.map((l) => `<option value="${esc(l.id)}" ${l.id === listing.id ? "selected" : ""}>${esc(l.code)} · ${esc(l.title.split(" · ")[0])}（${l.totalPrice}万 / ${esc(l.status)}）</option>`).join("");

  return `
    <section class="section-intro">
      <div><h2>佣金三级拆账与商业按揭沙盘</h2><p>成交议价、平台管理费、职级分成与月供测算实时联动，公式完全透明可审计。</p></div>
    </section>
    <div class="calc-layout">
      <div class="calc-left">
        <article class="card card-pad">
          <h3 class="block-title">① 标的房源与议价参数</h3>
          <label class="field-label">选择测算房源<select id="calc-listing">${options}</select></label>
          <div class="slider-grid">
            <label>议价折扣 <b id="lbl-discount">${c.discountPct}%</b><input type="range" id="calc-discount" min="0" max="12" step="0.5" value="${c.discountPct}"></label>
            <label>总佣金率 <b id="lbl-rate">${c.ratePct}%</b><input type="range" id="calc-rate" min="1" max="3.5" step="0.1" value="${c.ratePct}"></label>
          </div>
          <div class="comm-flow" id="comm-flow">
            <div class="comm-step main"><small>折后成交价 P_deal</small><strong id="comm-deal">${comm.dealWan}</strong><span>万元（挂牌 ${listing.totalPrice} 万）</span></div>
            <div class="comm-arrow">→</div>
            <div class="comm-step"><small>客户支付总佣金</small><strong id="comm-gross">${comm.grossWan}</strong><span>万元</span></div>
            <div class="comm-arrow">→</div>
            <div class="comm-step"><small>平台管理费 (15%)</small><strong id="comm-platform">${comm.platformWan}</strong><span>万元</span></div>
          </div>
          <div class="split-grid">
            <div class="split-card agent"><small>维护经纪人提成（${esc(listing.agent)} · ${esc(listing.agentTier)} · 比例 ${(split * 100).toFixed(0)}%）</small><strong id="comm-agent">¥${money(comm.agentYuan)}</strong><p>可分配净佣金 ${comm.distributableWan} 万 × ${(split * 100).toFixed(0)}%</p></div>
            <div class="split-card shop"><small>门店留存分成</small><strong id="comm-shop">${comm.shopWan} 万</strong><p>可分配净佣金 ${comm.distributableWan} 万 × ${((1 - split) * 100).toFixed(0)}%</p></div>
          </div>
        </article>

        <article class="card card-pad">
          <div class="card-head-row"><h3 class="block-title">② 商业按揭还款方案</h3>
            <div class="seg-tabs">
              <button class="${c.method === "equal_payment" ? "active" : ""}" data-method="equal_payment">等额本息</button>
              <button class="${c.method === "equal_principal" ? "active" : ""}" data-method="equal_principal">等额本金</button>
            </div>
          </div>
          <div class="slider-grid three">
            <label>首付比例 <b id="lbl-down">${Math.round(c.downRatio * 100)}%</b><input type="range" id="calc-down" min="15" max="80" step="5" value="${Math.round(c.downRatio * 100)}"></label>
            <label>年利率 <b id="lbl-loanrate">${c.rateLoanPct}%</b><input type="range" id="calc-loanrate" min="2.6" max="5.4" step="0.05" value="${c.rateLoanPct}"></label>
            <label>贷款年限 <b id="lbl-years">${c.years}年</b><input type="range" id="calc-years" min="5" max="30" step="1" value="${c.years}"></label>
          </div>
          <div class="mortgage-kpis">
            <div class="m-kpi highlight"><small>${c.method === "equal_payment" ? "每月固定月供" : "首月月供（逐月递减）"}</small><strong id="mortgage-monthly">¥${money(mg.firstPayment)}</strong><span>贷款本金 ¥${money(mg.principalYuan)}</span></div>
            <div class="m-kpi"><small>利息总额</small><strong id="mortgage-interest">¥${money(mg.totalInterestYuan)}</strong><span>${mg.totalInterestWan} 万元</span></div>
            <div class="m-kpi"><small>利息 / 本金比</small><strong id="mortgage-ratio">${mg.interestRatioPct}%</strong><span>还款总额 ${mg.totalPaidWan} 万元</span></div>
          </div>
          ${c.method === "equal_principal" ? `<div class="principal-note">等额本金末月月供约 <b id="mortgage-last">¥${money(mg.lastPayment)}</b>，本金按月均摊，前期还款压力略高但总利息更低。</div>` : ""}
          <div class="curve-box">${mortgageCurveChart(mg, comm.dealWan * (1 - c.downRatio))}</div>
        </article>
      </div>
      <aside class="calc-aside">
        <article class="card card-pad dark-card">
          <h3>经纪人速算卡</h3>
          <p>当前标的：<b>${esc(listing.title)}</b></p>
          <ul class="calc-notes">
            <li>平台管理费固定为总佣金的 15%，剩余 85% 在经纪人与门店间分配。</li>
            <li>按揭本金按折后成交价扣除首付计算（L = P_deal × (1 − 首付比例)）。</li>
            <li>等额本息月供公式：M = L·i·(1+i)ⁿ / ((1+i)ⁿ − 1)。</li>
            <li>等额本金总利息公式：I = L·i·(n+1)/2。</li>
          </ul>
          <button class="btn btn-gold full" data-action="open-listing" data-id="${esc(listing.id)}">查看该房源完整档案</button>
        </article>
      </aside>
    </div>
  `;
}

export function renderListingDrawer(state) {
  const l = state.selectedListingId ? state.listings.find((x) => x.id === state.selectedListingId) || null : null;
  if (!l) return "";
  const comm = commissionBreakdown(l.totalPrice, l.negotiablePct * 100, l.commissionRate * 100, l.agentSplit);
  // Best matching buyers for this listing
  const bestBuyers = state.buyers
    .map((b) => ({ b, s: matchScore(b, l) }))
    .filter((x) => x.s.eligible)
    .sort((a, b) => b.s.total - a.s.total)
    .slice(0, 4);
  const nextSt = NEXT_STATUS[l.status] || "在售";
  return `
    <div class="drawer-mask" data-action="close-drawer"></div>
    <aside class="drawer open" id="listing-drawer" role="dialog" aria-modal="true" aria-label="房源详情">
      <header class="drawer-head">
        <div><span class="code-line">${esc(l.code)} · 挂牌 ${l.listingDaysAgo} 天</span><h3>${esc(l.title)}</h3></div>
        <button class="icon-btn" data-action="close-drawer" id="drawer-close-btn" aria-label="关闭详情抽屉">${icon("close", 20)}</button>
      </header>
      <div class="drawer-body">
        <div class="drawer-hero">${houseThumb(l)}</div>
        <div class="drawer-price-row">
          <div><strong class="drawer-price">${money(l.totalPrice)} 万</strong><span class="muted"> · ${money(l.unitPrice)} 元/㎡</span></div>
          ${statusBadge(l.status)}
        </div>
        <div class="tag-line">${(l.tags || []).map((t) => `<span>${esc(t)}</span>`).join("")}</div>
        <div class="workflow-box">
          <div class="wf-label">房源状态流转（持久化留痕）<small>当前：${esc(l.status)}</small></div>
          <div class="wf-steps">
            ${["在售", "已预定", "已成交"].map((s) => `<span class="${l.status === s ? "cur" : ""}">${s}</span>`).join("<i>→</i>")}
          </div>
          <div class="wf-btns">
            <button class="btn btn-primary btn-sm" id="btn-advance-status" data-action="advance-status" data-id="${esc(l.id)}">推进至「${esc(nextSt)}」</button>
            ${l.status !== "下架" ? `<button class="btn btn-ghost btn-sm" data-action="set-status" data-status="下架" data-id="${esc(l.id)}">下架房源</button>` : `<button class="btn btn-ghost btn-sm" data-action="set-status" data-status="在售" data-id="${esc(l.id)}">恢复上架</button>`}
            <button class="btn btn-outline btn-sm" data-action="drawer-calc" data-id="${esc(l.id)}">佣金测算</button>
          </div>
        </div>
        <h4 class="sub-title">基础参数档案</h4>
        <dl class="spec-grid">
          <div><dt>建筑面积</dt><dd>${l.area} ㎡</dd></div>
          <div><dt>户型格局</dt><dd>${esc(l.layoutText)}</dd></div>
          <div><dt>楼层情况</dt><dd>${l.floor} / ${l.totalFloors} 层${l.elevator ? "（有电梯）" : "（步梯）"}</dd></div>
          <div><dt>朝向装修</dt><dd>${esc(l.orientation)} · ${esc(l.decoration)}</dd></div>
          <div><dt>建成年代</dt><dd>${l.yearBuilt} 年</dd></div>
          <div><dt>产权抵押</dt><dd>${esc(l.mortgageStatus)}</dd></div>
          <div><dt>业主挂牌</dt><dd>${esc(l.ownerName)} · 挂牌日 ${esc(l.listedDate)}</dd></div>
          <div><dt>维护门店</dt><dd>${esc(l.agent)}（${esc(l.agentTier)}）· ${esc(l.shop)}</dd></div>
        </dl>
        <p class="highlight-note">${esc(l.highlights)}</p>
        <h4 class="sub-title">近 6 个月挂牌价格轨迹</h4>
        <div class="chart-frame">${priceHistoryChart(l)}</div>
        <div class="comm-inline">预估成交议价后总佣金 <b>¥${comm.grossWan} 万</b>，经纪人预估分成 <b>¥${comm.agentWan} 万</b>（议价空间 ${(l.negotiablePct * 100).toFixed(1)}%）</div>
        <h4 class="sub-title">潜在意向客源（匹配分排序）</h4>
        <div class="match-buyers">
          ${bestBuyers.length ? bestBuyers.map(({ b, s }) => `<div class="mb-row"><span><b>${esc(b.name)}</b> · ${esc(b.purpose)} · 预算${b.budgetMinWan}-${b.budgetMaxWan}万</span><strong>${s.total} 分</strong></div>`).join("") : `<div class="mini-empty">非「在售」状态房源不计入客源智能匹配推荐。</div>`}
        </div>
      </div>
    </aside>`;
}

export function renderBuyerDrawer(state) {
  const b = state.selectedBuyerId ? state.buyers.find((x) => x.id === state.selectedBuyerId) : null;
  if (!b) return "";
  const ranked = state.listings.map((l) => ({ listing: l, score: matchScore(b, l) })).filter((x) => x.score.eligible).sort((a, c) => c.score.total - a.score.total).slice(0, 8);
  return `
    <div class="drawer-mask" data-action="close-buyer"></div>
    <aside class="drawer open" id="buyer-drawer" role="dialog" aria-modal="true" aria-label="客户匹配明细">
      <header class="drawer-head">
        <div><span class="code-line">${esc(b.id)} · ${esc(b.purpose)} · ${esc(b.stage)}</span><h3>${esc(b.name)} 置业需求画像</h3></div>
        <button class="icon-btn" data-action="close-buyer" aria-label="关闭客户抽屉">${icon("close", 20)}</button>
      </header>
      <div class="drawer-body">
        <p class="highlight-note">${esc(b.followNote)}</p>
        <dl class="spec-grid">
          <div><dt>预算区间</dt><dd>${b.budgetMinWan} – ${b.budgetMaxWan} 万元</dd></div>
          <div><dt>意向板块</dt><dd>${b.preferredDistricts.map(esc).join("、")}</dd></div>
          <div><dt>户型底线</dt><dd>${b.minRooms} 室及以上</dd></div>
          <div><dt>面积偏好</dt><dd>${b.areaMin} – ${b.areaMax} ㎡</dd></div>
        </dl>
        <h4 class="sub-title">Top ${ranked.length} 匹配房源与得分拆解</h4>
        <div class="buyer-match-table">${ranked.map(({ listing, score }, i) => `
          <div class="bmt-card" data-action="open-listing" data-id="${esc(listing.id)}">
            <div class="bmt-top"><strong>#${i + 1} ${esc(listing.title)}</strong><span class="score-badge">${score.total} 分</span></div>
            <div class="bmt-sub">${listing.totalPrice}万 · ${listing.district} · ${esc(listing.layoutText)} · ${listing.area}㎡</div>
            <div class="bmt-bars">预算 ${score.budget}/30 · 板块 ${score.district}/25 · 户型 ${score.rooms}/15 · 面积 ${score.area}/15 · 标签 ${score.tags}/15</div>
          </div>`).join("")}</div>
      </div>
    </aside>`;
}

export function renderImportModal(state) {
  if (!state.importOpen) return "";
  return `
    <div class="modal-mask" id="import-mask">
      <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header class="modal-head"><h3 id="import-title">导入 / 恢复房源数据</h3><button class="icon-btn" data-action="close-import" aria-label="关闭导入弹窗">${icon("close", 20)}</button></header>
        <div class="modal-body">
          <p class="muted">支持上传 <code>.json</code> 文件，或直接粘贴房源 JSON 数组。系统将严格校验 <code>id, title, totalPrice, area</code> 四个必填字段，非法数据会被拒绝并提示原因（绝不覆盖现有数据）。</p>
          <div class="import-actions-row">
            <label class="btn btn-outline btn-sm file-btn">选择本地 .json 文件<input type="file" id="import-file" accept=".json,application/json"></label>
            <button class="btn btn-sm btn-ghost" id="fill-sample-json" data-action="fill-sample">填入合法示例片段</button>
            <button class="btn btn-sm btn-danger-ghost" data-action="reset-seed">恢复出厂 54 套种子数据</button>
          </div>
          <textarea id="import-json" class="json-area" rows="9" spellcheck="false" placeholder='[{"id":"L9001","title":"演示小区 · 3室2厅","totalPrice":420,"area":108,"district":"滨江新区","rooms":3}]'></textarea>
        </div>
        <footer class="modal-foot">
          <button class="btn btn-ghost" data-action="close-import">取消</button>
          <button class="btn btn-primary" id="confirm-import" data-action="confirm-import">校验并导入</button>
        </footer>
      </div>
    </div>`;
}
