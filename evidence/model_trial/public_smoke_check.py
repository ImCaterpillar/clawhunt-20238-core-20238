import json, subprocess, sys, sqlite3, tempfile
from pathlib import Path
# Public smoke check: run candidate on public case in two timezones and print structural summary.
prog = sys.argv[1]
case = Path(r"D:\Temp\trial_17088_isolated\task\reference\case.json")
with tempfile.TemporaryDirectory() as td:
    db = Path(td)/"t.sqlite"
    for i, tz in enumerate(("UTC", "Asia/Shanghai")):
        out = Path(td)/f"o{i}.json"
        p = subprocess.run([sys.executable, "-B", prog, "--input", str(case), "--db", str(db), "--output", str(out)], capture_output=True, text=True, env=dict(__import__('os').environ, TZ=tz))
        print("run", tz, "exit", p.returncode, p.stderr[-300:] if p.returncode else "")
    d = json.loads((Path(td)/"o1.json").read_text(encoding="utf-8"))
    print("keys:", sorted(d.keys()))
    print("n_buckets:", len(d.get("buckets", [])), "summary:", d.get("summary"))
