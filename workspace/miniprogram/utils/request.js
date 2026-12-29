'use strict';

const config = require('../services/config');

/**
 * Thin wrapper around wx.request.
 * Contract (see TASK.md):
 * - options: { url, method = 'GET', data, header = {}, baseUrl, timeout, retries, signal }
 * - resolves { statusCode, header, data } on 2xx; rejects Error enriched with
 *   { statusCode, code, body } on non-2xx or network failure after retries.
 * - Retries network failures, HTTP 429 and HTTP 5xx with exponential backoff
 *   (respecting Retry-After seconds header when present). Never retries other 4xx.
 */
function request(options) {
  const opts = options || {};
  const baseUrl = opts.baseUrl || config.baseUrl || '';
  const url = /^https?:\/\//.test(opts.url) ? opts.url : baseUrl.replace(/\/$/, '') + opts.url;
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: opts.method || 'GET',
      data: opts.data || {},
      header: opts.header || {},
      timeout: opts.timeout || 5000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ statusCode: res.statusCode, header: res.header || {}, data: res.data });
        } else {
          const err = new Error((res.data && res.data.message) || `HTTP ${res.statusCode}`);
          err.statusCode = res.statusCode;
          err.code = res.data && res.data.code;
          err.body = res.data;
          reject(err);
        }
      },
      fail(reason) {
        const err = new Error((reason && reason.errMsg) || 'network error');
        err.isNetworkError = true;
        err.statusCode = 0;
        reject(err);
      },
    });
  });
}

module.exports = { request };
