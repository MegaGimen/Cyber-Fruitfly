# Optional Node event kernel

Use this helper for offline experiments with peers on Linux and Node 24. The browser and plain Node commands keep the original JS implementation. Build prerequisites are a C++17 compiler, the Node headers and the usual project dependencies.

```sh
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1
node --expose-gc tools/cord/verify.mjs --out /tmp/cord-comparison.json
mkdir -p /tmp/fly-pair
node --import ./tools/retina/preload.mjs audit/contact_restore.mjs save /tmp/fly-pair
node --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs audit/contact_restore.mjs resume /tmp/fly-pair
```

Use a new directory for each pair. The second and third commands additionally use the optional [retina backend](../retina/) on CPUs with AVX-512F. Omit its two imports on other machines.

Only use the event kernel on immutable graphs. It caches the remapped arbor rows by graph identity. Terminal-polarity experiments, lazy rows and custom per-instance integration functions continue through JS. The module refuses another source hash of `observe/world/cns.mjs`. It preserves the order of event delivery, delays, refractory periods, activity flags, float32 assignments and target contact counts. Contraction of multiply-add operations and approximate math are disabled. The same JS exponential values are tabulated down to underflow of the slowest membrane term. Longer gaps also round the short-term depression factor to one for all supported histories.

[Sample comparison](../../results/audit/phase15_cord.json) checks every state array and counter after each window, including the actual MaleCNS input and local branch remapping. Timings include concurrent system activity, so they do not benchmark complete simulations.
