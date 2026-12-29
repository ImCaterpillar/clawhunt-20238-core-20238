// store.js — Central state + localStorage persistence for EstateAtlas
import { INITIAL_LISTINGS, INITIAL_BUYERS, DISTRICTS } from "./seed.js";
import { NEXT_STATUS, STATUS_LIST } from "./engine.js";

const LS = {
  listings: "estateAtlas.listings.v1",
  favs: "estateAtlas.favs.v1",
  stages: "estateAtlas.buyerStages.v1",
  logs: "estateAtlas.oplogs.v1",
  ui: "estateAtlas.ui.v1",
};

function safeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_e) {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (_e) {
    return false;
  }
}

export function createStore() {
  const persistedListings = safeGet(LS.listings, null);
  const persistedStages = safeGet(LS.stages, {});
  const persistedUi = safeGet(LS.ui, {});

  const state = {
    view: persistedUi.view || "dashboard",
    listings: Array.isArray(persistedListings) && persistedListings.length ? persistedListings : structuredClone(INITIAL_LISTINGS),
    buyers: INITIAL_BUYERS.map((b) => ({ ...b, stage: persistedStages[b.id] || b.stage })),
    favorites: new Set(safeGet(LS.favs, [])),
    logs: safeGet(LS.logs, []),
    districts: DISTRICTS,
    viewMode: persistedUi.viewMode || "grid",
    filters: {
      keyword: "",
      district: "all",
      type: "all",
      status: "all",
      priceBand: "all",
      rooms: "all",
      tag: "all",
      sort: "default",
      onlyFav: false,
      favorites: new Set(),
    },
    selectedListingId: null,
    selectedBuyerId: null,
    buyerStageFilter: "all",
    importOpen: false,
    calc: {
      listingId: (persistedListings && persistedListings[0]?.id) || INITIAL_LISTINGS[0].id,
      discountPct: 3,
      ratePct: 2.5,
      downRatio: 0.3,
      rateLoanPct: 3.6,
      years: 30,
      method: "equal_payment",
    },
  };
  state.filters.favorites = state.favorites;

  const listeners = new Set();
  const notify = (reason = "update") => {
    state.filters.favorites = state.favorites;
    listeners.forEach((fn) => fn(state, reason));
  };

  const persistAll = () => {
    safeSet(LS.listings, state.listings);
    safeSet(LS.favs, [...state.favorites]);
    const st = {};
    state.buyers.forEach((b) => { st[b.id] = b.stage; });
    safeSet(LS.stages, st);
    safeSet(LS.logs, state.logs.slice(0, 80));
    safeSet(LS.ui, { view: state.view, viewMode: state.viewMode });
  };

  return {
    state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setView(v) {
      state.view = v;
      persistAll();
      notify("view");
    },
    setViewMode(m) {
      state.viewMode = m;
      persistAll();
      notify("viewMode");
    },
    setFilter(key, value) {
      state.filters[key] = value;
      notify("filter");
    },
    resetFilters() {
      Object.assign(state.filters, {
        keyword: "", district: "all", type: "all", status: "all",
        priceBand: "all", rooms: "all", tag: "all", sort: "default", onlyFav: false,
      });
      notify("filter-reset");
    },
    toggleFavorite(id) {
      if (state.favorites.has(id)) state.favorites.delete(id);
      else state.favorites.add(id);
      safeSet(LS.favs, [...state.favorites]);
      notify("fav");
      return state.favorites.has(id);
    },
    getListing(id) {
      return state.listings.find((l) => l.id === id) || null;
    },
    openDrawer(id) {
      state.selectedListingId = id;
      notify("drawer-open");
    },
    closeDrawer() {
      state.selectedListingId = null;
      notify("drawer-close");
    },
    openBuyer(id) {
      state.selectedBuyerId = id;
      notify("buyer-open");
    },
    closeBuyer() {
      state.selectedBuyerId = null;
      notify("buyer-close");
    },
    advanceStatus(id, explicitStatus = null) {
      const l = state.listings.find((x) => x.id === id) || null;
      if (!l) return null;
      const prev = l.status;
      const next = explicitStatus || NEXT_STATUS[l.status] || "在售";
      if (!STATUS_LIST.includes(next)) return null;
      l.status = next;
      state.logs.unshift({ time: new Date().toISOString(), id: l.id, from: prev, to: next, action: "房源状态流转" });
      persistAll();
      notify("status");
      return { from: prev, to: next };
    },
    shiftBuyerStage(buyerId, delta) {
      const b = state.buyers.find((x) => x.id === buyerId);
      if (!b) return null;
      const order = ["初步咨询", "实地带看", "复看议价", "意向签约", "按揭审批"];
      const idx = order.indexOf(b.stage);
      const ni = Math.max(0, Math.min(order.length - 1, idx + delta));
      b.stage = order[ni];
      state.logs.unshift({ time: new Date().toISOString(), id: b.id, from: `阶段:${order[idx]}`, to: `阶段:${b.stage}`, action: "客源跟进" });
      persistAll();
      notify("buyer-stage");
      return b.stage;
    },
    setBuyerStageFilter(stage) {
      state.buyerStageFilter = stage;
      notify("buyer-filter");
    },
    setCalc(patch) {
      Object.assign(state.calc, patch);
      notify("calc");
    },
    setImportOpen(open) {
      state.importOpen = !!open;
      notify(open ? "import-open" : "import-close");
    },
    importListings(rows) {
      // Normalize defaults for optional fields so UI never crashes on minimal imports
      const defaults = structuredClone(INITIAL_LISTINGS[0]);
      const normalized = rows.map((r) => ({
        ...defaults,
        ...r,
        area: Number(r.area),
        totalPrice: Number(r.totalPrice),
        rooms: Number(r.rooms || 3),
        halls: Number(r.halls || 2),
        baths: Number(r.baths || 1),
        layoutText: r.layoutText || `${Number(r.rooms || 3)}室${Number(r.halls || 2)}厅`,
        unitPrice: Math.round(Number(r.totalPrice) * 10000 / Number(r.area)),
        district: r.district || defaults.district,
        districtId: r.districtId || defaults.districtId,
        status: STATUS_LIST.includes(r.status) ? r.status : "在售",
        type: r.type || "住宅",
        tags: Array.isArray(r.tags) ? r.tags : [],
        priceHistory: Array.isArray(r.priceHistory) && r.priceHistory.length ? r.priceHistory : defaults.priceHistory,
      }));
      state.listings = normalized;
      state.logs.unshift({ time: new Date().toISOString(), id: `${normalized.length}条`, from: "外部导入", to: "房源库", action: "JSON 数据导入" });
      persistAll();
      notify("import");
      return normalized.length;
    },
    resetSeed() {
      state.listings = structuredClone(INITIAL_LISTINGS);
      state.favorites = new Set();
      state.logs = [];
      try {
        localStorage.removeItem(LS.listings);
        localStorage.removeItem(LS.favs);
        localStorage.removeItem(LS.logs);
        localStorage.removeItem(LS.stages);
      } catch (_e) { /* ignore */ }
      state.buyers = INITIAL_BUYERS.map((b) => ({ ...b }));
      Object.assign(state.filters, {
        keyword: "", district: "all", type: "all", status: "all",
        priceBand: "all", rooms: "all", tag: "all", sort: "default", onlyFav: false,
      });
      state.filters.favorites = state.favorites;
      persistAll();
      notify("reset");
    },
  };
}
