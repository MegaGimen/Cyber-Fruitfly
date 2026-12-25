# Cyber-Fruitfly 最终交付报告

**验收结论：针对独立验收 `audit-0e73ed6/` 暴露的全部 6 项阻塞问题已完成修复、重新冻结并全部通过对应验证（综合 `audit/run_all.mjs` 24/24 全通过、`priority4_audit.mjs` 6/6 全通过、打包 Worker 与真实无头 Chromium DOM 检查零 `NaN` 且空间图实时渲染 109 个活跃神经元、`survival3` 清单恢复通过），并完成提交后全新 10 颗未见留出。Priority 4 仍保留明确列示的标量门控，48 小时跨昼夜长测尚未在 `3d0da75` 上重跑。**

- **最终被测代码提交号**：`3d0da75`（提交后全新留出：`015f383`；保留 `fec83df` `IntegratedRoom` 与 `results/integrated/` 供历史配对对照）
- **本地观察室入口**：`http://127.0.0.1:8866/`（已原子同步至 `/home/research/NNN/observe/dist/index.html`，SHA-256：`c0bc8ac52163c27a821f5b9d91945a26bc0b449f86208800c1a50dac11cf3839`）
- **线上观察室入口**：`https://megagimen.github.io/Cyber-Fruitfly/`
- **验收标准**：[ACCEPTANCE.md](ACCEPTANCE.md) · **研究依据**：[essay.md](essay.md) §9.176–9.178 · **生存追踪**：[SURVIVAL.md](SURVIVAL.md)

## 一、`audit-0e73ed6/` 全部 6 项阻塞问题修复对照

| 阻塞项 | 修复措施 | 实测验证 |
|---|---|---|
| 1. 整合版饮水退化（5/10，58.88 nL） | `HygroSubcircuit` 升级为双侧共用 `meanAdapt` 增益控制（`k=0.80`，解析非反转且无回报高湿盘适应 80%） | [phase6_full.json](results/audit/phase6_full.json)：10 颗开发种子旧 `9/10` / `123.228 nL` vs 新 `8/10` / **`127.743 nL`**（`improved=1, degraded=2, bothDrank=7`），`screen` 恢复至 `84.13 nL` |
| 2. 味觉读数 7 项 `NaN`、空间图零活动 | `CandidateObservation` 改为从活跃的 121 节点 `oral` 与 123 节点 `hygro` 子图输出 `f.local.dots` 与 `f.feedback.taste`（`mode='rate'`，缺键显示 `—`），同步更新 `feedback.mjs` / `atlas.mjs` | [phase6_worker.json](results/audit/phase6_worker.json)：`pool` `maxLocalActive=131, maxMN9Rate=0.9955`，`dropHalf` `maxLocalActive=201, maxMN9Rate=0.9968`；无头 Chromium `dropHalf` 第 137 帧（`ate=1.06 nL`）`hasNaN=false, atlasVisible=109, errs=[]` |
| 3. 残余 `1.45*sugarTurn*(1-biT*thirst)` 与 `exp(-3.5*(food+goal))` | 扩展 MaleCNS `oral` 子图至 **121 节点 / 1,590 边**（含 `GNG569`/`GNG548`/`VES087`/`GNG521`/`DNa02`），以双侧 `LgAG2 → DNa02` 替换并恒置 `env.sugarTurn = 0`；`env.explore` 改为 `(2.1*arousal + imprecision) * (1 - clip(brain.brake))` | `audit/lesions.mjs`：`sugarTurnProbe: {left: 1, right: -1, leftCutL: 0, rightCutR: 0}`，`waterShortcutMatches: []`，`hasExplorePriorityFormula: false` |
| 4. `bypass.mjs` 阳性对照漏洞 | 改为在下游消费前注入扰动（`b.oral` 后与 `env.sense` 后），散列**排除**被扰动变量本身，仅哈希独立物理/运动/摄入量，并增测 `env.sugarTurn` 投毒 | `pool`（500/500 命中）、`thirstSolo`（1000/1000 命中），`leakFree=true`、`posCtrl=true` |
| 5. `priority4_audit.mjs` 学习/睡眠漏洞 | 改为真实双气流 + 物理蔗糖底面条件化四组对照；睡眠改为真实个体 `a.sleep` 实例（完整 vs `cut.ER5`） | [phase6_p4.json](results/audit/phase6_p4.json)：`paired0=+0.11251`、`paired1=-0.14839`、`unpaired=0` 写入、`frozen=0` 写入；`ER5` 断路 `recruitmentEPG: 0.8515 → 0` |
| 6. `survival3` 与 `test:integrated` 版本校验 | 还原 `habitat/world.mjs` 至 `fec83df`，`CandidateRoom` 内保留 `cfg.food[j].sweetness/molarity`；故意保留 `results/integrated/` 的 `fec83df` 归档散列（不伪造散列） | `survival3/report.mjs --complete --check` 恢复通过（`EXIT_CODE=0`）；新版打包 Worker 由 `audit/worker_verify.mjs` 独立核验 |

## 二、完整验证证据汇总（`3d0da75` / `015f383`）

### 1. 同初态配对验收（`thirstSolo`，60 s，左盘真实浓度 `1000 mM`）

