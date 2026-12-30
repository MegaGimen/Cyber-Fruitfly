#!/usr/bin/env bash
set -euo pipefail
# Same visual stimulus with a stationary stage. Only the external stage differs.
base=$(dirname "$0")
D=${1:?empty working directory required}
mkdir -p "$D"
sed -e '/^store(.pool.,pool())/d' -e 's/attachPlatform(w,19)/attachPlatform(w,0)/' -e "s/,'moon','noWingGABA'//" -e '/^function allWater()/,$d' "$base/check.mjs" > "$D/free.mjs"
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$D/free.mjs" "$D/free.json"
