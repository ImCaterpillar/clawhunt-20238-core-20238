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
    return this.loadOrders(tab);
  },

  onPullDownRefresh() {
    return this.loadOrders(this.data.activeTab, true);
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.activeTab) return Promise.resolve();
    this.setData({ activeTab: tab });
    return this.loadOrders(tab);
  },

  // FIXED: monotonic sequence guard drops stale responses; state updates are
  // coalesced into at most two setData calls per request cycle.
  loadOrders(tab, force) {
    const seq = (this._reqSeq || 0) + 1;
    this._reqSeq = seq;
    this.setData({ loading: true });
    return this.api().fetchOrders(tab).then((res) => {
      if (seq !== this._reqSeq) return res;
      const orders = formatOrders(res.items);
      const stats = computeStats(res.items);
      this.setData({ orders, stats, loading: false });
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
