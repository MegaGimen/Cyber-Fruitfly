#!/usr/bin/env bash
set -eu
R=$(dirname "$0")
D=$1
mkdir -p "$D"
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
for height in 0 19; do
  sed -e '/^store(.pool.,pool())/d' -e "s/attachPlatform(w,19)/attachPlatform(w,$height)/" -e "s/for(const key of .*/for(const key of ['raiseToPower']){/" -e 's/w.ms<4800/w.ms<7000/' -e 's/3600,4800/3600,4800,5000,5500,6000,6500,7000/' -e '/^function allWater()/,$d' "$R/check.mjs" > "$D/extra$height.mjs"
  nice -n 15 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs "$D/extra$height.mjs" "$D/extra$height.json"
done
