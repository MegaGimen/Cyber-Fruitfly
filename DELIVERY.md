# Cyber-Fruitfly 阶段性交付说明（`DELIVERY.md`）

> **验收结论：阶段性交付（未宣告最终全部通过）**
>
> 已在独立候选目录 [thirst_circuit/](thirst_circuit/) 完成 **Priority 1（饮食/饮水）** 与 **Priority 2（湿度导向/探索/足端糖转向）** 人工行为决策公式的剥离与单标本 MaleCNS 局部回路替换，并通过基线复现、旁路泄露测试（逐位一致）、断路复接测试（逐位一致）、纯水通路因果断路、蔗糖浓度扫描、3×3 饥渴矩阵、10 个全新留出种子以及同版 51 场景启动与 16 项多行为回归。
>
> 仍标为「阶段性交付」的原因：**Priority 3（避障/行走/起落）** 与 **Priority 4（学习/休息/求偶/生殖）** 仍保留旧人工决策公式；且为保留已验证基线，公开观察室页面 [docs/index.html](docs/index.html) 暂保持 `fec83df`，尚未将 `CandidateRoom` 打包部署到线上。

- **被测基线提交号**：`fec83df`（`main` 与 `origin/main` 均未改动；本阶段新增文件位于本机工作区）
- **线上基线观察室入口**：<https://megagimen.github.io/Cyber-Fruitfly/>（`?scene=thirstSolo`）
- **本地观察室入口**：`http://127.0.0.1:8866/`（端口 8866 监听中，目录 `/home/research/NNN/observe/dist`）
- **核心依据与规范**：[ACCEPTANCE.md](ACCEPTANCE.md)、[essay.md](essay.md)（9.176 节）、[thirst_circuit/PLAN.md](thirst_circuit/PLAN.md)、[thirst_circuit/EVIDENCE.md](thirst_circuit/EVIDENCE.md)

## 1. 人工决策公式移除与局部回路接管清单

### 1.1 已移除并由 MaleCNS 局部回路接管（Priority 1 & Priority 2，在 `CandidateRoom` 内）

| 优先级 | 原位置与已移除公式 | 接管的单标本 MaleCNS 局部回路 / 生理机制 | 主要依据 |
|---|---|---|---|
| 1 饮食/饮水 | `integrated/room.mjs`：`b.rawMN9 = Math.max(b.rawMN9, state.spikeDrive)` | [OralSubcircuit](thirst_circuit/candidate.mjs)（[circuit.json](thirst_circuit/circuit.json) `oral`：**109 节点、1,451 条有向边**）：零运动端捷径，`MN9`/`MN4a`/`MN4b`/`MN6`/`MN7` 仅由真实 MaleCNS 传入突触驱动 | MaleCNS v1.0 单雄性标本；Shiu 2022/2024 |
| 1 饮食/饮水 | `endocrine/brain.mjs` `oral()`：`1 - biT²`、`fire(hunger + 0.48*mn - ...)`、`acceptance = drive²/(drive²+0.24²)`、`waterDrive + sugarDrive` | `ISN`（AKHR + Nanchung）→ `PRW004`/BiT 与 `GNG094`（416 syn）去抑制；糖链 `LgAG2`→`GNG353`→`GNG468`→`GNG588`/Fdg→`GNG143`→`GNG108`/Roundup→`MN9` 及 `LB3b/c`→`GNG232`→`GNG108`；水链 `LB3a`→`GNG228`/Clavicle→`DNge173/174`/Bract→`GNG143`→`GNG108`→`MN9` 及 `LB3a`→`GNG089`→`MN7`/`GNG108` | Jourjine 2016；González-Segarra 2023；Shiu 2022；Arntsen 2026 |
| 1 饮食/饮水 | `motor/water.mjs`：`17 * foot` 直接向 MN9/MN4 注入 | 连续低渗 `ppk28Response(M) = 1 / (1 + (M / 0.08)²)`（与吸收用 `waterFraction` 分离）；仅输入 `LB3a`（足端水味通道仍标注为身份未证实假设） | Cameron 2010；Chen 2010 |
| 2 湿度导向 | `motor/periphery.mjs`：`(8 + 110*janu/(0.06+moist))*opponent` | [HygroSubcircuit](thirst_circuit/candidate.mjs)（`hygro`：**123 节点、2,069 条有向边**）：`HRN_VP4`/`HRN_VP5`/`ORN_DP1m` → VP/DP1m PNs → 24 个两跳中继 → `DNa02`/`DNg13`/`DNa03`，单标本共模基线扣除；`somaSide`+预测递质符号给出 `VP4 +672`、`DP1m +451`、`VP5 −2433`（经对侧 `WED125`），无需逐通道手改符号；加 `τ_adapt = 4.0 s` 慢适应 | Chu 2024；Knecht 2017；Giri 2024 |
| 2 探索与糖转向 | `motor/periphery.mjs`：`exp(-3.5*(food+goal+janu))` 与独立于饥饿的 `1.45*m.sugarTurn` | `env.janu` 清零隔离；探索仅受真实 `food`/`goal`/进食活动 `mn9` 抑制；`env.sugarTurn` 严格正比于 `oral.sugarRelayActivity`（无常数底噪） | 本阶段 `baseline.mjs` 转向分解诊断 |

