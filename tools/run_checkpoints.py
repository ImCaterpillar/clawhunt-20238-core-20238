#!/usr/bin/env python3
"""Run C1-C5 checkpoints sequentially and record real timestamps, durations and telemetry."""
import json, subprocess, sys, time, hashlib
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def utcnow():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def main():
    cps = json.loads((ROOT / "milestones" / "checkpoints.json").read_text(encoding="utf-8"))["checkpoints"]
    started = utcnow()
    runs = []
    for c in cps:
        t0 = utcnow()
        t1 = time.perf_counter()
        cmd = c["command"].split()
        cmd[0] = sys.executable
        p = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=c.get("timeout_sec", 60))
        dur = (time.perf_counter() - t1) * 1000
        t2 = utcnow()
        runs.append({
            "checkpoint_id": c["id"], "node": c["node"], "command": c["command"],
            "expected": c["expected"], "started_utc": t0, "finished_utc": t2,
            "exit_code": p.returncode, "duration_ms": round(dur, 3),
            "stdout_sha256": hashlib.sha256(p.stdout.encode("utf-8")).hexdigest(),
            "stderr_sha256": hashlib.sha256(p.stderr.encode("utf-8")).hexdigest(),
            "stdout_tail": p.stdout.strip()[-200:], "passed": p.returncode == 0,
        })
        print(f"{c['id']} ({c['node']}): exit={p.returncode} duration_ms={dur:.1f} {p.stdout.strip()}")
    finished = utcnow()
    metrics = {
        "schema": "17088-milestone-metrics/v1",
        "started_utc": started, "finished_utc": finished,
        "environment": {"python_version": sys.version.split()[0]},
        "checkpoint_execution": {
            "runner_command": "python -B tools/run_checkpoints.py",
            "all_passed": all(r["passed"] for r in runs), "runs": runs,
        },
        "token_and_wait_accounting": {
            "note": "Token and wall-clock accounting for the real model trial are recorded in evidence/model_trial_summary.json; checkpoint runs execute locally without LLM calls.",
            "verifier_llm_tokens_used": 0,
            "verifier_wait_seconds": 0,
        },
    }
    (ROOT / "milestones" / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0 if metrics["checkpoint_execution"]["all_passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
