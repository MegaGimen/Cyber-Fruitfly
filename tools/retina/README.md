# Optional CPU projection kernel

The default Node and browser kernels remain JavaScript. For long offline runs on Linux x64 with AVX-512F, Node 24 headers and g++ available, the preloader batches eight **independent** output rows of the frozen optic lobe projections. The sparse and dense matrices are the ones already decoded by the model. Within a row the accumulator order is unchanged. Compiler flags disable fused multiply-add and fast math. The cache is local to node_modules.

Run from the repository root before using the opt-in kernel.

```sh
node tools/retina/verify.mjs
CYBER_CNS_MMAP=1 node --expose-gc --import ./tools/retina/preload.mjs audit/survival_conditions.mjs
```

The optional first argument of verify.mjs is an isolated model checkout. Verification compares complete per-frame activity vectors and body/ingestion readouts on six short trials including a restart. A second verification pass runs scalar and batched projections on the same input and checks each result with Object.is. It fails on any difference. The preloader accepts only the two explicitly pinned source hashes and only overrides linear algebra, leaving the sensory stimuli, step size, per-neuron transfer functions, and output readouts unchanged. CF_KERNEL_VERIFY=1 enables the slower per-projection check. For models with different projection source, omit the preloader pending a new review. Report the backend and the model revision for each run.

The Phase 15 conformance record is in [phase15_retina_524c0f7.json](../../results/audit/phase15_retina_524c0f7.json). On the two-thread AMD host, the measured CPU time in this short verification was 11.09 s in JS and 9.52 s for the optional kernel. This timing includes JIT warmup and varies with contention. Only use this backend on trusted, finite, local model inputs.
