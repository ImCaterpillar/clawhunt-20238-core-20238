'use strict';
// Zero-dependency WeChat Mini Program runtime simulator.
// Implements Page/App registration, onLoad lifecycle, path-based setData
// ('list[0].done'), setData call accounting, and async event triggering.
const fs = require('fs');
const path = require('path');

function deepClone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function setPath(obj, expr, value) {
  // Supports keys like "orders[0].title" or "stats.count"
  const tokens = expr.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  let cur = obj;
  for (let i = 0; i < tokens.length - 1; i++) {
    const k = tokens[i];
    if (cur[k] === undefined || cur[k] === null) {
      cur[k] = /^\d+$/.test(tokens[i + 1]) ? [] : {};
    }
    cur = cur[k];
  }
  cur[tokens[tokens.length - 1]] = deepClone(value);
}

function createRuntime() {
  let pageConfig = null;
  let appConfig = null;
  const sandboxRequire = (fromFile) => (reqPath) => {
    if (reqPath.startsWith('.')) {
      let target = path.resolve(path.dirname(fromFile), reqPath);
      if (!fs.existsSync(target) && fs.existsSync(target + '.js')) target += '.js';
      delete require.cache[require.resolve(target)];
      return require(target);
    }
    return require(reqPath);
  };

  function Page(opts) { pageConfig = opts; }
  function App(opts) { appConfig = opts; }

  function loadPage(pageJsPath) {
    pageConfig = null;
    const code = fs.readFileSync(pageJsPath, 'utf8');
    const mod = { exports: {} };
    const fn = new Function('require', 'Page', 'App', 'module', 'exports', code);
    fn(sandboxRequire(pageJsPath), Page, App, mod, mod.exports);
    if (!pageConfig) throw new Error('Page() was not registered in ' + pageJsPath);
    const instance = Object.assign({}, pageConfig);
    instance.data = deepClone(pageConfig.data || {});
    const setDataCalls = [];
    instance.setData = function (patch, cb) {
      if (!patch || typeof patch !== 'object') throw new Error('setData expects object');
      setDataCalls.push({ patch: deepClone(patch), keys: Object.keys(patch).sort() });
      for (const k of Object.keys(patch)) setPath(instance.data, k, patch[k]);
      if (typeof cb === 'function') cb();
    };
    instance.__setDataCalls = setDataCalls;
    instance.__getSetDataCount = () => setDataCalls.length;
    instance.__resetSetDataCount = () => { setDataCalls.length = 0; };
    return instance;
  }

  function trigger(page, method, event) {
    if (typeof page[method] !== 'function') throw new Error('Missing page method: ' + method);
    return page[method](event);
  }

  return { loadPage, trigger, App: (opts) => { appConfig = opts; } };
}

module.exports = { createRuntime, setPath };
