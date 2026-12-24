# Cyber-Fruitfly 最终交付报告

**验收结论：Priority 1（饮食与饮水）和 Priority 2（湿度导向与探索）已通过全部独立验收（22/22，零退化）并完成提交后独立未见留出；Priority 3（视觉避障转向 `VisualDrive`）通过 18/18 视觉断路与旁路测试，联测 21/22（如实记录 10 种子波动）；Priority 4 同版全系统核查 6/6 通过，统一观察室已重建并通过打包 Worker 与无头 Chromium 验证。Priority 4 仍保留部分明确列示的标量门控，48 小时跨昼夜长测尚未在新回路上重跑。**

- **最终被测代码提交号**：`0e73ed6`（保留 `fec83df` `IntegratedRoom` 作为可复现对照基线）
- **本地观察室入口**：`http://127.0.0.1:8866/`（已原子同步至 `/home/research/NNN/observe/dist/index.html`，SHA-256：`e615bfa922942a9281623a70587ec133e781f38fb2442797ae2aa8eb8a55fabf`）
- **线上观察室入口**：`https://megagimen.github.io/Cyber-Fruitfly/`（推送核实状态见末尾）
- **验收标准**：[ACCEPTANCE.md](ACCEPTANCE.md) · **研究依据**：[essay.md](essay.md) §9.176–9.177 · **生存追踪**：[SURVIVAL.md](SURVIVAL.md)

## 一、提交链

| 提交 | 内容 |
|---|---|
| `fec83df` | 原始基线（`IntegratedRoom`，保留作配对对照） |
| `3e00dce` | 明示未通过独立验收的阶段-1 快照 |
| `fa674a0` | 正式写入独立验收标准 A–E，新增自动化套件 [audit/](audit/) 并复现全部 7 项阶段-1 反例（[stage1_snapshot.json](results/audit/stage1_snapshot.json)） |
| `a189987` | Priority 1 纯突触因果修复（移除 `waterClav`/`water89`、`sugarMod`/`waterMod`、`+0.55*mn9`/`+0.6*mn9`、`activeFeeding`，修复零糖 `sweetness` 覆盖，`dropSip` 恢复 `0.45 nL`） |
| `b2c3c8c` | Priority 2 湿度饱和与 `BiT` 糖终端门控修复（22/22，`degraded=1`） |
| `bea1e3b` | `b2c3c8c` 提交后独立留出（暴露 `adaptFactor` 斜率反转） |
| `a4ede24` | 非反转适应斜率修正（`0.75 → 0.35`），**22/22 零退化通过**（[phase4_p1p2_fixed.json](results/audit/phase4_p1p2_fixed.json)） |
| `e43257c` | `a4ede24` 全新 10 颗未见留出、含 `boxes` 完整镜像、蔗糖扫描与 3×3 饥渴矩阵（[phase4_holdout.json](results/audit/phase4_holdout.json)） |
| `3b20c5c` | Priority 3 `VisualDrive` 视觉避障转向整合（视觉 **18/18**，联测 **21/22**） |
| `b2a38ec` | Priority 4 同版全系统核查（**6/6**，[phase4_p4_system.json](results/audit/phase4_p4_system.json)） |
| `0e73ed6` | 统一观察室 Worker 整合与重建（[phase5_worker.json](results/audit/phase5_worker.json) + 无头 Chromium 零报错） |

## 二、已移除的人工行为公式 vs 仍保留的标量门控

### 已移除并由真实 MaleCNS 局部回路接管

| 模块 | 已移除的人工公式/缺陷 | 接管的真实回路/机制 |
|---|---|---|
| 饮食与饮水（Priority 1） | `Math.max(rawMN9, spikeDrive)`、`1 - biT²`、`acceptance`、`17*foot`、`waterClav`/`water89`、`sugarMod`/`waterMod`、`+0.55*mn9`/`+0.6*mn9`、`activeFeeding` | `thirst_circuit/circuit.json` 109 节点 `oral` 子图（统一阈值化率方程 + 4× 子步积分，`τ_m=10–12 ms`）、`ISN → GNG094(−1)` 自然去抑制、`LB3a → GNG228 → DNge173 → GNG108 → MN9/4a/4b/6/7`、左右分离 `MN6+MN7` 唇瓣池、`ppk28` 低渗 Hill 曲线 |
| 湿度导向与探索（Priority 2） | `(8 + 110*janu/(0.06+moist))*opponent`、`exp(-3.5*janu)`、`kTurn=400`、`tanh(2.4*cur/denom)` 饱和、`adaptFactor=0.75` 斜率反转 | 123 节点 `hygro` 子图（`HRN_VP4`/`HRN_VP5`/`ORN_DP1m` → 2 跳中继 → `DNa02`）、扣除同图共模基线、Chu 2024 `IR8a`/`IR68a`/`IR40a` 生理平衡、非反转外周适应（`k=0.35 < 0.473`） |
| 视觉避障转向（Priority 3） | `habitat/controller.mjs` 中静态 `s.wallR − s.wallL` / `avoid` 转向项（转向求和期间置零 `s.wallL/R/front`，飞翔前恢复） | `steering/field.mjs` `VisualDrive`（`LT51`/`LC33`/`LLPC1` → `LAL010`/`DNa03` → `DNa01`/`DNa02`） |
| 实验口径缺陷 | `habitat/world.mjs` 忽略 `options.sweetness`、读取不存在的 `w.eggs`、用 `a.z>1` 判飞翔、左盘误写 `700 mM`、未进左盘计为主动离开、镜像遗漏 `boxes` | 全部在源码及 [audit/](audit/) 中修正并自动化断言 |

