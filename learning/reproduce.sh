#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export OPENBLAS_NUM_THREADS=1
node learning/verify.mjs > results/learning/verify.log
node learning/controls.mjs > results/learning/controls.log
node learning/credit.mjs
node learning/challenge.mjs
node learning/export.mjs
if [[ "${1:-}" = full ]]; then
  PY=${PY:-python3}
  "$PY" doomfly/doom/build_gcc_local.py
  "$PY" learning/full.py > results/learning/full.log
  for run in sweep sparse tonic whole_trace; do
    "$PY" "learning/$run.py" > "results/learning/$run.log"
  done
  node learning/hybrid.mjs > results/learning/hybrid.log
fi
