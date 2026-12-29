# Model trial isolation note

Isolated directory used during the trial: `D:\Temp\trial_17088_isolated` (contains only `instruction.md`, `task/` legacy starter + `reference/case.json`, `check_public.py` and model-written `main_r1.py` / `main_r2.py`).
`solution/`, `tests/hidden_cases/`, `tests/grade.py` were never copied into `D:\Temp\trial_17088_isolated`.
Harness executed `grade.py` outside the trial directory and only returned the public failure message after round 1.
Round 1 full reward = 1.0; Round 2 full reward (public + 10 hidden) = 1.0.
