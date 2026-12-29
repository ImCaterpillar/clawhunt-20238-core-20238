#!/usr/bin/env python3
"""Validate milestone DAG, inputs-to-edges consistency, and checkpoint definitions."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    dag = json.loads((ROOT / "milestones" / "dag.json").read_text(encoding="utf-8"))
    cps = json.loads((ROOT / "milestones" / "checkpoints.json").read_text(encoding="utf-8"))
    nodes = {n["id"]: n for n in dag["nodes"]}
    assert set(nodes) == {"M1", "M2", "M3", "M4", "M5"}
    parents = {k: set() for k in nodes}
    for a, b in dag["edges"]:
        assert a in nodes and b in nodes and a != b
        parents[b].add(a)
    for nid, node in nodes.items():
        declared = {x for x in node.get("inputs", []) if re.fullmatch(r"M\d+", x)}
        assert declared == parents[nid], f"{nid}: inputs {declared} != edges parents {parents[nid]}"
    # Acyclicity via DFS
    visiting, done = set(), set()
    def visit(u):
        assert u not in visiting, f"cycle at {u}"
        if u in done:
            return
        visiting.add(u)
        for v in parents[u]:
            visit(v)
        visiting.remove(u)
        done.add(u)
    for u in nodes:
        visit(u)
    cp_nodes = {c["node"] for c in cps["checkpoints"]}
    assert cp_nodes == set(nodes), f"checkpoint nodes {cp_nodes}"
    for c in cps["checkpoints"]:
        script = c["command"].split()[2] if len(c["command"].split()) > 2 else ""
        assert (ROOT / script).is_file(), f"missing checkpoint script for {c['id']}: {script}"
    print("PASS milestones DAG acyclic, inputs==edges, C1-C5 checkpoint commands defined")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
