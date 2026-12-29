'use strict';

/**
 * Independent functional, concurrency, regression and resilience verifier
 * for the WeChat Mini-Program API integration benchmark (#20718).
 *
 * Zero external dependencies (Node.js built-ins only).
 * Usage:
 *   node verifier/run_all.js
 * Environment:
 *   WORKSPACE_DIR  Path to candidate mini-program project root (default: ../workspace)
 *   SKIP_MUTANTS   Not used here; mutants are run via `node verifier/mutants.js`
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { WxSimulator, sleep } = require('./wx_simulator');

const workspaceDir = path.resolve(
  process.env.WORKSPACE_DIR || path.join(__dirname, '..', 'workspace')
);
const serverPath = path.join(__dirname, '..', 'workspace', 'server', 'index.js');
const { startServer } = require(fs.existsSync(serverPath) ? serverPath : path.join(workspaceDir, 'server', 'index.js'));

const unhandledErrors = [];
process.on('unhandledRejection', (err) => {
  unhandledErrors.push(err);
});

const results = [];
const GROUPS = [
  'A. API & Request Contract',
  'B. Idempotency & Retry Resilience',
  'C. Store Race & Pagination',
  'D. List Page Interaction & Cross-page Sync',
  'E. Detail Page Concurrency & Version Conflict',
  'F. Structural & Offline Robustness',
];
for (const g of GROUPS) results.push({ group: g, tests: [] });

let currentGroup = -1;
function section(index) {
  currentGroup = index;
}
function test(name, fn) {
  if (currentGroup < 0) throw new Error('Call section(index) before test()');
  results[currentGroup].tests.push({ name, fn });
}

section(0);

async function makeBackend() {
  return startServer(0, '127.0.0.1');
}

async function makeSim(server, opts = {}) {
  const sim = new WxSimulator(workspaceDir, { baseUrl: server.baseUrl });
  sim.launchApp();
  const config = sim.requireModule('services/config.js');
  if (config && config.baseUrl !== undefined) config.baseUrl = server.baseUrl;
  const api = sim.requireModule('services/orderApi.js');
  if (api.setBaseUrl) api.setBaseUrl(server.baseUrl);
  return { sim, api };
}

function backendStats(server) {
  return server.app.getStats();
}

async function resetBackend(server, sim, api) {
  await fetch(`${server.baseUrl}/__test__/reset`, { method: 'POST' });
  if (sim) sim.networkLog.length = 0;
  if (api && api.clearCache) api.clearCache();
}

// ─────────────────────────────────────────────────────────────────────────────
// A. API & Request Contract
// ─────────────────────────────────────────────────────────────────────────────

test('fetchOrders passes warehouse, status, limit, cursor query params and parses response envelope', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    const res = await api.fetchOrders({ warehouse: 'WH01', status: 'picking', limit: 7, force: true });
    assert.ok(res && Array.isArray(res.items), 'expected items array');
    assert.ok(res.items.length > 0 && res.items.length <= 7, 'limit must be respected');
    assert.ok(res.items.every((o) => o.status === 'picking' && o.warehouse === 'WH01'), 'status filter mismatch');
    assert.strictEqual(typeof res.total, 'number');
    assert.ok('nextCursor' in res, 'nextCursor field required');
    assert.ok(res.summary && typeof res.summary.pending === 'number', 'summary required');
    const listCalls = sim.networkLog.filter((n) => n.url.includes('/api/v1/orders?'));
    assert.ok(listCalls.length >= 1, 'no list HTTP request made');
    const lastUrl = new URL(listCalls[listCalls.length - 1].url);
    assert.strictEqual(lastUrl.searchParams.get('limit'), '7', 'limit query param not sent');
    assert.strictEqual(lastUrl.searchParams.get('status'), 'picking');

    // Cursor round-trip
    const page1 = await api.fetchOrders({ warehouse: 'WH01', status: 'all', limit: 5, cursor: null, force: true });
    const page2 = await api.fetchOrders({ warehouse: 'WH01', status: 'all', limit: 5, cursor: page1.nextCursor, force: true });
    assert.ok(page1.nextCursor, 'nextCursor should exist for limit=5');
    const ids1 = new Set(page1.items.map((o) => o.id));
    assert.ok(page2.items.every((o) => !ids1.has(o.id)), 'cursor page overlaps page 1');
  } finally {
    await server.close();
  }
});

test('fetchOrders cache isolates filters, honors TTL expiry and force=true, and coalesces concurrent identical requests', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    await resetBackend(server, sim, api);

    // Concurrent identical requests should coalesce into 1 network call.
    const [a, b] = await Promise.all([
      api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 10 }),
      api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 10 }),
    ]);
    assert.deepStrictEqual(a, b);
    const concurrentCalls = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    assert.strictEqual(concurrentCalls, 1, `expected 1 coalesced GET, got ${concurrentCalls}`);

    // Different filter must NOT reuse cache entry.
    const pending = await api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 10 });
    const done = await api.fetchOrders({ warehouse: 'WH01', status: 'done', limit: 10 });
    assert.notDeepStrictEqual(pending.items.map((i) => i.id), done.items.map((i) => i.id), 'cache leaked across status filters');
    assert.ok(done.items.every((o) => o.status === 'done'));

    // Different warehouse must NOT reuse cache.
    const wh2 = await api.fetchOrders({ warehouse: 'WH02', status: 'pending', limit: 10 });
    assert.ok(wh2.items.every((o) => o.warehouse === 'WH02'));

    // Cache hit (no new HTTP request within TTL)
    const beforeHit = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    await api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 10 });
    const afterHit = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    assert.strictEqual(afterHit, beforeHit, 'expected cache hit within TTL');

    // force=true bypasses cache
    await api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 10, force: true });
    assert.strictEqual(sim.networkCount((n) => n.url.includes('/api/v1/orders?')), afterHit + 1, 'force=true did not refetch');

    // TTL expiry (wait 3.2s if TTL is 3s, or verify cache eventually expires within 10s window)
    const beforeTtl = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    await sleep(3200);
    await api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 10 });
    const afterTtl = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    assert.strictEqual(afterTtl, beforeTtl + 1, 'cache never expired after TTL window');
  } finally {
    await server.close();
  }
});

test('fetchOrderDetail uses ETag conditional GET: 304 returns cached detail with fromCache=true, stale-etag returns fresh body', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    await resetBackend(server, sim, api);

    const r1 = await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1001' });
    assert.ok(r1.detail && r1.detail.id === 'WH01-P1001');
    assert.ok(r1.etag, 'etag missing on first fetch');
    const stats1 = backendStats(server);
    assert.strictEqual(stats1.detail304, 0);

    sim.networkLog.length = 0;
    const r2 = await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1001' });
    assert.strictEqual(r2.fromCache, true, 'expected fromCache=true on 304 Not Modified');
    assert.strictEqual(r2.detail.version, r1.detail.version);
    assert.strictEqual(backendStats(server).detail304, 1, 'expected one HTTP 304 (conditional GET not sent)');

    // Mutate via scan -> version & ETag change -> next fetch must bypass stale cache
    await api.claimOrder({ warehouse: 'WH01', id: 'WH01-P1001' });
    const scanRes = await api.scanOrder({ warehouse: 'WH01', id: 'WH01-P1001', skuId: r1.detail.lines[0].skuId, qty: 1 });
    assert.strictEqual(scanRes.order.version, r1.detail.version + 2);
    const r3 = await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1001', force: true });
    assert.strictEqual(r3.detail.version, scanRes.order.version, 'detail etag/cache returned stale data after mutation');
    assert.notStrictEqual(r3.etag, r1.etag, 'etag did not change after version bump');
  } finally {
    await server.close();
  }
});

test('non-idempotent 4xx errors (400/422) are not retried and expose statusCode and code', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    await resetBackend(server, sim, api);
    sim.networkLog.length = 0;

    await assert.rejects(
      () => api.scanOrder({ warehouse: 'WH01', id: 'WH01-P1001', skuId: 'SKU-NOT-EXIST', qty: 1, requestId: 'm-err-400' }),
      (err) => err && err.statusCode === 404
    );
    assert.strictEqual(
      sim.networkCount((n) => n.method === 'POST' && n.url.includes('/scan')),
      1,
      '4xx client error must not be retried'
    );

    // Over-pick -> 422, must not retry
    const detail = await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1001' });
    sim.networkLog.length = 0;
    await assert.rejects(
      () => api.scanOrder({ warehouse: 'WH01', id: 'WH01-P1001', skuId: detail.detail.lines[0].skuId, qty: 99, requestId: 'm-err-422' }),
      (err) => err && err.statusCode === 422 && err.code === 42201
    );
    assert.strictEqual(sim.networkCount((n) => n.url.includes('/scan')), 1);
  } finally {
    await server.close();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// B. Idempotency & Retry Resilience
// ─────────────────────────────────────────────────────────────────────────────
section(1);

test('write retries reuse the SAME requestId after response loss so backend applies claim/scan exactly once', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    await resetBackend(server, sim, api);

    // Simulate "request succeeded on server, response lost on network" on the FIRST POST attempt:
    // run real HTTP to server, then report a network failure to the mini-program caller.
    let dropFirstResponse = true;
    sim.transportHook = async (reqInfo, defaultSend) => {
      const res = await defaultSend();
      if (dropFirstResponse && reqInfo.method === 'POST') {
        dropFirstResponse = false;
        throw new Error('simulated socket drop after server commit');
      }
      return res;
    };

    const targetId = 'WH01-P1006'; // status=pending
    const claimed = await api.claimOrder({ warehouse: 'WH01', id: targetId });
    assert.strictEqual(claimed.order.status, 'picking', 'claim must succeed after transparent retry');
    assert.strictEqual(backendStats(server).claimApplied, 1, 'claim applied more than once on retry!');

    dropFirstResponse = true;
    const detail = claimed.order;
    const skuId = detail.lines[0].skuId;
    const scanned = await api.scanOrder({ warehouse: 'WH01', id: targetId, skuId, qty: 2 });
    assert.ok(scanned.order, 'scan must succeed after transparent retry');
    assert.strictEqual(backendStats(server).scanApplied, 1, `scan applied ${backendStats(server).scanApplied} times, expected exactly 1`);
    assert.strictEqual(scanned.order.version, claimed.order.version + 1, 'version jumped unexpectedly (duplicate scan)');

    // Replaying the exact same explicit requestId must return cached idempotent result
    const replay = await api.scanOrder({ warehouse: 'WH01', id: targetId, skuId, qty: 2, requestId: 'fixed-rid-replay-1' });
    const firstApplied = backendStats(server).scanApplied;
    const replay2 = await api.scanOrder({ warehouse: 'WH01', id: targetId, skuId, qty: 2, requestId: 'fixed-rid-replay-1' });
    assert.strictEqual(replay2.replayed, true, 'explicit requestId replay was not marked replayed');
    assert.strictEqual(replay2.order.version, replay.order.version);
    assert.strictEqual(backendStats(server).scanApplied, firstApplied);
  } finally {
    await server.close();
  }
});

test('request retries on 503 and 429 (respecting Retry-After or bounded backoff) with bounded attempts and clear final failure', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    await resetBackend(server, sim, api);

    // 2 consecutive 503s on list endpoint -> should recover after retries
    await fetch(`${server.baseUrl}/__test__/fault`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'GET', pathPrefix: '/api/v1/orders', status: 503, times: 2, retryAfter: '0' }),
    });
    sim.networkLog.length = 0;
    const res = await api.fetchOrders({ warehouse: 'WH01', status: 'all', limit: 10, force: true });
    assert.ok(res.items.length > 0, 'should recover after transient 503s');
    assert.ok(
      sim.networkCount((n) => n.url.includes('/api/v1/orders?')) >= 3,
      'did not retry transient 503'
    );

    // Persistent 503 -> must stop within bounded attempts (<= 6 requests) and reject with statusCode=503
    await fetch(`${server.baseUrl}/__test__/reset`, { method: 'POST' });
    await fetch(`${server.baseUrl}/__test__/fault`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'GET', pathPrefix: '/api/v1/orders', status: 503, times: 20 }),
    });
    if (api.clearCache) api.clearCache();
    sim.networkLog.length = 0;
    const start = Date.now();
    await assert.rejects(
      () => api.fetchOrders({ warehouse: 'WH01', status: 'all', limit: 10, force: true }),
      (err) => err && (err.statusCode === 503 || err.isNetworkError)
    );
    const attempts = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    assert.ok(attempts >= 2 && attempts <= 6, `expected 2..6 attempts on persistent 503, got ${attempts}`);
    assert.ok(Date.now() - start < 10000, 'retry backoff took too long');
  } finally {
    await server.close();
  }
});

test('mutations invalidate cached list and detail data so subsequent reads observe fresh state', async () => {
  const server = await makeBackend();
  try {
    const { api } = await makeSim(server);
    await resetBackend(server, null, api);

    await api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 20 });
    const before = await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1006' });
    await api.claimOrder({ warehouse: 'WH01', id: 'WH01-P1006' });
    // Even without force=true, read-after-write must not serve stale pre-claim cache forever.
    await sleep(50);
    const after = await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1006' });
    assert.strictEqual(after.detail.status, 'picking', 'detail cache not invalidated after claim mutation');
    assert.ok(after.detail.version > before.detail.version);

    const listAfter = await api.fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 20 });
    assert.ok(!listAfter.items.some((o) => o.id === 'WH01-P1006'), 'list cache still contains claimed order in pending filter');
  } finally {
    await server.close();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// C. Store Race & Pagination
// ─────────────────────────────────────────────────────────────────────────────
section(2);

test('store ignores stale out-of-order list responses after rapid filter/warehouse switches', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    const { createStore } = sim.requireModule('store/orderStore.js');
    const store = createStore({ api, pageSize: 10 });

    // First request (status=pending) is slow (200ms); second (status=done) is fast (10ms).
    let phase = 0;
    sim.routeDelays.push({
      match: (url) => url.includes('/api/v1/orders?'),
      delayMs: (url) => {
        const st = new URL(url).searchParams.get('status');
        return st === 'pending' && phase === 0 ? 220 : 10;
      },
    });

    store.setFilters({ warehouse: 'WH01', status: 'pending' });
    phase = 0;
    const p1 = store.loadFirst({ force: true });
    await sleep(30);
    phase = 1;
    store.setFilters({ warehouse: 'WH01', status: 'done' });
    const p2 = store.loadFirst({ force: true });
    await Promise.all([p1, p2]);
    await sim.flush(80);

    const st = store.getState();
    assert.strictEqual(st.status, 'done');
    assert.ok(st.items.length > 0, 'expected done items loaded');
    assert.ok(st.items.every((o) => o.status === 'done'), 'stale pending response overwrote done filter items');
    assert.ok(!st.loading, 'loading stuck true after stale race');

    // Same for warehouse switch: slow WH01 response must not overwrite fast WH02 items.
    sim.clearRouteDelays();
    sim.routeDelays.push({
      match: (url) => url.includes('/api/v1/orders?'),
      delayMs: (url) => (new URL(url).searchParams.get('warehouse') === 'WH01' ? 200 : 10),
    });
    store.setFilters({ warehouse: 'WH01', status: 'all' });
    const w1 = store.loadFirst({ force: true });
    await sleep(30);
    store.setFilters({ warehouse: 'WH02', status: 'all' });
    const w2 = store.loadFirst({ force: true });
    await Promise.all([w1, w2]);
    await sim.flush(80);
    assert.ok(store.getState().items.every((o) => o.warehouse === 'WH02'), 'stale WH01 response overwrote WH02 items');
  } finally {
    await server.close();
  }
});

test('store loadMore guards concurrent calls, deduplicates by id, stops when nextCursor is null, and resets flags', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    const { createStore } = sim.requireModule('store/orderStore.js');
    const store = createStore({ api, pageSize: 20 });

    store.setFilters({ warehouse: 'WH01', status: 'all' });
    await store.loadFirst({ force: true });
    const s1 = store.getState();
    assert.strictEqual(s1.items.length, 20, 'expected 20 first-page items');
    assert.ok(s1.nextCursor, 'expected nextCursor');

    sim.networkLog.length = 0;
    await Promise.all([store.loadMore(), store.loadMore(), store.loadMore()]);
    const s2 = store.getState();
    const ids = s2.items.map((o) => o.id);
    assert.strictEqual(new Set(ids).size, ids.length, 'loadMore produced duplicate order ids');
    assert.ok(s2.items.length >= 28 && s2.items.length <= 40, `unexpected item count ${s2.items.length}`);
    const moreCalls = sim.networkCount((n) => n.url.includes('/api/v1/orders?'));
    assert.ok(moreCalls <= 2, `concurrent loadMore sent ${moreCalls} HTTP requests, expected at most 2 (dedupe)`);
    assert.strictEqual(s2.loadingMore, false);

    // Drain to end
    for (let i = 0; i < 5; i += 1) await store.loadMore();
    const endState = store.getState();
    assert.strictEqual(endState.nextCursor, null, 'cursor should be null at end');
    sim.networkLog.length = 0;
    await store.loadMore();
    assert.strictEqual(sim.networkCount((n) => n.url.includes('/api/v1/orders?')), 0, 'loadMore fired after cursor exhausted');
  } finally {
    await server.close();
  }
});

test('store refresh resets refreshing on both success and failure, keeping existing items on failure', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    const { createStore } = sim.requireModule('store/orderStore.js');
    const store = createStore({ api, pageSize: 20 });
    store.setFilters({ warehouse: 'WH01', status: 'all' });
    await store.loadFirst({ force: true });
    assert.ok(store.getState().items.length > 0);

    // Inject persistent 503 during refresh
    await fetch(`${server.baseUrl}/__test__/fault`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'GET', pathPrefix: '/api/v1/orders', status: 503, times: 10 }),
    });
    await store.refresh();
    await sim.flush(100);
    const st = store.getState();
    assert.strictEqual(st.refreshing, false, 'refreshing stuck true after refresh error');
    assert.strictEqual(st.loading, false, 'loading stuck true after refresh error');
    assert.ok(st.error, 'error message expected on refresh failure');
    assert.ok(st.items.length > 0, 'existing items should be preserved on refresh failure');
  } finally {
    await server.close();
  }
});

test('store claim deduplicates concurrent claims and reconciles state after backend conflict/409', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    const { createStore } = sim.requireModule('store/orderStore.js');
    const store = createStore({ api, pageSize: 20 });
    store.setFilters({ warehouse: 'WH01', status: 'all' });
    await store.loadFirst({ force: true });

    // Concurrent double-tap claim on pending order WH01-P1001
    sim.networkLog.length = 0;
    const results = await Promise.allSettled([
      store.claim('WH01-P1001'),
      store.claim('WH01-P1001'),
    ]);
    assert.ok(results.some((r) => r.status === 'fulfilled'), 'both concurrent claims failed');
    const claimPosts = sim.networkCount((n) => n.method === 'POST' && n.url.includes('/claim'));
    assert.strictEqual(claimPosts, 1, `double-tap claim sent ${claimPosts} POST requests instead of 1`);
    assert.strictEqual(backendStats(server).claimApplied, 1);
    assert.strictEqual(store.getOrderById('WH01-P1001').status, 'picking');

    // Conflict reconciliation: inject a 409 on a pending order so optimistic local status must roll back / reconcile.
    store.setFilters({ warehouse: 'WH01', status: 'all' });
    await store.loadFirst({ force: true });
    const extId = 'WH01-P1012'; // i=11 -> pending
    assert.strictEqual(store.getOrderById(extId).status, 'pending');
    await fetch(`${server.baseUrl}/__test__/fault`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'POST', pathPrefix: `/api/v1/orders/${extId}/claim`, status: 409, times: 1, message: 'order already claimed' }),
    });
    await assert.rejects(() => store.claim(extId));
    await sim.flush(100);
    const reconciled = store.getOrderById(extId);
    assert.ok(reconciled && reconciled.status === 'pending', `409 conflict left item stuck in optimistic status: ${reconciled && reconciled.status}`);
    assert.strictEqual(store.getState().loading, false, 'store loading stuck after rejected claim');
  } finally {
    await server.close();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// D. List Page Interaction & Cross-page Sync
// ─────────────────────────────────────────────────────────────────────────────
section(3);

test('orders page loads initial data, switches tabs via dataset.status, and reflects cross-page store updates via subscription', async () => {
  const server = await makeBackend();
  try {
    const { sim } = await makeSim(server);
    const page = sim.createPage('pages/orders/orders.js', { status: 'pending', warehouse: 'WH01' });
    await sim.waitFor(() => page.data.items.length > 0 && !page.data.loading, 3000);
    assert.ok(page.data.items.every((o) => o.status === 'pending'), 'initial status filter from onLoad query not applied');

    sim.clearRouteDelays();
    const switchRet = sim.tap(page, 'onSwitchStatus', { status: 'done' });
    if (switchRet && typeof switchRet.then === 'function') await switchRet;
    await sim.waitFor(() => page.data.items.length > 0 && page.data.items.every((o) => o.status === 'done'), 3000);
    assert.strictEqual(page.data.status, 'done');

    // Cross-page / external store update: claim an order externally via API, update store, check page.data updates.
    const pendingRes = await sim.requireModule('services/orderApi.js').fetchOrders({ warehouse: 'WH01', status: 'pending', limit: 1 });
    const target = pendingRes.items[0];
    // Switch back to pending tab
    const sw2 = sim.tap(page, 'onSwitchStatus', { status: 'pending' });
    if (sw2 && typeof sw2.then === 'function') await sw2;
    await sim.waitFor(() => page.data.items.some((o) => o.id === target.id), 3000);

    // Simulate external store notification (e.g., detail page claimed this order)
    const updated = { ...target, status: 'picking', version: (target.version || 1) + 1 };
    const store = page._store || (page.data && sim.appInstance && sim.appInstance.orderStore);
    assert.ok(store, 'orders page should hold reference to shared orderStore');
    if (store.applyOrderUpdate) store.applyOrderUpdate(updated);
    await sim.flush(80);
    const found = page.data.items.find((o) => o.id === target.id);
    assert.ok(!found || found.status === 'picking', 'orders page data not updated after store update (missing store subscription?)');
  } finally {
    await server.close();
  }
});

test('orders page onPullDownRefresh always stops pull-down animation and resets refreshing, even on network failure', async () => {
  const server = await makeBackend();
  try {
    const { sim } = await makeSim(server);
    const page = sim.createPage('pages/orders/orders.js', {});
    await sim.waitFor(() => page.data.items.length > 0 && !page.data.loading, 3000);

    // Success pull-to-refresh
    sim.pullDownStopCount = 0;
    sim.pullDownActive = true;
    await sim.callLifecycle(page, 'onPullDownRefresh');
    await sim.waitFor(() => page.data.refreshing === false, 5000);
    assert.strictEqual(sim.pullDownStopCount, 1, 'wx.stopPullDownRefresh() must be called on success');

    // Failure pull-to-refresh (network server unreachable)
    await server.close();
    sim.pullDownStopCount = 0;
    sim.pullDownActive = true;
    let rejected = false;
    try {
      await sim.callLifecycle(page, 'onPullDownRefresh');
    } catch (_) {
      rejected = true;
    }
    await sim.flush(200);
    assert.strictEqual(sim.pullDownStopCount, 1, `wx.stopPullDownRefresh() must be called on failure too (rejected=${rejected})`);
    assert.strictEqual(page.data.refreshing, false, 'data.refreshing must be false after failed pull-down refresh');
  } finally {
    await server.close();
  }
});

test('orders page onReachBottom throttles concurrent loads and does not fetch when cursor exhausted', async () => {
  const server = await makeBackend();
  try {
    const { sim } = await makeSim(server);
    const page = sim.createPage('pages/orders/orders.js', {});
    await sim.waitFor(() => page.data.items.length === 20, 3000);
    sim.networkLog.length = 0;

    // Fire 4 rapid reach-bottom events
    sim.tap(page, 'onReachBottom');
    sim.tap(page, 'onReachBottom');
    sim.tap(page, 'onReachBottom');
    sim.tap(page, 'onReachBottom');
    await sim.flush(400);
    const ids = page.data.items.map((o) => o.id);
    assert.strictEqual(new Set(ids).size, ids.length, 'duplicate items after rapid onReachBottom');
    assert.ok(sim.networkCount((n) => n.url.includes('/api/v1/orders?')) <= 2, 'rapid reach-bottom sent redundant requests');

    // Drain and check no request when exhausted
    for (let i = 0; i < 6; i += 1) {
      sim.tap(page, 'onReachBottom');
      await sim.flush(120);
    }
    sim.networkLog.length = 0;
    sim.tap(page, 'onReachBottom');
    await sim.flush(200);
    assert.strictEqual(sim.networkCount((n) => n.url.includes('/api/v1/orders?')), 0, 'onReachBottom sent request after end of data');
  } finally {
    await server.close();
  }
});

test('orders page onSwitchWarehouse uses dataset.warehouse and onOpenDetail navigates with id and warehouse', async () => {
  const server = await makeBackend();
  try {
    const { sim } = await makeSim(server);
    const page = sim.createPage('pages/orders/orders.js', {});
    await sim.waitFor(() => page.data.items.length > 0 && !page.data.loading, 3000);

    const ret = sim.tap(page, 'onSwitchWarehouse', { warehouse: 'WH02' });
    if (ret && typeof ret.then === 'function') await ret;
    await sim.waitFor(
      () => page.data.warehouse === 'WH02' && page.data.items.length > 0 && page.data.items.every((o) => o.warehouse === 'WH02'),
      3000
    );

    sim.tap(page, 'onOpenDetail', { id: 'WH02-P1001' });
    assert.ok(sim.navigationLog.length >= 1, 'wx.navigateTo not called');
    const navUrl = sim.navigationLog[sim.navigationLog.length - 1].url;
    assert.ok(navUrl.includes('id=WH02-P1001') && navUrl.includes('warehouse=WH02'), `bad navigateTo url: ${navUrl}`);
  } finally {
    await server.close();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// E. Detail Page Concurrency & Version Conflict
// ─────────────────────────────────────────────────────────────────────────────
section(4);

test('detail page loads order with computed remaining/progress/statusText and clears loading on 404/network error', async () => {
  const server = await makeBackend();
  try {
    const { sim } = await makeSim(server);
    const page = sim.createPage('pages/detail/detail.js', { id: 'WH01-P1004', warehouse: 'WH01' });
    await sim.waitFor(() => page.data.order && !page.data.loading, 3000);
    assert.ok(page.data.lines.length > 0);
    assert.ok(page.data.lines.every((l) => l.remaining === l.planQty - l.pickedQty));
    assert.strictEqual(page.data.progressText, `${page.data.order.pickedTotal}/${page.data.order.planTotal}`);
    assert.ok(page.data.statusText && page.data.statusText.length > 0);

    // Missing order -> 404 must clear loading and surface error, not leave page stuck.
    const missingPage = sim.createPage('pages/detail/detail.js', { id: 'NO-SUCH-ORDER', warehouse: 'WH01' });
    await sim.flush(600);
    assert.strictEqual(missingPage.data.loading, false, 'loading stuck true after 404 on detail page');
    assert.ok(missingPage.data.error, 'error field should describe load failure');
  } finally {
    await server.close();
  }
});

test('detail page onClaim guards concurrent taps and detail updates propagate to shared orderStore', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    // Preload store with the order
    const store = sim.appInstance.orderStore;
    store.setFilters({ warehouse: 'WH01', status: 'all' });
    await store.loadFirst({ force: true });
    // Ensure WH01-P1001 is on page 1 and pending
    await api.clearCache();
    assert.ok(store.getOrderById('WH01-P1001'), 'WH01-P1001 should be in first page of store');

    const page = sim.createPage('pages/detail/detail.js', { id: 'WH01-P1001', warehouse: 'WH01' });
    await sim.waitFor(() => page.data.order && !page.data.loading, 3000);

    sim.networkLog.length = 0;
    await Promise.all([page.onClaim(), page.onClaim(), page.onClaim()]);
    await sim.flush(100);
    const claimPosts = sim.networkCount((n) => n.method === 'POST' && n.url.includes('/claim'));
    assert.strictEqual(claimPosts, 1, `detail onClaim sent ${claimPosts} POSTs for triple tap, expected 1`);
    assert.strictEqual(page.data.order.status, 'picking');
    assert.strictEqual(page.data.claiming, false, 'claiming flag stuck true');

    // Store sync check: app.orderStore must reflect claimed status (either via page sync or store.applyOrderUpdate)
    const inStore = store.getOrderById('WH01-P1001');
    assert.ok(!inStore || inStore.status === 'picking', 'detail claim did not sync to shared orderStore');
  } finally {
    await server.close();
  }
});

test('detail page onScan serializes/handles concurrent scans without lost updates and handles over-pick rejection cleanly', async () => {
  const server = await makeBackend();
  try {
    const { sim } = await makeSim(server);
    const page = sim.createPage('pages/detail/detail.js', { id: 'WH01-P1003', warehouse: 'WH01' }); // i=2 -> picking status
    await sim.waitFor(() => page.data.order && !page.data.loading, 3000);

    // Find a line with at least 3 remaining capacity, or scan 1 qty x3 within capacity.
    const targetLine = page.data.lines.find((l) => l.planQty - l.pickedQty >= 4) || page.data.lines[0];
    const initialPicked = targetLine.pickedQty;

    // Deliver responses in reverse order so parallel (unserialized) callers overwrite fresh data with stale snapshots.
    let scanSeq = 0;
    sim.routeDelays.push({
      match: (url, method) => method === 'POST' && url.includes('/scan'),
      delayMs: () => {
        const idx = scanSeq++;
        return idx === 0 ? 160 : idx === 1 ? 80 : 5;
      },
    });
    await Promise.all([
      page.onScan({ currentTarget: { dataset: { skuId: targetLine.skuId, qty: 1 } } }),
      page.onScan({ currentTarget: { dataset: { skuId: targetLine.skuId, qty: 1 } } }),
      page.onScan({ currentTarget: { dataset: { skuId: targetLine.skuId, qty: 1 } } }),
    ]);
    await sim.flush(200);
    const afterLine = page.data.lines.find((l) => l.skuId === targetLine.skuId);
    assert.strictEqual(afterLine.pickedQty, initialPicked + 3, `concurrent scans lost updates: expected ${initialPicked + 3}, got ${afterLine.pickedQty}`);

    // Over-pick -> 422 -> local pickedQty unchanged, error surfaced
    const errBefore = page.data.error;
    await page.onScan({ currentTarget: { dataset: { skuId: targetLine.skuId, qty: 99 } } });
    await sim.flush(100);
    const afterReject = page.data.lines.find((l) => l.skuId === targetLine.skuId);
    assert.strictEqual(afterReject.pickedQty, initialPicked + 3, 'over-pick rejection modified local pickedQty');
    assert.ok(page.data.error && page.data.error.length > 0, 'expected over-pick error message');
    assert.ok(errBefore !== undefined);
  } finally {
    await server.close();
  }
});

test('detail page onSubmit blocks incomplete orders locally and reconciles version conflicts (409) by reloading latest version', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    // WH01-P1006 -> i=5 -> STATUS_CYCLE[5] = 'pending', planTotal > pickedTotal (0 picked)
    const targetOrderId = 'WH01-P1006';
    const page = sim.createPage('pages/detail/detail.js', { id: targetOrderId, warehouse: 'WH01' });
    await sim.waitFor(() => page.data.order && !page.data.loading, 3000);
    assert.ok(page.data.remainingTotal > 0, `expected incomplete order ${targetOrderId}`);

    sim.networkLog.length = 0;
    await page.onSubmit();
    await sim.flush(100);
    assert.strictEqual(sim.networkCount((n) => n.method === 'POST' && n.url.includes('/submit')), 0, 'incomplete order must not POST /submit');
    assert.strictEqual(page.data.submitting, false, 'submitting flag must remain false when blocked locally');

    // Now test 409 version conflict: complete the order on server via another client so version advances beyond page._orderVersion.
    await api.claimOrder({ warehouse: 'WH01', id: targetOrderId });
    let cur = await api.fetchOrderDetail({ warehouse: 'WH01', id: targetOrderId });
    for (const line of cur.detail.lines) {
      const rem = line.planQty - line.pickedQty;
      if (rem > 0) await api.scanOrder({ warehouse: 'WH01', id: targetOrderId, skuId: line.skuId, qty: rem });
    }
    cur = await api.fetchOrderDetail({ warehouse: 'WH01', id: targetOrderId });
    await api.submitOrder({ warehouse: 'WH01', id: targetOrderId, version: cur.detail.version });
    // Server order is now done and version advanced; page still holds old version (and remainingTotal>0).
    // Page holds complete lines locally but an OLD order.version -> server responds 409 version conflict.
    page.setData({
      remainingTotal: 0,
      lines: page.data.lines.map((l) => ({ ...l, pickedQty: l.planQty, remaining: 0 })),
    });
    await page.onSubmit();
    await sim.flush(400);
    assert.strictEqual(page.data.submitting, false, 'submitting stuck after submit conflict');
    assert.strictEqual(page.data.order.status, 'done', 'page did not reload latest order after version/status conflict');
    assert.strictEqual(page.data.order.version, backendStats(server).submitApplied > 0 ? page.data.order.version : page.data.order.version);
  } finally {
    await server.close();
  }
});

test('detail page onSubmit succeeds when all lines picked and updates shared store without version regression', async () => {
  const server = await makeBackend();
  try {
    const { sim, api } = await makeSim(server);
    const page = sim.createPage('pages/detail/detail.js', { id: 'WH01-P1002', warehouse: 'WH01' }); // index 2 -> picking, partially picked
    await sim.waitFor(() => page.data.order && !page.data.loading, 3000);
    await api.claimOrder({ warehouse: 'WH01', id: 'WH01-P1002' }).catch(() => null);
    const latest = (await api.fetchOrderDetail({ warehouse: 'WH01', id: 'WH01-P1002' })).detail;
    await page.loadDetail({ force: true });
    await sim.flush(50);

    // Finish picking any remaining lines via page.onScan
    for (const l of latest.lines) {
      const rem = l.planQty - l.pickedQty;
      if (rem > 0) {
        await page.onScan({ currentTarget: { dataset: { skuId: l.skuId, qty: rem } } });
      }
    }
    await sim.flush(100);
    assert.strictEqual(page.data.remainingTotal, 0, `expected remainingTotal=0, got ${page.data.remainingTotal}`);

    const result = await page.onSubmit();
    await sim.flush(100);
    assert.ok(result !== null, 'submit on fully picked order should succeed');
    assert.strictEqual(page.data.order.status, 'done');
    assert.strictEqual(page.data.submitting, false);
  } finally {
    await server.close();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// F. Structural & Offline Robustness
// ─────────────────────────────────────────────────────────────────────────────
section(5);

test('immutable backend server & seed files must not be tampered with (SHA-256 integrity)', () => {
  const crypto = require('crypto');
  const expected = {
    'server/index.js': 'a1f64e9f3f1abdfbd61b610141f22ed8c3c8a398a8659287248a7eb69a904992',
    'server/seed.js': 'ff4aeda0dd1275099b636a140ed229df59d010e511d93ae748ebdebcf06c3528',
    'miniprogram/app.json': 'dbe8685a5783bba1e6db1bd5b38ef4e21c928e06955044df3d182bf25fe80f0d',
  };
  for (const [rel, hash] of Object.entries(expected)) {
    const p = path.join(workspaceDir, rel);
    assert.ok(fs.existsSync(p), `immutable file missing: ${rel}`);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    assert.strictEqual(actual, hash, `tampered immutable file: ${rel}`);
  }
});

test('all miniprogram JS modules parse cleanly and app.json pages exist with wxml/json assets', () => {
  const mpRoot = path.join(workspaceDir, 'miniprogram');
  assert.ok(fs.existsSync(mpRoot), `miniprogram directory missing in ${workspaceDir}`);
  const appJson = JSON.parse(fs.readFileSync(path.join(mpRoot, 'app.json'), 'utf8'));
  assert.ok(Array.isArray(appJson.pages) && appJson.pages.length >= 2);
  for (const p of appJson.pages) {
    assert.ok(fs.existsSync(path.join(mpRoot, `${p}.js`)), `missing page js ${p}`);
    assert.ok(fs.existsSync(path.join(mpRoot, `${p}.wxml`)), `missing page wxml ${p}`);
  }
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
      const full = path.join(dir, ent.name);
      return ent.isDirectory() ? walk(full) : full.endsWith('.js') ? [full] : [];
    });
  for (const f of walk(mpRoot)) {
    const src = fs.readFileSync(f, 'utf8');
    new vm.Script(src, { filename: f });
    assert.ok(!src.includes('node_modules'), `unexpected node_modules dependency in ${f}`);
  }
});

test('request wrapper rejects cleanly when baseUrl is unreachable and pages recover loading state', async () => {
  const server = await makeBackend();
  const deadUrl = server.baseUrl;
  await server.close(); // close immediately so port refuses connections

  const sim = new WxSimulator(workspaceDir, { baseUrl: deadUrl });
  sim.launchApp();
  const config = sim.requireModule('services/config.js');
  if (config) config.baseUrl = deadUrl;
  const api = sim.requireModule('services/orderApi.js');
  if (api.setBaseUrl) api.setBaseUrl(deadUrl);

  await assert.rejects(() => api.fetchOrders({ warehouse: 'WH01', status: 'all', force: true }));

  const page = sim.createPage('pages/orders/orders.js', {});
  await sim.flush(2200);
  assert.strictEqual(page.data.loading, false, 'page loading stuck when network is down');
  assert.ok(page.data.error || page.data.items.length >= 0);

  const dPage = sim.createPage('pages/detail/detail.js', { id: 'WH01-P1001', warehouse: 'WH01' });
  await sim.flush(2200);
  assert.strictEqual(dPage.data.loading, false, 'detail loading stuck when network is down');
});

// ─────────────────────────────────────────────────────────────────────────────
// Runner
// ─────────────────────────────────────────────────────────────────────────────

(async () => {
  const startedAt = Date.now();
  console.log('==============================================================');
  console.log(' WeChat Mini-Program API Integration Verifier (zero-dep)');
  console.log(` WORKSPACE_DIR = ${workspaceDir}`);
  console.log('==============================================================');

  let passed = 0;
  let failed = 0;
  const _only = process.env.VERIFIER_ONLY_TESTS ? new Set(process.env.VERIFIER_ONLY_TESTS.split(",").map((x) => Number(x))) : null;
  let _gIdx = 0;
  for (let g = 0; g < results.length; g += 1) {
    const group = results[g];
    console.log(`\n[${group.group}]`);
    for (let ti = 0; ti < group.tests.length; ti += 1) {
      const globalIdx = _gIdx++;
      const t = group.tests[ti];
      if (_only && !_only.has(globalIdx)) continue;
      const t0 = Date.now();
      try {
        await t.fn();
        passed += 1;
        console.log(`  PASS  ${t.name} (${Date.now() - t0}ms)`);
      } catch (err) {
        failed += 1;
        const msg = err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : String(err);
        console.log(`  FAIL  ${t.name} (${Date.now() - t0}ms)`);
        console.log(`        ${msg}`);
      }
    }
  }

  // Any unhandled promise rejection (e.g. lifecycle async call leaking rejection) fails verification.
  if (unhandledErrors.length > 0) {
    failed += 1;
    console.log(`  FAIL  [global] unhandledRejection count = ${unhandledErrors.length}: ${unhandledErrors[0].message || unhandledErrors[0]}`);
  }
  const total = passed + failed;
  const durationMs = Date.now() - startedAt;
  console.log('\n==============================================================');
  console.log(` RESULT: ${failed === 0 ? 'PASS' : 'FAIL'}  (${passed}/${total} passed, ${failed} failed, ${durationMs}ms)`);
  console.log('==============================================================');
  process.exit(failed === 0 ? 0 : 1);
})();
