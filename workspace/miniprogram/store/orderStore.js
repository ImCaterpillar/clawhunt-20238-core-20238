'use strict';

// Initial list store draft — contains race, pagination and optimistic-update defects.
const orderApi = require('../services/orderApi');

function emptySummary() {
  return { all: 0, pending: 0, picking: 0, done: 0, exception: 0 };
}

function createStore(options = {}) {
  const pageSize = options.pageSize || 20;
  const api = options.api || orderApi;
  const state = {
    warehouse: 'WH01',
    status: 'all',
    items: [],
    nextCursor: null,
    total: 0,
    summary: emptySummary(),
    loading: false,
    loadingMore: false,
    refreshing: false,
    error: '',
  };
  const listeners = new Set();
  const inFlightClaims = new Map();

  function notify() {
    for (const fn of Array.from(listeners)) fn(getState());
  }

  function getState() {
    return JSON.parse(JSON.stringify(state));
  }

  function setFilters(patch = {}) {
    if (patch.warehouse && patch.warehouse !== state.warehouse) {
      state.warehouse = patch.warehouse;
    }
    if (patch.status && patch.status !== state.status) {
      state.status = patch.status;
    }
    state.items = [];
    state.nextCursor = null;
    notify();
  }

  async function loadFirst(opts = {}) {
    state.loading = true;
    state.error = '';
    notify();
    try {
      // BUG: stale response overwrites newer filter state.
      const res = await api.fetchOrders({
        warehouse: state.warehouse,
        status: state.status,
        limit: pageSize,
        cursor: null,
        force: opts.force !== false,
      });
      state.items = res.items.slice();
      state.nextCursor = res.nextCursor;
      state.total = res.total;
      if (res.summary) state.summary = res.summary;
    } catch (err) {
      state.error = (err && err.message) || '加载失败';
    } finally {
      state.loading = false;
      notify();
    }
  }

  async function loadMore() {
    // BUG: ignores loadingMore and nextCursor, duplicates items.
    state.loadingMore = true;
    notify();
    try {
      const res = await api.fetchOrders({
        warehouse: state.warehouse,
        status: state.status,
        limit: pageSize,
        cursor: state.nextCursor,
        force: true,
      });
      state.items = state.items.concat(res.items);
      state.nextCursor = res.nextCursor;
      state.total = res.total;
      if (res.summary) state.summary = res.summary;
    } catch (err) {
      state.error = (err && err.message) || '加载更多失败';
    } finally {
      state.loadingMore = false;
      notify();
    }
  }

  async function refresh() {
    state.refreshing = true;
    notify();
    await loadFirst({ force: true });
    // BUG: refreshing stuck when loadFirst reports failure via state.error.
    if (!state.error) state.refreshing = false;
    notify();
  }

  function applyOrderUpdate(order) {
    if (!order || !order.id) return;
    const idx = state.items.findIndex((o) => o.id === order.id);
    if (idx >= 0 && order.version >= state.items[idx].version) {
      state.items[idx] = order;
    }
    notify();
  }

  function getOrderById(id) {
    return state.items.find((o) => o.id === id) || null;
  }

  async function claim(orderId) {
    const existing = state.items.find((o) => o.id === orderId);
    // BUG: no in-flight dedupe -> double tap sends two different requestIds and rolls back on 409.
    const prevStatus = existing ? existing.status : null;
    if (existing && existing.status === 'pending') {
      existing.status = 'picking';
      notify();
    }
    try {
      const res = await api.claimOrder({
        warehouse: state.warehouse,
        id: orderId,
        operatorId: options.operatorId,
      });
      applyOrderUpdate(res.order);
      return res.order;
    } catch (err) {
      if (existing && prevStatus) {
        existing.status = prevStatus;
      }
      state.error = (err && err.message) || '领取失败';
      notify();
      throw err;
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    getState,
    setFilters,
    loadFirst,
    loadMore,
    refresh,
    claim,
    applyOrderUpdate,
    getOrderById,
    subscribe,
    _inFlightClaims: inFlightClaims,
  };
}

module.exports = { createStore };
