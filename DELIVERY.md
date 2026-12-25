# Cyber-Fruitfly 最终交付报告（统一单状态 MaleCNS 局部回路）

- **冻结被测代码提交号**：`77993f3`（`gitDirty: false`，全部 `phase7_*.json` 已写入源码 SHA-256 与提交号）
- **验收数据提交号**：`a34b97c`
- **基线参照提交号**：`fec83df`（`IntegratedRoom` 与 [results/integrated/](results/integrated/) 保持未改，`results/survival3/` 未改）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`8,215,241` 字节，SHA-256 `8acdf9db35e5d482972d13a868a0cd0...`，已同步 `/home/research/NNN/observe/dist/index.html`）

## 一、针对第二轮独立验收（`audit-3d0da75/`）全部阻塞项的修复清单

| 阻塞项 | 修复措施 | 验证结果 |
|---|---|---|
| **1. `DNa02`/`DNa03` 各有三份独立状态** | 重构 [tools/build_thirst_circuit_graph.py](tools/build_thirst_circuit_graph.py) → [thirst_circuit/circuit.json](thirst_circuit/circuit.json) 为单一去重 **551 节点 / 1,701 有向边** MaleCNS 图（硬断言零重复 `idx`/`bodyId`；`DNa02` `#10360`/`#523769`、`DNa03` `#10975`/`#519624`、`DNa01` `#10442`/`#10760` 各仅 1 份）。在 [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) 以单一 `UnifiedLocalCircuit` 每 10 ms 步更新一次。 | [audit/shared_neurons.mjs](audit/shared_neurons.mjs) **5/5 通过**：五条通道（视觉、足端糖、口渴湿、干回避、饱水湿）同细胞极性均正确；单侧阻断 `#523769` 同时影响三条通路并可逐位复接。 |
| **2. `lipSweet > 0.5` 人工截断与口器自锁** | 完全删除 `lipSweet > 0.5` 条件；调整口器统一参数（`ORAL_THR=0.02, ORAL_GAIN=2.55`）与 `LB3a` 非对称转换动力学（`tau_on=5 ms / tau_off=35 ms`）。 | `gateScan`：`0.499999 / 0.5 / 0.500001` 均 `0.999743`（`jumpAtHalf=0.00e+0, hasCutoff=false`）；`oralLatch`：`onMN9=0.9129 → off250ms=0.4701 → off350ms=0`。 |
| **3. `dropSip` 验收门槛被下调** | 恢复 [audit/worker_verify.mjs](audit/worker_verify.mjs) 原 **`dropSip > 0.3 nL`** 门槛并增加全部 **51/51** 场景 Worker 启动校验。 | [phase7_worker.json](results/audit/phase7_worker.json)：`ok=true`、`51/51` 启动（`mode='rate', unified=true`）、**`dropSip=0.3706 nL > 0.3 nL`**。 |
| **4. 神经活动单位仍标注为“脉冲 / 甜味子图”** | 修复 [observe/community/atlas.mjs](observe/community/atlas.mjs)（含 `draw()` 内 `rateMode` 作用域缺陷）、[observe/community/feedback.mjs](observe/community/feedback.mjs)、[observe/community/main.mjs](observe/community/main.mjs) 与 [observe/community/style.css](observe/community/style.css)。 | 无头 Chromium `dropHalf` 帧 234（`ate="1.03 nL"`）：`tasteMode="rate"`、`atlasType="统一局部回路（连续活动）"`、`atlasTotalLabel="总活动量"`（`30.32`）、`atlasVisible="96"`、`hasNaN=false`、`errs=[]`。 |
| **5. 旁路散列范围过窄与学习对照缺失等量糖奖** | [audit/bypass.mjs](audit/bypass.mjs) 散列扩展至感觉输入、神经输出、运动命令、姿态与摄入；[audit/priority4_audit.mjs](audit/priority4_audit.mjs) 新增 `unpaired_matched` 等量糖奖错时对照与无奖分流转向记录。 | `bypass` **6/6**；`p4` **6/6**（`paired0=+0.1057`, `paired1=-0.14144`, `unpaired_matched` 实食 `14.3992 nL` / `delta=-0.01615`, `frozen=0`）。 |
| **6. 统一整合命令与版本溯源** | `package.json` 的 `npm run test:integrated` 改为运行 `pair_page.py --community --check` + `audit/worker_verify.mjs`（保留 `test:integrated:legacy` 校验 `fec83df` 历史归档）；全部 `phase7_*.json` 记录 `gitHead`、`gitDirty` 与源码 SHA-256。 | `npm run test:integrated` **退出码 0**；`survival3/report.mjs --complete --check` **退出码 0**。 |

## 二、核心验收结果（均来自冻结提交 `77993f3`、`gitDirty: false`）

- **严格综合套件**（[phase7_full.json](results/audit/phase7_full.json)）：**`passed=31 / failed=0 / allPassed=true`**
  - `shared_neurons` **5/5** · `lesions` **11/11**（`pool` 对照 `30.810 nL`，断 `ppk28`/`LB3a`/`GNG228`/`GNG108`/`MN6+7`/`MN4+6+7` 均 `0.000 nL`，复接逐位一致 `1e1db6f0bab1`）· `bypass` **6/6** · `zero_sugar` **2/2** · `regression` **5/5**（`dropSip=0.37`, `dropHalf=1.03`, `pool=30.81`, `hungrySolo=86.29`, `screen=85.25`, `open fl=2/2`, `lay dep=1/1`）· `matched` **2/2**。
