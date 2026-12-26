# Cyber-Fruitfly 最终交付报告（Phase 9 · 729 节点统一回路与生存输入修复）

- **冻结被测代码提交号**：`16761ea`（`gitDirty: false`）
- **独立验收数据提交号**：`090c6e1`（`results/audit/phase9_*.json`）
- **交付回应**：[ping.md](ping.md)（按 [pong.md](pong.md) 逐项对应）
- **基线参照提交号**：`fec83df`（所有 `survival3` 封存文件均未修改，`node survival3/report.mjs --complete --check` 退出码 `0`）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`0f7c83de680d`，Worker `48d508c0f541`，已同步 `/home/research/NNN/observe/dist/index.html`）

## 一、Phase 9 核心修复（对应 `audit-1609d41` / `pong.md`）

1. **P0 修复生存输入、环境与事件链**：
   - [unified/world.mjs](unified/world.mjs)（`Community`）不再对已构建的 `target()` 对象重复调用 `target()`，并保留 `env`（`24°C / 42% RH`）与 8 个计划事件，在 `step()` 中精确执行一次 `move`/`remove`/`dust`/`shadow`/`vibration`（保留质量守恒 `f.removed`）。
   - [thirst_circuit/candidate.mjs](thirst_circuit/candidate.mjs) 正确恢复 `molarity`/`sucroseMM`（含修复 `dropHalf` 500 mM 糖滴此前误用 `ppk28=1.0` 的漏洞）。
   - 新增 [audit/survival_conditions.mjs](audit/survival_conditions.mjs)（[phase9_survival_conditions.json](results/audit/phase9_survival_conditions.json)，**EXIT 0**）：4 模式、8 个事件 boundary（各触发 1 次）、51 预设 / 80 盘 0 错误。
   - **真实 `t=0` 剥夺分化**（[phase9_survival_foraging15m.json](results/audit/phase9_survival_foraging15m.json)，`e=0.34, water=0.62`, `24°C/42% RH`, `dust@600s` 触发 1 次）：`normal` 取食 `169.094 nL`（0 飞）；`noFood` 取食 **`0.000 nL`**（**36 次起飞**）；`noWater` 取食 `169.058 nL`（从食物补水）。
2. **P1 恢复原 `reg3d0da75` 10 颗种子**：
   - [audit/holdout.mjs](audit/holdout.mjs) 直接从 [phase7_reg3d0da75.json](results/audit/phase7_reg3d0da75.json) 读取原 10 颗种子（`301037..466607`）并硬断言无缺失/替换/重复，单列 Phase 8 误换入的 6 颗种子。
3. **P2 统一 729 节点 MaleCNS 回路与双时间尺度湿度适应**：
   - [tools/build_thirst_circuit_graph.py](tools/build_thirst_circuit_graph.py) → [thirst_circuit/circuit.json](thirst_circuit/circuit.json) 扩展为 **729 唯一节点 / 5,284 有向边**（零重复 `idx`/`bodyId`），并入 `TRN_VP2/3a`(13)、热 `pn`(58)、热 `bridge`(79)、`LAL073`(2)，以 `coreMask` 隔离主图 `inSum`，运行时与 `motor/periphery.mjs` 的 `DNa02`/`DNa03`/`DNg13` 零误差统一（`maxD02=maxD03=maxD13=0`）。
   - 新增纯外周 `adaptHumFast (tau=4s)` + 慢速 `adaptHumSlow (tau=25s)` 湿度适应（无盘身份/糖逻辑/超时），`shared_neurons` **10/10**。

## 二、核心验收结果（均基于 `16761ea`, `gitDirty: false`）

- [phase9_survival_conditions.json](results/audit/phase9_survival_conditions.json)：**EXIT 0**
- [phase9_full.json](results/audit/phase9_full.json)：**`35/36`**（`shared_neurons` **10/10**、`lesions` **11/11**、`bypass` **6/6**、`zero_sugar` **2/2**、`regression` **5/5**、`default4119` `0→172.47 nL / 51.44s→0.00s`；仅 `matched.cohortNoSevereRegression=false` 如实保留）
- [phase9_visual.json](results/audit/phase9_visual.json)：**`18/18`**（EXIT 0）
- [phase9_p4.json](results/audit/phase9_p4.json)：**`6/6`**（EXIT 0）
- [phase9_worker.json](results/audit/phase9_worker.json)：**`51/51`** 启动、`pool=31.4412 nL > 30`、`dropSip=0.3734 nL > 0.3`；**`dropHalf=0.7452 nL <= 1.0`**（EXIT 1，因修复 `dropHalf` 500 mM 糖滴假纯水响应且未下调门槛）
- [phase9_browser.json](results/audit/phase9_browser.json)：无头 Chromium 通过（0 报错、无 `NaN`、5/5 画布非空）
- **五组 `thirstSolo`（60 s，1000 mM，全部零糖液暴食）**：开发 `6/10`（`87.107 nL`）、原 `reg3d0da75` `6/10`（`98.010 nL`, 左盘 `8.103 s`）、`reg77993f3` `5/10`（`82.680 nL`, 左盘 `7.330 s`）、`reg1609d41` `8/10`（`128.821 nL`）、**新未见 `phase9` `8/10`（`103.201 nL`，与基线 `8/10` 持平）**。

详见 [ping.md](ping.md) 中的完整配对表、复现命令、未测项（48 h 连续长测）与剩余局限。
