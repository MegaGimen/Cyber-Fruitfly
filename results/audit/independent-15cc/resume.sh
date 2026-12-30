#!/usr/bin/env bash
set -euo pipefail
base=${1:-/home/research/NNN/phase15/test15cc}
dest=${2:?use an empty output directory}
mkdir -p "$dest"
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
for mode in normal noFood noWater; do
  src=("$base"/matched_"$mode"_*)
  test "${#src[@]}" -eq 1
  test -f "$src/180000.v8.gz"
  test ! -e "$dest/$mode"
  cp -r "$src" "$dest/$mode"
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs audit/survival_pilot.mjs --mode "$mode" --resume "$dest/$mode" --checkpoint-dir "$dest/$mode" --hours 0.0501 --out "$dest/$mode.json" > "$dest/$mode.log" 2>&1
  test -f "$dest/$mode/180360.v8.gz"
done
