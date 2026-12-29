// engine.js — Pure domain logic for EstateAtlas (#8627 / #00345)
// No DOM access here so formulas stay deterministic and independently testable.

export const STAGES = ["初步咨询", "实地带看", "复看议价", "意向签约", "按揭审批"];
export const STATUS_LIST = ["在售", "已预定", "已成交", "下架"];
export const NEXT_STATUS = { "在售": "已预定", "已预定": "已成交", "已成交": "在售", "下架": "在售" };
export const TIER_SPLIT = { A0: 0.30, A1: 0.35, A2: 0.40, M: 0.45 };
export const PLATFORM_FEE_RATIO = 0.15;

/**
 * Weighted buyer-listing match score (max 100):
 * budget 30 + district 25 + rooms 15 + area 15 + tags 15.
 */
export function matchScore(buyer, listing) {
  if (!listing || listing.status !== "在售") {
    return { total: 0, budget: 0, district: 0, rooms: 0, area: 0, tags: 0, eligible: false };
  }
  const p = Number(listing.totalPrice) || 0;
  const bMin = Number(buyer.budgetMinWan) || 0;
  const bMax = Number(buyer.budgetMaxWan) || 1;
  let budget = 0;
  if (p >= bMin && p <= bMax) {
    budget = 30;
  } else {
    const edge = p < bMin ? bMin : bMax;
    const dev = edge > 0 ? Math.abs(p - edge) / edge : 1;
    budget = dev <= 0.10 ? 18 : (dev <= 0.25 ? 8 : 0);
  }

  const district = (buyer.preferredDistricts || []).includes(listing.district) ? 25 : 0;

  const diffRooms = (Number(listing.rooms) || 0) - (Number(buyer.minRooms) || 0);
  const rooms = diffRooms >= 0 ? 15 : (diffRooms === -1 ? 7 : 0);

  const a = Number(listing.area) || 0;
  const aMin = Number(buyer.areaMin) || 0;
  const aMax = Number(buyer.areaMax) || 0;
  let area = 0;
  if (a >= aMin && a <= aMax) area = 15;
  else if (Math.min(Math.abs(a - aMin), Math.abs(a - aMax)) <= 10) area = 8;

  const wanted = buyer.wantedTags || [];
  const ownTags = listing.tags || [];
  const hit = wanted.filter((t) => ownTags.includes(t)).length;
  const tags = wanted.length ? Math.round((hit / wanted.length) * 15 * 100) / 100 : 15;

  const total = Math.round((budget + district + rooms + area + tags) * 100) / 100;
  return { total, budget, district, rooms, area, tags, eligible: true };
}

export function topMatches(buyer, listings, limit = 3) {
  return listings
    .map((l) => ({ listing: l, score: matchScore(buyer, l) }))
    .filter((x) => x.score.eligible)
    .sort((a, b) => b.score.total - a.score.total || a.listing.totalPrice - b.listing.totalPrice)
    .slice(0, limit);
}

/**
 * Commission waterfall:
 * deal = totalPriceWan * (1 - discountPct/100)
 * gross = deal * (ratePct/100)
 * afterPlatform = gross * (1 - 0.15)
 * agent = afterPlatform * split, shop = afterPlatform * (1 - split)
 */
export function commissionBreakdown(totalPriceWan, discountPct = 3, ratePct = 2.5, split = 0.4) {
  const dealWan = totalPriceWan * (1 - discountPct / 100);
  const grossWan = dealWan * (ratePct / 100);
  const platformWan = grossWan * PLATFORM_FEE_RATIO;
  const distributableWan = grossWan - platformWan;
  const agentWan = distributableWan * split;
  const shopWan = distributableWan - agentWan;
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    dealWan: r2(dealWan),
    dealExactWan: dealWan,
    grossWan: r2(grossWan),
    platformWan: r2(platformWan),
    distributableWan: r2(distributableWan),
    agentWan: r2(agentWan),
    shopWan: r2(shopWan),
    agentYuan: Math.round(agentWan * 10000),
  };
}

/**
 * Mortgage calculator (loan in WAN, converted internally to yuan for schedule).
 * method: 'equal_payment' (等额本息) | 'equal_principal' (等额本金)
 */
