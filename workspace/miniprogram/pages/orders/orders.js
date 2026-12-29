const { computeStats, formatOrders } = require('../../utils/selector.js');
const defaultApi = require('../../services/mockApi.js').createApi();

Page({
  data: {
    activeTab: 'all',
    loading: false,
    orders: [],
    stats: { count: 0, pendingCount: 0, totalAmount: 0 },
    lastError: ''
  },

  onLoad(query) {
    const tab = (query && query.tab) || 'all';
    this.setData({ activeTab: tab });
    this.loadOrders(tab);
  },

  onPullDownRefresh() {
    return this.loadOrders(this.data.activeTab, true);
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.activeTab) return;
    this.setData({ activeTab: tab });
    return this.loadOrders(tab);
  },

  // BUGGY: stale responses are applied unconditionally, and every load issues
  // multiple separate setData calls (activeTab/loading/orders/stats/loading).
  loadOrders(tab, force) {
    this.setData({ loading: true });
    return this.api().fetchOrders(tab).then((res) => {
      const formatted = formatOrders(res.items);
      this.setData({ orders: formatted });
      this.setData({ stats: computeStats(res.items) });
      this.setData({ loading: false });
      return res;
    });
  },

  api() {
    return this._api || defaultApi;
  },

  _injectApi(api) {
    this._api = api;
  }
});
