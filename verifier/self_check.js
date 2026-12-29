'use strict';

/**
 * One-command self-check harness (offline, zero npm dependencies).
 * Runs:
 *   1. Initial workspace -> run_all.js (expected exit != 0)
 *   2. Clean copy + solution/reference.patch -> run_all.js (expected exit == 0)
 *      - Uses `git apply` when git is installed; always cross-checked via apply_patch.js
 *   3. Clean copy + solution/alternative.patch -> run_all.js (expected exit == 0)
 *   4. 16 mutation cases -> mutants.js (expected all rejected)
 *
 * Exit code 0 only when all four phases meet expectations.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const { applyPatchToDir } = require('./apply_patch');

const ROOT = path.resolve(__dirname, '..');
const VERIFIER = path.join(__dirname, 'run_all.js');

function hasGit() {
  const r = spawnSync('git', ['--version'], { stdio: 'pipe' });
  return r.status === 0;
}

function runNode(script, env) {
  const start = Date.now();
  const r = spawnSync(process.execPath, [script], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 20 * 1024 * 1024,
  });
  return { code: r.status === null ? 1 : r.status, out: `${r.stdout || ''}${r.stderr || ''}`, ms: Date.now() - start };
}

function prepareCleanCopy(patchFileName, useGit) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-check-'));
  const wsDir = path.join(tmp, 'workspace');
  fs.cpSync(path.join(ROOT, 'workspace'), wsDir, { recursive: true });
  if (!patchFileName) return { tmp, wsDir };
  const patchText = fs.readFileSync(path.join(ROOT, 'solution', patchFileName), 'utf8');
  if (useGit) {
    execFileSync('git', ['apply', path.join(ROOT, 'solution', patchFileName)], {
      cwd: tmp,
      stdio: 'pipe',
      env: { ...process.env, GCM_INTERACTIVE: 'never', GIT_TERMINAL_PROMPT: '0' },
    });
  } else {
    applyPatchToDir(tmp, patchText);
  }
  return { tmp, wsDir };
}

function cleanup(tmp) {
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
}

function main() {
  const gitOk = hasGit();
  console.log('############################################################');
  console.log(' B5 WeChat Mini-Program Benchmark - Full Package Self Check');
  console.log(` git available: ${gitOk}; node: ${process.version}; offline OK`);
  console.log('############################################################');
  let allOk = true;

  // 1. Baseline must fail
  console.log('\n=== [1/4] Initial workspace baseline (expect FAIL / exit != 0) ===');
  const b = runNode(VERIFIER, { WORKSPACE_DIR: path.join(ROOT, 'workspace') });
  process.stdout.write(b.out);
  const bOk = b.code !== 0;
  console.log(`--> Baseline exit code = ${b.code} => ${bOk ? 'EXPECTED FAIL (OK)' : 'UNEXPECTED PASS (BAD)'}`);
  allOk = allOk && bOk;

  // 2 & 3. Patches
  const patchChecks = [
    ['solution/reference.patch', 2],
    ['solution/alternative.patch', 3],
  ];
  for (const [pf, idx] of patchChecks) {
    console.log(`\n=== [${idx}/4] ${pf} via git apply (expect PASS / exit 0) ===`);
    if (gitOk) {
      const c1 = prepareCleanCopy(path.basename(pf), true);
      const r1 = runNode(VERIFIER, { WORKSPACE_DIR: c1.wsDir });
      process.stdout.write(r1.out);
      console.log(`--> git apply + run_all exit = ${r1.code}`);
      allOk = allOk && r1.code === 0;
      cleanup(c1.tmp);
    } else {
      console.log('git not found; testing pure-JS apply_patch.js only.');
    }
    console.log(`\n=== [${idx}/4b] ${pf} via pure-JS apply_patch.js (expect PASS / exit 0) ===`);
    const c2 = prepareCleanCopy(path.basename(pf), false);
    const r2 = runNode(VERIFIER, { WORKSPACE_DIR: c2.wsDir });
    process.stdout.write(r2.out);
    console.log(`--> apply_patch.js + run_all exit = ${r2.code}`);
    allOk = allOk && r2.code === 0;
    cleanup(c2.tmp);
  }

  // 4. Mutants
  console.log('\n=== [4/4] Mutation testing (expect all 16 rejected) ===');
  const m = runNode(path.join(__dirname, 'mutants.js'), {});
  process.stdout.write(m.out);
  console.log(`--> mutants.js exit = ${m.code}`);
  allOk = allOk && m.code === 0;

  console.log('\n############################################################');
  console.log(` SELF-CHECK OVERALL: ${allOk ? 'ALL EXPECTATIONS MET (PASS)' : 'FAILED'}`);
  console.log('############################################################');
  process.exit(allOk ? 0 : 1);
}

main();