export function mortgageCalc({ totalPriceWan, downRatio = 0.3, ratePct = 3.6, years = 30, method = "equal_payment" }) {
  const principalYuan = totalPriceWan * 10000 * (1 - downRatio);
  const i = ratePct / 100 / 12;
  const n = years * 12;
  let monthlyPayment = 0;
  let firstPayment = 0;
  let lastPayment = 0;
  let totalInterest = 0;
  let totalPaid = principalYuan;
  const curve = [];

  if (method === "equal_principal") {
    const base = principalYuan / n;
    firstPayment = base + principalYuan * i;
    lastPayment = base + (principalYuan / n) * i;
    monthlyPayment = firstPayment;
    totalInterest = principalYuan * i * (n + 1) / 2;
    totalPaid = principalYuan + totalInterest;
    const step = Math.max(1, Math.floor(n / 36));
    for (let m = 0; m <= n; m += step) {
      const rem = principalYuan - (principalYuan / n) * m;
      curve.push({ month: m, remainingWan: Math.max(0, rem) / 10000 });
    }
    if (curve[curve.length - 1].month !== n) curve.push({ month: n, remainingWan: 0 });
  } else {
    const factor = Math.pow(1 + i, n);
    monthlyPayment = principalYuan * i * factor / (factor - 1);
    firstPayment = monthlyPayment;
    lastPayment = monthlyPayment;
    totalInterest = monthlyPayment * n - principalYuan;
    totalPaid = monthlyPayment * n;
    let bal = principalYuan;
    const step = Math.max(1, Math.floor(n / 36));
    for (let m = 1; m <= n; m++) {
      const interest = bal * i;
      bal = Math.max(0, bal - (monthlyPayment - interest));
      if (m % step === 0 || m === n || m === 1) curve.push({ month: m, remainingWan: bal / 10000 });
    }
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    method,
    principalYuan: Math.round(principalYuan),
    monthlyPayment: r2(monthlyPayment),
    firstPayment: r2(firstPayment),
    lastPayment: r2(lastPayment),
    totalInterestYuan: Math.round(totalInterest),
    totalInterestWan: r2(totalInterest / 10000),
    totalPaidWan: r2(totalPaid / 10000),
    interestRatioPct: r2((totalInterest / principalYuan) * 100),
    pointsCount: curve.length,
    curve,
  };
}

export function filterListings(listings, f) {
  const kw = (f.keyword || "").trim().toLowerCase();
  const minP = f.priceBand === "all" ? null : Number(f.priceBand.split("-")[0]);
  const maxP = f.priceBand === "all" ? null : Number(f.priceBand.split("-")[1]);
  const filtered = listings.filter((l) => {
    if (kw) {
      const hay = `${l.title} ${l.community} ${l.code} ${l.agent} ${l.district} ${(l.tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    if (f.district !== "all" && l.districtId !== f.district) return false;
    if (f.type !== "all" && l.type !== f.type) return false;
    if (f.status !== "all" && l.status !== f.status) return false;
    if (minP !== null && (l.totalPrice < minP || l.totalPrice >= maxP)) return false;
    if (f.rooms !== "all" && l.rooms < Number(f.rooms)) return false;
    if (f.tag !== "all" && !(l.tags || []).includes(f.tag)) return false;
    if (f.onlyFav && !f.favorites.has(l.id)) return false;
    return true;
  });
  const key = f.sort || "default";
  const sorted = [...filtered];
  if (key === "price_asc") sorted.sort((a, b) => a.totalPrice - b.totalPrice);
  else if (key === "price_desc") sorted.sort((a, b) => b.totalPrice - a.totalPrice);
  else if (key === "unit_asc") sorted.sort((a, b) => a.unitPrice - b.unitPrice);
  else if (key === "area_desc") sorted.sort((a, b) => b.area - a.area);
  else if (key === "days_asc") sorted.sort((a, b) => a.listingDaysAgo - b.listingDaysAgo);
  else sorted.sort((a, b) => b.views - a.views);
  return sorted;
}

export function validateImport(payload) {
  if (!Array.isArray(payload)) {
    return { ok: false, error: "JSON 顶层必须是房源数组（Array）。" };
  }
  if (payload.length === 0) {
    return { ok: false, error: "导入数组为空，请提供至少 1 条房源。" };
  }
  const ids = new Set();
  for (let i = 0; i < payload.length; i++) {
    const row = payload[i];
    if (!row || typeof row !== "object") return { ok: false, error: `第 ${i + 1} 条不是有效对象。` };
    if (!row.id || typeof row.id !== "string") return { ok: false, error: `第 ${i + 1} 条缺少有效字符串字段 id。` };
    if (ids.has(row.id)) return { ok: false, error: `房源 id 重复：${row.id}。` };
    ids.add(row.id);
    if (!row.title || typeof row.title !== "string") return { ok: false, error: `房源 ${row.id} 缺少 title 字段。` };
    const tp = Number(row.totalPrice);
    const ar = Number(row.area);
    if (!Number.isFinite(tp) || tp <= 0) return { ok: false, error: `房源 ${row.id} 的 totalPrice 必须为正数。` };
    if (!Number.isFinite(ar) || ar <= 0) return { ok: false, error: `房源 ${row.id} 的 area 必须为正数。` };
  }
  return { ok: true };
}

export function toCsv(listings) {
  const headers = ["id", "code", "title", "community", "district", "type", "layoutText", "area", "totalPrice", "unitPrice", "status", "orientation", "agent", "listingDaysAgo", "commissionRate"];
  const esc = (v) => {
    const s = String(v === undefined || v === null ? "" : v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = listings.map((l) => headers.map((h) => esc(l[h])).join(","));
  return "﻿" + headers.join(",") + "\n" + rows.join("\n");
}
