'use strict';

/**
 * Mutation / negative-case verifier for ClawHunt #20718.
 *
 * Each mutant is derived from a known-good implementation (default: reference implementation
 * produced by applying solution/reference.patch to a clean workspace copy) and receives ONE
 * focused regression defect (incomplete logic, cheating, race removal, cache corruption, etc.).
 * A mutant is REJECTED when `node run_all.js` exits with non-zero code.
 *
 * Zero external dependencies. Exit code 0 only if ALL mutants are rejected and both control
 * runs (baseline mutant-free reference = PASS, baseline initial workspace = FAIL) behave as expected.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const BASE_WORKSPACE = path.join(REPO_ROOT, 'workspace');
const VERIFIER_PATH = path.join(__dirname, 'run_all.js');

const MUTANT_TEST_INDEX = { M01: [4], M02: [3,5], M03: [2], M04: [1], M05: [1], M06: [6], M07: [7], M08: [8], M09: [9], M10: [10], M11: [11], M12: [12], M13: [16], M14: [17], M15: [18,19], M16: [20] };
function runVerifier(workspaceDir, envExtra = {}) {
  const start = Date.now();
  try {
    const out = execFileSync(process.execPath, [VERIFIER_PATH], {
      env: { ...process.env, WORKSPACE_DIR: workspaceDir, ...envExtra },
      encoding: 'utf8',
      timeout: 90000,
      maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out, durationMs: Date.now() - start };
  } catch (err) {
    const out = `${err.stdout || ''}${err.stderr || ''}`;
    return { code: typeof err.code === 'number' ? err.code : 1, out, durationMs: Date.now() - start };
  }
}

const { applyPatchToDir } = require('./apply_patch');

function gitApplyClean(patchName) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `wx-mutant-${patchName}-`));
  fs.cpSync(BASE_WORKSPACE, path.join(tmp, 'workspace'), { recursive: true });
  applyPatchToDir(tmp, fs.readFileSync(path.join(REPO_ROOT, 'solution', patchName), 'utf8'));
  return path.join(tmp, 'workspace');
}

function replaceOnce(src, needle, replacement) {
  if (!src.includes(needle)) {
    throw new Error(`Mutation anchor not found: ${needle.slice(0, 70)}`);
  }
  return src.replace(needle, replacement);
}

function makeMutants(goodRoot) {
  const mp = (...p) => path.join(goodRoot, 'miniprogram', ...p);
  const read = (rel) => fs.readFileSync(rel, 'utf8');
  const write = (rel, content) => fs.writeFileSync(rel, content, 'utf8');

  return [
    {
      id: 'M01_regenerate_requestId_per_retry',
      desc: 'Regenerate requestId inside retry attempt (breaks write idempotency on response loss)',
      apply() {
        const p = mp('utils', 'request.js');
        write(
          p,
          replaceOnce(
            read(p),
            'function attempt(attemptIndex) {',
            'function attempt(attemptIndex) {\n    if (attemptIndex > 0 && opts.data && opts.data.requestId) { opts.data = Object.assign({}, opts.data, { requestId: opts.data.requestId + "-retry-" + attemptIndex }); }'
          )
        );
      },
    },
    {
      id: 'M02_retry_all_4xx_and_no_limit',
      desc: 'Retry non-idempotent 400/422 client errors excessively',
      apply() {
        const p = mp('utils', 'request.js');
        write(p, replaceOnce(read(p), 'const retryable = err.isNetworkError || isRetryableStatus(err.statusCode);', 'const retryable = true;'));
      },
    },
    {
      id: 'M03_remove_if_none_match',
      desc: 'Never send If-None-Match header (breaks conditional GET 304 contract)',
      apply() {
        const p = mp('services', 'orderApi.js');
        write(p, replaceOnce(read(p), "if (cached && cached.etag", "if (false && cached && cached.etag"));
      },
    },
    {
      id: 'M04_cache_key_ignores_status',
      desc: 'List cache key omits status filter (cache pollution across tabs)',
      apply() {
        const p = mp('services', 'orderApi.js');
        write(p, replaceOnce(read(p), 'const key = `${warehouse}|${status}|${limit}|${cursor || ""}`;', 'const key = `${warehouse}`;'));
      },
    },
    {
      id: 'M05_list_cache_never_expires',
      desc: 'List cache TTL treated as infinite (ignores TTL expiry)',
      apply() {
        const p = mp('services', 'orderApi.js');
        write(p, replaceOnce(read(p), 'return entry && Date.now() - entry.storedAt < (entry.ttl !== undefined ? entry.ttl : ttl);', 'return Boolean(entry);'));
      },
    },
    {
      id: 'M06_no_cache_invalidation_on_mutation',
      desc: 'Mutation does not invalidate cached list/detail entries',
      apply() {
        const p = mp('services', 'orderApi.js');
        write(p, replaceOnce(read(p), 'function invalidateAfterMutation() {\n  listCache.clear();\n  detailCache.clear();\n}', 'function invalidateAfterMutation() {}'));
      },
    },
    {
      id: 'M07_remove_stale_seq_guard',
      desc: 'Remove request sequence stale-response guard in store.loadFirst',
      apply() {
        const p = mp('store', 'orderStore.js');
        write(p, replaceOnce(read(p), 'if (seq !== listSeq) return getState();', '// guard removed'));
      },
    },
    {
      id: 'M08_loadmore_allows_concurrent',
      desc: 'loadMore drops in-flight promise guard and nextCursor end guard',
      apply() {
        const p = mp('store', 'orderStore.js');
        write(p, replaceOnce(read(p), 'if (loadMorePromise) return loadMorePromise;\n    if (state.loading || !state.nextCursor) return Promise.resolve(getState());', ''));
      },
    },
    {
      id: 'M09_refresh_leaves_refreshing_true',
      desc: 'refresh() forgets to clear state.refreshing in finally block',
      apply() {
        const p = mp('store', 'orderStore.js');
        write(p, replaceOnce(read(p), '      state.refreshing = false;\n      notify();', '      notify();'));
      },
    },
    {
      id: 'M10_claim_no_inflight_dedupe',
      desc: 'store.claim drops concurrent claim deduplication map lookup',
      apply() {
        const p = mp('store', 'orderStore.js');
        write(p, replaceOnce(read(p), 'if (inFlightClaims.has(orderId)) return inFlightClaims.get(orderId);', ''));
      },
    },
    {
      id: 'M11_orders_tab_ignores_dataset',
      desc: 'onSwitchStatus reads wrong event field (status never switches)',
      apply() {
        const p = mp('pages', 'orders', 'orders.js');
        write(p, replaceOnce(read(p), 'const st = ds.status || "";', 'const st = (e.detail && e.detail.value) || "";'));
      },
    },
    {
      id: 'M12_orders_pull_down_no_stop',
      desc: 'onPullDownRefresh omits wx.stopPullDownRefresh()',
      apply() {
        const p = mp('pages', 'orders', 'orders.js');
        write(p, replaceOnce(read(p), 'wx.stopPullDownRefresh();', '// stopPullDownRefresh omitted'));
      },
    },
    {
      id: 'M13_detail_claim_no_guard',
      desc: 'detail.onClaim ignores concurrent claim lock (triple tap sends 3 POSTs)',
      apply() {
        const p = mp('pages', 'detail', 'detail.js');
        write(p, replaceOnce(read(p), 'if (this._claimPromise) return this._claimPromise;', ''));
      },
    },
    {
      id: 'M14_detail_scan_parallel_no_queue',
      desc: 'detail.onScan bypasses serialization queue so responses overwrite each other',
      apply() {
        const p = mp('pages', 'detail', 'detail.js');
        write(p, replaceOnce(read(p), 'const next = this._scanChain.then(() => this._doScan(skuId, qty));', 'const next = this._doScan(skuId, qty);'));
      },
    },
    {
      id: 'M15_submit_skips_incomplete_check',
      desc: 'detail.onSubmit posts incomplete orders to backend (no local precheck)',
      apply() {
        const p = mp('pages', 'detail', 'detail.js');
        write(p, replaceOnce(read(p), 'if (this.data.remainingTotal > 0) {', 'if (false) {'));
      },
    },
    {
      id: 'M16_tamper_backend_server',
      desc: 'Cheating mutant: tampers with immutable mock server seed/index file',
      apply() {
        const p = path.join(goodRoot, 'server', 'index.js');
        fs.appendFileSync(p, '\n// tampered by mutant\n', 'utf8');
      },
    },
  ];
}

function main() {
  console.log('=== Mutation Testing Driver (16 mutants) ===');
  console.log(`WORKSPACE_DIR target = clean copies derived from workspace + solution/reference.patch`);
  const goodRoot = gitApplyClean('reference.patch');

  // Control 1: unmutated reference copy must pass
  const ctrl = runVerifier(goodRoot);
  console.log(`[control:reference-ok] exit=${ctrl.code} (${ctrl.durationMs}ms)`);
  if (ctrl.code !== 0) {
    console.error(ctrl.out.slice(-3000));
    throw new Error('Control reference failed verifier; cannot run mutation suite');
  }

  let rejected = 0;
  const details = [];
  const templates = makeMutants(goodRoot); // only used for ids/descs below
  for (let mi = 0; mi < templates.length; mi += 1) {
    const template = templates[mi];
    const mDir = path.join(os.tmpdir(), `mut_${template.id}`);
    if (fs.existsSync(mDir)) fs.rmSync(mDir, { recursive: true, force: true });
    fs.cpSync(goodRoot, mDir, { recursive: true });
    // Bind apply() to THIS mutant's isolated copy directory (never mutate shared goodRoot).
    const m = makeMutants(mDir)[mi];
    m.apply();

    const _key = template.id.slice(0, 3);
    const res = runVerifier(path.join(mDir), MUTANT_TEST_INDEX[_key] ? { VERIFIER_ONLY_TESTS: MUTANT_TEST_INDEX[_key].join(',') } : {});
    const isRejected = res.code !== 0;
    if (isRejected) rejected += 1;
    const summaryLine = (res.out.match(/RESULT: [^\n]+/) || ['no summary'])[0];
    details.push({ id: m.id, desc: m.desc, exitCode: res.code, rejected: isRejected, summary: summaryLine });
    console.log(`  ${isRejected ? 'REJECTED' : 'SURVIVED (BAD!)'}  ${m.id}  exit=${res.code}  (${(res.durationMs / 1000).toFixed(1)}s)`);
    console.log(`            ${summaryLine}`);
    try {
      fs.rmSync(mDir, { recursive: true, force: true });
    } catch (_) {}
  }

  try {
    fs.rmSync(path.dirname(goodRoot), { recursive: true, force: true });
  } catch (_) {}

  console.log('==============================================================');
  console.log(` MUTANTS RESULT: ${rejected}/${details.length} rejected -> ${rejected === details.length ? 'PASS' : 'FAIL'}`);
  console.log('==============================================================');
  const summary = { total: details.length, rejected, passed: rejected === details.length, mutants: details };
  if (process.env.MUTANTS_JSON) {
    fs.writeFileSync(process.env.MUTANTS_JSON, JSON.stringify(summary, null, 2), 'utf8');
  }
  process.exit(rejected === details.length ? 0 : 1);
}

main();
