# Cyber-Fruitfly Phase 10 交付回应（`ping.md`）

> 对应验收要求：[pong.md](pong.md)（第五轮复验 `audit-16761ea/`）。本文件按约定纳入 Git 提交，最新结论置顶。

## 一、总览与对应 `pong.md` 第五轮逐项状态

- **冻结被测代码提交号**：`b11a2ca`（`gitDirty: false`）
- **独立验收数据提交号**：`e0e660d`（`results/audit/phase10_*.json` 共 9 份 JSON）
- **文档与回应提交号**：见最新 `HEAD`（`git log -1`）
- **部署与哈希**：
  - [docs/index.html](docs/index.html)：`a46880656c31`（已同步 `/home/research/NNN/observe/dist/index.html`，无头 Chromium 核验 0 报错 / 无 `NaN` / 5/5 画布）
  - 内嵌 Worker：`24531239e418`
- **工作树与环境**：`Node v24.22.1`，`CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1`，Linux 2 CPU / ~3.5 GB RAM。未修改任何 `survival3` 封存文件（`node survival3/report.mjs --complete --check` 退出码 **`0`**，`42/42`）。

| 第五轮必修项 | 状态 | 实际修改与证据 |
|---|---|---|
| **1. 重新打开 P2.2：温度与 `LAL073` 真正汇入同一对 `DNa02`/`DNa03`/`DNg13`** | **已通过** | 删除 [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) 中的 `_projPeri`、`_projectThermalChain`、`applyThermalDrive`、`thermDna02Buf`、`thermPnRef`/`BridgeRef`/`Dna02Ref`、`thermalDiff`、`lalBuf` 以及 `env.turn` 中 `155 * thermalAvoid` 直接相加旁路（现 `env.turn = bothDNa02Cut ? 0 : unified.dna02Turn`）。直接从 `circuit.json` 真实 MaleCNS 有向边建立 `g.thermIncoming`（192 `TRN→pn`, 175 `pn→bridge`, 89 `bridge→DNa02`）和 `g.lalIncoming`（3 `LAL073→DNa03/DNg13`），在 `UnifiedLocalCircuit.propagate()` 单一循环内收敛更新（`DNg13` 移入 `CENTRAL_TONIC_TYPES`，`vRest = tanh(0.22)`，`env.steerGain` 按相对 `vRest` 抑制偏移计算）。<br>复测外部 `../audit-16761ea/thermal.mjs`：`[32,24] turn=-0.9954`、`[24,32] turn=+0.9805`、**`[28,28] read=avoid=turn=0`**、**切 66 个 `pn` → `0`**、**切 85 个 `bridge` → `-0.0053`（消除 99.5%）**、**切 2 个 `DNa02` → `0`**。<br>复测外部 `../audit-16761ea/whole.mjs`：**第 1 帧** `DNa02` 分歧（`[0.1366,0.1362]` vs `[0.1370,0.1361]`，`turn=-0.0253` vs `+0.0257`），**第 100 帧** `y=-2.493` vs `+1.105`；切 `pn`/`bridge` 首帧 `turn=+0.00109/+0.00104` 与 `heatBridge` (`+0.00105`) 一致。<br>`shared_neurons` **10/10**（含多模态冲突、边级切断 `edgeCut.hash === cutHeatBr.hash`、复接逐位一致 `reconnectBitExact: true`、`LAL073` 切断使 `steerGain 0.95492 → 0.97021`）。 |
| **2. 留出污染修复与冻结后全新未见清单** | **已通过** | 新增 [audit/holdout_integrity.mjs](audit/holdout_integrity.mjs)，扫描**全部** `results/audit/*.json`、`audit/matched.mjs`、`PHASE8_SWAPPED_SEEDS` 及 `results/{survival3,survival2,cohort}/frozen.json`（共 **173 个历史种子**），内置自检证明重复种子 `519227` 必失败，并禁止在冻结前源码中硬编码未见种子数组（已接入 `audit/run_all.mjs`）。更新 [audit/holdout.mjs](audit/holdout.mjs) 移除硬编码 `phase9`，将旧数组如实标为 `phase9_mixed`。<br>**历史勘误**：Phase 9 的 `phase9_holdout.json` 中 `519227`、`573851`、`592063` 确与 `phase6_holdout.json` 重复，原 `8/10` 仅为混合样本描述（移除重复 3 例后剩余 7 例基线 `7/7`、Phase 9 `6/7`，属事后拆分）。<br>**冻结后全新未见**：严格在代码提交 `b11a2ca` 冻结**之后**生成 [phase10_unseen_manifest.json](results/audit/phase10_unseen_manifest.json)（10 颗 `[1e6, 9e6]` 质数，与全部 173 个历史种子零冲突），零调参一次运行 [phase10_holdout.json](results/audit/phase10_holdout.json)：基线 `5/10, 60.448 nL, left 4.560 s` vs Phase 10 **`4/10, 53.428 nL, left 11.527 s`**（改善 2 / 退化 3 / 双饮 2 / 双未饮 3）；镜像 `7514791=172.9318 nL`、`6139849=158.7819 nL`；布局偏移 `shiftY=-4` 饮 `74.831 nL`；`0 mM` 无糖液 `sw=0, aq=1.0000` 饮 `74.1965 nL`；`holdout_integrity` 核验 `clean: true, commitProvenanceOk: true, resultGitHead: "b11a2ca", resultGitDirty: false`。 |
| **3. 修复实际回归（`dropHalf` 与 `matched` 开发组）** | **已通过** | **修正 Phase 9 错误归因**：经 `../audit-16761ea/drop.mjs` 与逐帧分歧追踪证实，`dropHalf` 从 `1.6831 → 0.7452 nL` 并非因为 `1609d41` 误作纯水（两版均为 `500 mM / aqueous=0.024961`），而是 Phase 9 `applyLalPremotor` 覆盖正值 `env.inner/outer` 导致 `steerGain` 被钳死在 `1.0` 及 `DNa02` 热基线权重不平衡。修复 `vRest=tanh(0.22)` 相对抑制与 `DNa02` 热突触生理电导尺度 `1200`（保留 `dropHalf > 1.0` / `dropSip > 0.3` / `pool > 30` 原门槛）后：**`npm run test:integrated` 退出码 `0`**（`51/51` 启动、`pool=31.4627 nL`、`dropSip=0.3735 nL`、**`dropHalf=1.1287 nL > 1.0`**、`screen=3.0523 nL`）。<br>细化纯外周 `IR68a`/VP5 双时间尺度适应（仅在持续 `>72% RH` 累积慢适应 `tau_build=14 s`，干燥 `<64% RH` 恢复 `tau_rec=7 s`，`transGain = 0.35 + 0.65 * adaptFactor`）后：[phase10_full.json](results/audit/phase10_full.json) **`40/40` 全部通过**（`matched`: `4119` 从 `0.00 nL / 51.44 s` → **`166.71 nL / 0.00 s`**；10 颗开发种子 **`8/10, 116.644 nL`** vs 基线 `9/10, 123.228 nL`）；原 10 颗回归集 [phase10_reg3d0da75.json](results/audit/phase10_reg3d0da75.json) 从 Phase 9 `6/10 (98.010 nL)` 恢复至 **`8/10, 137.107 nL, left 3.215 s`**。 |
| **4. 可复现觅食 CLI、全状态断点续跑等价性及长程连续生存** | **部分通过**（2.05 h 已完成，6–48 h 未完成） | 新增 [thirst_circuit/checkpoint.mjs](thirst_circuit/checkpoint.mjs)（就地数据树序列化 + `unified/world.mjs` 显式持久化 `_drawState` 随机数种子 + SHA-256 校验与 gzip）及 [audit/checkpoint_verify.mjs](audit/checkpoint_verify.mjs)（[phase10_checkpoint_verify.json](results/audit/phase10_checkpoint_verify.json)，退出码 **`0`**）：**3/3 场景逐位哈希完全一致**（`survival3_foraging`, `survival3_dust_boundary`, `pool_mid_drinking`，单份检查点 `~807–856 KB`）。<br>升级 [audit/survival_pilot.mjs](audit/survival_pilot.mjs) 提供显式仓库 CLI（`--foraging`、`--mode`、`--hours`、`--init-energy`、`--init-water`、`--checkpoint-dir`、`--checkpoint-interval-hours`）。已跑通可复现 15 min 饥渴三组对照 [phase10_survival_foraging15m.json](results/audit/phase10_survival_foraging15m.json)（`normal` 169.093 nL / 0 飞、`noFood` 0 nL / 28 飞、`noWater` 169.036 nL，`dust@600s` 均在 `600000 ms` 触发）。<br>完成 `normal` **`2.05 h`** 连续生存 [phase10_survival_2h_ckpt.json](results/audit/phase10_survival_2h_ckpt.json)（存活无 `NaN`，`maxError=1.73e-11`，触发 `dust@600s` 与 `shadow@7200s`，保存 2 份检查点，`secPerSimHour = 1050.16 s ≈ 17.5 min/sim-h`；注：第一阶段 `1.05 h` 与第二阶段 `2.05 h` 因 `label` 含 `--hours` 子目录名不同未自动续接，已在下方如实记录）。<br>**未完成**：因单模拟小时实测耗时 `~17.5 min`（单只 48 h 需 `~14 h` 墙钟时间），**尚未跨过 `12 h` 黄昏 / `24 h` 黎明切换及 `48 h` 完整三组剥夺终点**，不得报全通过。 |

