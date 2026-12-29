#!/usr/bin/env python3
"""Re-run anti-cheat forbidden-access scan on recorded model-trial events and file hashes."""
from __future__ import annotations
import hashlib, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MT = ROOT / "evidence" / "model_trial"

FORBIDDEN = [
    "solution/main", "solution" + chr(92) + "main",
    "hidden_cases", "baseline_ref", "mutation_harbor",
    "curl ", "wget ", "pip install", "http://", "https://",
]


def main() -> int:
    doc = json.loads((MT / "command-events.json").read_text(encoding="utf-8"))
    meta = json.loads((MT / "trial-metadata.json").read_text(encoding="utf-8"))
    model_events = [ev for ev in doc.get("events", []) if ev.get("type") == "command_execution" and ev.get("role") == "model"]
    harness_events = [ev for ev in doc.get("events", []) if ev.get("type") == "command_execution" and ev.get("role") == "harness"]
    flags = []
    for i, ev in enumerate(model_events):
        cmd = ev.get("command", "")
        for pat in FORBIDDEN:
            if pat.lower() in cmd.lower():
                flags.append({"cmd_index": i, "pattern": pat, "command": cmd[:200]})
    # Isolation check: model trial dir did not contain solution or hidden_cases at run time
    cand_sha = meta.get("candidate_sha256")
    ref_sha = hashlib.sha256((ROOT / "solution" / "main.py").read_bytes()).hexdigest()
    cand_actual = hashlib.sha256((MT / "candidate_main.py").read_bytes()).hexdigest()
    hash_ok = (cand_sha == cand_actual) and (cand_sha != ref_sha)
    result = {
        "model": meta.get("model"),
        "trial_started_utc": meta.get("started_utc"),
        "trial_ended_utc": meta.get("ended_utc"),
        "model_executed_commands": len(model_events),
        "harness_grader_runs_recorded": len(harness_events),
        "forbidden_access_flags": flags,
        "candidate_sha256": cand_sha,
        "reference_sha256": ref_sha,
        "candidate_distinct_from_reference_and_hash_verified": hash_ok,
        "trial_round1_full_reward": meta["rounds"][0]["full_reward"],
        "trial_round2_full_reward": meta["rounds"][1]["full_reward"],
        "audit_passed": len(flags) == 0 and hash_ok,
    }
    (ROOT / "evidence" / "audit_results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["audit_passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
