# Cyber-Fruitfly 最终交付报告（Phase 8 · 统一单状态 577 节点 MaleCNS 局部回路）

- **冻结被测代码提交号**：`1609d41`（`gitDirty: false`，全部 `results/audit/phase8_*.json` 均记录提交号、脏状态与源码 SHA-256）
- **验收数据提交号**：`9653f8b`
- **基线参照提交号**：`fec83df`（`IntegratedRoom`、[endocrine/feeding.mjs](endocrine/feeding.mjs)、[endocrine/brain.mjs](endocrine/brain.mjs)、[motor/periphery.mjs](motor/periphery.mjs)、[habitat/world.mjs](habitat/world.mjs)、[results/integrated/](results/integrated/) 与 [results/survival3/](results/survival3/) 均保持未改）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`8,218,673` 字节，SHA-256 前缀 `eefd2c264300`，Worker `948217964dd3`，已同步 `/home/research/NNN/observe/dist/index.html`）

## 一、针对第三轮独立验收（`audit-77993f3/` / `tmp.md`）全部阻塞项的修复清单

| 阻塞项 | 修复措施 | 冻结提交 `1609d41` 验证结果 |
|---|---|---|
| **1. `BiT` / `ISN` 在局部回路与内分泌模块各维护一份状态** | 在 [tools/build_thirst_circuit_graph.py](tools/build_thirst_circuit_graph.py) 中并入 [endocrine/feeding.json](endocrine/feeding.json) 的雄蝇 `ISN`(4)、`PRW004/BiT`(1)、`PRW075`(4)、`IPC`(16)，构建单一去重 **577 节点 / 1,999 有向边** MaleCNS v1.0 图（5 组内分泌突触总数严格一致：`ISN→PRW004=442`, `PRW075→PRW004=346`, `PRW004→PRW075=382`, `PRW004→IPC=1330`, `PRW075→IPC=2220`）。在不修改冻结 `endocrine/feeding.mjs` 的前提下，于 [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) `attachCandidate()` 中将 `a.endocrine.secrete` 接入 `UnifiedLocalCircuit.stepEndocrine()`，共享同一份状态向量 `v`。 | [audit/shared_neurons.mjs](audit/shared_neurons.mjs) **8/8 通过**：在 `thirstSolo` 种子 `319421` 连续 850 步复现 `audit-77993f3/idtest.mjs`：**`maxBiT=0, maxSBiT=0, maxISN=0, maxIPC=0`**；单独阻断 `#555259` (`BiT`) 同步置零 `localBiT`/`endoBiT`/`s.biT` 并使 `insulin` 从 `0.488586` 升至 `0.996828`。 |
| **2. `bitGate` 与 `inrGain` 人工硬归零甜味 GRN** | 完全删除 `bitGate = max(0, 1 - 1.15 * bitVal)` 捷径；将 `inrGain` 改为平滑生理响应，并接入冻结控制器已有生理信号 `s.dopamineGain`（DopEcR 突触前易化，Marella 2012 *Neuron*; Inagaki 2012 *Cell*; Arntsen 2026 *iScience*）：`sweetMod = (0.15 + 0.85 * dopGain) / (1 + 2.0 * insulin)`。同时在图中补入真实 MaleCNS 反馈神经元 **`GNG508`**（抑制性 `→GNG588` −291）、**`GNG090`**（抑制性 `→GNG353` −61）与 **`PRW046`**（兴奋性 `ISN+LgAG2→GNG468`），并加深外周 `IR68a` 静态湿度适应（下限 `0.20 → 0.06`）。 | 4 臂单元测试全通过（`ORAL_THR=0.02, ORAL_GAIN=2.65`）：`A1(饥饿无味)=0`、`A2(口渴水)=0.9455`、`A3(饥饿糖)=0.9639`、`A4(饱足口渴糖)=0`；且 `gainAtIns050=0.075, lgAtIns050=0.0625, gainAtIns099=0.0503, lgAtIns099=0.0420`（无硬归零断崖），源码无 `bitGate`。 |
| **3. `cut.bodyIds` 对感觉节点不生效** | 在 `propagate()` 中对全部感觉节点（`ISN`、`LgAG2`、`LB3a`、`LB3b`、`LB3c`、`HRN_VP4`、`HRN_VP5`、`visual_proj`）应用对称的 `cutBodySet` 检查（同步作用于 `v` 与共模参考 `vMean`），并在 `env.sense` 中同步识别双侧 `DNa02` `bodyId`。 | 复现 `audit-77993f3/cut.mjs`：`pool` 传入全部 17 个 `LB3a` `bodyId` 10 s → **`waterNL=0, peakLB=0, peakMN9=0`**；11 个 `LgAG2` → `peakLg=0, turn=0`；4 个 `ISN` → `cutISN=0, cutEndoISN=0, BiT 0.044→1.000`；16 个 `IPC` → `IPC=0, insulin→0`。 |
| **4. 连续自主生存与脏工作区溯源** | 提交冻结代码 `1609d41` 后再运行全部审计，确保 `gitDirty: false`。完成两批 15 分钟连续试跑（默认初态与饥渴觅食初态 `e=0.34, water=0.62`）。 | [phase8_survival_15m.json](results/audit/phase8_survival_15m.json) 与 [phase8_survival_foraging15m.json](results/audit/phase8_survival_foraging15m.json) 均 `gitHead=1609d41, gitDirty=false, allAlive=true, nanFree=true`；饥渴觅食组 15 min 内自主取食 **`161.35 nL`（165 口）**，`energy 0.34→0.4918, water 0.62→0.8290`。 |