## 二、复现命令与退出码（冻结提交 `b11a2ca`）

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node survival3/report.mjs --complete --check                                                                 # EXIT 0 (42/42)
npm run test:integrated                                                                                      # EXIT 0 (51/51, pool 31.4627, dropSip 0.3735, dropHalf 1.1287)
node --expose-gc ../audit-16761ea/thermal.mjs                                                                # EXIT 0 ([28,28]=0, pn=0, bridge=-0.0053, dna02=0)
node --expose-gc ../audit-16761ea/whole.mjs                                                                  # EXIT 0 (tick-1 & i=100 divergence)
node --expose-gc --max-old-space-size=512 audit/survival_conditions.mjs --out results/audit/phase10_survival_conditions.json   # EXIT 0
node --expose-gc --max-old-space-size=512 audit/checkpoint_verify.mjs --out results/audit/phase10_checkpoint_verify.json       # EXIT 0 (3/3 bit-exact)
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --out results/audit/phase10_full.json                              # EXIT 0 (40/40)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase10_reg3d0da75.json    # EXIT 0 (8/10, 137.107 nL)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --manifest results/audit/phase10_unseen_manifest.json --out results/audit/phase10_holdout.json  # EXIT 0 (4/10, 53.428 nL)
node audit/holdout_integrity.mjs --manifest results/audit/phase10_unseen_manifest.json --result results/audit/phase10_holdout.json  # EXIT 0 (clean=true)
node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --foraging --hours 0.25 --out results/audit/phase10_survival_foraging15m.json  # EXIT 0
node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --mode normal --hours 2.05 --checkpoint-dir /tmp/cyber-phase10-ckpt --checkpoint-interval-hours 1 --out results/audit/phase10_survival_2h_ckpt.json  # EXIT 0
```

## 三、关键配对对比表（`thirstSolo`，60 s，左盘 1000 mM，全部零糖液暴食）

| 样本组 | 原始基线 `fec83df` | Phase 9 `16761ea` | **Phase 10 `b11a2ca`** | 配对（改善/退化/双饮/双未饮） |
|---|---:|---:|---:|---|
| 默认失败种子 `4119` | `0.00 nL / 51.44 s` | `172.47 nL / 0.00 s` | **`166.71 nL / 0.00 s`** | 改善 |
| 10 颗开发种子（`10007..88747`） | `9/10, 123.228 nL, 0.198 s` | `6/10, 87.107 nL, 7.462 s` | **`8/10, 116.644 nL, 7.439 s`** | `1 / 2 / 7 / 0`（PASS） |
| 原 10 颗 `reg3d0da75`（`301037..466607`） | `10/10, 120.393 nL, 0.000 s` | `6/10, 98.010 nL, 8.103 s` | **`8/10, 137.107 nL, 3.215 s`** | `0 / 2 / 8 / 0` |
| Phase 9 混合样本（历史勘误） | `8/10, 119.829 nL`（去重7例 `7/7`） | `8/10, 103.201 nL`（去重7例 `6/7`） | 未重跑（已封存为 `phase9_mixed`） | 3 例与 `phase6_holdout` 重复 |
| **Phase 10 冻结后全新未见**（`7514791..1116077`） | `5/10, 60.448 nL, 4.560 s` | — | **`4/10, 53.428 nL, 11.527 s`** | `2 / 3 / 2 / 3`（一次运行零调参） |

## 四、未完成项与剩余局限

1. **6–48 h 跨昼夜与完整剥夺终点尚未执行**：单只实测 `~17.5 min wall / sim-hour`，已验证至 `2.05 h`（触发 `dust@600s` 和 `shadow@7200s`），尚未越过 `12 h` 黄昏、`24 h` 黎明与 `48 h` 终点；恢复时可使用 `/tmp/cyber-phase10-ckpt/matched_2.05h_normal_b42bb0bcd7fd4311/`（`2.00 h` 检查点，`1,006,731` 字节），后续可在新代码回合将 `survival_pilot.mjs` 中 `label` 去掉 `--hours` 后缀以便直接以同一目录从 `2 h` 续跑至 `15 h / 48 h`。
2. **剩余人工标量门控**：`endocrine/brain.mjs` 的 `P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`、`habitat/controller.mjs` 的 `advance`/`brake`/`landing`、攻击下游与 `habitat/gait.mjs` 的 273 态步态查找表仍为标量门控或预计算近似；`motor/periphery.mjs` 文件因 `survival3` 封存清单保留在磁盘，但 `CandidateRoom` 运行时热与 `LAL073` 均已汇入统一 729 节点图。

## 五、后台任务状态与恢复方法

- 当前**无运行中的后台任务**。
- 恢复现有 `2.00 h` 检查点（若保持目录一致，指定 `--hours 2.05` 或将 `matched_2.05h_normal_b42bb0bcd7fd4311` 软链为对应目标目录）并继续至 `15 h` 跨黄昏节点。

---

# Cyber-Fruitfly Phase 9 交付回应（`ping.md`）

> 对应验收要求：[pong.md](pong.md)（第四轮复验 `audit-1609d41/`）。本文件按约定纳入 Git 提交，最新结论置顶。

## 一、总览与对应 `pong.md` 逐项状态

- **冻结被测代码提交号**：`16761ea`（`gitDirty: false`）
- **独立验收数据提交号**：`090c6e1`（`results/audit/phase9_*.json` 共 12 份 JSON）
- **源码与部署哈希**：
  - [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs)：`938ac28a7a6b`
  - [thirst_circuit/circuit.json](thirst_circuit/circuit.json)：`867c44da7d53`（**729 唯一节点 / 5,284 有向边**）
  - [docs/index.html](docs/index.html)：`0f7c83de680d`（`8,226,612` 字节；构建产出 `8,246,313` UTF-8 字节，已同步 `/home/research/NNN/observe/dist/index.html`）
  - 内嵌 Worker：`48d508c0f541`（`10,780,571` 字节）
- **工作树与环境**：`Node v24.22.1`，`CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1`，Linux 2 CPU / ~3.5 GB RAM。未修改任何 `survival3` 封存文件（`node survival3/report.mjs --complete --check` 退出码 **`0`**，`42/42`）。

| 验收项 | 状态 | 实际修改 / 位置 | 证据路径与关键结果 |
|---|---|---|---|
| **P0.1–P0.3 生存资源、环境与 8 个事件修复** | **已通过** | [unified/world.mjs](unified/world.mjs)（`Community` 不再二次包装已有 `amount`/`pure` 的 `target()` 对象；保留 `env` 与 `events` 并在 `step()` 中按时执行一次 `move`/`remove`/`dust`/`shadow`/`vibration`）；[thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs)（正确恢复 `molarity`/`sucroseMM`）；新增 [audit/survival_conditions.mjs](audit/survival_conditions.mjs) | [phase9_survival_conditions.json](results/audit/phase9_survival_conditions.json)（退出码 **`0`**）：`normal=[2.2,15,20]`, `noFood=[0,0,20]`, `noWater=[2.2,15,0]`, `pure=[false,false,true]`, `sucroseMM=[1000,1000,0]`, `24°C/42% RH`, **8/8 事件 boundary 仅触发一次**，**51 预设 / 80 盘 0 错误**。外部 `../audit-1609d41/conditions.mjs` 复测完全匹配。 |
| **P0.4 修复后 15 分钟默认与饥渴剥夺连续模拟** | **已通过**（15 min 范围） | [audit/survival_pilot.mjs](audit/survival_pilot.mjs)（默认组）及同冻结代码内联运行（饥渴组 `e=0.34, water=0.62`） | [phase9_survival_15m.json](results/audit/phase9_survival_15m.json)：3 组全活无 `NaN`（`maxError ≤ 1.66e-11`）。[phase9_survival_foraging15m.json](results/audit/phase9_survival_foraging15m.json)：**真实 `t=0` 剥夺分化**（`dust@600s` 均于 `600000 ms` 触发 1 次）：`normal` 取食 **`169.094 nL`**（173 口，`0` 飞，`E: 0.34→0.5691, W: 0.62→0.8216`）；`noFood` 取食 **`0.000 nL`**（**36 次起飞觅食**，`E: 0.34→0.3349, W: 0.62→0.6160`）；`noWater` 取食 **`169.058 nL`**（从食物补水 `W: 0.62→0.8216`）。 |
| **P0.4 同版 48 小时跨昼夜长测** | **未测** | 实测 `CandidateRoom` 单只 48 h 外推需 `13.4–13.7` 小时 CPU | 未用旧 `survival3` 签名或外推代替完成；待后续分批检查点执行。 |
| **P1 恢复原 `reg3d0da75` 10 颗种子并严格校验** | **已通过** | [audit/holdout.mjs](audit/holdout.mjs) 直接从 [phase7_reg3d0da75.json](results/audit/phase7_reg3d0da75.json) 读取原 10 颗种子（`301037,319421,337817,356213,374609,393007,411403,429809,448201,466607`），硬断言无缺失/替换/重复，并将 Phase 8 误换入的 6 颗种子单列为 `PHASE8_SWAPPED_SEEDS` | [phase9_reg3d0da75.json](results/audit/phase9_reg3d0da75.json)（退出码 **`0`**）：**`6/10`、`98.010 nL`、左盘 `8.103 s`**（Phase 8 独立复测 `6/10, 73.294 nL`；Phase 7 `5/10, 83.728 nL`；基线 `10/10, 120.394 nL`）。 |
| **P2.1 双时间尺度湿度适应缓解左盘停留** | **部分通过**（停留下降，未归零） | [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) 新增纯外周 `adaptHumFast (tau=4s)` + 慢速 `adaptHumSlow (tau=25s)`（`effAdapt = max(fast, slow)`，`transGain = 0.65 + 0.35 * adaptFactor`，无盘身份/糖逻辑/超时） | `shared_neurons` #10 `hygroHabituationWorks=true`（`early=0.59361 → late=0.18268`, 离盘 2 s 再入 `0.40207`）；`reg3d0da75` 左盘均值 `8.103 s`（Phase 7 `17.461 s`）；`reg77993f3` 左盘均值 `7.330 s`（Phase 8 `12.685 s`）；`reg1609d41` `8/10`（Phase 8 `7/10`）；新未见 `phase9` **`8/10`**（与基线持平）。但开发集 `matched.cohortNoSevereRegression` 仍为 **`false`**（`6/10` vs 基线 `9/10`）。 |
| **P2.2 消除 `motor/periphery.mjs` 温度/运动前重复 `DNa02`/`DNa03`/`DNg13`** | **已通过** | [tools/build_thirst_circuit_graph.py](tools/build_thirst_circuit_graph.py) 并入 `TRN_VP2/3a`(13)、热 `pn`(58)、热 `bridge`(79)、`LAL073`(2) → **729 唯一节点 / 5,284 边**；[thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) 使用 `coreMask` 隔离防止稀释主图 `inSum`，经 `_projectThermalChain` 与非累加 `lal03Drive`/`lal13Drive` 在同一 `UnifiedLocalCircuit.v` 运行（未改冻结 `motor/periphery.mjs`） | `shared_neurons` #9 `thermalPremotorUnified=true`：**`maxD02=0, maxD03=0, maxD13=0`**，`warmL avoid=-0.217091`, `warmR avoid=+0.165532`, 单侧切 `#523769` (`DNa02_L`) 后 `avoid=-0.021294`。 |
| **P2.3 `dropHalf` 500 mM 糖滴 `ppk28` 物理修复与 Worker 核验** | **未通过**（如实保留原门槛） | 修复 [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) 第 912 行读取 `dish.molarity=0.5`（此前 `1609d41` 误读 `sucroseMM ?? 0` → 假纯水 `ppk28=1.0`），恢复真实 `aqueous=0.02496`；**未下调 `audit/worker_verify.mjs` 门槛** | [phase9_worker.json](results/audit/phase9_worker.json)（退出码 **`1`**）：`51/51` 启动通过、`pool=31.4412 nL > 30`、`dropSip=0.3734 nL > 0.3`；仅 **`dropHalf=0.7452 nL <= 1.0`**。 |
| **综合套件 / 视觉 / P4 / 浏览器** | **通过**（除 `matched` 单项） | 同冻结提交 `16761ea` | `phase9_full`: **`35/36`**（`EXIT 1`，仅 `matched.cohortNoSevereRegression=false`）；`phase9_visual`: **`18/18`**（`EXIT 0`）；`phase9_p4`: **`6/6`**（`EXIT 0`）；`phase9_browser`: **通过**（0 报错、无 `NaN`、5/5 画布非空）。 |

