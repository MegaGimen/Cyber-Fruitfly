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
