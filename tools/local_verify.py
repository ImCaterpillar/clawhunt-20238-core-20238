#!/usr/bin/env python3
"""Offline local verification suite (no third-party deps, works without Docker daemon)."""
import json, os, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run(cmd, expect=0, label=""):
    print(f"\n$ {' '.join(str(x) for x in cmd)}", flush=True)
    p = subprocess.run([str(x) for x in cmd], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = p.stdout.strip()
    if len(out) > 2500:
        try:
            j = json.loads(out)
            s = {k: v for k, v in j.items() if k not in ("mutations", "cases")}
            if "mutations" in j:
                s["mutations_summary"] = [{"name": m["name"], "rejected": m["rejected"], "exit0": m["mutant_exit_code"]} for m in j["mutations"]]
            if "cases" in j and isinstance(j["cases"], list):
                s["cases_summary"] = [{"case": c.get("case"), "passed": c.get("passed")} for c in j["cases"]]
            print(json.dumps(s, ensure_ascii=False, indent=2))
        except Exception:
            print(out[-2500:])
    elif out:
        print(out)
    if p.stderr.strip():
        print("[stderr]", p.stderr.strip()[-1000:])
    print(f"[{label}] exit_code={p.returncode} (expected {expect})", flush=True)
    if p.returncode != expect:
        raise SystemExit(f"FAILED {label}: rc={p.returncode} expected {expect}")


def main():
    pub = ROOT / "environment" / "case.json"
    hidden = sorted((ROOT / "tests" / "hidden_cases").glob("*.json"))
    print(f"=== Local offline verification ({sys.version.split()[0]}) ===", flush=True)
    run([sys.executable, "-B", "tests/grade.py", "--program", "environment/starter/main.py", "--input", pub] + sum([["--case", h] for h in hidden], []), 1, "NOP (unmodified starter must fail)")
    run([sys.executable, "-B", "tests/grade.py", "--program", "solution/main.py", "--input", pub] + sum([["--case", h] for h in hidden], []), 0, "ORACLE full 11-case grade")
    run([sys.executable, "-B", "tests/mutation_harbor.py"], 0, "20 code-level mutants")
    run([sys.executable, "-B", "tools/check_milestones.py"], 0, "DAG check")
    run([sys.executable, "-B", "tools/checkpoint_checks.py", "--checkpoint", "C1"], 0, "C1")
    for c in ("C2", "C3", "C4", "C5"):
        run([sys.executable, "-B", "tools/checkpoint_checks.py", "--checkpoint", c], 0, c)
    run([sys.executable, "-B", "tools/audit_trial.py"], 0, "Anti-cheat audit")
    print("\nALL LOCAL OFFLINE CHECKS PASSED: nop reward=0, oracle reward=1 (11/11 cases), mutations 20/20 killed, C1-C5 pass, audit clean.", flush=True)


if __name__ == "__main__":
    main()