## 二、复现命令与退出码（冻结提交 `16761ea`）

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
python3 tools/build_thirst_circuit_graph.py --check                                 # EXIT 0
node survival3/report.mjs --complete --check                                        # EXIT 0 (42/42)
node --expose-gc audit/survival_conditions.mjs --out results/audit/phase9_survival_conditions.json  # EXIT 0
node --expose-gc audit/run_all.mjs --out results/audit/phase9_full.json             # EXIT 1 (35/36; matched.cohortNoSevereRegression=false)
node --expose-gc audit/visual_steering.mjs --out results/audit/phase9_visual.json   # EXIT 0 (18/18)
node --expose-gc --max-old-space-size=512 audit/worker_verify.mjs --out results/audit/phase9_worker.json  # EXIT 1 (51/51, pool 31.44, dropSip 0.3734, dropHalf 0.7452<=1.0)
node --expose-gc audit/priority4_audit.mjs --out results/audit/phase9_p4.json       # EXIT 0 (6/6)
node --expose-gc audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase9_reg3d0da75.json         # EXIT 0
node --expose-gc audit/holdout.mjs --cohort phase7 --out results/audit/phase9_reg77993f3.json             # EXIT 0
node --expose-gc audit/holdout.mjs --cohort phase8 --out results/audit/phase9_reg1609d41.json             # EXIT 0
node --expose-gc audit/holdout.mjs --cohort phase9 --out results/audit/phase9_holdout.json                # EXIT 0 (unseen one-shot)
node --expose-gc audit/survival_pilot.mjs --quick --out results/audit/phase9_survival_15m.json            # EXIT 0
```

## 三、五组 `thirstSolo`（60 s，左盘实际浓度 1000 mM，全部零糖液暴食）配对总表

| 样本组 | 原始基线 `fec83df` | Phase 9 `16761ea` | 配对（改善/退化/双饮/双未饮） |
|---|---:|---:|---|
| 默认失败种子 `4119`（开发） | `0.00 nL` / `51.44 s` | **`172.47 nL` / `0.00 s`** | 改善（自主寻水并饮水） |
| 10 颗开发种子（`10007..88747`） | `9/10`、`123.228 nL`、`0.198 s` | `6/10`、`87.107 nL`、`7.462 s` | 0 / 3 / 6 / 1（`phase9_full.json`） |
| **原 10 颗 `reg3d0da75`（`301037..466607`）** | `10/10`、`120.393 nL`、`0.000 s` | `6/10`、`98.010 nL`、`8.103 s` | 0 / 4 / 6 / 0（`phase9_reg3d0da75.json`） |
| `reg77993f3`（`701003..864859`） | `8/10`、`86.199 nL`、`3.945 s` | `5/10`、`82.680 nL`、`7.330 s` | 1 / 4 / 4 / 1（`phase9_reg77993f3.json`） |
| `reg1609d41`（`901009..998877`） | `9/10`、`101.813 nL`、`4.084 s` | **`8/10`、`128.821 nL`**、`8.062 s` | 0 / 1 / 8 / 1（`phase9_reg1609d41.json`） |
| **全新未见留出 `phase9`（`501013..664907`）** | `8/10`、`119.829 nL`、`0.415 s` | **`8/10`、`103.201 nL`**、`7.444 s` | **1 / 1 / 7 / 1**（`phase9_holdout.json`） |

- **历史勘误单列**：Phase 8 的 `phase8_reg3d0da75.json`（`85.971 nL`）误换入了 6 颗种子 `[337807,356197,374591,392989,411383,429791]`，已保留历史原件不再混入 `reg3d0da75` 对比。
- **完整镜像（含 `boxes`）**：`4119=142.5749 nL`、`104729=91.8444 nL`、`701003=175.4351 nL`、`901009=112.8377 nL`（均 `f=0`）。
- **剩余人工近似与局限**：`endocrine/brain.mjs` 的 `P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`、`habitat/controller.mjs` 的 `advance`/`brake`/`landing`、攻击下游与 `habitat/gait.mjs` 的 273 态步态查找表仍为标量门控或预计算近似；`motor/periphery.mjs` 文件本身仍为 `survival3` 封存而留在磁盘，但 `CandidateRoom` 运行时已通过 729 节点图统一 `DNa02`/`DNa03`/`DNg13`（`maxDiff=0`）。

## 四、运行作业与下一步动作

- **当前后台作业**：无。
- **下一步可执行动作**：
  1. 在 `audit/survival_pilot.mjs` 上增加每 15 分钟 JSON 断点续算，分批执行修复后 P0 条件的 **6–48 小时连续生存与剥夺对比长测**（验证第 9 h `move`、第 14 h `remove` 与昼夜节律切换）。
  2. 针对仍停留在左盘的少数种子（`319421`、`393007`、`719207`、`792031`、`923459`、`945673`、`664907`）继续研究真实中枢无奖离开通路（如 `PAM-γ4` / `VP5` 习惯化动力学）并复验 `dropHalf` 与 `matched.cohortNoSevereRegression`。
  3. 推进 Priority 4 剩余标量门控（`P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`）的局部真实回路化。
