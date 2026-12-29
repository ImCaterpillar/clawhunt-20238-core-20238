'use strict';

const { createStore } = require('./store/orderStore');

App({
  globalData: {
    baseUrl: '',
    operatorId: 'op-20718',
  },
  onLaunch(options) {
    this.options = options || {};
    this.orderStore = createStore();
  },
});