### 1.2 保留的神经生理、身体与环境物理模型

- 实测 MaleCNS 细胞编号、有向突触数、`somaSide`/`rootSide` 与预测递质符号（未混入雌性 FlyWire 编号）。
- 液盘物理蒸发采用拉乌尔定律水活度 `55.5 / (55.5 + M)`（700 mM 蔗糖仍约为 `0.988`，**绝不将果汁湿度清零**）。
- 唇瓣接触阀门、吞咽延迟、`Feeding` 咽泵、肌力学、体水/能量/蛋白/液量守恒检查（所有试验均要求 `maxError < 1e-5`）。

### 1.3 尚未接管的旧人工决策公式（Priority 3–4）

- **Priority 3（避障、行走、起落）**：`endocrine/brain.mjs` 行 242–243（`wall = s.wallR - s.wallL`、`avoid`）、行 261（`advance`）、行 262（`landing`）；`habitat/controller.mjs` 行 73–75（`contrast`/`avoid`）、行 80（`direction`）、行 86/90/97（`advance`/`landing`/`gait`）；`motion/circuit.mjs`、`motor/legs.mjs`、`motor/flight.mjs`。
- **Priority 4（学习、休息、社会与生殖）**：`endocrine/brain.mjs` 行 176（`P1` 多因素权重 `1.38/0.23/0.25/0.48/0.35/-1.4/-1.3`）、行 217–218（`songMotor`/`mate`）、行 207（`ovi`）、行 230/232（`rest`/`grooming`）、行 245（`recall`）、行 182/187（`copGABA`/`release`）；`learning/forager.mjs`、`physiology/`、`unified/rivals.mjs`、`reproduction/engagement.mjs`、`reproduction/detachment.mjs`。

## 2. 默认口渴开场修订前后对比与对照实验

所有数值均来自 [baseline.json](results/thirst_circuit/baseline.json)、[candidate_core.json](results/thirst_circuit/candidate_core.json)、[candidate_cuts.json](results/thirst_circuit/candidate_cuts.json)、[candidate_holdout.json](results/thirst_circuit/candidate_holdout.json) 与 [regression.json](results/thirst_circuit/regression.json)。

