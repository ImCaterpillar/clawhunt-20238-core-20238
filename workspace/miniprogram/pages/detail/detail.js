'use strict';

const orderApi = require('../../services/orderApi');

const STATUS_TEXT = {
  pending: '待领取',
  picking: '拣货中',
  done: '已完成',
  exception: '异常',
};

Page({
  data: {
    orderId: '',
    warehouse: '',
    order: null,
    lines: [],
    remainingTotal: 0,
    progressText: '',
    statusText: '',
    loading: false,
    claiming: false,
    submitting: false,
    scanningSkuId: '',
    scanQty: 1,
    error: '',
    toast: '',
  },

  onLoad(options = {}) {
    const warehouse = options.warehouse || 'WH01';
    const orderId = options.id || '';
    this.setData({ orderId, warehouse });
    this.loadDetail();
  },

  onShow() {},

  applyOrder(order, etag) {
    const lines = (order.lines || []).map((l) => ({ ...l, remaining: l.planQty - l.pickedQty }));
    const remainingTotal = lines.reduce((s, l) => s + (l.planQty - l.pickedQty), 0);
    this._orderVersion = order.version;
    this.setData({
      order,
      lines,
      remainingTotal,
      progressText: `${order.pickedTotal}/${order.planTotal}`,
      statusText: STATUS_TEXT[order.status] || order.status,
      etag: etag || this.data.etag || '',
    });
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && app.orderStore && typeof app.orderStore.applyOrderUpdate === 'function') {
      app.orderStore.applyOrderUpdate(order);
    }
  },

  async loadDetail(options = {}) {
    this.setData({ loading: true, error: '' });
    // BUG: when request rejects, loading stays true forever and error is never shown.
    const res = await orderApi.fetchOrderDetail({
      warehouse: this.data.warehouse,
      id: this.data.orderId,
      force: Boolean(options.force),
    });
    this.applyOrder(res.detail, res.etag);
    this.setData({ loading: false });
  },

  onClaim() {
    // BUG: no concurrent claim guard.
    this.setData({ claiming: true });
    return orderApi
      .claimOrder({ warehouse: this.data.warehouse, id: this.data.orderId })
      .then((res) => {
        this.applyOrder(res.order);
        this.setData({ claiming: false, toast: '领取成功' });
        return res.order;
      })
      .catch((err) => {
        this.setData({ claiming: false, error: (err && err.message) || '领取失败' });
        return null;
      });
  },

  onScanInput(e) {
    this.setData({ scanningSkuId: (e.detail && e.detail.value) || '' });
  },

  onQtyInput(e) {
    this.setData({ scanQty: Number((e.detail && e.detail.value) || 1) });
  },

  async onScan(e = {}) {
    const ds = (e.currentTarget && e.currentTarget.dataset) || {};
    const skuId = ds.skuId || this.data.scanningSkuId;
    const qty = ds.qty !== undefined ? Number(ds.qty) : Number(this.data.scanQty || 1);
    if (!skuId) return null;
    this.setData({ scanningSkuId: skuId, error: '' });
    try {
      // BUG: concurrent scans for the same line are not serialized and stale results overwrite.
      const res = await orderApi.scanOrder({
        warehouse: this.data.warehouse,
        id: this.data.orderId,
        skuId,
        qty,
      });
      this.applyOrder(res.order);
      this.setData({ toast: `已扫码 ${skuId}` });
      return res.order;
    } catch (err) {
      this.setData({ error: (err && err.message) || '扫码失败' });
      return null;
    }
  },

  async onSubmit() {
    // BUG: submits incomplete orders and ignores optimistic concurrency (version conflicts).
    this.setData({ submitting: true, error: '' });
    try {
      const res = await orderApi.submitOrder({
        warehouse: this.data.warehouse,
        id: this.data.orderId,
        version: this.data.order ? this.data.order.version : 0,
      });
      this.applyOrder(res.order);
      this.setData({ submitting: false, toast: '提交成功' });
      return res.order;
    } catch (err) {
      this.setData({ submitting: false, error: (err && err.message) || '提交失败' });
      return null;
    }
  },
});
