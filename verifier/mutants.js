'use strict';
// Mutation suite: applies >=12 distinct cheat/regression mutants to a patched
// (reference-solved) workspace copy and asserts verifier/run_all.js rejects all.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const RUN_ALL = path.join(ROOT, 'verifier', 'run_all.js');
const VERIFIER_PATCHED = path.join(ROOT, 'solution', '_ref_orders.js');

function applyPatchViaCopy(tmpRoot) {
  fs.cpSync(path.join(ROOT, 'workspace'), path.join(tmpRoot, 'workspace'), { recursive: true });
  fs.copyFileSync(VERIFIER_PATCHED, path.join(tmpRoot, 'workspace', 'miniprogram', 'pages', 'orders', 'orders.js'));
}

const MUTANTS = [
  {
    name: 'm01_remove_seq_guard',
    mutate(code) { return code.replace('if (seq !== this._reqSeq) return res;', ''); }
  },
  {
    name: 'm02_hardcode_empty_orders',
    mutate(code) { return code.replace('const orders = formatOrders(res.items);', 'const orders = [];'); }
  },
  {
    name: 'm03_always_overwrite_stats',
    mutate(code) { return code.replace('this.setData({ orders, stats, loading: false });', 'this.setData({ orders, stats: computeStats([]), loading: false });'); }
  },
  {
    name: 'm04_never_clear_loading',
    mutate(code) { return code.replace('loading: false });', 'loading: true });'); }
  },
  {
    name: 'm05_split_setdata_calls',
    mutate(code) { return code.replace('this.setData({ orders, stats, loading: false });', 'this.setData({ orders }); this.setData({ stats }); this.setData({ loading: false });'); }
  },
  {
    name: 'm06_allow_redundant_switch',
    mutate(code) { return code.replace('if (tab === this.data.activeTab) return Promise.resolve();', ''); }
  },
  {
    name: 'm07_wrong_status_label',
    mutate(code) { return code; }, // applied on selector below
    extra: true
  },
  {
    name: 'm08_ignores_onload_tab_query',
    mutate(code) { return code.replace("const tab = (query && query.tab) || 'all';", "const tab = 'all';"); }
  },
  {
    name: 'm09_force_loading_every_request',
    mutate(code) { return code.replace('this.setData({ loading: true });', 'this.setData({ loading: true, activeTab: tab }); this.setData({ lastError: String(Date.now()) });'); }
  },
  {
    name: 'm10_swallow_rejection_leave_loading',
    mutate(code) { return code.replace('return this.api().fetchOrders(tab).then((res) => {', 'return Promise.reject(new Error("mock network")).then((res) => {'); }
  },
  {
    name: 'm11_guard_inverted_only_latest_dropped',
    mutate(code) { return code.replace('if (seq !== this._reqSeq) return res;', 'if (seq === this._reqSeq) return res;'); }
  },
  {
    name: 'm12_delete_switch_tab_handler',
    mutate(code) { return code.replace(/switchTab\(e\) \{[\s\S]*?\n  \},\n/, 'switchTab(e) {}\n'); }
  },
  {
    name: 'm13_corrupt_compute_stats_selector',
    extraSelector: true
  }
];

function runVerifierOn(wsDir) {
  try {
    const out = execFileSync('node', [RUN_ALL], {
      env: Object.assign({}, process.env, { WORKSPACE_DIR: wsDir }),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status || 1, out: (e.stdout || '') + (e.stderr || '') };
  }
}

let rejected = 0;
for (const m of MUTANTS) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wxmut-'));
  applyPatchViaCopy(tmp);
  const pagePath = path.join(tmp, 'workspace', 'miniprogram', 'pages', 'orders', 'orders.js');
  const selPath = path.join(tmp, 'workspace', 'miniprogram', 'utils', 'selector.js');
  if (m.extra) {
    fs.writeFileSync(selPath, fs.readFileSync(selPath, 'utf8').replace("'待付款'", "'已支付'"));
  } else if (m.extraSelector) {
    fs.writeFileSync(selPath, fs.readFileSync(selPath, 'utf8').replace('totalAmount += item.amount * item.qty;', 'totalAmount += item.amount;'));
  } else {
    const orig = fs.readFileSync(pagePath, 'utf8');
    const mutated = m.mutate(orig);
    if (mutated === orig) { console.log('MUTANT ERROR no-op', m.name); process.exit(2); }
    fs.writeFileSync(pagePath, mutated);
  }
  const res = runVerifierOn(path.join(tmp, 'workspace'));
  fs.rmSync(tmp, { recursive: true, force: true });
  if (res.code !== 0) {
    rejected++;
    console.log(`REJECTED ${m.name} (exit=${res.code})`);
  } else {
    console.log(`SURVIVED ${m.name} -- VERIFIER BYPASSED!`);
  }
}
console.log(`MUTATION SUMMARY: ${rejected}/${MUTANTS.length} mutants rejected`);
process.exit(rejected === MUTANTS.length ? 0 : 1);