| 场景 / 对照 | 时长 | 基线 `fec83df` | 候选 `CandidateRoom` | 判定与说明 |
|---|---:|---|---|---|
| `thirstSolo`（种子 4119，默认口渴） | 60 s | 左盘停留 **51.44 s**，0 触唇，0 摄入，体水 `0.58983`（`-0.00017`）；`m.turn` RMS `0.5337`、`1.45*sugarTurn` RMS `0.4546`、`explore` RMS `0.0053` | 左盘停留降至 **17.65 s**，不暴食高糖果汁（`0 / 0 nL`，`mn9 = 0`），体水 `0.58973`（`-0.00027`）；未在 60 s 内碰到纯水盘 | **部分通过**：消除滞留与假性锁死，但单一种子 4119 在 60 s 内未intersect 5.8 mm 水盘 |
| `thirstSolo_oralBiT0`（仅置零 `oral` `biT`） | 10 s | `peakMN = 0.004617`，0 触唇 | （已移除 `1 - biT²` 公式） | 基线锚点复现 |
| `orchardSolo`（饱食、不渴） | 60 s | `0 / 0 nL`，停留 `7.41 s` | `0 / 0 nL`，`0` 触唇，`mn9 = 0`，停留 `7.87 s` | **通过**：无饱食暴食 |
| `hungrySolo`（饥饿、不渴） | 60 s | `212.35 nL` 果汁，首吞 `3.13 s` | `199.71 nL` 果汁（`dW = +0.0600`），首吞 `3.18 s`，`3,115` 触唇 | **通过** |
| `pool`（口渴、纯水） | 20 s | `71.43 nL` 纯水，首吞 `0.23 s` | `75.66 nL` 纯水（`dW = +0.0107`），首吞 `0.28 s`，`1,980` 触唇 | **通过** |
| `dropHalf`（0.5 µL 糖滴） | 10 s | `2.19 nL`，首吞 `0.38 s` | `1.44 nL`，首吞 `0.54 s`，`27` 触唇 | **通过** |
| `thirstSolo_noSugar`（0 mM 盘伪装果汁） | 60 s | 未测 | **`189.18 nL`**（`dW = +0.0924`），首吞 `6.88 s` | **通过**：证明纯低渗 `ppk28` 选择性，无盘编号/气味捷径 |
| `thirstSolo_noLiquid`（干盘） | 60 s | 未测 | `0 / 0 nL`，`mn9 = 0`，`hTurn = 0`，`0` 触唇 | **通过** |
| **旁路泄露测试**（`thirstSolo_scrambled`） | 60 s | 不适用 | 扰动 `b.rawMN9`、`env.janu`、`env.moisture.contrast` 后 `endX/Y/Yaw/food/water/endWater/peaks` 与完整版**逐位一致** | **通过**（`BYPASS-LEAKAGE TEST PASSED`） |

## 3. 断路与复接测试（[candidate_cuts.json](results/thirst_circuit/candidate_cuts.json)）

- **复接校验（`reconnect_thirstSolo`, 30 s）**：与 `intact_thirstSolo` **逐位一致**（`RECONNECT TEST PASSED`）。
- **纯水通路因果断路（`pool`, 10 s）**：
  - `pool_intact`：`37.24 nL` 纯水，`980` 触唇，`peakMN9 = 0.997`
  - `pool_cut_ppk28`：`0 nL`，`0` 触唇，`peakMN9 = 0`，`3.35 s` 离开
  - `pool_cut_Clavicle`（`GNG228`）：`0 nL`，`0` 触唇，`peakMN9 = 0.110`，`3.32 s` 离开
  - `pool_cut_Usnea`（`GNG175`）：`0 nL`，`0` 触唇，`peakMN9 = 0`，`3.35 s` 离开
  - `pool_cut_Roundup`（`GNG108`）：`0 nL`，`0` 触唇，`peakMN9 = 0.064`，`3.33 s` 离开
- **湿度导向通路断路（`thirstSolo`, 30 s）**：`cut_hygro`、`cut_hygroRelay`、`cut_DNa02` 均使 `hTurn = 0`；`cut_DNa02` 将首次足糖延迟从 `6.54 s` 延至 `10.92 s`，左盘停留从 `8.24 s` 降至 `4.31 s`。

## 4. 冻结参数留出泛化（[candidate_holdout.json](results/thirst_circuit/candidate_holdout.json)）

- **10 个全新未见留出种子**（`thirstSolo`, 60 s；`10007, 15227, 21491, 28603, 35801, 42923, 50119, 61333, 72551, 88747`）：
  - **10/10 全部离开左侧 700 mM 果汁盘**（左盘停留 `0–10.76 s`，对比基线 `51.44 s`），零暴食、零死亡。
  - **3/10 在 60 s 内找到并饮下纯水**：`10007`（`102.94 nL`，`dW = +0.0193`，`33.16 s`）、`42923`（`57.06 nL`，`dW = +0.0059`，`45.16 s`）、`61333`（`35.23 nL`，`dW = +0.0045`，`31.10 s`）。
  - **7/10 未在 60 s 内碰到 5.8 mm 纯水盘**（如实保留）。