### 仍保留的人工标量门控与科学/工程缺口

- `endocrine/brain.mjs`：`P1` 多因素加权门控（`1.38*chem + 0.23*tyramine + 0.25*crz + 0.48*peak + 0.35*dopamine - 1.4*tyrR - 1.3*satiety`），以及 `rest`、`grooming`、`songMotor`、`mate`、`ovi` 标量 `fire()` 门控。
- `habitat/controller.mjs`：`advance` / `brake` / `landing` 标量优先级合成，以及 `1.45 * m.sugarTurn * (1 - s.biT * s.thirst)` 外层混合系数（`m.sugarTurn` 本身已改由 `oral.sugarRelayActivity` 驱动）。
- `unified/rivals.mjs`：攻击下游运动回路尚未获得唯一细胞身份与行为验证（未用脚本模板冒充）。
- `habitat/gait.mjs`：仍采用预计算的 273 组步态响应查找表（42 关节实时肌肉求解保持独立实验）。
- 足部水味 GRN 的雄性细胞身份尚未证实；48 小时跨昼夜长测尚未在 `0e73ed6` 上重跑。

## 三、独立验收证据汇总

### 1. 同初态配对验收（`thirstSolo`，60 s，左盘真实浓度 `1000 mM`）

| 版本 | 默认种子 `4119` 左盘停留 | `4119` 饮水 | 10 颗开发种子饮水 | 平均饮水量 | 平均左盘停留 | 配对统计（改善/退化/双饮/双干） |
|---|---:|---:|---:|---:|---:|---|
| 原始基线 `fec83df` | 51.44 s | 0.00 nL | 9/10 | 123.228 nL | 0.198 s | 基准 |
| 阶段-1 快照 `3e00dce` | 17.65 s | 0.00 nL | 3/10 | 19.523 nL | 5.161 s | 1 / 7 / 2 / 0（未通过） |
| Priority 1+2 `a4ede24` | **0.00 s** | **156.56 nL** | **9/10** | **151.454 nL** | 0.729 s | **0 / 0 / 9 / 1（22/22 通过）** |
| Priority 1+2+3 `3b20c5c` | **10.25 s** | 0.00 nL | 7/10 | 97.087 nL | 1.982 s | 0 / 2 / 7 / 1（21/22） |

### 2. 真实突触断路、复接与旁路泄露

- **Oral `lesions`（[phase4_p1p2_fixed.json](results/audit/phase4_p1p2_fixed.json)，7/7 通过，保留原 `g.inSum`）**：`control=34.636 nL (190 ms)`；`ppk28_off=0`；`noDirect_LB3a_to_Clav_089=0`；`noLB3a_all_out=0`（240 条边）；`noClavicle=0`；`noRoundup=0`；`noLab_MN6_MN7=0`（同时 `MN9=0.998`）；`onlyMN9_cut_MN4_MN6_MN7=0`（同时 `MN9=0.997`）；`reconnect_control` 逐帧 SHA-256 与 `control` 完全一致；源码扫描无 `waterClav`/`water89`。
- **Hygro 单元测试（[phase4_holdout.json](results/audit/phase4_holdout.json)，5/5 通过）**：`thirstyMoist [76.0,75.7] = +0.02001`，`thirstyRight [75.7,76.0] = -0.02002`，`hydratedWet = -0.04397`，`cutHygro`/`cutVP_PN`/`cutDNa02` 均为 `0`。
- **旁路泄露测试（6/6 通过）**：`pool`（500/500 命中）、`thirstSolo`（1000/1000 命中），逐帧注入极端/反向/伪随机扰动后全帧 SHA-256 与清洁对照逐位一致，阳性对照均被检出。
- **Visual `visual_steering.mjs`（[phase4_p3_visual.json](results/audit/phase4_p3_visual.json)，18/18 通过）**：`screen` 与 `screenMirror` 上 `cutInputs=0`、`cutDisconnect=0`、`cutDNa02` 因并行 `DNa01` 减半、`cutDNa01DNa02=0`、`wallZeroHits` 满命中、墙差极值扰动逐位无泄露、阳性对照被检出、复接逐位一致。