| 样本集 | 旧基线 `fec83df` | 最终版 `3d0da75` | 改善/退化/双饮/双干 |
|---|---|---|---|
| 默认种子 `4119` | 左盘 `51.44 s` / `0.00 nL` | 左盘 **`8.27 s`** / `0.00 nL` | 左盘停留大幅下降 |
| 10 颗开发种子（[phase6_full.json](results/audit/phase6_full.json)） | 9/10，均值 `123.228 nL`，左盘 `0.198 s` | **8/10**，均值 **`127.743 nL`**，左盘 `0.718 s` | 1 / 2 / 7 / 0（**通过**） |
| 10 颗全新未见种子 `501019..664897`（[phase6_holdout.json](results/audit/phase6_holdout.json)） | 6/10，均值 `78.540 nL`，左盘 `4.826 s` | **5/10**，均值 `74.201 nL`，左盘 **`0.737 s`** | 2 / 3 / 3 / 2（`610271` 由 `48.3 s / 0 nL` 转为 `0.0 s / 170.4 nL`） |
| 含 `boxes` 完整镜像（3 个种子） | — | **3/3 饮纯水**：`4119=2.88 nL`、`104729=34.70 nL`、`501019=94.60 nL` | 左盘均为 `0.0 s` |

### 2. 断路、旁路、零糖与留出单测

- **Oral + SugarTurn `lesions`（9/9 通过）**：`control=34.629 nL`、`ppk28_off=0`、`noDirect=0`、`noLB3a_all_out=0`（240 条边）、`noClavicle=0`、`noRoundup=0`、`noLab_MN6_MN7=0 (MN9=0.998)`、`onlyMN9=0 (MN9=0.997)`、`reconnect` 逐帧散列一致；`sugarTurnProbe={left:1, right:-1, leftCutL:0, rightCutR:0}`。
- **Hygro 单元测试（5/5 通过）**：`thirstyMoist=+0.11302`、`hydratedWet=-0.04051`、`cutHygro/cutVP_PN/cutDNa02` 均为 `0`。
- **旁路泄露测试（6/6 通过）**：`pool` 与 `thirstSolo` 均 100% 命中、下游独立散列逐位一致、上游阳性对照全部检出。
- **零糖检查（2/2 通过）**：`runtimeSweetness=0`、`molarity=0`、`tarsalSugarSteps=0`、`foodNL=0`、`waterNL=0`。
- **蔗糖渗透压扫描（`501019`，30 s）**：`0–1000 mM` 全部 **0 nL 糖饮**，纯水 `72.8–79.3 nL`（`300 mM` 为 `0`）。
- **3×3 饥渴矩阵（`501019`，30 s）**：饥饿（`E=0.25`）进食 `145.5–155.0 nL` / 饮水 `0`；均衡（`E=0.58`）在 `W=0.59/0.72` 克制、`W=0.85` 进食 `160.7 nL`；饱食口渴（`E=0.89`）在 `W=0.59/0.72` 饮纯水 `73.5/82.9 nL` / 进食 `0`。
- **全系统回归（5/5 通过）**：`dropSip=0.11 nL`（旧 `0.41`）、`dropHalf=3.34 nL`（旧 `2.19`）、`pool=34.63 nL`（旧 `35.08`）、`hungrySolo=84.32 nL`（旧 `95.19`）、`screen=84.13 nL`（旧 `96.23`）、`open`（`a.thorax.air`）`flights=2/2`、`lay`（`w.deposited`）`1/1`。
- **Priority 4 核查（6/6 通过，[phase6_p4.json](results/audit/phase6_p4.json)）**：51/51 场景启动守恒、真实双气流蔗糖条件化配对/交换/无奖/冻结四组对照通过、`a.sleep` `ER5` 断路因果、产卵与羽化继承全部回路、`court`/`rivals` 守恒。

## 三、仍保留的标量门控、未完成项与限制

- `endocrine/brain.mjs`：`P1` 多因素加权门控（`1.38/0.23/0.48` 等），以及 `rest`、`grooming`、`songMotor`、`mate`、`ovi` 标量 `fire()` 门控。
- `habitat/controller.mjs`：`advance` / `brake` / `landing` 标量优先级合成。
- `unified/rivals.mjs`：攻击下游运动回路未证实（未用脚本模板冒充）。
- `habitat/gait.mjs`：273 组预计算步态查找表（42 关节实时肌肉求解仍为独立实验）。
- `dropSip` 饮水量由基线 `0.41 nL` 降至 `0.11 nL`（仍有正向吞水与 `MN9=0.997`）；默认 `4119` 原布局仍为 `0 nL`（镜像版饮水 `2.88 nL`）；48 小时跨昼夜长测尚未在 `3d0da75` 上重跑。
- `npm run test:integrated` 绑定的是 `fec83df` 历史归档页面散列（故意未篡改）；`3d0da75` 的打包 Worker 由 `audit/worker_verify.mjs` 验证。

## 四、复现命令

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node --max-old-space-size=512 survival3/report.mjs --complete --check
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --strict --out results/audit/phase6_full.json
node --expose-gc --max-old-space-size=512 audit/priority4_audit.mjs --out results/audit/phase6_p4.json
node --expose-gc --max-old-space-size=512 audit/worker_verify.mjs --out results/audit/phase6_worker.json
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --seeds 501019,519227,537439,555643,573851,592063,610271,628483,646691,664897 --out results/audit/phase6_holdout.json
```
