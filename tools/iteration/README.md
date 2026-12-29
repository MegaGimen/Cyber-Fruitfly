# Optional CPU batches for the local circuit

These are Linux x86-64 Node 24 helpers for AVX-512F hosts. They build in the local Node module cache using g++ and the Node headers. The browser and the ordinary command line still run the reference JavaScript. This preloader includes the existing retina preloader. Use it only in a trusted model checkout.

```bash
node tools/iteration/verify.mjs /path/to/clean/model
```

The first run builds an extension if needed. The test runs two reference processes, projection-only, batched, and batched with all new numerical outputs compared with the scalar implementation. It covers eight conditions, including different lesions, live motion, free intake, a social pair, and recovery in the middle of each trial. All inputs, time steps, time constants and cut masks come from the original modules. The loader checks the file revisions first. Rerun the independent test on the target model before using the optimized path.

```bash
node --import ./tools/iteration/preload.mjs --expose-gc --test audit/solitary_restore.test.mjs
```

The optional native code computes eight independent dot products in parallel, preserving the order within each row. The per-cell T4/T5 filters and the subthreshold and spiking updates use their original step lengths. Compilation disables contraction of multiply-adds and fast math. Existing receptor, projection and synaptic tables are unchanged. CF_STEP_VERIFY=1 checks each newly accelerated result as it is produced, with exact numeric equality including the sign of zero. CF_KERNEL_VERIFY=1 also enables the older retinal projection comparisons.

The [AT test](../../results/audit/phase15at_iteration-audit.json) checks all of the above new computations. Every recorded neural and body trace and every decoded checkpoint were identical. The previous raw file byte check found unequal compressed outputs. That test is still reported separately. Even the two reference executions gave different byte strings across all eight pairs. Inspection showed V8 can store the same Number either with an integer or a double tag. Each checkpoint must still verify its own content digest. The independent comparison requires deep strict equality of the complete decoded payload and identical streaming trace hashes. No numerical tolerance is used.

The test took 28.31 and 29.28 CPU seconds for the reference runs, 26.78 with only the existing projection kernel and 25.51 with the batched kernels. These timings include serialization and warmup on the same shared host. They cannot establish long-term simulation speed.
