# 动力肌在停止放电后怎样失去张力

## 试验前记录

旧解算器保留 24 个单独运动神经元的脉冲，1 ms 更新，钙池衰减 155 ms，旧张力转换约为 1 减去 exp(−3.1×共同激活)。[Wang、Zhao 与 Swank，2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3207158/)表 2 给出黑腹果蝇间接飞行肌离体测量。等长张力 F₀ 的 pCa₅₀ 为 6.10，Hill 斜率 2.62。1% 肌长阶跃的伸展激活张力为 6.02、2.53。2.5% 阶跃的相应值为 5.88、1.87。以 1% 为主，因为接近该研究的最大功率测试中使用的 0.75% 肌长变化。两种阶跃都测。不能把离体张力比直接报告为体内绝对功率。

- 采用已有胸部算法与衰减，不按 710 ms 判据调整时间。以论文讨论的约 5 Hz 与飞行期间可能的 pCa 5.7 到 5.4 范围，把 5 Hz 的原稳态钙池均值换算到 pCa 5.55。两个端点作为敏感性比较。这是校准假设，未测得每一运动神经元放电一次所升高的胞浆钙浓度。
- 四个肌群分别记录。主准备先在每个单独肌纤维单元上计算张力，再对同族平均。原始的 DLM 和 DVM 几何均值仍决定振荡器的共同激活，等长张力差驱动微扰。另查先按肌群平均浓度再转换，以及只改伸展激活的结果。除这两项外，保留原肌肉脉冲、机械阻尼、相位积分、温度、传动与气动力公式。只调整具身环节。分开比较原始公式和共同脉冲下的轨迹。
- [Gordon 与 Dickinson，2006](https://pmc.ncbi.nlm.nih.gov/articles/PMC1449689/)发现脉冲率与机械功的时间响应不同。不能把神经静默当作已停振。核对强迫停放电及继续放电、逐个家族断路、真实视觉起飞、静止、远离、六足、局部回返、移动平台、开翅、离地与后续运动。若失去正常起飞、振幅异常或始终不停，公开保留。不能仅因某一条件通过就宣称解决自然着陆。

## 2026-12-30 · 1 ms 开环与闭环诊断（15CA 失去起飞原因）

复现脚本：[audit/ifm_diagnosis.mjs](ifm_diagnosis.mjs)；结果数据：[results/audit/phase15ca_ifm_diagnosis.json](../results/audit/phase15ca_ifm_diagnosis.json)；单测：[audit/ifm_force.test.mjs](ifm_force.test.mjs)。

### 结论与默认策略

- **开环（同一 24 路 1 ms 脉冲序列，1,380 ms 活跃期，5.80–11.59 Hz、均值 8.30 Hz）下，全部 6 种 Wang 2011 Hill 变体均能达到完整翼拍振幅与升力**，但启振更慢（达到 `stroke=0.5` 延迟约 73–89 ms），停放电后衰减更快（`defaultHill` 为 535 ms，比原公式 736 ms 快 201 ms）。
- **闭环 `diskLab({ rv: 20 })`（1,500 ms）下，全部 6 种 Hill 变体均无法起飞**（`maxZ = 0`、`maxActiveFibers = 7`）。
- 因此，按交接原则将 Wang 2011 Hill 换算改为**显式可选实验分支** `cut.hillIFMForce`，保留全部敏感性开关（`highFreeCalcium`、`lowFreeCalcium`、`longStretch`、`meanCalcium`、`oldTensionDifference`、`stretch`），默认 `main` 恢复已验证的 `motor/body.mjs` 换算。

### 闭环对照（`diskLab({ rv: 20 })`，1,500 ms）

| 变体 | `maxZ` (mm) | `maxStroke` | `maxLift` (µN) | 最多活跃肌纤维 | 离地时刻 (ms) | 起飞 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `prior` (默认) | 5.848 | 1.0922 | 10.37 | 24/24 | 410 | 是 |
| `defaultHill` | 0 | 0.1546 | 0.17 | 7/24 | — | 否 |
| `highFreeCalcium_5.4` | 0 | 0.2643 | 0.51 | 7/24 | — | 否 |
| `lowFreeCalcium_5.7` | 0 | 0.0683 | 0.03 | 7/24 | — | 否 |
| `longStretch_2.5pct` | 0 | 0.0525 | 0.02 | 7/24 | — | 否 |
| `meanCalcium` | 0 | 0.1038 | 0.08 | 7/24 | — | 否 |
| `oldTensionDifference` | 0 | 0.1908 | 0.26 | 7/24 | — | 否 |

### 开环对照（精确回放 `prior` 的 1,380 ms 24 路脉冲 + 900 ms 静默尾）

| 变体 | `maxReadiness` | `maxStroke` | `maxLift` (µN) | `t(stroke≥0.5)` (ms) | 静默后 `t(stroke<0.01)` (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `prior` | 0.9939 | 1.0930 | 10.41 | 156 | 736 |
| `defaultHill` | 0.9882 | 1.0696 | 9.98 | 235 | 535 |
| `highFreeCalcium_5.4` | 0.9950 | 1.0739 | 10.19 | 232 | 586 |
| `lowFreeCalcium_5.7` | 0.9723 | 1.0594 | 9.68 | 240 | 481 |
| `longStretch_2.5pct` | 0.9376 | 1.0364 | 9.14 | 245 | 537 |
| `meanCalcium` | 0.9898 | 1.0706 | 10.06 | 229 | 527 |
| `oldTensionDifference` | 0.9882 | 1.0881 | 10.32 | 233 | 535 |

### 15CB 勘误与精确复核（[phase15cb_ifm_diagnosis.json](../results/audit/phase15cb_ifm_diagnosis.json)，冻结 `8eb40d5`）

- 早期 `phase15ca_ifm_diagnosis.json` 用 24 根肌纤维全体平均钙近似 `prior` 的 `readiness`，与实际解算器（四肌群均值 + DLM/DVM 几何均值 + `exp(-6 * wingBrake)`）存在偏差；同时早期文字误称 180–260 ms 两组脉冲完全相同。
- 经 [audit/ifm_diagnosis.mjs](ifm_diagnosis.mjs) 按原式修正并逐毫秒比对掩码后：
  - **首次闭环脉冲分化**：第 104 次调用（下标 `idx = 103`，外层 `ms = 230`），`priorMask = 0` vs `hillMask = 4`。
  - **精确 `prior` `readiness`**：`200 ms` 为 **`0`**（原误报 `0.387`），`300 ms` 为 **`0.4668`**（原误报 `0.5488`）。
  - **开环与闭环区分**：开环同脉冲结论不变（全部 6 种 Hill 变体达完整振幅，停放电衰减 535 vs 736 ms），闭环因初始脉冲分化与逐纤维 Hill 上限（≤ 0.29）仍失飞。默认继续使用已验证 `motor/body.mjs`。

### 三环失配机制

1. **初始逼近反射只募集 7/24 根肌纤维（29% 运动池）**：180–260 ms 内，`prior` 与 `defaultHill` 发放完全相同的稀疏初始脉冲（仅 7/24 根纤维活跃，`caMean ≈ 0.238`）。
2. **逐纤维 Hill 平均将 `readiness` 上限锁死在活跃比例（≤ 7/24 = 0.29）**：`prior` 通过 `1 - exp(-3.1 * 0.238) ≈ 0.481` 获得约 `+0.135/ms` 的 Van der Pol 负阻尼增长率，300 ms 时 `stroke` 已达 `0.653`，激活翅应变反馈 `wingCS ≈ 0.650`，并在 380 ms 前募集全部 24/24 根肌纤维完成起飞；而 `defaultHill` 的 `readiness` 只有约 `0.249`（即使 pCa 5.4 也仅 `0.259`），增长率骤降约 3 倍，300 ms 时 `stroke ≈ 0.056`、`wingCS ≈ 0.048`，不足以点燃其余 17 根纤维的反馈募集。
3. **Hopf 分岔阈值崩塌**：随后钙池按 `tau = 155 ms` 衰减，一旦 `readiness` 跌破振荡器 Hopf 阈值 `0.18 / 1.34 = 0.1343`，振幅迅速归零。

生物学上，离体单纤维稳态归一化张力比（Wang 等 2011）不能直接等价为胸腔 Van der Pol 振荡器的负阻尼系数；同时，现有初始逼近神经脉冲仅驱动 7/24 根 IFM 纤维并依赖 `wingCS` 反馈扩大募集，而真实果蝇逃逸起飞通常同步募集接近全部 DLM/DVM 运动池。孤立单群检查（DLM-only / DVM-only，10 Hz）下 `maxReadiness = 0`，不会伪造协同激活。