- **布局泛化（60 s）**：`layout_mirror` 离开左盘（`11.77 s`），`0` 饮水；`layout_distantWater` 离开左盘（`15.32 s`），接近远水区 `3.72 s`，`0` 触唇。
- **蔗糖浓度扫描（30 s）**：`0 mM` `151.33 nL`（`+0.0248`）、`50 mM` `151.34 nL`（`+0.0245`）、`100 mM` `122.96 nL`（`+0.0163`）、`300/700/1000 mM` 全为 **`0 nL`**、`mn9 = 0`（`8.24–8.25 s` 离开）。
- **3×3 饥渴矩阵（30 s）**：
  - `e = 0.25`（饥饿）：三档体水均进食（`172.52 / 174.00 / 175.61 nL`）。
  - `e = 0.58`（中等）：饱水（`w = 0.94`）进食 `125.39 nL`，缺水/轻渴（`0.59 / 0.75`）完全抑制为 **`0 nL`**（ISN/BiT 饥渴竞争）。
  - `e = 0.89`（饱食）：三档体水全为 **`0 nL`**。

## 5. 同版多行为回归（[regression.json](results/thirst_circuit/regression.json)）

- **51/51 全部场景启动与守恒通过**（各 12 步，`maxError < 1e-5`）。
- **16 项扩展回归**（全部 `maxError < 1e-5`）：
  - 起降复飞 `open_25s`：`flights = 2`，`maxZ = 21.429 mm`，离地 `0.69 s`、落地 `10.35 s`、复飞 `18.51 s`。
  - 避障 `screen_20s` / `screenMirror_20s`：分别实吞 `102.395 nL`（最小箱距 `2.984 mm`）/ `113.424 nL`（`3.040 mm`）。
  - 取食 `fruit_20s`：`125.537 nL`（`dW = +0.01352`）。
  - 求偶/社交 `court_15s`（`song = 0.8929`, `mate = 0.8993`）、`orchard_15s`（`song = 0.6709`, `mate = 0.4881`）、`rivals_15s`（`song = 0.0004`, `mate = 0.0034`）、`screenPair_15s`（`food = 41.228 nL`）。
  - 产卵 `lay_30s`：`ovi = 0.9887`（30 s 窗内产卵数 `0`，如实记录）。
  - 失败/未触发边缘项：`dropSip_10s`（0.6 µL 水滴，10 s 内 `water = 0`，需在下一阶段定位接触几何与 `CandidateRoom` 起始门控）。

## 6. 浏览器、线上部署现状与剩余限制

- **浏览器与线上部署**：本阶段为隔离候选验证，尚未修改 `integrated/room.mjs` 或重新打包 `docs/index.html`；线上与本地 8866 仍运行已验证的 `fec83df` 基线（含原 10,062 帧 Worker 与 Playwright 实测）。
- **剩余限制与未证实项**：
  1. 60 s 短窗内纯水寻获率仍低（10 个全新种子中 3/10 饮到纯水，7/10 仅离开果汁盘），下一步可在 Priority 3 避障/行走和更长观察窗中联合评估。
  2. `dropSip_10s` 在 `CandidateRoom` 下为 `0 nL`，待合入前专项排查。
  3. 雄性前足水味 GRN 身份尚未电生理证实；`Usnea`（`GNG175`）预测为 GABAergic 却在活体表现正向水 PER 作用，当前仅以明确标注的旁分泌促进假说作用于 `GNG228`/`GNG089`。
  4. Priority 3–4 仍保留旧人工决策公式，本文件不宣称全系统完成替换。

## 7. 复查命令

在仓库根目录执行（建议先设 `export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1`）：

```bash
python3 tools/thirst_circuit_survey.py --check
python3 tools/build_thirst_circuit_graph.py --check
node --expose-gc --max-old-space-size=153 integrated/solo.mjs default --check
node --expose-gc --max-old-space-size=153 thirst_circuit/baseline.mjs --check
node --expose-gc --max-old-space-size=153 thirst_circuit/run.mjs core --check
node --expose-gc --max-old-space-size=153 thirst_circuit/run.mjs cuts --check
node --expose-gc --max-old-space-size=153 thirst_circuit/run.mjs holdout --check
node --expose-gc --max-old-space-size=153 thirst_circuit/regression.mjs --check
```