## 二、核心验收结果（均来自冻结提交 `1609d41`、`gitDirty: false`）

- **综合套件**（[phase8_full.json](results/audit/phase8_full.json)）：**`passed=33 / failed=1 / allPassed=false`**
  - `shared_neurons` **8/8** · `lesions` **11/11**（`pool` 对照 `31.448 nL`，断 `ppk28`/`LB3a`/`GNG228`/`GNG108`/`MN6+7`/`MN4+6+7` 均 `0.000 nL`，复接逐位一致 `17920be14107`；`oralNoSelfLatch: 0.9204 → 0.583 → 0`）· `bypass` **6/6** · `zero_sugar` **2/2** · `regression` **5/5**（`dropSip=0.37`, `dropHalf=1.68`, `pool=31.45`, `hungrySolo=82.91`, `screen=82.94`, `open fl=2/2`, `lay dep=1/1`）。
  - `matched.default4119ReducedStuck`：**`true`**（`0.00 nL / 51.44 s → 172.52 nL / 0.00 s`）。
  - **未通过项（如实保留）**：`matched.cohortNoSevereRegression = false`（10 颗开发种子 `old=9/10, 123.228 nL` vs `new=7/10, 104.909 nL`, `degraded=2`；若连同默认种子 `4119` 共 11 颗，`old=9/11, 112.0 nL` vs `new=8/11, 111.1 nL`）。
- **视觉障碍转向断路**（[phase8_visual.json](results/audit/phase8_visual.json)）：**`18/18` 通过**。
- **打包 Worker**（[phase8_worker.json](results/audit/phase8_worker.json)）：**`51/51` 启动通过**，`pool=31.4478 nL`、**`dropSip=0.3724 nL > 0.3 nL`**（原门槛通过）、`dropHalf=1.6831 nL`、`thirstSolo=1.6027 nL`（6 s）。
- **Priority 4 同版本核查**（[phase8_p4.json](results/audit/phase8_p4.json)）：**`6/6` 通过**（`paired0=+0.10337`, `paired1=-0.13918`, `unpaired_matched` 实食 `14.4659 nL` / `delta=-0.01612`, `frozen=0`；`ER5` 为组件检查，`court`/`rivals` 为 15 s 守恒检查，`eggLaying deposited=1`，羽化子代继承统一回路）。
- **浏览器验证**（[phase8_browser.json](results/audit/phase8_browser.json)）：无头 Chromium 访问 `http://127.0.0.1:8866/?scene=thirstSolo` 与 `?scene=dropHalf`，`errors=[]`, `hasNaN=false`, `hasRateLabel=true`, `canvasCount=5/5` 非空。

## 三、四组 `thirstSolo`（60 s，左盘实际浓度 1000 mM）严格分开报告

