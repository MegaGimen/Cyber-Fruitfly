#!/usr/bin/env bash
# Recompute the browser-model evidence tables. Additional raw-data and
# MuJoCo checks are independent (see README.md).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p results/{motor,neural,walls,learning,fasting}
python3 tools/audit.py
node observe/check-history.mjs
node observe/verify.mjs
node observe/stability.mjs
node motor/verify.mjs --save
node motor/conductance-test.mjs --save
node motor/weights.mjs --save
node motor/heldout.mjs --save
node motor/eccentricity.mjs --save
node motor/navigation-test.mjs --save
node observe/touch-trials.mjs --save
node observe/social.mjs > results/motor/social.jsonl
node observe/trials.mjs > results/walls/trials.jsonl
node observe/wall-cuts.mjs > results/walls/cuts.jsonl
node observe/wall-variation.mjs > results/walls/variation.jsonl
python3 observe/audit-walls.py
node endocrine/fasting.mjs
bash endocrine/reproduce.sh
node learning/verify.mjs
node learning/controls.mjs
node learning/challenge.mjs
node learning/live-test.mjs --full --save
python3 tools/choices.py
