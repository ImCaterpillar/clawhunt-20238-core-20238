'use strict';

const { createStore } = require('../../store/orderStore');

function getSharedStore() {
  const app = typeof getApp === 'function' ? getApp() : null;
  if (app && app.orderStore) return app.orderStore;
  return createStore();
}

Page({
  data: {
    warehouse: 'WH01',
    status: 'all',
    warehouses: [
      { id: 'WH01', name: '华东一号仓' },
      { id: 'WH02', name: '华南二号仓' },
    ],
    tabs: [
      { key: 'all', label: '全部' },
      { key: 'pending', label: '待领取' },
      { key: 'picking', label: '拣货中' },
      { key: 'done', label: '已完成' },
      { key: 'exception', label: '异常' },
    ],
    items: [],
    summary: { all: 0, pending: 0, picking: 0, done: 0, exception: 0 },
    nextCursor: null,
    total: 0,
    loading: false,
    loadingMore: false,
    refreshing: false,
    empty: false,
    error: '',
  },

  onLoad(options = {}) {
    this._store = getSharedStore();
    const initialStatus = options.status || 'all';
    const initialWarehouse = options.warehouse || 'WH01';
    this.setData({ status: initialStatus, warehouse: initialWarehouse });
    this._store.setFilters({ warehouse: initialWarehouse, status: initialStatus });
    // BUG: no store subscription, so detail-page mutations never reflect on list.
    this.loadData();
  },

  onUnload() {
    if (this._unsubscribe) this._unsubscribe();
  },

  onShow() {},

  async loadData(force = true) {
    this.setData({ loading: true, error: '' });
    try {
      await this._store.loadFirst({ force });
      this.syncFromStore();
    } catch (err) {
      this.setData({ error: (err && err.message) || '加载失败', loading: false });
    }
  },

  syncFromStore() {
    const s = this._store.getState();
    this.setData({
      items: s.items,
      summary: s.summary,
      nextCursor: s.nextCursor,
      total: s.total,
      loadingMore: s.loadingMore,
      refreshing: s.refreshing,
      error: s.error,
      empty: !s.loading && s.items.length === 0,
      warehouse: s.warehouse,
      status: s.status,
    });
  },

  async onPullDownRefresh() {
    // BUG: never calls wx.stopPullDownRefresh() when an error happens.
    await this._store.refresh();
    this.syncFromStore();
    wx.stopPullDownRefresh();
  },

  onReachBottom() {
    // BUG: fires loadMore unconditionally even while a previous page load is in flight.
    this._store.loadMore().then(() => this.syncFromStore());
  },

  onSwitchWarehouse(e) {
    // BUG: reads e.detail.value instead of dataset.
    const wh = (e.detail && e.detail.value) || '';
    this.setData({ warehouse: wh });
    this._store.setFilters({ warehouse: wh });
    this.loadData(true);
  },

  onSwitchStatus(e) {
    // BUG: ignores dataset.status and uses e.detail.value.
    const st = (e.detail && e.detail.value) || '';
    this.setData({ status: st, items: [] });
    this._store.setFilters({ status: st });
    this.loadData(true);
  },

  async onClaimTap(e) {
    const id = (e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id) || '';
    if (!id) return;
    try {
      await this._store.claim(id);
      this.syncFromStore();
    } catch (err) {
      this.syncFromStore();
    }
  },

  onOpenDetail(e) {
    const id = (e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id) || '';
    if (!id) return;
    wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}&warehouse=${encodeURIComponent(this.data.warehouse)}` });
  },
});