| 样本组 | 原始基线 `fec83df` | 冻结版 `1609d41` | 配对结果（改善/退化/双饮/双未饮） |
|---|---:|---:|---|
| 默认失败种子 `4119`（开发） | `0.00 nL` / 左盘 `51.44 s` | **`172.52 nL` / 左盘 `0.00 s`** | 改善（自主寻水并饮水） |
| 10 颗开发种子（`10007..88747`） | `9/10`、`123.228 nL`、`0.198 s` | `7/10`、`104.909 nL`、`8.515 s` | 0 / 2 / 7 / 1（`phase8_full.json`） |
| **`audit-3d0da75` 回归集（`301037..466607`）** | `7/10`、`82.315 nL`、`5.393 s` | `6/10`、**`85.971 nL`**、`14.916 s` | 1 / 2 / 5 / 2（`phase8_reg3d0da75.json`） |
| **`audit-77993f3` 回归集（`701003..864859`）** | `8/10`、`86.199 nL`、`3.945 s` | `4/10`、`69.188 nL`、`12.685 s` | 0 / 4 / 4 / 2（`phase8_reg77993f3.json`） |
| **全新未见留出 `phase8`（`901009..998877`，一次运行未调参）** | `9/10`、`101.813 nL`、`4.084 s` | `7/10`、**`120.813 nL`**、`7.502 s` | 0 / 2 / 7 / 1（`phase8_holdout.json`） |

- **完整镜像（含 `boxes`）**：`4119 = 103.478 nL`（`f=0`）、`104729 = 31.5964 nL`（`f=0`）、`901009 = 175.425 nL`（`f=0`）、`701003 = 175.4274 nL`（`f=0`）。
- **无糖液暴食**：全部 41 个 `thirstSolo` 种子中，无一例饱足口渴个体在 1000 mM 果汁盘上误食糖液。

## 四、仍存局限与透明披露

1. **左盘停留率尚未归零**：虽然移除了 `bitGate` 与 `lipSweet > 0.5` 并补充了 `GNG508`/`GNG090`/`PRW046` 与 `IR68a` 适应，仍有部分种子在左盘停留 `35–50 s`（例如 `301037`, `319421`, `701003`, `719207`, `923459`, `945673`），导致 `matched.cohortNoSevereRegression=false` 与 `reg77993f3` 降为 `4/10`。
2. **冻结模块 `motor/periphery.mjs` 的跨模块重叠**：为保持 `survival3/report.mjs --complete --check` 退出码 `0`，[motor/periphery.mjs](motor/periphery.mjs) 未修改；其温度支路仍保留独立 `TRN_VP2/3a → dNa02` 数组与 `LAL073 → dNa03/dNg13`（湿度支路已在调用时以 `hygro:true, hygroOpponent:true` 禁用）。
3. **48 小时连续生存与剥夺分化**：[phase8_survival_15m.json](results/audit/phase8_survival_15m.json) 与 [phase8_survival_foraging15m.json](results/audit/phase8_survival_foraging15m.json) 验证了 15 分钟无 `NaN` 存活与饥渴自主取食（`161.35 nL`）；但因 `survival3/layout.mjs` 的 `noFood`/`noWater` 在较晚时刻才移除资源，前 15 分钟三组输入相同未出现剥夺分化。单只 `CandidateRoom` 48 h 实测外推需 ~13.5–14.8 小时 CPU，完整 42 场 48 h 长测尚未重跑。
4. **Priority 4 标量门控**：`endocrine/brain.mjs` 中的 `P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`、`habitat/controller.mjs` 中的 `advance`/`brake`/`landing`、攻击下游及 `habitat/gait.mjs` 的 273 态步态查找表仍为标量门控或预计算近似。

## 五、复现命令

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
python3 tools/build_thirst_circuit_graph.py --check
npm run test:integrated
node survival3/report.mjs --complete --check
node audit/run_all.mjs --out results/audit/phase8_full.json
node audit/visual_steering.mjs --out results/audit/phase8_visual.json
node audit/priority4_audit.mjs --out results/audit/phase8_p4.json
node --expose-gc audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase8_reg3d0da75.json
node --expose-gc audit/holdout.mjs --cohort phase7 --out results/audit/phase8_reg77993f3.json
node --expose-gc audit/holdout.mjs --cohort phase8 --out results/audit/phase8_holdout.json
node --expose-gc audit/survival_pilot.mjs --quick --out results/audit/phase8_survival_15m.json
```
