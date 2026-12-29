'use strict';

/**
 * Zero-dependency WeChat Mini-Program runtime simulator (Node.js built-ins only).
 *
 * Features:
 * - Isolated CommonJS module loader per simulator instance (no cross-test module cache leaks).
 * - Global Page(opts), App(opts), getApp(), wx APIs, Component minimal shim.
 * - Faithful this.setData(patch, cb) supporting WeChat path syntax: 'a.b[0].c', 'items[3].done',
 *   plus deep data snapshots and setData history for interaction assertions.
 * - wx.request bridged to REAL HTTP via Node http/https against the local mock backend,
 *   with configurable response delays (to force out-of-order network races), network drop
 *   injection, timeout handling and a complete request journal.
 * - Interaction helpers: lifecycle invocation, bindtap/catchtap handlers with currentTarget.dataset,
 *   pull-down refresh & reach-bottom simulation, toast / navigation / stopPullDownRefresh journals.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const vm = require('vm');
const { createRequire } = require('module');

function deepClone(val) {
  if (val === undefined) return undefined;
  return JSON.parse(JSON.stringify(val));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tokenizePath(p) {
  // 'items[0].name' -> ['items', '0', 'name']; 'a["k"]' also supported
  const tokens = [];
  const re = /([^.\[\]]+)|\[(\d+|["'][^"']+["'])\]/g;
  let m;
  while ((m = re.exec(p)) !== null) {
    if (m[1] !== undefined) tokens.push(m[1]);
    else {
      let t = m[2];
      if (/^\d+$/.test(t)) t = Number(t);
      else t = t.slice(1, -1);
      tokens.push(t);
    }
  }
  return tokens;
}

function setPath(target, key, value) {
  const tokens = tokenizePath(key);
  if (tokens.length === 0) return;
  let cur = target;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const t = tokens[i];
    const next = tokens[i + 1];
    if (cur[t] === undefined || cur[t] === null || typeof cur[t] !== 'object') {
      cur[t] = typeof next === 'number' ? [] : {};
    }
    cur = cur[t];
  }
  cur[tokens[tokens.length - 1]] = deepClone(value);
}

function applySetData(data, patch) {
  const next = deepClone(data || {});
  for (const [k, v] of Object.entries(patch || {})) {
    if (k.includes('.') || k.includes('[')) setPath(next, k, v);
    else next[k] = deepClone(v);
  }
  return next;
}

function normalizeHeaderKey(header, name) {
  if (!header) return undefined;
  const lower = name.toLowerCase();
  for (const k of Object.keys(header)) {
    if (k.toLowerCase() === lower) return header[k];
  }
  return undefined;
}

class WxSimulator {
  constructor(workspaceDir, options = {}) {
    this.workspaceDir = path.resolve(workspaceDir);
    this.miniRoot = path.join(this.workspaceDir, 'miniprogram');
    this.baseUrl = options.baseUrl || 'http://127.0.0.1:8787';
    this.modules = new Map();
    this.pageRegistry = new Map();
    this.appOptions = null;
    this.appInstance = null;

    // Observability / control surfaces
    this.networkLog = [];
    this.setDataHistory = new Map(); // instance -> history array
    this.lifecycleLog = [];
    this.toastLog = [];
    this.navigationLog = [];
    this.pullDownStopCount = 0;
    this.pullDownActive = false;
    this.storage = new Map();
    this.routeDelays = []; // { match: RegExp|fn, delayMs }
    this.pendingTimers = new Set();
    this.transportHook = null; // optional fn(reqInfo, defaultSend) => Promise<{statusCode, header, data}>

    const self = this;
    this.wx = {
      request(opts) {
        self.handleRequest(opts || {});
      },
      stopPullDownRefresh() {
        self.pullDownStopCount += 1;
        self.pullDownActive = false;
      },
      startPullDownRefresh() {
        self.pullDownActive = true;
      },
      showToast(opts) {
        self.toastLog.push(opts || {});
      },
      hideToast() {},
      showLoading(opts) {
        self.toastLog.push({ type: 'loading', ...(opts || {}) });
      },
      hideLoading() {},
      navigateTo(opts) {
        self.navigationLog.push({ type: 'navigateTo', ...(opts || {}) });
        if (opts && typeof opts.success === 'function') opts.success({ errMsg: 'navigateTo:ok' });
        return Promise.resolve({ errMsg: 'navigateTo:ok' });
      },
      redirectTo(opts) {
        self.navigationLog.push({ type: 'redirectTo', ...(opts || {}) });
        if (opts && typeof opts.success === 'function') opts.success({ errMsg: 'redirectTo:ok' });
      },
      navigateBack(opts) {
        self.navigationLog.push({ type: 'navigateBack', ...(opts || {}) });
      },
      setStorageSync(key, value) {
        self.storage.set(String(key), deepClone(value));
      },
      getStorageSync(key) {
        return self.storage.has(String(key)) ? deepClone(self.storage.get(String(key))) : '';
      },
      removeStorageSync(key) {
        self.storage.delete(String(key));
      },
    };

    this.sandbox = {
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      Promise,
      Date,
      JSON,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Map,
      Set,
      RegExp,
      Error,
      Buffer,
      encodeURIComponent,
      decodeURIComponent,
      Page: (opts) => this.registerPage(opts, self._currentPagePath),
      App: (opts) => {
        this.appOptions = opts;
      },
      Component: (opts) => opts,
      getApp: () => this.appInstance,
      wx: this.wx,
    };
    vm.createContext(this.sandbox);
  }

  setBaseUrl(url) {
    this.baseUrl = url;
    if (this.appInstance && this.appInstance.globalData) {
      this.appInstance.globalData.baseUrl = url;
    }
  }

  setRouteDelay(match, delayMs) {
    this.routeDelays.push({ match, delayMs });
  }

  clearRouteDelays() {
    this.routeDelays = [];
  }

  _load(filePath) {
    const abs = path.resolve(filePath);
    if (this.modules.has(abs)) return this.modules.get(abs).exports;
    if (!fs.existsSync(abs)) {
      // Try .js and index.js
      if (fs.existsSync(abs + '.js')) return this._load(abs + '.js');
      if (fs.existsSync(path.join(abs, 'index.js'))) return this._load(path.join(abs, 'index.js'));
      throw new Error(`Module not found: ${abs}`);
    }
    const code = fs.readFileSync(abs, 'utf8');
    const mod = { exports: {} };
    this.modules.set(abs, mod);
    const localRequire = (spec) => {
      if (spec.startsWith('.') || spec.startsWith('/')) {
        return this._load(path.resolve(path.dirname(abs), spec));
      }
      const req = createRequire(abs);
      return req(spec);
    };
    const script = new vm.Script(`(function(require, module, exports) {\n${code}\n})`, { filename: abs });
    const fn = script.runInContext(this.sandbox);
    fn(localRequire, mod, mod.exports);
    return mod.exports;
  }

  registerPage(opts) {
    if (this._currentPagePath) {
      this.pageRegistry.set(this._currentPagePath, opts);
      const rel = path.relative(this.miniRoot, this._currentPagePath).replace(/\\/g, '/').replace(/\.js$/, '');
      this.pageRegistry.set(rel, opts);
      this.pageRegistry.set(`${rel}.js`, opts);
    }
    this.pageRegistry.set('__lastPage', opts);
    return opts;
  }

  launchApp() {
    this._load(path.join(this.miniRoot, 'app.js'));
    const opts = this.appOptions || { globalData: {} };
    const inst = { ...opts, globalData: deepClone(opts.globalData || {}) };
    this.appInstance = inst;
    if (typeof inst.onLaunch === 'function') inst.onLaunch({ query: {} });
    return inst;
  }

  requireModule(relPathFromMiniprogram) {
    return this._load(path.join(this.miniRoot, relPathFromMiniprogram));
  }

  createPage(pageRelPath, options = {}, hookups = {}) {
    const fullJs = path.join(this.miniRoot, pageRelPath.endsWith('.js') ? pageRelPath : `${pageRelPath}.js`);
    this._currentPagePath = fullJs;
    const relKey = pageRelPath.replace(/\.js$/, '');
    let registered = this.pageRegistry.get(fullJs) || this.pageRegistry.get(relKey) || null;
    if (!registered) {
      const prevPage = this.sandbox.Page;
      this.sandbox.Page = (opts) => {
        registered = opts;
        prevPage(opts);
        return opts;
      };
      try {
        this._load(fullJs);
      } finally {
        this.sandbox.Page = prevPage;
      }
      if (registered) this.pageRegistry.set(fullJs, registered);
    }
    if (!registered) throw new Error(`Page() was not called by ${pageRelPath}`);
    const data = applySetData({}, registered.data || {});
    const instance = { ...registered, data };
    const history = [];
    this.setDataHistory.set(instance, history);
    instance.setData = (patch, cb) => {
      instance.data = applySetData(instance.data, patch);
      history.push({ patch: deepClone(patch || {}), snapshot: deepClone(instance.data), ts: Date.now() });
      if (typeof cb === 'function') cb();
    };
    if (typeof instance.onLoad === 'function') {
      this.lifecycleLog.push({ page: pageRelPath, method: 'onLoad', ts: Date.now() });
      instance.onLoad.call(instance, options);
    }
    // Attach page-specific hookups (e.g., shared store or API spies)
    if (typeof hookups.decorate === 'function') hookups.decorate(instance);
    return instance;
  }

  callLifecycle(instance, name, arg) {
    this.lifecycleLog.push({ method: name, ts: Date.now() });
    if (typeof instance[name] === 'function') return instance[name].call(instance, arg);
    return undefined;
  }

  tap(instance, method, dataset = {}, detail = {}) {
    if (typeof instance[method] !== 'function') throw new Error(`Handler ${method} not found on page`);
    const event = {
      type: 'tap',
      detail,
      target: { dataset },
      currentTarget: { dataset },
    };
    return instance[method].call(instance, event);
  }

  handleRequest(opts) {
    const fullUrl = opts.url || '';
    const method = (opts.method || 'GET').toUpperCase();
    const timeoutMs = Number(opts.timeout) || 8000;
    const entry = {
      url: fullUrl,
      method,
      header: opts.header || {},
      data: opts.data,
      startedAt: Date.now(),
    };
    this.networkLog.push(entry);

    let delayMs = 0;
    for (const rule of this.routeDelays) {
      const matches = typeof rule.match === 'function' ? rule.match(fullUrl, method) : rule.match.test(fullUrl);
      if (matches) {
        delayMs = typeof rule.delayMs === 'function' ? rule.delayMs(fullUrl, method) : rule.delayMs;
      }
    }

    const runHttp = () =>
      new Promise((resolve, reject) => {
        let u;
        try {
          u = new URL(fullUrl);
        } catch (e) {
          reject({ errMsg: `request:fail invalid url ${fullUrl}` });
          return;
        }
        const lib = u.protocol === 'https:' ? https : http;
        let bodyBuf = null;
        const headers = { ...(opts.header || {}) };
        if (opts.data !== undefined && method !== 'GET' && method !== 'HEAD') {
          bodyBuf = Buffer.from(typeof opts.data === 'string' ? opts.data : JSON.stringify(opts.data), 'utf8');
          if (!normalizeHeaderKey(headers, 'content-type')) headers['Content-Type'] = 'application/json';
          headers['Content-Length'] = Buffer.byteLength(bodyBuf);
        } else if (opts.data && Object.keys(opts.data).length > 0 && method === 'GET') {
          for (const [k, v] of Object.entries(opts.data)) {
            u.searchParams.set(k, String(v));
          }
        }
        const req = lib.request(
          {
            hostname: u.hostname,
            port: u.port || (u.protocol === 'https:' ? 443 : 80),
            path: u.pathname + u.search,
            method,
            headers,
            timeout: timeoutMs,
          },
          (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
              const text = Buffer.concat(chunks).toString('utf8');
              let parsed = text;
              const ct = String((res.headers && res.headers['content-type']) || '');
              if (text && ct.includes('json')) {
                try {
                  parsed = JSON.parse(text);
                } catch (_) {}
              }
              resolve({ statusCode: res.statusCode, header: res.headers || {}, data: parsed });
            });
          }
        );
        req.on('timeout', () => {
          req.destroy(new Error('request:fail timeout'));
        });
        req.on('error', (e) => reject({ errMsg: e.message || 'request:fail' }));
        if (bodyBuf) req.write(bodyBuf);
        req.end();
      });

    Promise.resolve()
      .then(() => {
        if (this.transportHook) {
          return this.transportHook({ url: fullUrl, method, data: opts.data, header: opts.header || {} }, runHttp);
        }
        return runHttp();
      })
      .then(
        async (res) => {
          if (delayMs > 0) await sleep(delayMs);
          entry.statusCode = res.statusCode;
          entry.finishedAt = Date.now();
          if (typeof opts.success === 'function') opts.success(res);
          if (typeof opts.complete === 'function') opts.complete(res);
        },
        async (err) => {
          if (delayMs > 0) await sleep(Math.min(delayMs, 20));
          entry.error = err;
          entry.finishedAt = Date.now();
          if (typeof opts.fail === 'function') opts.fail(err);
          if (typeof opts.complete === 'function') opts.complete(err);
        }
      );
  }

  async flush(ms = 30) {
    await sleep(ms);
    // Allow two microtask ticks after timers to settle chained promises.
    await Promise.resolve();
    await Promise.resolve();
  }

  async waitFor(predicate, timeoutMs = 2000, stepMs = 15) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = predicate();
      if (val) return val;
      await sleep(stepMs);
    }
    throw new Error(`waitFor timed out after ${timeoutMs}ms`);
  }

  networkCount(filter) {
    return this.networkLog.filter(filter).length;
  }
}

module.exports = { WxSimulator, sleep, deepClone, applySetData, setPath };
