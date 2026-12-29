'use strict';

const http = require('http');
const { URL } = require('url');
const { WAREHOUSES, buildOrders } = require('./seed');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function toSummary(order) {
  const { lines, ...summary } = order;
  return clone(summary);
}

function toDetail(order) {
  return clone(order);
}

function createBackendApp() {
  let orders = [];
  let idempotency = new Map();
  let faults = [];
  let stats = {
    totalRequests: 0,
    listRequests: 0,
    detailRequests: 0,
    detail304: 0,
    claimAttempts: 0,
    claimApplied: 0,
    claimReplays: 0,
    scanAttempts: 0,
    scanApplied: 0,
    scanReplays: 0,
    submitAttempts: 0,
    submitApplied: 0,
    submitReplays: 0,
    requests: [],
  };

  function reset() {
    orders = buildOrders();
    idempotency = new Map();
    faults = [];
    stats = {
      totalRequests: 0,
      listRequests: 0,
      detailRequests: 0,
      detail304: 0,
      claimAttempts: 0,
      claimApplied: 0,
      claimReplays: 0,
      scanAttempts: 0,
      scanApplied: 0,
      scanReplays: 0,
      submitAttempts: 0,
      submitApplied: 0,
      submitReplays: 0,
      requests: [],
    };
  }

  reset();

  function etagFor(order) {
    return `"${order.id}-v${order.version}"`;
  }

  function encodeCursor(offset) {
    return Buffer.from(`cursor:${offset}`, 'utf8').toString('base64url');
  }

  function decodeCursor(raw) {
    if (!raw) return 0;
    try {
      const decoded = Buffer.from(String(raw), 'base64url').toString('utf8');
      const m = /^cursor:(\d+)$/.exec(decoded);
      if (!m) return -1;
      return Number(m[1]);
    } catch (_) {
      return -1;
    }
  }

  function findOrder(id, warehouse) {
    return orders.find((o) => o.id === id && o.warehouse === warehouse) || null;
  }

  function warehouseSummary(warehouse) {
    const list = orders.filter((o) => o.warehouse === warehouse);
    return {
      all: list.length,
      pending: list.filter((o) => o.status === 'pending').length,
      picking: list.filter((o) => o.status === 'picking').length,
      done: list.filter((o) => o.status === 'done').length,
      exception: list.filter((o) => o.status === 'exception').length,
    };
  }

  async function handleRequest(req, res) {
    const u = new URL(req.url, 'http://127.0.0.1');
    const pathname = u.pathname;
    const method = req.method || 'GET';
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    let body = {};
    if (rawBody) {
      try {
        body = JSON.parse(rawBody);
      } catch (_) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ code: 40000, message: 'invalid json body' }));
        return;
      }
    }

    function send(status, payload, headers = {}) {
      const h = { 'Content-Type': 'application/json; charset=utf-8', ...headers };
      res.writeHead(status, h);
      if (status === 304 || status === 204) res.end();
      else res.end(JSON.stringify(payload));
    }

    stats.totalRequests += 1;
    stats.requests.push({ method, path: pathname, query: Object.fromEntries(u.searchParams.entries()), body });

    // Test harness control plane (not part of the mini-program public contract).
    if (pathname === '/__test__/reset' && method === 'POST') {
      reset();
      send(200, { code: 0, data: { ok: true } });
      return;
    }
    if (pathname === '/__test__/stats' && method === 'GET') {
      send(200, { code: 0, data: clone(stats) });
      return;
    }
    if (pathname === '/__test__/fault' && method === 'POST') {
      faults.push({
        method: body.method ? String(body.method).toUpperCase() : null,
        pathPrefix: String(body.pathPrefix || '/api/'),
        status: Number(body.status || 503),
        retryAfter: body.retryAfter !== undefined ? String(body.retryAfter) : undefined,
        delayMs: Number(body.delayMs || 0),
        times: body.times === undefined ? 1 : Number(body.times),
        drop: Boolean(body.drop),
        message: body.message || 'injected fault',
        payload: body.payload !== undefined ? body.payload : undefined,
      });
      send(200, { code: 0, data: { ok: true, activeFaults: faults.length } });
      return;
    }

    // Deterministic fault injection for contract resilience tests.
    for (let i = 0; i < faults.length; i += 1) {
      const f = faults[i];
      if (f.times <= 0) continue;
      if (f.method && f.method !== method) continue;
      if (!pathname.startsWith(f.pathPrefix)) continue;
      f.times -= 1;
      if (f.delayMs > 0) await new Promise((r) => setTimeout(r, f.delayMs));
      if (f.drop) {
        req.socket.destroy();
        return;
      }
      const headers = f.retryAfter !== undefined ? { 'Retry-After': f.retryAfter } : {};
      send(f.status, f.payload !== undefined ? f.payload : { code: f.status * 100 + 1, message: f.message }, headers);
      return;
    }

    if (pathname === '/api/v1/warehouses' && method === 'GET') {
      send(200, { code: 0, data: clone(WAREHOUSES) });
      return;
    }

    if (pathname === '/api/v1/orders' && method === 'GET') {
      stats.listRequests += 1;
      const warehouse = u.searchParams.get('warehouse');
      const status = u.searchParams.get('status') || 'all';
      const limitRaw = u.searchParams.get('limit');
      const limit = limitRaw === null ? 20 : Number(limitRaw);
      if (!warehouse || !WAREHOUSES.some((w) => w.id === warehouse)) {
        send(400, { code: 40001, message: 'warehouse is required and must be valid' });
        return;
      }
      if (!['all', 'pending', 'picking', 'done', 'exception'].includes(status)) {
        send(400, { code: 40002, message: 'invalid status filter' });
        return;
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        send(400, { code: 40003, message: 'limit must be an integer between 1 and 50' });
        return;
      }
      const offset = decodeCursor(u.searchParams.get('cursor'));
      if (offset < 0 || offset > 100000) {
        send(400, { code: 40004, message: 'invalid cursor' });
        return;
      }
      const filtered = orders.filter(
        (o) => o.warehouse === warehouse && (status === 'all' || o.status === status)
      );
      const page = filtered.slice(offset, offset + limit).map(toSummary);
      const nextOffset = offset + limit;
      const nextCursor = nextOffset < filtered.length ? encodeCursor(nextOffset) : null;
      send(
        200,
        {
          code: 0,
          data: {
            items: page,
            nextCursor,
            total: filtered.length,
            summary: warehouseSummary(warehouse),
          },
        },
        { ETag: `"orders-${warehouse}-${status}-${orders.filter((o) => o.warehouse === warehouse).reduce((acc, o) => acc + o.version, 0)}"` }
      );
      return;
    }

    const detailMatch = /^\/api\/v1\/orders\/([^/]+)$/.exec(pathname);
    if (detailMatch && method === 'GET') {
      stats.detailRequests += 1;
      const id = decodeURIComponent(detailMatch[1]);
      const warehouse = u.searchParams.get('warehouse');
      const order = findOrder(id, warehouse);
      if (!order) {
        send(404, { code: 40401, message: 'order not found in warehouse' });
        return;
      }
      const etag = etagFor(order);
      const inm = req.headers['if-none-match'];
      if (inm && inm === etag) {
        stats.detail304 += 1;
        send(304, null, { ETag: etag });
        return;
      }
      send(200, { code: 0, data: toDetail(order) }, { ETag: etag });
      return;
    }

    const actionMatch = /^\/api\/v1\/orders\/([^/]+)\/(claim|scan|submit)$/.exec(pathname);
    if (actionMatch && method === 'POST') {
      const id = decodeURIComponent(actionMatch[1]);
      const action = actionMatch[2];
      const warehouse = body.warehouse;
      const requestId = body.requestId;
      if (typeof requestId !== 'string' || requestId.trim() === '') {
        send(400, { code: 40010, message: 'requestId is required for idempotency' });
        return;
      }
      const order = findOrder(id, warehouse);
      if (!order) {
        send(404, { code: 40401, message: 'order not found in warehouse' });
        return;
      }
      const idemKey = `${id}:${action}:${requestId}`;
      if (idempotency.has(idemKey)) {
        const cached = clone(idempotency.get(idemKey));
        cached.replayed = true;
        if (action === 'claim') stats.claimReplays += 1;
        if (action === 'scan') stats.scanReplays += 1;
        if (action === 'submit') stats.submitReplays += 1;
        send(200, cached, { ETag: etagFor(order) });
        return;
      }

      if (action === 'claim') {
        stats.claimAttempts += 1;
        if (order.status !== 'pending') {
          send(409, { code: 40901, message: 'order is not pending claim', data: toDetail(order) });
          return;
        }
        order.status = 'picking';
        order.claimedBy = typeof body.operatorId === 'string' ? body.operatorId : 'operator';
        order.version += 1;
        order.updatedAt += 1000;
        stats.claimApplied += 1;
        const payload = { code: 0, data: toDetail(order), replayed: false };
        idempotency.set(idemKey, clone(payload));
        send(200, payload, { ETag: etagFor(order) });
        return;
      }

      if (action === 'scan') {
        stats.scanAttempts += 1;
        const qty = body.qty;
        if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
          send(400, { code: 40011, message: 'qty must be an integer between 1 and 99' });
          return;
        }
        if (order.status === 'done') {
          send(409, { code: 40903, message: 'order already completed', data: toDetail(order) });
          return;
        }
        if (order.status !== 'pending' && order.status !== 'picking') {
          send(409, { code: 40904, message: 'order status does not allow scan', data: toDetail(order) });
          return;
        }
        const line = order.lines.find((l) => l.skuId === body.skuId);
        if (!line) {
          send(404, { code: 40402, message: 'sku not found in order lines', data: toDetail(order) });
          return;
        }
        if (line.pickedQty + qty > line.planQty) {
          send(422, { code: 42201, message: 'over pick limit exceeded', data: toDetail(order) });
          return;
        }
        line.pickedQty += qty;
        if (order.status === 'pending') order.status = 'picking';
        order.pickedTotal = order.lines.reduce((s, l) => s + l.pickedQty, 0);
        order.version += 1;
        order.updatedAt += 1000;
        stats.scanApplied += 1;
        const payload = {
          code: 0,
          data: toDetail(order),
          line: clone(line),
          replayed: false,
        };
        idempotency.set(idemKey, clone(payload));
        send(200, payload, { ETag: etagFor(order) });
        return;
      }

      if (action === 'submit') {
        stats.submitAttempts += 1;
        if (!Number.isInteger(body.version)) {
          send(400, { code: 40012, message: 'integer version is required' });
          return;
        }
        if (order.status === 'done') {
          const payload = { code: 0, data: toDetail(order), replayed: true };
          idempotency.set(idemKey, clone(payload));
          send(200, payload, { ETag: etagFor(order) });
          return;
        }
        if (order.version !== body.version) {
          send(409, { code: 40902, message: 'version conflict', data: toDetail(order) });
          return;
        }
        order.pickedTotal = order.lines.reduce((s, l) => s + l.pickedQty, 0);
        order.planTotal = order.lines.reduce((s, l) => s + l.planQty, 0);
        if (order.pickedTotal < order.planTotal) {
          send(422, { code: 42202, message: 'incomplete lines cannot submit', data: toDetail(order) });
          return;
        }
        order.status = 'done';
        order.version += 1;
        order.updatedAt += 1000;
        stats.submitApplied += 1;
        const payload = { code: 0, data: toDetail(order), replayed: false };
        idempotency.set(idemKey, clone(payload));
        send(200, payload, { ETag: etagFor(order) });
        return;
      }
    }

    send(404, { code: 40400, message: 'route not found' });
  }

  return { handleRequest, reset, getStats: () => clone(stats) };
}

function startServer(port = 0, host = '127.0.0.1') {
  const app = createBackendApp();
  const server = http.createServer((req, res) => {
    app.handleRequest(req, res).catch((err) => {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code: 50000, message: err.message || 'internal error' }));
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve({
        server,
        app,
        port: address.port,
        baseUrl: `http://${host}:${address.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

module.exports = { startServer, createBackendApp };

if (require.main === module) {
  const port = Number(process.env.PORT || 8787);
  startServer(port).then((s) => {
    // eslint-disable-next-line no-console
    console.log(`[mock-backend] listening at ${s.baseUrl}`);
  });
}