- **视觉障碍转向断路**（[phase7_visual.json](results/audit/phase7_visual.json)）：**`18/18` 通过**。
- **打包 Worker**（[phase7_worker.json](results/audit/phase7_worker.json)）：**`51/51` 启动通过**，`pool=30.8103 nL`、`dropSip=0.3706 nL`、`dropHalf=1.034 nL`、`screen=7.116 nL`。
- **Priority 4 同版本核查**（[phase7_p4.json](results/audit/phase7_p4.json)）：**`6/6` 通过**（`ER5` 为组件级检查，`court`/`rivals` 为 15 s 守恒检查，产卵 `deposited=1` 且羽化子代继承统一回路）。

## 三、三组 `thirstSolo`（60 s，左盘实际浓度 1000 mM）严格分开报告

| 样本组 | 原始基线 `fec83df` | 冻结版 `77993f3` | 配对结果（改善/退化/双饮/双未饮） |
|---|---:|---:|---|
| 默认失败种子 `4119`（开发） | `0.00 nL` / 左盘 `51.44 s` | **`165.73 nL` / 左盘 `0.00 s`** | 首次自主找到并饮用纯水 |
| 10 颗开发种子（`10007..88747`） | `9/10`、`123.228 nL`、`0.198 s` | **`9/10`、`146.465 nL`、`0.000 s`** | 1 / 1 / 8 / 0 |
| **全新未见留出（`701003..864859`）** | `8/10`、`86.199 nL`、`3.945 s` | `6/10`、`86.578 nL`、`9.388 s` | 1 / 3 / 5 / 1（见 [phase7_holdout.json](results/audit/phase7_holdout.json)） |
| **`audit-3d0da75` 回归集（`301037..466607`）** | `10/10`、`120.393 nL`、`0.000 s` | `5/10`、`83.728 nL`、`17.461 s` | 0 / 5 / 5 / 0（见 [phase7_reg3d0da75.json](results/audit/phase7_reg3d0da75.json)） |

- **完整镜像（含 `boxes`）**：`4119=160.54 nL`、`701003=60.13 nL`、`104729=0 nL`。
- **蔗糖浓度扫描（`701003`, 30 s）**：`0 mM` 取食 `82.38 nL`、`50 mM` 取食 `119.80 nL`、`100–1000 mM` 均 `0 nL` 糖液（`300 mM` 饮纯水 `8.90 nL`）。

## 四、已移除人工公式与仍存局限

- **已移除/替换**：`waterClav`/`water89`、`sugarMod`/`waterMod`、`+0.55*mn9`/`+0.6*mn9`、`activeFeeding`、`env.janu`、`env.sugarTurn`、`1.45*m.sugarTurn*(1-s.biT*s.thirst)`、`exp(-3.5*(brain.food+brain.goal))`、`lipSweet > 0.5` 人工截断、以及重复的 `DNa02`/`DNa03` 状态副本。
- **未完成 / 仍存人工近似与局限**：
  1. **留出与回归集左盘停留回升**：移除 `lipSweet > 0.5` 后，`reg3d0da75` 由上版 `8/10` 回落至 `5/10`（`301037`/`319421`/`337817`/`393007` 左盘停留 `38.7–50.9 s`），未见留出 `719207`/`792031` 亦停留 `44.5–49.4 s`。提示需进一步从真实外周感觉适应或中枢抑制回路建模接触后的离开机制，而非恢复人工阈值。
  2. **48 小时跨昼夜长测尚未重跑**：[phase7_survival_pilot.json](results/audit/phase7_survival_pilot.json) 在 `normal` 与 `noFood` 上各连续运行 15 分钟（`90,000` 步，`maxError=1.58e-11`，均存活）；实测外推单只 **48 h 需 ~13.4–13.55 小时 CPU**。旧 `results/survival3/` 仅通过签名校验（其 `controls`/`survival`/`passed` 仍为 `false`）。
  3. **Priority 4 标量门控**：`endocrine/brain.mjs` 中的 `P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`、`habitat/controller.mjs` 中的 `advance`/`brake`/`landing`、未验证的攻击下游与 `habitat/gait.mjs` 的 273 态步态查找表仍为标量门控或预计算近似。
  4. **行为模型边界**：`paired1` 的无奖转向仍受初始噪声与偏航波动影响（`probe` 差值已明确反向 `-0.14144` vs `+0.1057`）。

## 五、复现命令

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
npm run test:integrated
node survival3/report.mjs --complete --check
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --strict --out results/audit/phase7_full.json
node --expose-gc --max-old-space-size=512 audit/visual_steering.mjs --out results/audit/phase7_visual.json
node --expose-gc --max-old-space-size=512 audit/priority4_audit.mjs --out results/audit/phase7_p4.json
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --out results/audit/phase7_holdout.json
node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --hours 0.25 --modes normal,noFood --out results/audit/phase7_survival_pilot.json
```
