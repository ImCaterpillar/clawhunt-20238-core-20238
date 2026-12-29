# -*- coding: utf-8 -*-
"""Root-level static rubric entry: run `python score_rubric.py` from repo root.
Exit code 0 iff all static boolean criteria are True. For full 30-criterion
browser runtime verification run `python verify_playwright.py`.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "03_acceptance_rubric"))
from score_rubric import static_checks  # noqa: E402

if __name__ == "__main__":
    res = static_checks()
    for k in sorted(res):
        print(f"[{str(res[k]).upper():5s}] {k}")
    ok = bool(res) and all(res.values())
    print(f"ROOT RUBRIC RESULT: {sum(res.values())}/{len(res)} True, ALL TRUE={ok}")
    sys.exit(0 if ok else 1)
