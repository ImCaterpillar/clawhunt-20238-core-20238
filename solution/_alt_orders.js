const selector = require('../../utils/selector.js');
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

  // ALTERNATIVE APPROACH: opaque request token identity + single view-model patch builder.
  loadOrders(tab, force) {
    const token = { tab, at: Date.now() };
    this._inflightToken = token;
    if (!this.data.loading) this.setData({ loading: true });
    return this.api().fetchOrders(tab).then((res) => {
      if (this._inflightToken !== token) return res;
      const nextState = Object.assign(
        { loading: false },
        this.buildViewPatch(res.items)
      );
      this.setData(nextState);
      return res;
    });
  },

  buildViewPatch(rawItems) {
    return {
      orders: selector.formatOrders(rawItems),
      stats: selector.computeStats(rawItems)
    };
  },

  api() {
    return this._api || defaultApi;
  },

  _injectApi(api) {
    this._api = api;
  }
});
