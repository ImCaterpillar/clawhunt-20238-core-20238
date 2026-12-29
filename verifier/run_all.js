'use strict';
// Independent acceptance verifier for the WeChat Mini Program performance task.
// Usage: WORKSPACE_DIR=/path/to/workspace node verifier/run_all.js
const fs = require('fs');
const path = require('path');
const { createRuntime } = require('./wx_simulator.js');

const WORKSPACE = process.env.WORKSPACE_DIR
  ? path.resolve(process.env.WORKSPACE_DIR)
  : path.resolve(__dirname, '..', 'workspace');

const results = [];
function check(name, cond, detail) {
  results.push({ name, pass: !!cond, detail: detail || '' });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? ' -- ' + detail : ''));
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function controlledApi() {
  const pending = [];
  return {
    calls: [],
    fetchOrders(tab) {
      return new Promise((resolve) => {
        this.calls.push(tab);
        pending.push({ tab, resolve });
      });
    },
    respond(index, tab, items, serverVersion) {
      const p = pending[index];
      if (!p) throw new Error('no pending request at global index ' + index);
      p.resolve({ tab: p.tab, serverVersion: serverVersion || 7, items });
    },
    pendingCount: () => pending.length
  };
}

const DATASETS = require(path.join(WORKSPACE, 'miniprogram', 'services', 'mockApi.js')).DATASETS;

async function main() {
  console.log('WORKSPACE_DIR=' + WORKSPACE);
  const pageFile = path.join(WORKSPACE, 'miniprogram', 'pages', 'orders', 'orders.js');
  if (!fs.existsSync(pageFile)) {
    check('page_exists', false);
    process.exit(1);
  }

  // --- Suite 1: initial load & pure functionality ---
  {
    const rt = createRuntime();
    const page = rt.loadPage(pageFile);
    const api = require(path.join(WORKSPACE, 'miniprogram', 'services', 'mockApi.js')).createApi(() => 5);
    page._injectApi(api);
    page.onLoad({ tab: 'all' });
    check('loading_true_during_fetch', page.data.loading === true);
    await sleep(40);
    check('initial_orders_rendered', page.data.orders.length === 4, 'count=' + page.data.orders.length);
    check('initial_stats_correct', page.data.stats.count === 4 && page.data.stats.pendingCount === 2 && page.data.stats.totalAmount === 2345,
      JSON.stringify(page.data.stats));
    check('formatted_status_text', page.data.orders[0].statusText === '待付款' && page.data.orders[1].totalText === '¥1299.00');
    check('loading_false_after_load', page.data.loading === false);

    // SetData performance: after activeTab already set in onLoad, a single load cycle
    // must coalesce state updates into at most 2 setData calls (1 start + 1 completion).
    page.__resetSetDataCount();
    await page.onPullDownRefresh();
    const n = page.__getSetDataCount();
    check('setdata_coalesced_refresh', n <= 2, 'setData calls during refresh=' + n + ' (require <=2)');
  }

  // --- Suite 2: race condition on rapid tab switch (slow 'all', fast 'pending') ---
  {
    const rt = createRuntime();
    const page = rt.loadPage(pageFile);
    const api = controlledApi();
    page._injectApi(api);
    const p1 = page.onLoad({ tab: 'all' });      // req0: tab=all (slow)
    const p2 = page.switchTab({ currentTarget: { dataset: { tab: 'pending' } } }); // req1: tab=pending (fast)
    check('switch_tab_updates_active_immediately', page.data.activeTab === 'pending');
    // Respond out of order: pending first, then stale all.
    api.respond(1, 'pending', DATASETS.pending);
    await p2;
    const snapshotAfterFast = JSON.stringify(page.data.orders);
    api.respond(0, 'all', DATASETS.all);
    await p1;
    check('stale_response_ignored_race', page.data.activeTab === 'pending' && JSON.stringify(page.data.orders) === snapshotAfterFast,
      'orders ids=' + page.data.orders.map((o) => o.id).join(','));
    check('stats_match_visible_tab_after_race', page.data.stats.count === 2 && page.data.stats.pendingCount === 2);
  }

  // --- Suite 3: same-tab overlapping refresh (out-of-order refresh) ---
  {
    const rt = createRuntime();
    const page = rt.loadPage(pageFile);
    const api = controlledApi();
    page._injectApi(api);
    const p1 = page.onLoad({ tab: 'all' });      // req index 0 (all)
    page.switchTab({ currentTarget: { dataset: { tab: 'done' } } }); // req index 1 (done, slow)
    const p2 = page.onPullDownRefresh();         // req index 2 (done refresh, fast)
    check('switch_tab_to_done_active', page.data.activeTab === 'done');
    // Respond newest refresh (index 2) first, older same-tab req (index 1) and stale tab req (index 0) last.
    api.respond(2, 'done', DATASETS.done, 8);
    await p2;
    api.respond(0, 'all', DATASETS.all, 5);
    api.respond(1, 'done', [{ id: 'OLD', title: '旧缓存', status: 'done', amount: 1, qty: 1 }], 6);
    await p1;
    await sleep(5);
    check('overlapping_requests_no_regression', page.data.orders.some((o) => o.id === 'OLD') === false,
      'ids=' + page.data.orders.map((o) => o.id).join(','));
  }

  // --- Suite 4: boundary / idempotent behavior & error resilience ---
  {
    const rt = createRuntime();
    const page = rt.loadPage(pageFile);
    const api = require(path.join(WORKSPACE, 'miniprogram', 'services', 'mockApi.js')).createApi(() => 5);
    page._injectApi(api);
    page.onLoad({ tab: 'done' });
    await sleep(30);
    page.__resetSetDataCount();
    const r = page.switchTab({ currentTarget: { dataset: { tab: 'done' } } });
    if (r && typeof r.then === 'function') await r;
    check('redundant_tab_switch_noop', page.__getSetDataCount() === 0 && page.data.orders.length === 2);
    check('loading_cleared_after_done_load', page.data.loading === false);
    // pure function contract
    const sel = require(path.join(WORKSPACE, 'miniprogram', 'utils', 'selector.js'));
    const st = sel.computeStats([]);
    check('empty_stats_contract', st.count === 0 && st.totalAmount === 0 && st.pendingCount === 0);
  }

  const failed = results.filter((r) => !r.pass);
  console.log('SUMMARY: total=' + results.length + ' passed=' + (results.length - failed.length) + ' failed=' + failed.length);
  if (failed.length) {
    console.log('VERIFIER RESULT: FAIL (reward=0)');
    process.exit(1);
  }
  console.log('VERIFIER RESULT: PASS (reward=1)');
  process.exit(0);
}

main().catch((e) => { console.error('VERIFIER ERROR', e); process.exit(2); });