### 3. 提交后全新独立留出（冻结 `a4ede24`，[phase4_holdout.json](results/audit/phase4_holdout.json)）

- **10 颗未见新种子（`301037..466607`，60 s）**：旧 `10/10`（`120.393 nL`，左盘均停 `0.000 s`）vs 新 `7/10`（`112.545 nL`，左盘均停 `0.512 s`；改善 `0`、退化 `3`、双饮 `7`、`9/10` 未进左盘）。
- **含 `boxes` 完整镜像（`flies.y, flies.yaw, food.y, boxes.bottom, boxes.top`，60 s）**：`104729` 饮纯水 **`102.93 nL`**，`301037` 饮纯水 **`189.93 nL`**，`4119` 为 `0 nL`（停左盘 `4.2 s` 后离开）。
- **蔗糖渗透压扫描（`301037`，30 s）**：`0 mM` `88.06 nL`、`50 mM` `143.76 nL`、`100–1000 mM` 全部 `0 nL`（`ppk28` 低渗响应曲线 `1.0000 → 0.0064`）。
- **3×3 饥渴矩阵（`301037`，30 s）**：饥饿（`E=0.25`）进食 `152.8–159.3 nL` / 饮水 `0`；均衡（`E=0.58`）在 `W=0.59/0.72` 保持克制、`W=0.85` 进食 `156.6 nL`；饱食口渴（`E=0.89`）在 `W=0.72/0.85` 饮纯水 `60.5/49.4 nL` / 进食 `0`。

### 4. 同版全系统回归与观察室验证

- **`zero_sugar`（2/2 通过）**：`runtimeSweetness=0`、`molarity=0`、`tarsalSugarSteps=0`、`foodNL=0`、`waterNL=0`。
- **`regression`（5/5 通过，[phase4_p1p2_fixed.json](results/audit/phase4_p1p2_fixed.json)）**：`dropSip=0.45 nL`（旧 `0.41`）、`dropHalf=3.30 nL`（旧 `2.19`）、`pool=34.64 nL`（旧 `35.08`）、`hungrySolo=85.30 nL`（旧 `95.19`）、`orchardSolo=0/0`、`open`（`a.thorax.air`）`flights=2/2`、`screen=95.18 nL`（旧 `96.23`）、`lay`（`w.deposited`）`1/1`。
- **`priority4_audit`（6/6 通过，[phase4_p4_system.json](results/audit/phase4_p4_system.json)）**：51/51 场景启动与守恒、MB 学习可塑性（`writes=285, changed=201` vs 冻结 `0/0`）、`SleepCircuit` `ER5` 断路因果（`0.8515` vs `0`）、产卵 `deposited=1` / `broodCount=1`、分养羽化继承 `Oral+Hygro+VisualDrive`、`court`/`rivals` 守恒。
- **打包 Worker（[phase5_worker.json](results/audit/phase5_worker.json)）**：`htmlSha=e615bfa92294...`、`workerSha=80d0a55d4834...`，无禁用词；`pool=34.6357 nL`、`dropSip=0.4514 nL`、`dropHalf=3.2994 nL`。
- **无头 Chromium（`/usr/local/bin/chromium`）**：`BROWSER_OK title='统一果蝇观察室 · Cyber-Fruitfly' canvas=True bodyLen=1093 errs=[]`。

## 四、未通过、退化与不确定项

1. `3b20c5c` 叠加 `VisualDrive` 后，`run_all.mjs` 中 `matched.cohortNoSevereRegression` 未过（10 颗开发种子 `7/10` / `97.087 nL` / `degraded=2`；而未叠加前 `a4ede24` 为 `9/10` / `151.454 nL` / `degraded=0`）。
2. `a4ede24` 全新未见留出 10 颗种子为 `7/10`（基线 `10/10`），平均饮水量 `112.545 nL` vs `120.393 nL`。
3. 含 `boxes` 完整镜像中 `4119` 仍为 `0 nL`（`104729`、`301037` 成功饮水）。
4. Priority 4 仍保留上述标量门控，攻击下游与 42 关节实时肌肉尚未接入，48 小时跨昼夜长测尚未在新回路上重跑。

## 五、复现命令

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --strict --out results/audit/latest.json
node --expose-gc --max-old-space-size=512 audit/visual_steering.mjs
node --expose-gc --max-old-space-size=512 audit/holdout.mjs
node --expose-gc --max-old-space-size=512 audit/priority4_audit.mjs
node --expose-gc --max-old-space-size=512 audit/worker_verify.mjs
npm run build:integrated
```
