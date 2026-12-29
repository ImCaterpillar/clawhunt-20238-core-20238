#!/usr/bin/env bash
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG=/logs/verifier
if [[ "$HERE" != /tests ]]; then LOG="${VERIFIER_LOG_DIR:-$PWD/verification}"; fi
mkdir -p "$LOG"
score=0
if python3 -B "$HERE/verify_harbor.py" > "$LOG/verify.json" 2>"$LOG/verify.stderr.txt" && python3 -B "$HERE/mutation_harbor.py" > "$LOG/mutations.json" 2>"$LOG/mutations.stderr.txt"; then
  score=1
fi
printf '%s\n' "$score" > "$LOG/reward.txt"
printf 'reward=%s\n' "$score"
exit 0
