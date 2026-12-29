#!/usr/bin/env python3
"""Legacy entrypoint. Only models current static sizing and appends rows on every run."""
import argparse, json, sqlite3
from pathlib import Path
from planner import plan


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--db", required=True)
    ap.add_argument("--output", required=True)
    ns = ap.parse_args()
    data = json.loads(Path(ns.input).read_text(encoding="utf-8"))
    rows = plan(data)
    out = {"buckets": rows, "summary": {"all_slos_met": False}}
    Path(ns.output).write_text(json.dumps(out), encoding="utf-8")
    con = sqlite3.connect(ns.db)
    con.execute("CREATE TABLE IF NOT EXISTS bucket_metrics(bucket_id TEXT, active_nodes INTEGER)")
    con.executemany("INSERT INTO bucket_metrics VALUES(?,?)", [(r["bucket_id"], r["active_nodes"]) for r in rows])
    con.commit()
    con.close()


if __name__ == "__main__":
    main()
