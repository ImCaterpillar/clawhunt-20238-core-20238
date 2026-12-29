'use strict';

// Initial integration draft of orderApi — contains known defects to be fixed per TASK.md.
const { request } = require('../utils/request');
const config = require('./config');
const { nextRequestId } = require('../utils/id');

const cache = new Map();

function setBaseUrl(url) {
  config.baseUrl = url;
}

function getBaseUrl() {
  return config.baseUrl;
}

async function fetchWarehouses(options = {}) {
  const res = await request({ url: '/api/v1/warehouses' });
  return res.data.data;
}

async function fetchOrders(params = {}) {
  const { warehouse, status = 'all', limit = 20, cursor = null, force = false } = params;
  // BUG: cache key ignores status and never expires or honors force.
  const key = `${warehouse}`;
  if (!force && cache.has(key)) {
    return cache.get(key);
  }
  const res = await request({
    url: `/api/v1/orders?warehouse=${encodeURIComponent(warehouse)}&status=${encodeURIComponent(status)}`,
    method: 'GET',
  });
  const data = res.data.data;
  cache.set(key, data);
  return data;
}

async function fetchOrderDetail(params = {}) {
  const { warehouse, id } = params;
  // BUG: never sends If-None-Match and fails on 304 instead of returning cached body.
  const res = await request({
    url: `/api/v1/orders/${encodeURIComponent(id)}?warehouse=${encodeURIComponent(warehouse)}`,
    method: 'GET',
  });
  return { detail: res.data.data, etag: res.header.etag || res.header.ETag || '', fromCache: false };
}

async function claimOrder({ warehouse, id, requestId, operatorId }) {
  const rid = requestId || nextRequestId('claim');
  const res = await request({
    url: `/api/v1/orders/${encodeURIComponent(id)}/claim`,
    method: 'POST',
    data: { warehouse, requestId: rid, operatorId: operatorId || config.operatorId },
  });
  cache.clear();
  return { order: res.data.data, replayed: Boolean(res.data.replayed) };
}

async function scanOrder({ warehouse, id, skuId, qty, requestId }) {
  const rid = requestId || nextRequestId('scan');
  const res = await request({
    url: `/api/v1/orders/${encodeURIComponent(id)}/scan`,
    method: 'POST',
    data: { warehouse, skuId, qty, requestId: rid },
  });
  cache.clear();
  return { order: res.data.data, line: res.data.line, replayed: Boolean(res.data.replayed) };
}

async function submitOrder({ warehouse, id, version, requestId }) {
  const rid = requestId || nextRequestId('submit');
  const res = await request({
    url: `/api/v1/orders/${encodeURIComponent(id)}/submit`,
    method: 'POST',
    data: { warehouse, version, requestId: rid },
  });
  cache.clear();
  return { order: res.data.data, replayed: Boolean(res.data.replayed) };
}

function clearCache() {
  cache.clear();
}

module.exports = {
  setBaseUrl,
  getBaseUrl,
  fetchWarehouses,
  fetchOrders,
  fetchOrderDetail,
  claimOrder,
  scanOrder,
  submitOrder,
  clearCache,
};
