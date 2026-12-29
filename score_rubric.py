# -*- coding: utf-8 -*-
"""Root-level convenience entry: runs 03_acceptance_rubric/score_rubric.py."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).resolve().parent / "03_acceptance_rubric" / "score_rubric.py"), run_name="__main__")
