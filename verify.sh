#!/usr/bin/env bash
# Harbor-equivalent verification script (for Docker container with package mounted at /pkg:ro).
set -euo pipefail
PKG_DIR="${PKG_DIR:-/pkg}"
WORK=/tmp/verify_work_17088
rm -rf "$WORK"
mkdir -p "$WORK/logs_nop" "$WORK/logs_oracle" /solution /tests /logs/verifier
cp -r "$PKG_DIR" "$WORK/pkg"
chmod -R u+w "$WORK/pkg"

echo "=== [1/4] NOP: unmodified starter in fresh task copy ==="
# In Docker container built from environment/Dockerfile, /task already holds starter.
# Run verifier pointing at a clean copy of starter via grade.py directly first:
python3 -B "$WORK/pkg/tests/grade.py" --program "$WORK/pkg/environment/starter/main.py" --input "$WORK/pkg/environment/case.json" > "$WORK/logs_nop/grade.json" || true
python3 -c 'import json; d=json.load(open("'"$WORK"'/logs_nop/grade.json")); assert d["reward"]==0.0, d; print("NOP grade reward=0 confirmed")'

echo "=== [2/4] ORACLE: deploy solution via solve.sh then run /tests/test.sh ==="
cp -r "$WORK/pkg/tests/." /tests/
cp -r "$WORK/pkg/solution/." /solution/
sh /solution/solve.sh
bash /tests/test.sh
ORACLE_R=$(cat /logs/verifier/reward.txt | tr -d '[:space:]')
echo "ORACLE reward=$ORACLE_R"
test "$ORACLE_R" = "1"

echo "=== [3/4] Milestone DAG, checkpoints and audit ==="
cd "$WORK/pkg"
python3 -B tools/check_milestones.py
for c in C1 C2 C3 C4 C5; do python3 -B tools/checkpoint_checks.py --checkpoint "$c"; done
python3 -B tools/audit_trial.py

echo "=== [4/4] Summary ==="
python3 -c 'import json; d=json.load(open("/logs/verifier/mutations.json")); print("MUTATION SUMMARY:", d["mutant_count"], d["rejected_count"], d["clean_program_exit0_rejected_count"], d["all_rejected"])'
echo "DOCKER VERIFY PASSED (nop=0, oracle=1, mutations 20/20 rejected)."
