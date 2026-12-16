#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p results/neural
node endocrine/tests.mjs > results/neural/baseline.jsonl
node endocrine/causal.mjs > results/neural/clamp.jsonl
node endocrine/lesions.mjs > results/neural/lesions.jsonl
node endocrine/heldout.mjs > results/neural/heldout.jsonl
python3 endocrine/review.py
