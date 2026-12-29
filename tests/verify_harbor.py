#!/usr/bin/env python3
"""Run grade.py on public case plus all hidden capacity cases."""
import subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
TASK = Path('/task') if Path('/task/main.py').exists() else HERE.parent
PROGRAM = TASK / 'main.py'
PUBLIC = TASK / 'reference' / 'case.json'
if not PUBLIC.exists():
    PUBLIC = TASK / 'environment' / 'case.json'
cmd = [sys.executable, '-B', str(HERE / 'grade.py'), '--program', str(PROGRAM), '--input', str(PUBLIC)]
for c in sorted((HERE / 'hidden_cases').glob('*.json')):
    cmd += ['--case', str(c)]
p = subprocess.run(cmd, capture_output=True, text=True)
if p.stdout:
    print(p.stdout.strip())
if p.returncode != 0 and p.stderr:
    print(p.stderr, file=sys.stderr)
raise SystemExit(p.returncode)
