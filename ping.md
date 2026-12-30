# 2026-12-30 · 15CF 接触前分叉定位 `launch↔court` 净抑制、单位与真复接勘误、着陆钙衰减下限与 `test15ce` 续跑至 1800/900 秒（`4ca60c7` / `156d2ea`）

**状态：本轮保持控制器冻结（零改动 `thirst_circuit/` 等运行时依赖，`runtimeSha256 = 94c2d13d...` 不变），以便兼容续跑 `/home/research/NNN/phase15/test15ce`。** 审计脚本与单测提交 `4ca60c7`，紧凑实测提交 `156d2ea`（`1.9–60 KB`）。全量顺序单测 `audit/*.test.mjs`：**207/208 通过**（唯一失败为历史 `audit/oral_motifs.test.mjs:122` 420 ms 断言）。**1.0 五项验收终点仍未全部达成，公开页保持 15BE。** 未触碰 `NNN` / `NNN-bridge` / `pong.md` / `swap.md` / 旁人文件 / `test15cc`。

## 一、同一接触前存档短时分叉：`launch↔court` 在 `orchard` 与 `court` 为何表现不同

- **脚本与数据**：[audit/launch_court_branch_study.mjs](audit/launch_court_branch_study.mjs) → [phase15cf_launch_court_branch.json](results/audit/phase15cf_launch_court_branch.json)（从 `orchard` `200 ms`、`court` `250 ms` 同一接触前存档分叉 9 条通路，记录逐方向 E/I 预算、接触机会、雌性受声与开口、双侧机械输出及 `launch` 细胞差异）。
- **`orchard@200+1500ms` 机制**：`courtToLaunch`（按 `launchFullIn` 归一化）为强烈净抑制（兴奋 `+0.2047`/帧，抑制 `-0.7457`/帧，净 **`-0.5410`/帧**）；`launchToPc` 亦净抑制（`+0.0029` / `-0.0488`），`launchToEngage` 净抑制 **`-6.687` 原始带符号接触/帧**。
  - 完整组 `intact`：`frontLegMs=210 ms`, `peakEmission=0.0361`, `peakFemaleHearing=0.2735`, `aspSpikes=[0,1]`。
  - 仅断 `noCourtToLaunch`：**即使前足接触更少（`180 ms`）**，`peakEmission` 仍升至 **`0.0885`**（`2.45×`）、`peakFemaleHearing=0.6542`。
  - 仅断抑制 `noLaunchCourtInh`：`peakEmission=0.0760`（`flMs=180`），而 `noLaunchToCourt`（`0.0366`）与 `noLaunchCourtExc`（`0.0362`）接近完整组。
- **`court@250+1500ms` 与 `3000 ms` 长窗口**：全部 9 分支 `peakEmission` 集中在 `0.0182–0.0185`（`flMs=150–160 ms`），轨迹直到 **`670 ms`**（分叉后 `420 ms`）才首次出现 `>0.01 mm` 分离，说明 30 s `court` 发声小升（`0.0206→0.0234`）来自后续轨迹/姿态分叉而非接触当下直接兴奋。
- 顶部变化 `launch` 细胞包含 `SMP723m (120579, sign=-1)`、`AVLP733m (555707)`、`PVLP211m_b (13975)`、`PVLP203m (13543)`、`VES204m`、`LHAV2b2_a`、`SIP126m_a`、`aIPg1`、`PVLP210m` 等（详见 JSON `topChangedLaunchCells`）。

## 二、修正 15CE 三处模型说明与审计脚本缺陷

1. **单位说明勘误（区分推断递质符号、接触数与实测效力）**：`thirst_circuit/launch_court.mjs` 的 `engage` 目标分支（`257` 对 / `2,984` 接触）按**原始带符号接触量**发送到 `release_bank.mjs` 脉冲模型（与 `P['pc>engage']` 单位一致，不能机械再除 `fullIn`）；其余目标（`pc`、`pip`、`pmp`、`launch`）按完整 MaleCNS `fullIn` 归一化。已由 [audit/launch_court.test.mjs](audit/launch_court.test.mjs) 第 6 项单测逐元素核验。递质符号来自 `ntsign.bin` 推断，接触数来自 MaleCNS v1.0，不等同于已实测的突触生理效力。
2. **真运行中断路/接回 vs 确定性重放**：[audit/launch_court_study.mjs](audit/launch_court_study.mjs) 与 [phase15cf_launch_court.json](results/audit/phase15cf_launch_court.json) 将原 `orchard_restore` 更名为 `orchard_determinism`（`determinismBitExact: true`），并新增 **`orchard_live_reconnect`**（`500 ms` 断开、`800 ms` 接回）及单测第 5 项：实测 `before > 0`、`during === 0`、`after > 0`（双向投射实时恢复），且轨迹不自动回弹至未干预分支（`liveReconnectVerified: true`）。`orchard_intact`（`1d2d68da...` / `cf9226b9...`）与 `orchard_noLaunchCourt`（`e3c11816...` / `12a08330...`）哈希与 15CE 独立复核完全一致。
3. **双雄 `rivals` 逐个体读数与 `null`（N/A）区分**：`rivals_intact` 现以 `males: [...]` 逐只记录两只雄性（`id: 1` `peakP1Mean=0.0040, peakEmission=0.0121`；`id: 2` `peakP1Mean=0.0028, peakEmission=0.0129`，两者 `aspSpikes=0, peakCurl=0`）；无雌雄链接的场景（`rivals`、`openFed`）将 `minSepMm`、`frontLegMs`、`peakClasp`、`peakFemaleHearing`、`peakFemaleVPO`、`peakFemaleOpening`、`engagedMs`、`spermReceived` 统一记为 **`null`** 而非 `0`。

## 三、着陆预算、`4119` 饮水回归与 `test15ce` 兼容续跑

- **着陆物理下限与电流预算**（[audit/landing_budget_15cf.mjs](audit/landing_budget_15cf.mjs) → [phase15cf_landing_budget.json](results/audit/phase15cf_landing_budget.json)）：未添加任何人工制动（`u.wingBrake=0`）。在 `2710 ms` 接触前存档上，**即使瞬时完全切断全部 IFM**，受 `tauCa=155 ms` 与 Hopf 阈值（`readiness < 0.134`）约束，双翅在 `stage19mm` 与 `freeFloor` 均需至 `3460 ms`（`750 ms`）才停振；`270 ms` 全断 IFM 仍反弹（`endStroke=1.079`）。`wingCS_off_sustained` 至 `3520 ms` 停振，`tdtWing_sustained` 至 `3710 ms`（升台）/ `4060 ms`（地面）停振。`stage19mm` 触地时（`2760 ms`, `foot=0.224`），`relay→ifm` 均值 `150.443`、`relay→raise` `90.394`、`local→ifm` `10.111`，而 `moon→raise` 仅 `-0.107`、`vpre→raise` `-1.676`、`local→raise` `-2.039`，`IN17B006` 输出仅 `[0.036, 0.022]`，尚未足以压倒持续翅反馈。
- **`thirstSolo` 4119 饮水回归**（[audit/drink_4119_check.mjs](audit/drink_4119_check.mjs) → [phase15cf_drink_4119.json](results/audit/phase15cf_drink_4119.json)）：完整组纯水 **`3.981233 nL`**（首口 `26.07 s`、水盘 3 次访问、唇触 `420 ms`）、糖液 `66.946586 nL`、账本误差 `1.21e-11`（与 15CE 独立复核完全一致）；`noLaunchCourt` 纯水 `4.090516 nL`、糖液 `67.008023 nL`。
- **`test15ce` 备份与兼容续跑**（原 180 s 备份至 `/home/research/NNN/phase15/test15ce-180s-bak`，`normal` 900 s 备份至 `/home/research/NNN/phase15/test15ce-900s-normal-bak`）：
  - `normal`（[900 s](results/audit/phase15cf_survival_900s_normal.json) → [1800 s](results/audit/phase15cf_survival_1800s_normal.json)）：`0.50 h` 存活、无 NaN、`maxError=1.84e-11`；`600 s` 触发 `dust`；**8 餐共 `714.321 nL`**（`625 sips`）、纯水 `0`、`w=1.0, e=1.0`；**`peakOverflow` 从 `0`（180 s）增至 `148.08 nL`（900 s）→ `365.25 nL`（1800 s）**，`peakStorageNL=66.26 nL < 200 nL` Piezo 阈值，证实新版同样存在满态糖液过量摄入。
  - `noFood`（[900 s](results/audit/phase15cf_survival_900s_noFood.json)）：`0.25 h` 存活、`0 nL`、`w: 0.7563→0.7498`、`e: 0.7142→0.7109`、`maxError=1.31e-11`。
  - `noWater`（[900 s](results/audit/phase15cf_survival_900s_noWater.json)）：`0.25 h` 存活、6 餐 `477.492 nL`（`418 sips`）、纯水 `0`、`w=1.0, e=1.0`、`peakOverflow=131.32 nL`、`maxError=3.21e-11`。
  - 清单与隔离恢复：[phase15cf_inventory.json](results/audit/phase15cf_inventory.json)；三组均已从隔离副本恢复并推进 `+0.36 s`（`normal→1800360ms`、`noFood→900360ms`、`noWater→900360ms`）。

## 四、尚未通过的终点（如实保留）

- 未配对亲代自然求偶接合、精子转移与完整繁殖闭环（`engagedMs=0, ejected=0`）。
- 自然触地停振与停稳后自主复飞（无人工制动下仍未在触地窗口内停振）。
- `1 M` 蔗糖长期过量摄入与体水溢出（`test15ce` `normal` `1800 s` `peakOverflow=365.25 nL`）及自由生活纯水摄入（`0 nL`）。
- 同版 48 小时连续生存与昼夜切换对照。
- 历史 `audit/oral_motifs.test.mjs:122`（420 ms `motif.volumeNL > 0`）。

---

# 2026-12-30 · 15CE 恢复 `launch↔court` 缺失快递质突触、修正 15CD 两项误判与口器/谱系读数，完成同版 180 秒生存对照（`a6698c4` / `db0adcb` / `64e9e1b`）

**状态：本轮实际新增局部神经连接机制（`thirst_circuit/launch_court.mjs`），同步撤回 15CD 两项被独立验收推翻的单点归因，补齐口器关节角与受精记录读数，并在新目录完成同版 `db0adcb` 180 秒剥夺对照；1.0 五项终点仍未全部验收，公开页保持 15BE。** 冻结代码 `a6698c4`（两处测量小修 `db0adcb`），紧凑结果 `64e9e1b`（`1.8–76 KB`）。全量单测 `audit/*.test.mjs`：**205/206 通过**（唯一失败为历史 `audit/oral_motifs.test.mjs:122` 420 ms 断言）。未触碰 `NNN` / `NNN-bridge` / `pong.md` / `swap.md` / 旁人文件 / `/home/research/NNN/phase15/test15cc`。

## 一、更正 15CD 两项未证实结论（重要撤回）

1. **撤回「`P1` 均值低（`0.0233`）直接导致下游全链路偏低」**：独立对照 [independent-15cd/p1.json](results/audit/independent-15cd/p1.json) 证明，在相同 `orchard` 30 s 下仅将脑内 `brain.P1` 汇总读数固定为 `0.9639`，雄蝇发声峰值仅 `0.09826`（完整 `0.09811`），夹持 `0.04181`（完整 `0.02067`），接合仍为 `0`。且旧版 `IntegratedRoom` 的 `peakP1MaxCell=0` 为脚本缺少 `tc.pc` 时的占位值，不是细胞静默。
2. **撤回将持续 `cut_tdtWing` 视作自然着陆制动的表述**：独立对照 [independent-15cd/window.json](results/audit/independent-15cd/window.json) 及本轮密采样 [phase15ce_landing_timecourse.json](results/audit/phase15ce_landing_timecourse.json) 均显示，在 `2710 ms` 仅断 `tdtWing` 270 ms 后复接，升台（`minIfm=0.2531 → reboundIfmAfter3000=1.1766`）与静止地面（`minIfm=0.4911 → reboundIfmAfter3000=1.1836`）均**未停振**；仅持续断开至 7000 ms 才分别于 `3710 ms` / `4060 ms` 停振。原因在于短断期间胸腔钙（`caDlm/caDvm`）与振翅幅度 `stroke` 未充分衰减，复接后 `wingCS → AN19B001 → IFM` 维持环立即重新锁定。

## 二、新增控制器机制：`launch↔court` 快递质连接（零新增神经元、零重复边）

- **解剖与实现**：[tools/build_launch_court.py](tools/build_launch_court.py) 从 MaleCNS v1.0 提取 `thirst_circuit/recruitment.json` 中已在运行的 **492 颗**自由本地神经元（排除 `owners`、`oct`、`drive`、`display.sharedLaunch`、`direction.launch`、`plpLaunch`，含 `aIPg7`、`AVLP717m`、`AVLP711m`、`SIP106m`、`AVLP210`、`SIP141m`、`SIP143m`、`SIP117m`、`AVLP712m`、`oviIN` 等）与 `social.json` / `court_inputs.json` 间原先漏连的快递质（ACh/GABA/Glu，`nt ∈ {1,2,3}`，`ntsign.bin` 原始符号）突触，写入 [launch_court.json](thirst_circuit/launch_court.json)（`328 KB`，`--check` 通过）：
  - `launch → court`：**5,552 对 / 29,913 接触**（`pc` 4,846、`pip` 277、`pmp` 172、`engage` 257）。
  - `court → launch`：**46,031 对 / 311,369 接触**（来自 `middle` 与 15 个 `social` 池，跳过已在 `rec.local` 内的细胞防止双计）。
  - 全部采用完整 MaleCNS 入突触总数 `fullIn` 作断路不变分母，经 [launch_court.mjs](thirst_circuit/launch_court.mjs) 接入 `recruitment.mjs` 与 `social.mjs`。
- **单元与实测验证**（[launch_court.test.mjs](audit/launch_court.test.mjs) 4/4 通过，[phase15ce_launch_court.json](results/audit/phase15ce_launch_court.json) 24 组）：
  - `orchard_intact` === `orchard_restore` 逐位一致（`reconnectBitExact: true`）。
  - 负对照通过：`openFed_intact`（独处雄）与 `rivals_intact`（双雄）均 `aspSpikes=0, peakCurl=0, peakClasp=0, engagedMs=0`。
  - 配对效应如实分列：`court`（30 s）下 `peakP1Mean` `0.0234→0.0256`、`peakPc14a` `0.0040→0.0067`、`peakPip` `0.0588→0.0804`、`peakEmission` `0.0206→0.0234`、`peakAspEngage` `0.1121→0.1187`；未见初态 `unseen_918273`（同 `frontLegMs=110 ms`）`peakPc14a` `0.0042→0.0062`、`peakPip` `0.0461→0.0491`、`peakEmission` `0.0189→0.0227`、`peakFemaleOpening` `0.0632→0.0696`；而 `orchard`（30 s）因闭环轨迹变化使 `frontLegMs` 从 `510→210 ms`，发声峰值 `0.0981→0.0408`、`aspSpikes` `3→1`（其余两个未见初态无前足接触）。**所有未配对场景仍 `engagedMs=0, ejected=0`。**

## 三、读数修复与 `test15ce` 新版 180 秒生存对照

- **口器关节角**（[phase15ce_oral_pose.json](results/audit/phase15ce_oral_pose.json)）：`audit/oral_pose_budget.mjs` 改用 `labella/placement.mjs` 的 `parameters(j.pose)` 读取 `head`/`rostrum`/`haustellum` 并保留 `j.pose.hinge`；30 帧全部 **0 空值**（`600 ms`: `head=-0.2914, rostrum=-0.7377, haustellum=-1.2185, poseHinge=0.8178`）。
- **谱系受精记录**（[phase15ce_lineage.json](results/audit/phase15ce_lineage.json)）：`audit/lineage_probe.mjs` 从 `mother.reproductive.tract.eggs.at(-1)` 补齐 `transferMap.sourceWorld.fertilized=true`、`spermUsed=1`（阳性夹具通过；`unmatedCourt` 60 s `peakEmission=0.0234, peakFemaleOpening=0.075, engagedMs=0`；预受精子代存活移动 `455.02 mm`）。
- **新版本 `test15ce` 180 秒对照**（[phase15ce_survival_180s.json](results/audit/phase15ce_survival_180s.json)、[phase15ce_inventory_180s.json](results/audit/phase15ce_inventory_180s.json)，独立目录 `/home/research/NNN/phase15/test15ce`，未动 `test15cc`）：
  - `normal`：存活，2 餐 `130.903 nL`，纯水 `0`，`w: 0.7563→0.8133`，`e: 0.7142→0.7661`，`maxError=1.53e-11`。
  - `noFood`：存活，0 餐 `0 nL`，纯水 `0`，`w: 0.7563→0.7550`，`e: 0.7142→0.7136`，`maxError=3.62e-12`。
  - `noWater`：存活，2 餐 `140.788 nL`，纯水 `0`，`w: 0.7563→0.8178`，`e: 0.7142→0.7705`，`maxError=1.57e-11`。
  - 副本恢复验证：三组均从 `180 s` 存档无错误续跑至 `180.36 s`。
- **长期超量根因记录**（对 `test15cc` `900 s` `normal` 存档只读诊断）：`1 M` 蔗糖 7 餐共 `441.22 nL`、`overflow=136.63 nL` 时，峰值嗉囊仅 `65.57 nL`（远低于 `200 nL` Piezo 扩张阈值），即使在 `e=1, w=1, glucose=1, dsk=0.8421, insulin=0.7255, akh=0` 下放置于 `1 M` 蔗糖盘，`sugarTerminalGain` 仍达 `0.7757`（`MN9=0.9622`），5 s 再摄 `2.046 nL`（`overflow +1.383 nL`）。

## 四、尚未通过的终点（如实保留）

- 未配对亲代自然求偶接合、精子转移与完整繁殖闭环（`engagedMs=0, ejected=0`；雌性 `vpo` 对 4 mm/s 36 ms IPI 仅达 `0.2087`）。
- 自然触地停振与停稳后自主复飞。
- `1 M` 蔗糖长期超量摄食与体水溢出抑制、纯水自主摄入（`test15ce` 180 s 纯水 `0 nL`）。
- 同版 48 小时连续生存及昼夜切换对照。
- 历史 `audit/oral_motifs.test.mjs:122`（420 ms `motif.volumeNL > 0`）。

---

# 2026-12-30 · 15CD 定位求偶 P1 坍缩、`AN19B001` 翅传入停振机制与 `test15cc` 15 分钟对照（`f3b2db1` / `a03d063` / `e668801`）

**状态：15CC 全部读数与缺口已修正，定位出两个单点根因（求偶 `P1` 均值坍缩与 `tdtWing` 维持飞行），并完成同版 `test15cc` 3→15 分钟续跑；1.0 尚未验收。** 脚本冻结 `f3b2db1` / `a03d063`（零控制器改动，保持 `ce9813f` 存档兼容），8 份紧凑结果提交于 `e668801`（`1.8–23 KB`）。未触碰 `NNN` / `NNN-bridge`、未改 `pong.md` / `swap.md` 或旁人文件。

## 五项终点进展

1. **繁殖与求偶瓶颈定位（[phase15cd_lineage.json](results/audit/phase15cd_lineage.json)、[phase15cd_court_bottleneck.json](results/audit/phase15cd_court_bottleneck.json)）**
   - **修正读数与阳性夹具**：`lineage_probe.mjs` 改读 `w.links[0].seal`、雄 `store.sperm/ejected`、雌 `tract.spermReceived/stored`，内置合成阳性夹具已验证检出（`engagedMs=10, ejected=25, spermReceived=25`）。`unmatedCourt`（60 s）结果与独立复核完全一致：`nearMs=3130`, `sitesMs=1150`, `frontLegMs=1120`, `songMotorMs=520`, `emissionAbove01Ms=0`, `peakEmission=0.0953`, `peakFemaleHearing=0.7037`, `peakFemalePC1=0.649`, `peakFemaleVPO=0.129`, `peakFemaleOpening=0.120`, `peakClasp=0.0208`, `engagedMs=0`, `ejected=0`, `spermReceived=0`（`spermConserved=true, mated=false`）。
   - **预受精谱系时间与映射修正**：羽化前首刻 `emergenceMs=921580385 ms`（观察至 `921640385 ms`，共 `60000 ms`），附跨世界 `transferMap`（`motherLocalId: 1` → `childLocalId: 1`，雌，自主存活移动 `455.02 mm`，`foodNL=0, waterNL=0`）。
   - **单点瓶颈定位（`orchard 30 s`）**：
     | 模型 | `peakP1Mean` | `peakP1MaxCell` | `peakPip` | `peakSongMotor` | `peakEmission` | `peakAsp` | `peakCurl` | `peakClasp` | `peakFemVPO` | `peakFemOpen` |
     | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
     | `CandidateRoom_default` | `0.0233` | `0.9919` | `0.0959` | `0.1555` | `0.0981` | `0.1085` | `0.0214` | `0.0207` | `0.125` | `0.116` |
     | `CandidateRoom_gradedASP` | `0.0233` | `0.9919` | `0.0850` | `0.1473` | `0.0884` | `0.0297` | `0.0344` | `0.0336` | `0.125` | `0.116` |
     | `IntegratedRoom_baseline` | `0.9639` | `0` | `0.8033` | `0.6694` | `1.0000` | `0.7710` | `0.7384` | `0.6741` | `0.995` | `0.944` |
     - **`CandidateRoom` 中少数 P1 细胞高达 `0.9919` 但群体均值塌缩至 `0.0233`（低 42×）**，是下游发声、夹持与雌性开唇全面偏低的直接起点；`gradedASP` 并不能弥补。

2. **着陆与 `AN19B001` 同状态干预（[phase15cd_landing_an19.json](results/audit/phase15cd_landing_an19.json)）**
   - 均从各自 `2710 ms` 存档分叉至 `7000 ms`（不重复计 `fbIfm`）：
     - **`cut_tdtWing`**（仅断翅应变 → `AN19B001`）：升台 `2720 ms` 首触 → `3710 ms` 停振（`dt=990 ms`, `endStroke=0`）；静止地面 `3330 ms` → `3980 ms` 停振（`dt=650 ms`, `endStroke=0`）。
     - **`cut_raiseToPower`**：升台 `2720→3910 ms`（`1190 ms`）；静止地面 `4330→5590 ms`（`1260 ms`）。
     - **`cut_wingCS`**：升台 `2730→3520 ms`（`790 ms`）；静止地面 `3120→3520 ms`（`400 ms`）。
     - **`cut_priorWingSet`**、**`cut_moon`**、**`cut_noWingGABA`** 在两种条件下均不停振（`endStroke=1.046–1.079`）。自然触地停翅与停稳复飞仍未通过。

3. **口器姿态修复（[phase15cd_oral_pose.json](results/audit/phase15cd_oral_pose.json)）**
   - 改读 `jaw.last.at`、`low`、`pose`、`hit`（断言零空值）：`600 ms` 步读取 `590 ms` 姿态，`lipLowMm=0.26012`（高于 `0.25 mm` 液面），`hit=[-1,-1]`，`poseHinge=0.8178`，`afterHinge=0.7121`。保留 `600 ms` 断唇及 `noPharynxCollaterals` `850/900/1350 ms` 失触再触。

4. **同版 `test15cc` 15 分钟生存与剥夺对照（[phase15cd_inventory_15m.json](results/audit/phase15cd_inventory_15m.json)）**
   - 原 180 秒存档已备份至 `/home/research/NNN/phase15/test15cc-180s-bak`；三组同版续跑至 `0.25 h`（均触发 `600 s` 灰尘事件）：
     - [normal](results/audit/phase15cd_survival_15m_normal.json)：存活，7 餐 `441.22 nL`，纯水 `0`，`w: 0.7563→1.0`，`e: 0.7142→1.0`，`overflow=136.63 nL`，`maxError=2.74e-11`。
     - [noFood](results/audit/phase15cd_survival_15m_noFood.json)：存活，0 餐 `0 nL`，纯水 `0`，`w: 0.7563→0.7496`，`e: 0.7142→0.7109`，`overflow=0`，`maxError=5.13e-12`。
     - [noWater](results/audit/phase15cd_survival_15m_noWater.json)：存活，5 餐 `468.401 nL`，纯水 `0`，`w: 0.7563→1.0`，`e: 0.7142→1.0`，`overflow=144.92 nL`，`maxError=2.34e-11`。
   - 仍处全亮期且无飞行/纯水摄入，尚有糖液超量，未过 48 小时验收。

5. **观察室**：研究版仍为 `2f1d8aa`，公开页仍为 15BE，待统一行为达标后更新。

## 复现命令

```bash
cd /home/research/NNN/Cyber-Fruitfly
CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1 \
  nice -n 5 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 \
  --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs \
  audit/court_bottleneck.mjs /tmp/court_bottleneck.json
```

## 下一步

1. 在 `thirst_circuit/social.mjs` 中排查 `CandidateRoom` 雄蝇 `court.pc` 为何少数细胞饱和（`0.9919`）而均值仅 `0.0233`（对比 `IntegratedRoom` `0.9639`），重点核查 `da`（`0`）、`tarsal`（`1.1505`）与 `pc` 稀疏投射/抑制权重。
2. 结合 `cut_tdtWing`（升台 `990 ms` / 地面 `650 ms` 停振）进一步核查 `AN19B001` 翅传入在触地卸载时的自然减弱与足触抑制耦合，在不强加“足触即关翅”规则的前提下探索具身修复。
3. 资源空闲时继续将 `test15cc` 推进至更长里程碑（跨昼夜）。

---

# 2026-12-30 · 15CC 假设澄清、全水与逐段绕圈修正、口器/着陆电流预算与同版生存/繁殖实测（`ce9813f` / `13bf09d`）

**状态：15CB 复核问题全部逐项纠正并补齐同版生存/剥夺与繁殖实测；1.0 尚未验收。** 代码冻结于 `ce9813f`，5 份紧凑结果提交于 `13bf09d`（每份 `1.1–22 KB`）。未触碰 `NNN` / `NNN-bridge`、未改 `pong.md` / `swap.md` 或旁人文件。

## 15CB 勘误

- `wingCS_acute2s` 时刻更正：首次支撑为 **`2380 ms`**，`3620 ms` 为**累计支撑时长**，停振为 **`2820 ms`**；干预后 `wingCS` 峰值为 **`0`**，`0.9699` 为干预后 `IFM` 峰值。
- [essay.md](essay.md) 与 [candidate.mjs](thirst_circuit/candidate.mjs#L69-L86) 已修正 Cameron 等 (2010) 索引为 [PMID 20364123](https://pubmed.ncbi.nlm.nih.gov/20364123/)，明确 `0.4 M` 截断、`0.08 M` 尺度及低浓度重标定均为建模假设（非论文测得的单通道完全关闭）。

## 五项终点进展

1. **饮食、全水构造与逐段绕圈（[phase15cc_thirst_verify.json](results/audit/phase15cc_thirst_verify.json)）**
   - **`conc_4119_0mM_allWater`** 已在原始 `cfg.food` 改写 `water: true, protein: 0, aroma: 0` 并断言全部 3 盘 `pure=true, sweetness=0, protein=0, aroma=0`：**`waterNL=3.821 nL`, `foodNL=0 nL`, `waterLipMs=430 ms`**（`drankPureWater`）。
   - **`dropHalf_default_30s`** 正确归类为 `sugarOnlyScene`（`foodNL=39.028 nL`, `waterNL=0`）。
   - **`thirstSolo_319421`** 右糖盘 5 次访问合并方向性 `0.989`，但**单次最大连续角范围仅 `0.5765` 圈**（未绕满一圈）；水盘 3 次访问最大连续角范围 `0.7198` 圈。`4119` 保持 `waterNL=4.091 nL, foodNL=67.008 nL`。
   - **口器姿态与再接触时序（[phase15cc_oral_pose.json](results/audit/phase15cc_oral_pose.json)）**：从 `pool 500 ms` 同存档分叉，`intact` 为 `[[600, false]]`（`3.948 nL`），`noPharynxCollaterals` 为 `[[850, false], [900, true], [1350, false]]`（`5.576 nL`），与独立复核完全一致。

2. **着陆电流预算（[phase15cc_landing_budget.json](results/audit/phase15cc_landing_budget.json)）**
   - **`stage19mm_support`（`2800 ms`）**：虽有 `sup=1, pads=0.125, moon=0.206`，但 `wingCS=0.910` 仍经 `uIfm=228.92`、`fbIfm=9.16`、`raiseAtPower=0.580` 维持 **`ifm=0.976`、`stroke=1.055`**，未能停振。
   - **`wingCS_acute2s`（`2200 ms`，断 `wingCS` 后 `200 ms`）**：`uIfm` 骤降至 **`30.94`**（降 8.4×），`fbIfm` 转为 **`-0.40`**，`raiseAtPower` 降至 `0.123`，**`ifm=0.081`**；`2380 ms` 触地获支撑，`2820 ms` 停振（`stroke=0.009`）。明确外部断路仅作对照，自然触地停翅与停稳复飞仍未过。

3. **同版繁殖与谱系（[phase15cc_lineage.json](results/audit/phase15cc_lineage.json)）**
   - **`unmatedCourt`（60 s，未配对雄 + 处女雌）**：最近距离 `1.72 mm`，接触 `3.13 s`，求偶歌 `0.52 s`，雌 `pC1=0.649, vpo=0.129, opening=0.120`，`clasp/lock/transfers/eggs=0`（**`mated=false`，未通过**）。
   - **`fertilizedLineage`（预受精雌 → 产卵 → 隔离发育 → 羽化子代 60 s）**：`23.71 s` 产卵 → 成功羽化雌性成虫（`emergenceMs=921640385`）→ 60 s 自主存活并移动 **`455.02 mm`**（`foodNL=0, waterNL=0`, `water: 0.8600→0.8597`, `energy: 0.6400→0.6396`）。

4. **同版 180 秒生存与剥夺对照（[phase15cc_survival_180s.json](results/audit/phase15cc_survival_180s.json)）**
   - 存档于 `/home/research/NNN/phase15/test15cc`（可续跑）：
     - `normal`：存活，`foodNL=131.548`, `waterNL=0`, `w: 0.7563→0.8190`, `e: 0.7142→0.7714`, `maxError=1.49e-11`, `peakOverflow=0`。
     - `noFood`：存活，`foodNL=0`, `waterNL=0`, `w: 0.7563→0.7550`, `e: 0.7142→0.7136`, `maxError=3.39e-12`。
     - `noWater`：存活，`foodNL=132.325`, `waterNL=0`, `w: 0.7563→0.8185`, `e: 0.7142→0.7711`, `maxError=2.34e-11`。
   - 注：3 分钟全亮期尚无昼夜切换与纯水饮入，不能替代 48 小时验收。

5. **观察室与复现**：研究观察室仍为 `2f1d8aa`，公开页仍为 15BE，待统一行为达标后更新。

## 复现命令

```bash
cd /home/research/NNN/Cyber-Fruitfly
CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1 \
  nice -n 5 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 \
  --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs \
  audit/landing_budget.mjs /tmp/landing_budget.json
```

## 下一步

1. 在 `stage19mm_support` 中针对 `wingCS -> uIfm/raiseAtPower` 自持正反馈环（`228.92` vs 断后 `30.94`）排查足触/Moonlander 抑制权重与 `IN17B006` 门控为何未压低 `wingOut`（仍 `0.817`）。
2. 在 `unmatedCourt` 中排查雄蝇求偶歌仅 `0.52 s`、雌蝇 `vpo=0.129` 偏低的声/触通路，同时在资源空闲时续跑 `test15cc` 至多小时/跨昼夜里程碑。

---

# 2026-12-30 · 15CB 高渗 Ppk28 截断修复 4119 饮水、纠正全部遥测/断路与 `pool` 因果分支（`8eb40d5` / `79c1e4c`）

**状态：15CA 复核问题全部逐项纠正，并完成一项有论文依据的生物物理修复；1.0 尚未验收。** 模拟代码冻结于 `8eb40d5`，`thirst_orbit_audit.mjs` 的 `life` 场景导入修正提交为 `79c1e4c`（模拟代码与 `8eb40d5` 完全一致），全部 5 份紧凑结果提交于 `d9846ed`。历史 `phase15ca_*` 与 `independent-15ca/*` 原样保留。未触碰 `NNN` / `NNN-bridge`、未改 `pong.md` / `swap.md` 或旁人文件。

## 五项终点进展

1. **绕糖、纯水补水与 `pool` 因果分支（实质行为改进）**
   - **根因与修复**：依据 Cameron 等 (2010, *Nature* 465:91–95)，Ppk28 是低渗通道，在高渗溶液中完全静默。旧 `ppk28Response(1.0)` 仍残留 `0.00636` 尾部电流，使 1000 mM 蔗糖接触持续跳过 `dryInterval` 并在离开糖盘后误耗竭 `wetFast` 至 `0.299–0.437`，导致 `4119` 首次经过水盘时 `LB3a` 仅 `0.36`、无法触发伸喙唇触。`8eb40d5` 在 [candidate.mjs](thirst_circuit/candidate.mjs#L69-L83) 加入 `>= 0.4 M` 高渗截断（保留 `cut.priorPpk28Tail` 对照）。
   - **修复后 `thirstSolo` 60 s（[phase15cb_thirst_orbit.json](results/audit/phase15cb_thirst_orbit.json)，27 例，已过正负自检）**：
     - **`4119` 配对**：`priorPpk28Tail` 纯水 `0 nL`（`0 ms` 唇触，`wMin=4.31 mm`）→ **修复后 `4.091 nL`（`460 ms` 唇触，`wMin=0.32 mm`）**，糖液 `67.008` vs `66.950 nL`，嗉囊峰值 `47.374` nL。
     - **`319421` 配对**：`priorPpk28Tail` 纯水 `2.779 nL`（`310 ms` 唇触）→ **修复后 `3.772 nL`（`420 ms` 唇触，`wMin=0.11 mm`）**，糖液 `95.681` nL。
     - **开发与留出**：旧开发 4 种子纯水喝水由 1/4 升至 **3/4**（`523007: 4.072`, `631019: 3.886`, `743027: 2.814`）；新未见 4 种子 **2/4** 喝纯水（`811031: 3.991`, `971063: 3.866`）、**4/4** 补水。
     - **单向绕圈区分**：以 `|netAngle|/absAngle` 区分，`319421` 为单向绕盘（`0.989`），`4119_priorPpk28Tail`（`0.094`）与 `919057`（`0.034`）为往复摆动。
     - **诚实保留失败**：`4119_mirror` 仍为 `0 nL`、`319421_mirror` 从旧版 `2.815` 退至 `0 nL`、`life_default_60s` 与 `dropHalf_default_30s` 纯水均为 `0 nL`、`state_4119_sated` 仍食糖 `70.832 nL`；另 `conc_4119_0mM_allWater` 在 `makeThirstCfg` 构造时改 `f.pure` 导致 `4.082 nL` 计入 `foodNL`（需在构造前改写）。
   - **`pool` 同状态因果分支（[phase15cb_pool_causal.json](results/audit/phase15cb_pool_causal.json)，从 `500 ms` 同存档分叉）**：
     - `free_default` 与 `tethered_default`（锁定 `x,y,yaw`）**完全一致**：`retractMs=600`, `breakLipMs=600`, `moveMs=710`, `lastIntakeMs=630`, `totalWaterNL=3.948`。证明**断唇由 600 ms 缩喙引发，早于 710 ms 行走启动 110 ms**，并非走离所致。
     - 仅断 `noPharynxCollaterals` 使缩喙延至 `1460 ms`、`totalWaterNL=5.576 nL`；`free_priorMouthTouch` 为 `10.229 nL`；`free_wetReverseKinetics` 无变化（`3.948 nL`）。因此保留现有口器触觉，后续应查咽部机械反馈增益与 `GNG252`/缩喙动力学。

2. **着陆、复飞与动力肌（纠正全部遥测/断路错误）**
   - **IFM 勘误**（[IFM_CALCIUM.md](audit/IFM_CALCIUM.md) + [phase15cb_ifm_diagnosis.json](results/audit/phase15cb_ifm_diagnosis.json)）：按 `motor/body.mjs` 精确四肌群几何均值与制动复算，`200 ms` `readiness=0`、`300 ms` `readiness=0.4668`；首次闭环脉冲分化发生在第 104 次调用（`idx=103`, `ms=230`, `0` vs `4`）。
   - **着陆/复飞审计**（[phase15cb_landing_reflight.json](results/audit/phase15cb_landing_reflight.json)）：已移除无效的 `wingFeedback` 开关，改记 `stageHeightMm` 并补测 `38 mm + 19 mm` 升台与真复接：
     - `rapid_38mm_airFeedback`：广义切断翅应变导致无法起飞（`tookOff=false`），明确不作着陆结论。
     - `rapid_38mm_wingCS_acute2s`：2000 ms 急性切断 `wingCS` 后，`3620 ms` 获支撑、`2820 ms` 停振（`postIFM=0.9699 → 0`）；`noWingGABA_acute2s` 持续飞行。
     - `rapid_38mm_stage19mm`：500 ms 离地，支撑 `270 ms`，`wingStop=null`，`reboundLiftoffWithoutWingStop=3150 ms`，`trueReflightAfterSteadyStop=null`。`noDNp07_stage19mm` 支撑降至 `100 ms`（`noMoon`、`noDNp10` 仍 270 ms）。
     - `rapid_38mm_noIFM_acute2s_reconnect3s`：真复接后 `reIFM` 从 `0` 恢复至 `0.0754`（不再是从头未断路）。自然触地停翅与停稳复飞仍未通过。

3. **单测与口内含液存档恢复**
   - 51 文件全量单测 **165/166 通过**（[phase15cb_unit.txt](results/audit/phase15cb_unit.txt)），新增 [ppk28_osmolarity.test.mjs](audit/ppk28_osmolarity.test.mjs) **4/4 通过**（含 `220 ms` `motif.volumeNL > 0` 活跃口内含液状态存档逐位恢复验证）。唯一失败仍为历史 `audit/oral_motifs.test.mjs:122` 420 ms 断言。

4. **观察室与繁殖（未更新 / 未通过）**：研究观察室仍为 `2f1d8aa`，公开页仍为 15BE；繁殖仍缺同版未受精双亲至后代自主生活证据。
5. **长测与对照（未通过）**：BT 6 小时存档仍保持 `81482ae`；`8eb40d5` 尚未运行 48 小时与剥夺对照。

## 复现命令

```bash
cd /home/research/NNN/Cyber-Fruitfly
CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1 \
  nice -n 5 node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 \
  --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs \
  --test audit/ppk28_osmolarity.test.mjs audit/ifm_force.test.mjs
```

## 下一步

1. 基于 `phase15cb_pool_causal.json` 中 `noPharynxCollaterals` 将缩喙延至 `1460 ms` 的证据，结合论文核查咽部机械反馈时间尺度与 `GNG252`/缩喙关系，并修复 `conc_4119_0mM_allWater` 的构造顺序与 `mirror` 差异。
2. 继续排查 `stage19mm` 下足触 `0.06–0.13` / `Moonlander 0.234` 无法将 `ifm` 降至停振阈值的力学-神经缺口。
3. 推进 `8eb40d5` 同版长测、繁殖谱系与统一观察室更新。

---

# 2026-12-30 · 15CA 根因定位与恢复、着陆/复飞及绕糖补水复核（`a95380d`）

**状态：15CA 动力肌失飞已定位并恢复默认起飞；1.0 尚未验收。** 代码提交 `a95380d`，结果提交 `e6ded28`。未触碰 `NNN` / `NNN-bridge` 分支或旁人改动文件。磁盘已恢复至 ~27 GiB 可用，RAM 可用 ~1.59 GiB。

## 五项终点进展

1. **局部神经与飞行肌（Priority 1 已解决，着陆/复飞仍未过）**
   - [IFM_CALCIUM.md](audit/IFM_CALCIUM.md) + [phase15ca_ifm_diagnosis.json](results/audit/phase15ca_ifm_diagnosis.json)：精确 1 ms 开环回放 `prior` 24 路脉冲序列（1,380 ms 活跃，均值 8.30 Hz），**全部 6 种 Wang 2011 Hill 变体均达完整翼拍与升力**（`defaultHill` `maxStroke=1.0696`、`maxLift=9.98 µN`，停放电后衰减 535 ms，比 `prior` 736 ms 快 201 ms）。闭环 `diskLab({ rv: 20 })` 下全部 6 种 Hill 变体失飞（`maxZ=0, maxActiveFibers=7/24`）：因初始逼近脉冲仅募集 7/24 根肌纤维，逐纤维 Hill 平均将 `readiness` 锁死在 ≤ 0.29（实际 0.249 vs `prior` 0.481），无法跨过 `wingCS` 反馈点燃门槛及 Hopf 阈值 0.1343。
   - **修复**：`thirst_circuit/ifm_force.mjs` 改为显式可选实验分支 `cut.hillIFMForce`，保留全部敏感性开关；默认 `main` 恢复已验证 `motor/body.mjs` 换算。50 文件全量单测 **161/162 通过**（[phase15ca_unit.txt](results/audit/phase15ca_unit.txt)），新增 `audit/ifm_force.test.mjs` 5/5 通过，唯一失败仍为历史 `audit/oral_motifs.test.mjs:122` 420 ms 口内含液断言。
   - **着陆/复飞复核**（[phase15ca_landing_reflight.json](results/audit/phase15ca_landing_reflight.json)）：`rapid_19mm_riser0` 与 `riser3` 正常起飞（620 ms 离地，`maxZ=3.967/4.507 mm`），`stationary_19mm` 与 `reverse_19mm` 均未起飞（`maxZ=0, maxStroke=0`）。`noMoon`、`noDNp07`、`noDNp10`、`noWingFB` 均保持起飞且 6 s 内未着陆；仅 `noIFM_acute2s` 在 2000 ms 强断动力肌神经后于 2300 ms 获支撑、2750 ms 停振、5100 ms 停稳。自然触地停翅与停稳复飞仍未通过。
   - **`b.hunger` 门控核查**：在 `CandidateRoom` 的雌性 `court` 场景下，将 `f.brain.hunger` 强制设为 0 vs 1 运行 30 步，`f.brain.banc.vpo` 最大差异为 **`0`**，`bend`（产卵）差异为 **`0`**（因 `bindHearing(a)` 已覆盖 `receiveSound`，绕过 `reproduction/oviposition.mjs:82` 的旧 `else` 分支）。`motor/initiation.mjs:67,74`、`motor/odor-history.mjs:28`、`physiology/sleep.mjs:113` 仍读取 `b.hunger`。
2. **绕糖与纯水补水（Priority 3 发现关键上限，待下一轮定位机制）**
   - [phase15ca_thirst_orbit.json](results/audit/phase15ca_thirst_orbit.json)（20 例）：
     - `thirstSolo` 60 s：4119（原/镜像）纯水 0 nL、糖液 66.95/43.205 nL、体水 +0.0111/+0.0059；319421（原/镜像）纯水 **2.779/2.815 nL**、糖液 94.714/55.328 nL、体水 +0.0158/+0.0089；4 个新留出种子中 1/4 喝到纯水（523007: 2.784 nL），4/4 均经糖液补水（62.46–67.02 nL，体水 +0.0096 至 +0.0115）。
     - **关键线索**：`pool_default_30s`（3.948 nL，实测前 6 s 已喝完 3.9479 nL）、`state_4119_thirstyOnly`（3.902 nL）、以及三盘全为纯水的 `conc_4119_0mM_allWater`（3.821 nL）全部撞在同一 ~3.8–3.95 nL 天花板；而 `pool_priorMouthTouch_30s` 升至 **10.857 nL**，`pool_fullConductance_30s` 降至 **0 nL**。
     - `state_4119_hungryOnly` 饮水 0、进食 0；`state_4119_sated` 仍进食 70.885 nL；`ctrl_4119_noDishes` 全零。
     - 注明：本次 `phase15ca_thirst_orbit.json` 运行时脚本误读 `d.water`（实际字段为 `d.pure`），因此 per-dish `wDwell`/`wVis` 标签未拆分；`audit/thirst_orbit_audit.mjs` 已在 `a95380d` 中修正为 `d.pure` 供复跑。
3. **繁殖（未通过）**：仍缺当前版未受精双亲自主相遇至同谱系后代独立生活的证据。
4. **观察室（未更新）**：本机研究版仍为 `2f1d8aa`（8867），公开页仍为旧版 15BE，未替换。
5. **长测与复现（未通过）**：BT 6 小时基线仍保持存档 `81482ae`；新版本未跑 48 小时及剥夺对照。

## 复现命令

```bash
cd /home/research/NNN/Cyber-Fruitfly
CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1 \
  node --expose-gc --max-old-space-size=184 --max-semi-space-size=3 \
  --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs \
  --test audit/ifm_force.test.mjs
```

## 下一步

1. 基于 `pool_priorMouthTouch_30s = 10.857 nL` vs `pool_default_30s = 3.948 nL` vs `pool_fullConductance_30s = 0 nL` 的强烈对比，定位口器触觉/电导归一化为何在约 3.9 nL 后停止纯水泵吸，并在 `audit/thirst_orbit_audit.mjs`（已修 `d.pure`）上复核分盘轨迹与唇触。
2. 排查自然着陆时翅反馈/Moonlander/第三腋片为何不能在不强断 `ifm` 的条件下停振。
3. 在磁盘充裕的前提下评估新模型独立目录长测及 `motor/initiation.mjs` 等剩余 `b.hunger` 消费点。

---

# 2026-12-30 · 15BX–BZ 与 15CA 草稿交接

**状态为交接，1.0 尚未验收。** 收到“阅读 pong.md 交付回应继续”请执行 [pong 顶部](pong.md)。本次只整理既有证据与检查点，未启动新计算。下方各轮的“正在运行”按当时状态理解。

**同仓库并行项目。** 2026-12-30 核对时，果蝇在 `main`，另一个 EEG 项目在独立工作树 `/home/research/NNN/NNN-bridge` 的 `NNN` 分支。共同基点 `f89e7d3` 之后，两边已提交的改动路径没有交集。另一工作树有活动进程。继续前先按 [pong 的项目隔离要求](pong.md) 核对资源并错开重计算。

## 同一只果蝇的生活记录

- 冻结版 `7163f8d` 的 normal 已在北京时间 12 月 29 日 20:55:55 正常结束，原任务 `cf15bt_six` 已退出。[3 小时](results/audit/survival-phase15/bt-10800s/run_3h.json)存活，食物液 1941.185 nL。[6 小时](results/audit/survival-phase15/bt-21600s/run.json)存活，累计 41 组进食共 2580 nL，纯水 0 nL，飞行 0 次，体水 0.7563 → 0.9591，能量 0.7142 → 0.9814，休息占 24.92%。全程亮期，经历灰尘和阴影。仅凭存活无法确认能自主调节摄入或跨昼夜生活。
- 已在 `81482ae` 保存[6 小时状态](results/audit/survival-phase15/bt-21600s/state.json)及同目录的 21600000.v8.gz，解压校验通过。种子 1567981807，兼容标识 15cbe483012fc415。滚动存档仅剩 6 小时，3 小时只有报告。先前 [1 小时](results/audit/survival-phase15/bt-3600s/run.json)有 19 组进食，体水超量约 780 nL，嗉囊峰值约 69.9 nL。[两次停食断路](audit/MOUTH_TOUCH.md)支持口器触觉能缩短摄入，尚未证明长期饱足。
- 用户再次点名「独处·口渴」绕糖液盘。旧 4119 曾在左盘附近停留 51.44/60 秒，纯水 0。另有[实时步态六例](results/audit/phase15d_resources.json)都喝过纯水。两者均为旧版本。近期同场景 120 秒的 [BT](results/audit/phase15bt_thirsty.json) 和 [BX](results/audit/phase15bx_thirsty.json) 各摄入糖液约 102.62、101.51 nL，纯水均为零。BX 的体水从 0.59 升至约 0.620。采样位置显示它能离开糖盘、经过水盘再回来吃。身体中心靠近水盘不代表唇触水，未喝纯水也不等于完全没有补水。这两条轨迹不足以宣布绕圈问题消失。

## 飞行与着陆

- `cafbd7c` 重接五颗雄性标本 [Moonlander 上行神经元](audit/MOONLANDER.md)及着陆相关神经元。`254e851` 共享 26 颗中继，读取四颗第三腋片运动神经元活动。[74 场肌肉与翼拍记录](audit/AXILLARY_MEASUREMENTS.md)不足以确定停振力矩。未用活动阈值强制折翼。`786a28a` 修复首个采样时刻残余输出，按编号和按组断路一致。
- `8a7a34b` 的[移动平台实验](audit/MOVING_SUBSTRATE.md)中，19 mm 条件下视觉刺激后 500 ms 离地，2720 ms 起获得 270 ms 支撑，仍在拍翅，平台运动中再次离地。原计数为两次，不能认定为停稳后复飞。强制切断动力肌神经或翅反馈才观察到停振。[156/157 项](results/audit/phase15bz_unit.txt)通过，固定 420 ms 口内含液断言仍失败。
- `f89e7d3` 记录了[钙与张力对照方案](audit/IFM_CALCIUM.md)。**未提交的 15CA 草稿会改变当前工作区的默认动力肌，尚不可发布。** 文件为 `thirst_circuit/wing_power.mjs`、`thirst_circuit/ifm_force.mjs`、`audit/ifm_force.test.mjs`。本机 `/home/research/NNN/phase15/work/ca-f89e7d3.patch` 为这三处的备份，已核对可正向和反向检查。当前文件已在，勿重复应用。工作目录下 `caUnitFinal.log` 显示单测 4/4，但 `caQuick.log` 的 19 mm 快速初测只有 `priorIFMForce` 旧转换能起飞，其余均失败。该结果未冻结，不能算通过。

## 另外三个验收终点

1. 繁殖仍缺未受精亲代自主相遇至同一谱系后代自行生活的同版证据。
2. [本机研究观察室](http://127.0.0.1:8867/research-2f1d8aa.html?scene=life&channel=contactCells)为 `2f1d8aa`，已做[口器回放核对](audit/CONTACT_VIEW.md)，未包含后续着陆与肌肉草稿。公开页仍为旧版，未替换。入口为上次验证地址，本次未重新启动服务。
3. 仍缺最终同版独立留出、跨昼夜及剥夺对照、动态后代续跑和打包页一致性验收。既有成果不能跨版本拼接。

---

# 15BU–BW · 可逐帧观察的两餐，30 分钟里没有飞行

1. **局部神经部分通过。** 7163f8d 的两次自主停食在观察室可见。水感末梢保留[原峰值的转换](audit/PPK_TERMINAL_TIME.md)仍未通过，作为可选实验保存。d68215b 修正按神经编号失活无效的问题。[Moonlander 复测](audit/MOONLANDER.md)证明按编号断开和按组断开逐帧一致。五颗上行神经的强刺激使部分抑制中继沉默，但翅仍保持振荡。不能靠再增加感觉增益解决。
2. **生存未通过。** 7163f8d 从零连续运行。[15 分钟](results/audit/survival-phase15/bt-900s/run.json)存活，7 组食物摄入 413.66 nL，体水超量 96.03 nL，未触及嗉囊容量限制。[30 分钟](results/audit/survival-phase15/bt-1800s/run_0.5h.json)存活，11 组共 723.9 nL，超量 372.76 nL。两次均没有纯水摄入和飞行。正在从同一检查点向一小时延长。无同版多日结论。
3. **繁殖未通过。** 仍无这一版本完整的未受精亲代到自主后代实测。
4. **观察室部分通过。** [本机研究版连续生活](http://127.0.0.1:8867/research-2f1d8aa.html?scene=life&channel=contactCells)及[糖滴近景](http://127.0.0.1:8867/research-2f1d8aa.html?scene=dropHalf&channel=contactCells)可在右侧选「口器与触觉」。2f1d8aa 研究包的[截图、记录和命令](audit/CONTACT_VIEW.md)。7 场景共 20000 步对比通过，63 场景启动通过。水池仅 3.9479 nL，未达到原标准。保留[公开版](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)及原 8866 入口，未作为正式版本替换。
5. **复现部分通过。** 458f9f4 包含 20,000 步核对和 15 分钟数据，4df26b9 保存按编号失活失败。后续 144/145 项通过，原固定 420 ms 含液条件仍未通过，另测的口器和感觉存档能恢复。没有将研究进展写成 1.0 发布。

# 15BQ–BT · 同一只已经能结束第一餐、离开、回来再吃

1. **神经局部通过。** 4e7d863 加入已有口器和咽部感受器到 92 颗局部细胞的 3930 个接触。aeb2e3e 按 62 个位置计算 40 条刚毛输入。7163f8d 在同一接收者合并原始电流。[两次停食与断路](audit/MOUTH_TOUCH.md)显示，先收嘴后走开，约束躯干仍停止。两餐各自在结束前约 0.6 秒保存状态，在之后 2.5 秒里，实际取液 2.404 与 1.930 nL。只断新增的到 GNG054 的触觉与喉部投射后为 19.299 与 19.113 nL。仍不能据此认定是嗉囊饱足或获得活体功能证明。
2. **个体生存未通过。** [正常组头三分钟](results/audit/survival-phase15/bt-180s/run.json)两餐吞入糖液共 82.23 nL，嗉囊最高 46.07 nL，未发生限流或体水超量。[独立从零复算](results/audit/phase15bt_returns.json)证实离开后重新接触并摄入。纯水盘足触 8.14 秒却没有唇触，无飞行。同一只由 180 秒恢复，继续计算。
3. **繁殖未通过。** 本轮没有从未受精亲代到 F1 自主生活的全段结果。
4. **观察室未发布更新。** 7163f8d 水池短饮仍未通过。[4189ead 的水感时间拟合](audit/PPK_TERMINAL_TIME.md)虽在水池饮用 16.66 nL，200 ms 的 MN9 未达原标准，已作为可复算对照。现有[公开页](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)及[本机版](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)保持 15BE。
5. **可重复性部分通过。** [首次进餐分支](results/audit/phase15bt_meal30.json)、[身体对照](results/audit/phase15bt_state30.json)、[第二餐分支](results/audit/phase15bt_meal106.json)完整复接相同。[136/137 项](results/audit/phase15bt_unit.txt)通过，第 420 ms 当帧口内无液体的失败保留。跨进程续跑和其他含液时刻另测，不用它们覆盖失败。脚本 3643cf1，最初 180 秒与独立回放 4826a63。

# 15BP · 伸入口器与真正张口可以分开检验

1. **神经局部通过。** 9053a34 将四颗 MN7 同时收到的味觉中继与口器刚毛输入并入各自的膜。MN6 伸唇，MN7 参与外展，MN8 仍影响泵入口。MN9 和 MN4 分别控制近端与中间关节。[断路记录](audit/WATER_DEPARTURE.md)中，切 MN9 无触水，切 MN7 触水但喝不到，切 MN6 仍喝 7.18 nL。来自 123 个细胞的[独立离体比较](results/audit/phase15bp_isolated.json)没有通过，不接管活体。
2. **生存未通过。** [正常组 180 秒](results/audit/survival-phase15/bp-180s/run.json)吞入 797.88 nL 糖液，未喝纯水、未飞。分别在[72 秒](results/audit/phase15bp_meal72.json)和[180 秒](results/audit/phase15bp_meal180.json)撤盘、停味觉、切断 Roundup 和嗉囊输入。续跑 1.4 秒，撤盘后不再吸，单切嗉囊输入前后取液约 10.96 和 3.91 nL，变化均不足 0.01 nL。仍缺有效停食。
3. **繁殖未通过。** 本轮没有亲代相遇到后代的整段试验。
4. **观察室部分通过。** [新包浏览器](results/audit/phase15bp_browser.json)9 场景和 2 个直达链接通过。[打包页](results/audit/phase15bp_worker.json)启动 63/63，10 秒小滴 12.56 nL，水池 12.45 nL，原水池判据未过。可用的[公开页](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)和[本机版](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)仍是 15BE。
5. **复验部分通过。** [125 项](results/audit/phase15bp_unit.txt)、[恢复](results/audit/phase15bp_resume.json)、[断路](results/audit/phase15bp_lesion.json)通过。恢复旧肌肉与 c938580 的输运、感受和神经轨迹一致。含早期失败的归档 5aa5752。BP 已结束，下一步按[预定方法](audit/PPK_TERMINAL_TIME.md)检查末梢以及持续摄入反馈。

# 15BK–BO · 自主起飞提前，撤去食物后能收嘴，饱足和落地仍有缺口

1. **局部神经部分通过。** 5fbf70a 拆开两种[着陆信号](audit/LANDING_STATE.md)。2c4b404 增加 40 个真实翅传入，在快速逼近中确认起飞从 560 ms 提前到 470 ms，静止和远离仍没有起飞。0a2ad81 的[足部刺激](audit/WING_AFFERENTS.md)传到了翅神经末端，未停止翼拍。c938580 修正[口器细胞身份](audit/ORAL_IDENTITIES.md)，原先名为 Clavicle 的断路其实是 GNG228，不能用旧结论解释修正后的细胞。水池切 GNG228 后摄入为零，切真正的 Clavicle 几乎没变。
2. **生存未通过。** c938580 [正常生活 180 秒](results/audit/survival-phase15/bo-180s/run.json)，吞入糖液 740.53 nL，嗉囊接近 374 nL 模型上限时仍在进食，无纯水、无飞行。第 [72 秒](results/audit/phase15bo_meal72.json)和[180 秒](results/audit/phase15bo_meal180.json)撤盘后能停止伸嘴，只屏蔽足和唇的味觉仍继续吸。没有把旧版 48 小时计入本版。
3. **繁殖未通过。** 5fbf70a 的[开放](results/audit/phase15bk_openCouple.json)、[浅室](results/audit/phase15bk_shallow.json)和[另一成虫初态](results/audit/phase15bk_shallowAdult.json)均有触足与少量单侧 aSP22 脉冲，未自主抱合，未重现同一谱系。
4. **观察室部分通过。** 新增吞咽与吸收、翅感与停振两个栏目。c938580 [浏览器](results/audit/phase15bo_browser.json)九场景逐帧回放和两个直接链接通过。[打包页](results/audit/phase15bo_worker.json)启动 63/63。水池 10 秒仅 10.939 nL，未达到原判据，未替换[公开 15BE](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)和[本机版](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)。
5. **复现部分通过。** [121 项测试](results/audit/phase15bo_unit.txt)及[存档恢复](results/audit/phase15bo_resume.json)通过。口器试验脚本 ff6eeeb，实测 5d57f3d，具体命令见[试验记录](audit/ORAL_IDENTITIES.md)。BK–BO 计算完毕。先查短饮和饱而不停如何同时出现，再测真实着陆、复飞和繁殖。五个终点不变。

# 15BI–BJ · 食物开始按实际转运位置吸收，检查飞行后的着陆

1. 2095a0d 把食物分到嗉囊和中肠，只有离开嗉囊的水、能量和蛋白才能吸收。e43c4c8 将咽部甜味和水味路径中 56 个共用中继合在同一计算体内，右 PhG1a 不再重复。分区和直接甜味接触都能改变摄入。[双路核对](audit/FOREGUT.md)。限制躯干运动、保留正常口器时，1 M 组 15 秒进入嗉囊 57.515 nL，断 IN1 后 18.377，进一步静默 CEM 为 63.594。另对 CEM 加实验电流使入流减少，撤去后恢复。尚未找到完整饱足机制。
2. 生存与自然复飞未通过。[e43c4c8 的 180 秒](results/audit/survival-phase15/bj-180s/run.json)从糖盘取走 192.23 nL，其中吞入 191.06，留在口中 1.18。折合摄入水 150.51，其中嗉囊 37.76、中肠 48.68、已吸收 64.07。无纯水、无飞行。[2095a0d 的 601.2 秒](results/audit/survival-phase15/bi-601s/run_0.167h.json)水分超量 89.91 nL，未触发存量上限。[另一个只改变外部条件的快速逼近试验](results/audit/phase15bj_rapidFree.json)0.56 秒确认飞行，第 30 秒仍在空中，没有复飞证据。
3. 繁殖未通过。ab68251 的[浅室普通初态](results/audit/phase15bh_confined.json)与[六日龄](results/audit/phase15bh_confinedMature.json)各 60 秒，有 3.46 和 2.02 秒真实腿接触，两个 aSP22 合计 12 和 2 个脉冲，无实际交配。不是 e43c4c8 的完整谱系。
4. 统一观察室公开版仍为 eaa1bb2。可用[线上亮盘](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)与[本机 8867](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)。分区及咽部实验尚未发布。
5. [103 项单测](results/audit/phase15bj_unit.txt)、[跨进程恢复](results/audit/phase15bj_resume.json)、恢复旧咽部时与 2095a0d 的水及高糖组运动和观察量摘要一致。仍需同一最终版的多日试验、完整谱系、成品和未见样本。下一个问题是[两种飞行状态信号](audit/LANDING_STATE.md)。

# 15BF–BH · 水滴接触停止后不再立即恢复到首触强度

ab68251 的果蝇在自由小滴中吞水 9.91 nL。在躯干受限但足、唇、神经和咽泵都可活动的 35 秒对照中，吞水在 1.88 秒停止。换回原受器时程后，最后一次吞入在 34.87 秒。[全部对照](audit/ENTERIC_FEEDBACK.md)。这项结果说明足端重复刺激会影响摄入，仍未证明体内水量能够决定停止和再饮。

- 神经自主性部分通过。09ed7e2 中取消嗉囊直接压低味觉与饥饿的两处公式，张力输入抵达 16 个已登记 IPC。急性饱食效应未通过。83e45c4 外推实测水感器的两秒后反应，ab68251 增加独立恢复。前足至唇瓣候选输入尚无直接解剖鉴定。
- 连续生活未通过。[09ed7e2 的 15 分钟](results/audit/survival-phase15/bf-900s/run.json)纯水达 2599.52 nL，胃肠库存相互矛盾。[ab68251 前三分钟](results/audit/survival-phase15/bh-180s/run_0.05h.json)两段食物共 178.72 nL，纯水、飞行均为零。没有以单一轨迹替代多日验收。
- 同版繁殖未通过。正在检查浅室中成熟及普通初态的实际接触，不以伸翅、靠近或雌雄同处代替交配。
- 观察室沿用已核对的 eaa1bb2。[线上](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)和[本机 8867](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)可用。未把研究版发布到这些入口。
- 复现部分通过。[93 项测试](results/audit/phase15bh_unit.txt)和[重启](results/audit/phase15bh_resume.json)通过。独立核对了[真实 20 只果蝇的记录](audit/FOREGUT.md)，区分了早期预印本与正式版。目前先修身体分区和胃肠反馈，继续飞行、求偶。五项终点均仍按原要求验收。

# 15BE · 新观察室可用，着陆复飞和长时摄入未解决

[线上亮盘](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)与[本机](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)已经同版，运行代码 eaa1bb2，页面 dc2ac7b，默认首页和 8866 仍保留原版。63 个场景共用一套模型。第 1.44 秒看右边「起跳与着陆」前足位置和 LPLC4 脉冲，亮盘为 1.033 mm 和 4 个脉冲，[暗盘](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landShade&v=dc2ac7b)及[亮盘远停](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landStop&v=dc2ac7b)约 0.949 mm 和零。不能把小信号误读成额外放电。

- 神经部分进展。PSI、11 个共用风感中继、两侧跳肌、合并的腿部运动池和七组着陆下行已接。读[起飞](audit/TAKEOFF_POOL.md)、[气流](audit/WIND_FLIGHT.md)、[伸腿与着陆](audit/LANDING_GROUPS.md)。其中 aSP22 和部分运动中继同时参与求偶。分步断路证明部分传递，尚未证明从感知到复飞整个循环。
- 生活未通过。第 30 小时的旧版一分钟重放有 3 次飞行，移除原人工 tonic 指令后为 0。另按第 29.5 小时身体初态重建，旧版从 5 次降到 0 次。新模型同初态有 167.73 nL 纯水、零飞行。[逐次证据](audit/FLIGHT_HISTORY.md)。BD [15 分钟](results/audit/survival-phase15/bd-900s/run_0.25h.json)糖液 548.94、纯水 118.27、超量体水账项 348.04 nL，零飞行。BE 未改变受试回路，三分钟所有先前记录字段与 BD 摘要相同。没有把不同版本时长相加。
- 当前谱系未通过。旧 524c0f7 谱系不转记。需要检查新共享的 aSP22 输出是否影响求偶、身体实际接合、精子转移和后代。
- 观察室分项通过。打包 Worker 63/63 启动，7 组共 20000 步逐帧摘要一致。[九个浏览器场景](results/audit/phase15be_browser.json)和[三个相同时间点](results/audit/phase15be_activeBrowser.json)均已核对倒退与恢复。该项不能抵销生理和行为失败。
- 可重复交付仍需最终同版整体长测与新样本。运行过程没有训练策略，没有把旧 tonic 恢复到产品中。

# 15AY · 低能量下出现真实接触传力，仍未持续飞行

- 神经与复现取得局部进展。de4a144 合并同一标本上行、GFC2、跳肌运动单元的活动，加入 8 枚 IN13A022。失败的 ab6e019 用同一套探针可重现。[机制、代码、论文和复现命令](audit/TAKEOFF_POOL.md)。
- 在[自然输入 22 秒](results/audit/phase15ay_hunger.json)中，低能量个体第 16.90 秒承重的左中足向地面施力，身体最高 0.239 mm，随后落回。断开 TTMn 则零离地。两种条件均没有翼肌放电。正常能量无食物 60 秒未飞。快速逼近能靠翅膀升空，不能抵销原 4 秒主动启动失败。
- AY [6 分钟](results/audit/survival-phase15/ay-360s/run_0.1h.json)已有糖液和纯水，体液超量 137.76 nL，零飞行。对外仍是 AT 3069664 的[线上观察室](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=3069664)及[本机](http://127.0.0.1:8867/local.html?scene=life&v=3069664)。该版[1 小时](results/audit/survival-phase15/at-3600s/run_1h.json)活着，体液超量 1204.97 nL，零飞行。新版本还需独立打包。
- 谱系未通过。AW 在浅室 60 秒的原始年龄、六日龄分别有 2.42 秒、2.08 秒腿接触和 8、1 个 aSP22 脉冲。相同年龄的普通环境分别只有 0.75 秒、0.21 秒腿接触，1、0 个脉冲。没有接合。不能把增加相遇机会当作修好神经。最终同版生活、谱系、完整浏览器验收和独立留样仍需验证。

# 15AT–AW · 公开观察室增加水感与体液，区分近距离和实际接触

1. **神经自主性部分通过。** AT 接入水味时程和体液反馈。之后补入既有雄性中继之间的 62636 对连接。AU、AV 分别暴露出回返兴奋和递质符号问题。[同起点撤去新增回返中三颗 DA 细胞的快速电流](results/audit/phase15av_split.json)可以使原先长达三秒的放电在 300 毫秒内结束。AW 2017770 不再把单胺和不明递质默认当作快电流。这一改动仅限新增回返。
2. **生活未通过。** AT [15 分钟](results/audit/survival-phase15/at-900s/run_0.25h.json)有纯水 149.44 nL，糖液 514.40 nL，体液超量约 356 nL。旧 524c0f7 已有独立的 48 小时与 F1 恢复记录。不同版本不合并。
3. **当前谱系未通过。** AQ [180 秒相遇实测](results/audit/phase15aq_physical180.json)与原轨迹完全相同。腿接触体表共 1.51 秒，唇部接触 3.47 秒。旧 s.touch 有 141.40 秒大于零，其中 129.42 秒在三毫米外残留。真实交叠、近距离和神经残留需要分开。AV 14 秒两次 aSP22 脉冲，仍无接合。
4. **观察室部分通过。** 3069664 的[生活场景](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=3069664)和[本机](http://127.0.0.1:8867/local.html?scene=life&v=3069664)均已验证。右侧新增“水感与体液”14 个读数。[页面与后台](results/audit/phase15at_packed-exact-life-18000.json)在 18000 步生活和两种液滴各 450 步上完全一致。最新公开版本为 8bab6cf 的 docs/local.html，默认首页仍保留。后续实验版本未混入。
5. **复现部分通过。** AS 网页数值对照在第 175 步失败。AT 保留原有水味输入，另加末梢释放和收支显示，原有全部字段的摘要与 AS 后台相同。6deeff7 将喉部新标定放回本地泵实例，旧 survival3 版本校验恢复。不能因通过文件检查宣称旧生存指标通过。

# 15AQ–AS · 分段子代自己进食，旧版活过两天，公开预览能观察停餐和返回

1. **神经自主性部分通过。** AP 水饱时仍会从水池饮入约 50 nL，撤前足代理为零，撤去唇部感觉仍有 46.79 nL。[AR](results/audit/phase15ar_challenge.json)用原始水感时程的扣底频率后，缺水试验反而没有喝到。修复了 Shiu 数据里一个跨列分组错误，[AS](results/audit/phase15as_osmotic.json)用独立测得的钙响应比例调整末梢释放。相同池水三秒，缺水 20.98 nL、满水 5.07 nL。若撤去该作用则缺水零摄入。高渗处理不等于真实干燥，足部神经身份仍是缺口。
2. **生活未通过。** 旧 524c0f7 [48 小时](results/audit/survival-phase15/normal-48/run_48h.json)终点存活，体水 0.5248，能量 0.4763，摄食 298.434 nL，纯水 0，飞行计数 590。旧版有恢复误差，且未取得最终同版的长程对照。[AP 15 分钟](results/audit/survival-phase15/ap-900s/run_0.25h.json)六段纯水与六段摄食，体液溢出约 655 nL，尚未解决。AS [第 360 秒](results/audit/survival-phase15/as-360s/run_0.1h.json)纯水 149.44 nL，摄食 198.60 nL，溢出约 107.68 nL。
3. **谱系部分通过。** [分段雄性 F1](results/audit/survival-phase15/f1-70800/record.json)在 70336.34 秒龄首次进食，70356.36 秒龄已满足原先的恢复判据。70800 秒龄能量 0.5703，体水 0.8835。[亲代与卵的核验](results/audit/phase15_f1_linkage.json)表明，早期 524c0f7 的未受精亲代确实完成了交配和转精，实验将它们产下的这枚卵移至单独的育幼场景。旧版的行为选择仍有人工近似。AQ [未受精双亲相遇三分钟](results/audit/phase15aq_long180.json)有 10 次 aSP22 放电，未接合。触觉残留的累计时间不是两身体真实接触的持续时间。
4. **观察室部分通过。** [线上](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=66564da)与[本机](http://127.0.0.1:8867/local.html?scene=life&v=66564da)为 66564da。60 场景、79 帧检查、6 场景真实浏览器、生活 18000 步、两种液滴各 450 步均通过。原首页保留。AQ–AS 为实验分支，尚未替换该预览。
5. **复现部分通过。** [AQ 单测](results/audit/phase15aq_unit.txt) 56 项通过，[恢复](results/audit/phase15aq_resume.json)相同。听觉的作用确实传到身体，等脉冲数的早期 B1 偏好仍错误。AR 两项失败完整保留。AS [61 项单测](results/audit/phase15as_unit.txt)和[接触恢复](results/audit/phase15as_resume.json)通过。阶段之间未拼接，仍缺最终冻结版本、新样本与全闭环验收。

# 15AP–AQ · 在糖液还有余量时停止，过一段时间再取食

1. **神经自主性部分通过。** [实测时间窗](thirst_circuit/sustained_taste.json)延长后，AP 在未耗尽糖液时收回口器。[同一第 36 秒存档](results/audit/survival-phase15/ap-36s/)只把足部感受器换回七秒曲线，到第 72 秒仍在饮用。前足上行甜味输入是这一餐的重要来源。该时间窗来自唇部，向前足的外推仍待直接数据。AQ 加入雌性 BANC 的 424 对投射，正在检验声音与状态汇聚。
2. **生活未通过。** AP 66564da [前三分钟](results/audit/survival-phase15/ap-180s/run_0.05h.json)出现饮纯水、摄入糖液、间隔后再次喝水及进食。第二次喝水时体水已满，仍有约 50.1 nL 纯水摄入。短时间的两次进食不能替代饥饿后再进食或 48 小时长测。
3. **谱系未通过。** AO [雌雄接近](results/audit/phase15ao_baseline.json)有放电，断前方视觉或 LoVP18 后消失，断 ppk23 后仍在。另一个[靠近场景](results/audit/phase15ao_contact.json)虽有八个脉冲，未出现符合几何条件的接合。
4. **观察室部分通过。** 当前核验公开预览仍是 [AM](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=65bb70b)。AP 新包与更晚的 AQ 分别记录，未称为正式同版交付。
5. **复现部分通过。** [51 项单测](results/audit/phase15ap_unit.txt)和[接触恢复](results/audit/phase15ap_resume.json)通过。AM 旧存档的[按编号与按类别对照](results/audit/phase15am_leakage.json)有极小的轨迹差异，保留失败，b41bf20 修正了非相关断路引起的额外记忆读取。最终同版生存、谱系与新样本仍欠缺。

# 15AL–AO · 能饮水进食，但仍有过量摄入，交配尚未成立

1. **神经自主性部分通过。** AL 共享 DSKMP1B 及四颗 MP3，AM 改进咽泵，AN 共享 PLP092，AO 校核视网膜输入量纲。AO [14 秒相遇](results/audit/phase15ao_source-orchard-1400.json)中，雄蝇 aSP22 在 936.4 ms 放电一次，LoVP18 在该时刻贡献约 6.57 mV。[独处 32 秒](results/audit/phase15ao_source-normal-3200.json)为零。短期有针对性，缺少持续控制的证据。
2. **生活未通过。** AM [连续 15 分钟](results/audit/survival-phase15/am-900s/run_0.25h.json)存活，纯水 164.18 nL，果汁 2165 nL，明显过量。旧 524c0f7 [35 小时存档](results/audit/survival-phase15/normal-35/)累计摄食 298.4 nL，已复飞，纯水 0。这两组不能拼成一次验证。
3. **谱系未通过。** 尚未观察到双方自主接合及转精。独立旧 F1 [14 小时](results/audit/survival-phase15/f1-50400/record.json)无摄入。
4. **观察室部分通过。** 65bb70b 的 [公开局部版](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=65bb70b)和[本机](http://127.0.0.1:8867/local.html?scene=life&v=65bb70b)已核对文件内容。[实际打包程序](results/audit/phase15am_worker.json)启动 60 个场景，通过 79 项帧检查。[浏览器实测](results/audit/phase15am_browser.json)包括前后逐帧。默认首页保留，未拿该网页替 AN、AO 验收。
5. **复现部分通过。** [AN 46 项](results/audit/phase15an_unit.txt)和 [AO 47 项](results/audit/phase15ao_unit.txt)单测通过，AO [接触恢复](results/audit/phase15ao_resume.json)一致。仍缺全项同版生活、对照、谱系与冻结后新样本。

# 15AJ–AK · 同一只先喝水、再吃小盘，雄性短时相遇出现一次实际下行脉冲

1. **神经自主性部分通过。** [咽部侧支](results/audit/phase15aj_shortSugar.json)由同标本传入接到 GNG014 和 MN11，能改变肌肉输入，短时间总摄入差异很小。AE [左前足干预](results/audit/phase15ae_lateDSK.json)可终止当时进食。该次干预借用 DSK 实验幅度，不能算生理状态自发调制。[AK](results/audit/phase15ak_long.json)让 346 条有脉冲的投射按实际发放时刻传到同一对 aSP22，在 14 秒相遇中出现一次脉冲和微小弯腹。原[平滑对照](results/audit/phase15ak_filtered.json)、[独处](results/audit/phase15ak_isolation.json)和[双雄](results/audit/phase15ak_rivals.json)均为零。
2. **完整生活未通过。** AJ 010ce98 [180 秒记录](results/audit/survival-phase15/aj-180s/)为纯水 198.14 nL、食物 330 nL。投影和感觉事件均由同一个体驱动。小盘耗尽，不能证明饱足。旧 524c0f7 [第 32 小时](results/audit/survival-phase15/normal-32/)正常组此前已有两次进食和复飞，纯水仍为 0。
3. **谱系未通过。** [AE 未受精亲代 180 秒](results/audit/phase15ae_long180.json)未接合，AK 未完成抓握，旧版分段 [F1 13 小时](results/audit/survival-phase15/f1-46800/record.json)尚未摄入。
4. **观察室部分通过。** AJ [打包成品](results/audit/phase15aj_worker.json)启动 60 个场景，半微升糖滴已吃到。水池 27.48 nL 未达 30。浏览器端仍保留 [AE 本机预览](http://127.0.0.1:8867/local.html?scene=life)。不会用不同版本的截图充当新成品验证。
5. **复现部分通过。** ee4ca08 通过 [33 项](results/audit/phase15ak_unit.txt)及[触碰恢复](results/audit/phase15ak_resume.json)。原始失败和 1e31c66 的取数、762ec33 的同轨迹重放、d661861 的存量实验可复现。同版长程、谱系和最终留出尚缺。

# 15AG–AI · 小糖滴恢复，持续摄食和吞咽反馈仍有问题

1. **神经自主性部分通过。** aace543 [糖滴对照](results/audit/phase15ag_factor.json)从同一初态 270 ms 触唇，1.3 秒摄入 4.86 nL，改回原标度为 0。撤去刺激可复原，但仅剩 15% 足糖时伸喙仍很强。4ba37e9 移用触角叶传递参数导致不能正常饮水，保留为失败对照，已退出运行版。90e01a2 将四颗 DSOG1 经 11 颗实连中继接到 MN9 和 MN11。[短糖滴试验](results/audit/phase15ai_drop.json)中切掉四颗后的摄入差异约 −0.00064 nL，尚不能解释失活后过食。
2. **个体生存未通过。** 524c0f7 在[30.25](results/audit/survival-phase15/normal-30.25/)至[30.5 小时](results/audit/survival-phase15/normal-30.5/)之间再次进食，至[第 31 小时](results/audit/survival-phase15/normal-31/)累计约 298.4 nL，纯水 0，复飞已出现。属于旧恢复版本。8c32ee2 [三分钟](results/audit/survival-phase15/ae-180s/)喝水后取食过量。aace543 从零[独处](results/audit/survival-phase15/ag-72s/)喝到纯水，不同版本不能拼接。
3. **繁殖与后代未通过。** 8c32ee2 未受精亲代测试仍在运行，独立的旧 F1 也没有新摄入证据。
4. **统一观察室部分通过。** [本机局部页](http://127.0.0.1:8867/local.html?scene=life)仍为 AE。Z 的[成品连续 18,000 步](results/audit/phase15z_packed-exact-life-18000.json)及五组其他短轨迹与同版源码相符，包含未摄入的糖滴。新版本更新前仍需成品复验。
5. **复现部分通过。** [AG 触碰中途恢复](results/audit/phase15ag_resume.json)一致。详见 [交付命令](DELIVERY.md)、[方法和实测](essay.md)。新代码最终冻结后的独立留出尚未开始。

# 15AC–AF · 多只果蝇共用局部感觉回路，口器反应仍有缺口

1. **神经自主性部分通过。** AE 8c32ee2 的单蝇和同伴都从同一套 1,585 个局部感觉细胞接收输入。各只果蝇独立更新。[自由接触](results/audit/phase15ae_long.json)有真实脉冲，持续追逐和交配尚未通过。[糖滴对照](results/audit/phase15z_factorDrop.json)发现，加入沉默的上游也会削弱已有输入。保留新电流而单独撤掉这部分静态负荷后，1.3 秒内摄入 4.88 nL。AF 的新回返在撤掉糖、水 350 ms 后仍兴奋，未通过。
2. **连续生活未通过。** AC 606c082 在[同体六分钟](results/audit/survival-phase15/ac-360s/)内自主饮水和取食，持续过量。旧 524c0f7 [30 小时](results/audit/survival-phase15/normal-30/)已吃、已复飞，纯水仍为 0。旧恢复方式有[阴影刺激后才出现的错误](results/audit/survival-phase15/branches/shadow-7200010.json)。不并表。
3. **谱系未通过。** 旧分段 [F1 到 12 小时](results/audit/survival-phase15/f1-43200/record.json)，尚无摄入。AE 未受精的雌雄 14 秒内没有交配，较长试验正在独立运行。
4. **观察室部分通过。** [本机局部试验页](http://127.0.0.1:8867/local.html?scene=life)可启动。实际 [Worker](results/audit/phase15ae_worker.json) 启动 60 个场景，无整脑文件请求。池水摄入不足，半微升糖滴的伸喙和摄入均未通过。[浏览器](results/audit/phase15ae_browser.json)验证逐帧、读数及启动。公开主入口保留原版。
5. **复现部分通过。** 有[两进程触碰恢复](results/audit/phase15ae_resume.json)及[机制检验计划](audit/ORAL_TRANSFER.md)。AF a66738e 仅为实验分支的阶段提交。完整同版长测和冻结后独立留出均欠缺。

# Phase 15Z–AC · 同一个体喝水、进食和过量取食的原因

1. **神经自主性部分通过。** [Z 同一生活场景](results/audit/survival-phase15/z-360s/run_0.1h.json)第 1.77 秒吞纯水，第 121.04 秒吞食物，36,000 步无独处求偶放电，液面转移均有口器接触。[第 180 秒切断足糖味觉](results/audit/phase15z_loaded.json)后 260 ms 停止从食物盘取液。只切唇瓣味觉仍能吃。AB 接入真实负反馈，但[意外削弱了饮水](results/audit/phase15ab_access.json)。606c082 继续检验静默细胞是否应改变原有输入强度。
2. **持续生活未通过。** Z 在六分钟内喝水 200.26 nL，摄食 808.73 nL，体水和能量满后仍继续吃。仅凭资源从正数变少不足以通过。历史 524c0f7 已超过 27.75 小时，[存档](results/audit/survival-phase15/normal-27.75)记录两次确认飞行，仍未补纯水。
3. **繁殖未通过。** [AA](results/audit/phase15aa_long.json) 14 秒相遇中看到 LoVP18 有放电，aSP22 为零。旧谱系[子代第 11 小时](results/audit/survival-phase15/f1-39600/record.json)仍无饮食。
4. **观察室部分通过。** P 公开研究页在前 [30 分钟](results/audit/survival-phase15/current-30m/run_0.5h.json)只吃了 24.79 nL。Z 已单独构建，正在核对成品。公开版未切换。
5. **复现部分通过。** [复眼正前方注册](results/audit/phase15aa_screen.json)、[味觉反馈](results/audit/phase15ab_feedback.json)及[逐感受器读数](results/audit/phase15ab_history.json)均保留。缺失的视觉放电、部分干预无效、过量摄入和同版长测都还需要处理。

# Phase 15Y–Z · 口器的因果对照和饮水调节实验

1. **神经自主性部分通过。** [V 只断求偶到口器](results/audit/phase15v_late_noOral.json)仍吃完 330 nL，首次抽取推迟 6.47 秒。[切断整个升行组](results/audit/phase15v_late_noAN.json)改变路线，180 秒内没有吸入食物。Y 独处 360 秒无误放电，但[相遇](results/audit/phase15y_long.json)也没有触发 aSP22。843ce1e 加入 19 颗饮水调节中继，已验证电流方向。自由行为仍待检验。
2. **连续生活未通过。** [Y 六分钟](results/audit/survival-phase15/y-360s/run_0.1h.json)吞入纯水 199.36 nL，无食物摄入。[1afad23 的首小时](results/audit/survival-phase15/e-1/run_1h.json)确认飞行 42 次，未补给。旧版 524c0f7 已过 26 小时。不同版本不合并。
3. **繁殖未通过。** 旧谱系[子代第 10 小时](results/audit/survival-phase15/f1-36000/record.json)存活，尚无摄入。[X 双个体](results/audit/phase15x_pair.json)声音、受器和复接均可核查，仍未接合。
4. **观察室部分通过。** V [打包页逐步复核](results/audit/phase15v_packed-exact-life-12000.json)12,000 步和裸模拟一致。水池阈值与行为问题仍在，公开研究页保留 P。
5. **复现部分通过。** [原始表](audit/bit_measurement.json)保留未匹配编号、空白对照与两个计时方法。[离体刺激](results/audit/phase15z_electrode.json)只判定信号方向，行为另算。

# Phase 15V–Y · 发现长时独处的错误输入，新支路从零开始复测

1. **神经自主性部分通过。** V 的[原 40 对唇瓣断路](results/audit/phase15v_lesions.json)恢复，六种独处初态前 3 秒都没有 aSP22 脉冲。但同版[第 180 秒](results/audit/survival-phase15/v-180s)两个细胞累计 880 和 644 次放电，持续激活口器。3b633e4 已接入 10 个升行细胞的 5,572 个有符号接触，正从零验证。
2. **生活未通过。** V [第 120 秒](results/audit/phase15v_raw-exact-life-12000.json)前先有纯水吞咽，后有营养摄入。第 180 秒第一份食物已经耗尽，不能当作饱足。历史 524c0f7 [第 24 小时](results/audit/survival-phase15/normal-24/run_24h.json)仍活，进食 154.615 nL，尚无纯水及确认飞行。这条线有旧恢复缺陷，不能跨版本计时。
3. **繁殖未通过。** [V 雌雄相遇](results/audit/phase15v_long.json)有放电，无接合。[X 听觉](results/audit/phase15x_receiver.json)到神经末端，但间隔和开度未通过。旧谱系[羽化后第 9 小时](results/audit/survival-phase15/f1-32400/record.json)仍无自主摄入。
4. **观察室部分通过。** V 的[成品 Worker](results/audit/phase15v_worker.json)能启动 60 个场景，水池 10 秒 27.59 nL 未过 30 nL。未替换[公开研究页 P](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139)。
5. **复现部分通过。** [W 系留触地](results/audit/phase15w_substrate.json)未能停翅。[X](results/audit/phase15x_tuning.json)消除 500 Hz 漏采和 800 Hz 混叠，音调峰值与测量仍有出入。新增[延迟放电核查](audit/solitary_history.mjs)及[逐步观察器](audit/survival_trace.mjs)，保留阴性结果。

# Phase 15U–V · 同一只个体先喝水后进食，发现口器共用输入问题

1. **神经自主性部分通过。** [24 次配对初态](results/audit/phase15t_compare.md)中，0.5 µL 糖滴有三次从无变有，0.5 µL 水滴有一次反向变化。9402be3 [第四、第五跗节](results/audit/phase15u_pulse.json)有分开的细胞响应。[八套对应](results/audit/phase15u_transfer.json)未能证明阻断局部味觉足以恢复行走和转身。
2. **连续生活未通过。** [2cddcbf 连续 120 秒](results/audit/phase15t_raw-life-12000.json)在第 2 秒采样时已有纯水摄入，68.98 秒首次吞入食物，72.23 秒体水和能量均超过初值。累计纯水 173.08 nL，食物 216.96 nL，确认飞行 0 次。相同条件下的 [aea6688 前 900 秒](results/audit/survival-phase15/current-15m/run_0.25h.json)只进食了 24.79 nL。两条时间线各自独立。旧 524c0f7 正常组过 22 小时仍无摄入。
3. **繁殖未通过。** [旧谱系后代第 8 小时](results/audit/survival-phase15/f1-28800/record.json)仍然存活但未摄入。T 在独处也出现 aSP22 放电，不能把这组信号当作与雌性相遇的证明。V 在追查并修复这一路。
4. **观察室部分通过。** [公开研究页](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139)仍为 P。T 成品构建通过了快速、静止及原速暗盘检查。由于口器断路反例，暂未发布 T。
5. **复现部分通过。** [原先 40 对传入断路](results/audit/phase15t_lesions.json)在 10 秒内仍饮水 32.74 nL。[逐路复核](results/audit/phase15t_motor.json)证实求偶输入仍到达 MN6、MN7，直接阻断这两类神经后不再摄入。V 版 4bcd008 补入 SMP389 传入并统一干预，待同版验收。

# Phase 15T · 小糖滴恢复吞咽，触足与张口的顺序可复查

1. **神经自主性部分通过。** [观测表](results/audit/phase15t_development.json)中，0.5 µL 糖滴从足触无摄入变成 210 ms 足触、270 ms 唇触、370 ms 吞咽。新增的 111 个细胞静默后仍能吃，主要证据指向已接入的突触负荷改变了输入比例。[左右单足刺激](results/audit/phase15t_pulse.json)都能传到 MN9。右侧唇瓣单给水与撤刺激后 350 ms 衰减仍有失败，0.2 µL 糖滴未摄入。
2. **连续生活未通过。** 新版 2cddcbf 从零开始，开头数秒已喝到纯水。P 版 aea6688 已过 13 分钟，最初一餐后没有新的摄入。前版 524c0f7 正常组超过 20 小时仍无补给。三者不可相加。
3. **繁殖未通过。** [P 版 180 秒](results/audit/phase15p_lineage-180.json)有鸣唱，精子未转移。保留[原始亲代存档](results/audit/survival-phase15/parents-aea6688-180/state.json)。S 版[第 5.35 秒](results/audit/phase15s_long.json)雄性才开始弯腹，当时两只已相距 5.88 mm。后代试验仍属旧谱系。
4. **观察室部分通过。** [在线研究页](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139)仍是 P。T 的新数据来自模拟进程。
5. **复现部分通过。** T 代码 2cddcbf，试验 896c8cc。保留[旧版同刺激](results/audit/phase15s_pulse.json)、[早期失败候选](results/audit/phase15t_development.json)与[12 对镜像初态](results/audit/phase15t_layout.json)。新布局、口器断路、长测正在独立复核。不是版本 1.0 的最终留出。

# Phase 15Q–S · 雌蝇能收到对方的翅振，左右移动的暗盘能引起异向转身

1. **神经自主性部分通过。** [同场两只](results/audit/phase15qs_pair.json)中，雌蝇触角收到雄蝇实际产生的声音，生殖板有微小活动。切断雌蝇的听觉输入后，声源仍在，开度归零。[同一只模拟果蝇](results/audit/phase15s_target.json)只有复眼可见暗盘，1 秒分别转 +17.0° 和 −10.0°。[旧版](results/audit/phase15r_oldTarget.json)没有相应方向差异。声音偏好、感受野峰值、真实持续追逐、落地停翅与小糖滴摄入尚未通过。
2. **连续生活未通过。** 524c0f7 正常组已超过 19 小时，仍未补给，且有旧版恢复缺陷。aea6688 已从零连续超过 9 分钟，食物 24.8 nL，纯水 0。不可混用。
3. **谱系未通过。** 4cc6381 [14 秒相遇](results/audit/phase15r_extended.json)中雄性弯腹足够强时双方已错开，未接合。早期版本同一 [F1 到 7 小时](results/audit/survival-phase15/f1-25200/record.json)，未摄入。两条实验相互独立。
4. **观察室部分通过。** [公开预览](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139)仍为下节的 aea6688，Q–S 尚未重打包上线。
5. **复现部分通过。** [接触中途恢复](results/audit/phase15r_contact_restore.json)逐步一致。Q 5538cee，修正测量 ddba6cb，R 4cc6381，S efd22be。见 [交付](DELIVERY.md)的命令。旧版失败、新的阴性对照、拟合与另一个速度的检验分开保留。最终同版留出尚未做。

# Phase 15O · 视觉引发的飞行已复现，触地停止未通过

1. **神经自主性部分通过。** c72df5e [自由运动](results/audit/phase15o_loom.json)中仅加快箱外暗盘，正前、左右均能引发持续飞行。LC4、长通路、AN19B001、动力肌任一断路后该次飞行消失。静止、远离和原速保留阴性。切掉巨纤维或跳肌没有影响。[触地停止](results/audit/phase15o_tether.json)和[巨纤维电位](results/audit/phase15voltage_voltage.json)未通过。
2. **生存未通过。** aea6688 新观察室从零开始跑连续生活。ffb1f09 旧预览从第 900 秒续到第 1,800 秒已校验。历史 524c0f7 [连续正常组 15 h](results/audit/survival-phase15/normal-15/run_15h.json)还活着，体水 0.5756、能量 0.5135，食物、纯水和确认飞行都是零。恢复缺陷仍限制旧版证据。
3. **谱系未通过。** 旧谱系 [F1 已到 6 小时](results/audit/survival-phase15/f1-21600/record.json)，体水 0.8086、能量 0.5542，仍无摄入。接触恢复不是交配成功。
4. **观察室部分通过。** 新版已于 bc4b139 公开。[快速逼近](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=loomFast&v=bc4b139) · [食物和纯水](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139) · [无纯水对照](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeNoWater&v=bc4b139) · [同场两只](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeShared&v=bc4b139)。aea6688 新版增加「快速逼近」与动力肌、翼力等读数，60 个初态已在成品 Worker 启动。快速、静止、原速共 740 个采样步和 32 次回放核对相符，[浏览器](results/audit/phase15p_browser.json)第 154 帧回到 153 再前进，读数一致。[生活场景两分钟核对](results/audit/phase15p_packed-life-12000.json)通过，首餐 15.75 秒，初次恢复 17.59 秒。两条小糖滴门槛仍失败。
5. **复现部分通过。** 已公开[提取器](tools/build_wing_power.py)、[神经干预](results/audit/phase15o_pulse.json)、[恢复对照](results/audit/phase15o_contact_restore.json)与[试验脚本](audit/loom_power.mjs)。最终同版长测与冻结后独立留出仍待完成。

---

# Phase 15N · 自主生活预览可用，尚未通过 1.0

在[自主生活预览](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=ffb1f09)点启动即可观察。默认生活场景在 2.66 s 离地，44.70 s 开始吞食，49.26 s 体水和储能同时高于初始值。前两分钟累计吃下 232.415 nL 含糖液，累计吸收水 74.606 nL，未喝纯水。独立长测初态与打包页面的所有 12,000 帧摘要一致。不能用一餐替代反复补给。[交付报告与复现方法](DELIVERY.md) · [进度](SURVIVAL.md) · [机制与论文](essay.md#phase-15k--转向时从刺激到同一对下行细胞)

1. **神经自主性部分通过。** b172a47 的 19 组转向对照通过 16 项。3f1c600 不再运行旧版的总行为更新。ce155af 从 BANC 引入雌性 pC1 投射，单雌检验 8 项通过，雌雄相遇的两种 P1 切断方式现有 120 帧轨迹一致。4cfddba 的[四组对照](results/audit/phase15n_access.json)中，足端适应使 4119 在 30 秒内由 0 变为摄入 108.546 nL 果汁，纯水四组均为零。仍有独处微弱鸣唱、食盘边停滞、飞行抑制、学习后的实际转向、自然威胁和交配等缺口。
2. **个体生存未通过。** 预览版本已独立运行至 [15 分钟](results/audit/survival-phase15/preview-15m/run_0.25h.json)并续跑，通过第 600 秒事件，未出现第二次飞行或额外进食。长期反复补给尚未验证。旧 524c0f7 的正常组存活进入暗期，尚无摄入。旧版有存档恢复风险。不同个体及代码分开报告。
3. **跨代未通过。** 原 F1 至成虫 5 h 仍未摄入。1afad23 真实未受精亲代相遇 180 s 没有接合。新生殖试验不能从已受精个体起算亲代成功。
4. **观察室部分通过。** 公开实验页和 8867 是修复版 ffb1f09，源自 85bcd3b。后者 59 个场景启动和 78 个个体的读数通过，小糖滴、自由条件化未通过。默认首页和 8866 保留先前版本。后续研究代码没有冒充已上线。
5. **复现部分通过。** 已保留前两分钟、落尘失败与干预、学习失败、雌性修复等逐项证据。最终版本还需要新的冻结、整套验证和未见样本。恢复位置见 pong.md 顶部。

---
# Phase 15H · 单足尝糖、口器偏转和左右行走通路

**工作进行中。** 行走已从共同的前进强度改为左右 DNg100 向胸部节律网络分别传递，单侧、双侧和运动神经切断以及旧标量干扰共 14 项通过。另有足端入口、唇瓣分侧、吸器外展、Foxglove 与 Bluebell 停步通路以及同伴展翅分支。详见 [分版本数值、失败记录与命令](DELIVERY.md)，[生理和神经参数依据](essay.md#phase-15g--从哪条腿尝到糖口器向哪边动)。

1afad23 的[独立 15 分钟里程碑](results/audit/survival-phase15/e-025/run_0.25h.json)有 11 次离地，零吞咽。b03fa36 的[步态](results/audit/phase15h_stance.json)与[接触过程跨进程续跑](results/audit/phase15h_contact_restore.json)通过。

1. **神经自主性未通过。** 回路能影响真实位移。尚未解决单侧水味和前足糖刺激左右不对称、较小糖滴错失、方向与动机竞争的剩余标量、同伴展翅和产卵等问题。
2. **同版生存未通过。** 524c0f7 正常组已过 9 h，独立 F1 成虫已过 4 h，两者均未补给。旧版恢复风险仍在，未移植到新模型继续计时。
3. **亲代到后代未通过。** 1afad23 的未授精亲代相遇 180 s 没有完成接合。此前跨代记录只属于各自版本。
4. **统一观察室未通过新版本验收。** 公开页面与本机 8866 保持在既有 33b525f，新面板未发布。
5. **可重复性部分通过。** 代码 2b7d15d、be18541、b03fa36 各有独立记录，不能拼接。继续以冻结后的结果和新样本判定，进程和检查点见 pong.md 顶部。

---
# Phase 15E · 进行中

腿部运动现在用六个足端的实时冲量推动身体。b356bf5 的六个既知案例全部喝到水，其中 319421 在 17.09 s 踩左盘、18.68 s 离开、21.17 s 开始喝纯水。4119 喝了 82.132 nL。实时步态通过 10 项检验。但这版的45秒低储能复飞试验只有一次长飞，存档恢复也未通过。88c9e83 的复飞通过不能代替它。

1afad23 将口器、前腿和腹部按 aSP22 脉冲传递，校准抬腿和弯腹反应。在成对接触时保存后切到另一个 Node 进程，用 CPU 事件内核重新计算接下来的 75 帧，与原 JS 的连续运行神经及身体摘要逐位相同。脉冲层是上游感受和社会输入的已有部分，求偶动作仍由可定位的局部回路驱动。断路与接合、产卵、整合长测等未全部通过。详见 [交付报告](DELIVERY.md) 和 essay.md 的 15B–E 节。此版尚未替换观察室。

代码冻结点和活动作业详见 pong.md 顶部。正常组旧版 6 h 存档包括此前未察觉的早期恢复缺口，现有短配对结果只适用于实测时窗。当前 1afad23 生存和亲代试验均另起新个体，不混算。

---
# Phase 15B · 求偶回路实验和自主生活诊断

**还未通过 1.0。** 雄蝇的感觉信号已经能按细胞分别招募 pC1/pC1x，传至鸣唱、翅肌和腹部回路。0a9f209 是实验冻结点，观察室仍为上次已检查的 33b525f。求偶亚型和化学标尺、运动神经与力学假设见 essay.md 末尾。6 秒果园相遇有鸣唱但没有接合，仍常出现双侧展翅。完整同版对照与跨代验收未完成。开发中曾出现雄性气味反而促鸣的错误，也有折翅扭矩过强令鸣唱消失的失败。

**原 524c0f7 的独立证据。** 在三小时存档上只读分支 120 秒，走了 875.47 mm，净位移 13.03 mm，足端触及同一食盘 58.06 秒，没有唇触或摄入，MN9 和起飞候选下行群始终静息。两次重放的全部每秒末态吻合，30 秒分支与其前缀吻合。参见 [三小时观测、对照及复算方法](results/audit/survival-phase15/README.md)。诊断脚本 fed6ca0，存档 e895d8d。后代已核验到成虫两小时，尚未观测到补给。

工作根目录 P=/home/research/NNN/phase15。正常组连续超过四小时，两个剥夺组已过首个 15 分钟，连续恢复到后续里程碑。见 P/logs/{normal,child,noFood,noWater}.log。33b525f 和 0a9f209 冻结检查分属 P/test15、P/test15b。以上是分阶段证据，尚未证明同版自主生活。连续进度与后续接入位置见 pong.md 顶部。

---

# Phase 15A · 接手实施与中间交付

**尚未达到 1.0。** 模型冻结 33b525f，阶段数据 8792c7e。生存与 F1 两项长实验固定使用 524c0f7，不把其结果写入更新模型的生存分数。

- **行为。** 新接入触角下行、扫头、前运动和支撑性停步支路。开阔地饱足个体的三个落尘对照只改第 0.5 秒落尘位置和剂量。前腿、后腿的运动神经元各自驱动关节。同一时刻读取前后支撑、真实擦拭和灰尘剩余量。混合落尘时仍会同时清洁头和背，清洁次序未完成验证。论文和候选连接边界见 essay.md 的 Phase 15。
- **观察室。** 本地 8866 已更新，新增 dustHead、dustBack、dustMixed。54 个预设、80 个原有资源盘、6 个断点测试与原 Worker 门槛通过。见 results/audit/phase15_worker.json、phase15_conditions.json、phase15_checkpoint.json。完整同版回归正在独立目录中运行，未以短测替代。
- **第十轮反例。** 离盘按实际前足、唇瓣 hit 和体内外收支。四个已知正例的首次吞水分别 11.61、36.66、33.67、29.78 秒，详见 results/audit/phase15_patch_replay.json。Phase 14 封存后按冻结树查重成功，共 213 个历史样本，结果与哈希一致。新生成清单在冻结后用 audit/freeze_manifest.mjs 创建。
- **谱系。** 原始卵和两份后代存档已保存到 results/audit/lineage-phase14，SHA-256 与 phase14_reproduction_lineage.json 相符。后代按原始储备自然消耗，追踪首次自主补给，详情看本地 phase15/child/record.json。
- **后续。** 在原冻结实验之外推进接触、求偶、产卵、攻击和无奖离开。P1 与鸣唱仍有标量入口，不能将接合本身当作已解决神经决策的证据。

```sh
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1
node --test audit/freeze.test.mjs audit/patch_events.test.mjs
python3 tools/build_maintenance.py --check
node audit/holdout_integrity.mjs --manifest results/audit/phase14_unseen_manifest.json --result results/audit/phase14_holdout.json
node --expose-gc audit/maintenance.mjs
node --expose-gc audit/survival_conditions.mjs
node --expose-gc audit/checkpoint_verify.mjs
npm run test:integrated
```

---

# Cyber-Fruitfly Phase 14 交付回应（`ping.md`）

> 对应验收要求：[pong.md](pong.md)（第九轮验收 `../audit-8562b73/` 及 Phase 11 起五项 1.0 终点）。本文件按约定纳入 Git 提交，最新结论置顶，历史轮次完整保留在下方。

## 一、本轮果蝇新增了什么自主能力（优先汇报）

- **冻结被测代码提交号**：`524c0f7`（含 `9a3b8b7` 主实现 + `524c0f7` 单步增量与共模对齐，`gitDirty: false`，单标本 MaleCNS v1.0 统一图 **`816` 唯一节点 / `8,542` 有向边**）
- **独立验收数据提交号**：`893a4f2`（`results/audit/phase14_*.json` 共 9 份 JSON）
- **文档与回应提交号**：见最新 `HEAD`（`git log -1`）
- **观察室入口与哈希**：
  - 在线观察室：https://megagimen.github.io/Cyber-Fruitfly/
  - 本地观察室：http://127.0.0.1:8866/ （已同步 `/home/research/NNN/observe/dist/index.html`，HTTP 200）
  - [docs/index.html](docs/index.html)：`f40a434a7721`（内嵌 Worker `f5bec1c1cdf1`，`/usr/local/bin/chromium` 验证 `has_canvas=5`、`has_NaN_text=False`、`errors=[]`）

1. **中央复合体导航（`46 EPG + 12 PFL2 + 4 DNa02/DNa03`）真正动态汇入统一图（零 `max()` 合并、零 `cp.step` 返回值旁路）**：
   - 彻底移除 `EPG` / `PFL2` 的 `max()` 拼合，改为加性突触汇入；在 `applyCompassDn()` 内采用单步增量 `alpha * (newTarget - oldTarget)` 将 `PFL3>dn + 0.35*PFL2>dn` 直接积分进主图 `DNa03_L/R` 与 `DNa02_L/R`（避免双重积分，保持精确 `25 ms` 膜时间常数）。
   - 修复 `motor/compass.json` 的真实解剖不对称（`PFL2→DNa02_L=0` vs `DNa02_R=5`，`steer>dn` `356` vs `380`）：`navMeanCur` 对 `steer>dn` 和 `speed>dn` 均做双侧共模基线投影，消除零风条件下的永久右偏；`b.compass.step` 返回 `0` 关闭旧并行旁路，同时按 `env.turn + (newTurn - lastSenseTurn)` 保留外部扰动供 `audit/bypass.mjs` 阳性对照检测。
   - **外部反例全部通过**：
     - `../audit-8562b73/dn.mjs`：`after === nav` 逐位一致；交换风向 `[0.8, 0.2]` vs `[0.2, 0.8]` 即时翻转主图 `DNa02/DNa03` 膜电位；`cut=true` 全 `0`。
     - `../audit-8562b73/nav.mjs`：`mute=false` 与 `mute=true` 第 1、100 步完全逐位一致（`dna=[0.624398754701709, 0.5341761181909345], x=-5.981744616309003, y=0.8516358541935048`），零返回值旁路。
     - `../audit-2a42ced/wind.mjs` 与 `input.mjs`：`m === n` 逐位一致，全部切断后三组均为 **`0/0/0`**。
2. **连续晨间昼夜觉醒（无合成 `motion`/`vibration`）+ 湿度 `IR40a`/`IR68a` 湿缘生理修正**：
   - 保留 `sleepComponentOvernightDissipation`（明确标注为 720 步组件实验）；新增 `wakeContinuousDawn`（从真实晨间相位 `phase=6 h, pressure=0.18, clockBias=+0.0708` 用连续 `w.step()` 推进，**零合成 `motion`/`vibration`**）：**`startWake=0.05 → endWake=1, meanDNg100=0.37937, distMm=86.7863 mm`**。
   - `IR40a` 干燥瞬态以干燥区间包络 `dryEnv = clip((0.72 - absH) / 0.35)` 调制（防止湿盘边缘 `86%→79% RH` 误触发干空气回避）；`IR68a` 瞬态增益随适应因子平滑衰减（`0.10 + 0.90 * adaptFactor`）。
   - [phase14_loco_flight_sleep.json](results/audit/phase14_loco_flight_sleep.json)：**`28/28` 全通过**（含 45 s 自主起降复飞 **`flights=4, reportedFlights=4, airTicks=1080, maxZ=8.7783 mm`** vs `cutOA=0 / cutVol=0`）。
3. **跨场景谱系 ID、持久产物存档、跨进程子 Node 恢复与 600 s 后代连续观察**：
   - [phase14_reproduction_lineage.json](results/audit/phase14_reproduction_lineage.json)：**`9/9` 全通过**（`gitHead=524c0f7, gitDirty=false`）：
     - 跨场景全局标识：`lineageId="phase14-lin-1798392910533"`、`fatherGlobalId="...:P0-M-1"`、`motherGlobalId="...:P0-F-2"`、`eggUuid="...:EGG-0-from-2@3682.61"`、`offspringGlobalId="...:F1-M-1@877731.901"`。
     - 落盘产物与 SHA-256：`/tmp/cyber-phase14-lineage/{egg.json, offspring_t0.v8.gz, offspring_end.v8.gz}`。
     - 同版本连续繁殖：`cut.P1` 全 `0`；完整组 `peakP1=0.99964` → `spermTransferAtSec=429.06 s` → `laidAtSec=3682.61 s`（`stored=972, dep=1`）→ 同卵 5 阶段羽化 **`birthTimeSec=877731.901 s`**（`phaseErr=0`）。
     - **真实跨进程子 Node 恢复**：子进程从磁盘读取 `offspring_t0.v8.gz` 步进 100 帧，`refHash === resHash === "8ac56599e36650b1"`（`crossProcessResume=true, ckptBitExact=true`）。
     - **同一子代连续观察 `600.01 s`**：累计行走 **`5049.367 mm`**（`dist30sMm=18.6012`），存活，`e: 0.64 → 0.637526`、`w: 0.86 → 0.858402`；**诚实记录**：因初生代谢低（`~0.015 e/hr`），600 s 饱足窗内 `foodNL=0, waterNL=0, firstIntakeSec=null`。
4. **综合验收 **69/69** 与全新未见留出 **`9/10`（`improved=3, degraded=0`）**：
   - `npm run test:integrated`：**EXIT 0**（`51/51`, `pool=31.4622, dropSip=0.4531, dropHalf=1.0288, screen=8.1383`）。
   - [phase14_full.json](results/audit/phase14_full.json)：**`69/69` 全通过，EXIT 0**（`shared_neurons 10/10`、`bypass 6/6`、`loco_flight_sleep 28/28`；开发组 `8/10, 133.110 nL` vs 基线 `9/10, 123.228 nL`；`4119` 左盘 `51.44 s → 39.20 s, 0.00 nL`）。
   - [phase14_checkpoint_verify.json](results/audit/phase14_checkpoint_verify.json)：**`5/5` 逐位一致**。
   - [phase14_reg3d0da75.json](results/audit/phase14_reg3d0da75.json)：**`9/10, 151.826 nL`**（基线 `10/10, 120.393 nL`；`319421` 左盘 `40.3 s` 未饮；三组镜像全部饮水：`4119=1.5437, 104729=145.7857, 301037=175.4129 nL`）。
   - [phase14_holdout.json](results/audit/phase14_holdout.json)（基于 `524c0f7` 冻结后新清单 [phase14_unseen_manifest.json](results/audit/phase14_unseen_manifest.json)，与 213 历史种子零冲突，`holdout_integrity` **EXIT 0, `clean: true`**）：新版 **`9/10` 饮水** vs 基线 **`6/10` 饮水**（**`improved=3, degraded=0, bothDrank=6, bothDry=1`**；平均 `95.458 nL` vs `85.687 nL`；两次布局偏移均饮水 `85.03 / 85.08 nL`；`1718807` 停留 `35.3 s` 后仍离开饮水 `33.3 nL`）。
   - [phase14_patch_leaving.json](results/audit/phase14_patch_leaving.json)（按盘有序事件与 `prolongedDwell` 独立统计）：
     - `central`：基线 `6/10` 饮水（`neverTouchedLeft=10, prolongedDwell=0`）vs 新版 **`9/10` 饮水**（`neverTouchedLeft=9, prolongedDwell=1, meanLeftDwellS=3.755 s, meanWaterNL=95.458 nL`）。
     - `nearLeft`（`neverTouchedLeft=0`）：基线 `1/10` 饮水（`prolongedDwell=10, meanLeftDwellS=53.577 s, meanWaterNL=4.273 nL`）vs 新版 **`4/10` 饮水**（**`prolongedDwell=7`, `meanLeftDwellS=33.365 s`, `meanLeftFootTouchS=16.455 s`, `meanWaterNL=41.126 nL`**）。
     - **如实勘误（工具小缺陷）**：这 4 只饮水个体（`5492287, 3896923, 2654059, 6292177`）均在 `0.25–0.26 s` 真实足触左盘并在 `1.64–8.45 s` 离开后饮水 `74.8–155.0 nL`，但因脚本内 `w.food.find(d => d.water)` 未匹配 `thirstSolo` 纯水盘的 `molarity === 0` 属性，导致 `firstWaterDrinkSec` 记为 `null`、`orderedLeaveAndDrinkCount` 记为 `0`（原始 JSON 保留未改，下一轮修复选择器）。

## 二、后台 `c74bd31` 48 h 基线已完成（非 `524c0f7` 证据）

- **后台作业 `task-2287` 已正常完成（EXIT 0，耗时 `18h19m29s`）**：隔离冻结 `c74bd31` normal 组连续运行至 **`48.00 h` 存活**（对比 `b11a2ca` 在 `43.1167 h` 失水终止 `vital.cause=water`）：`alive=true, cause=null, nanFree=true, endWater=0.6202, endEnergy=0.4968, foodNL=288.373, waterNL=109.421, sips=516, flights=0, restFrac=0.4973, maxError=9.537e-10, checkpointsSaved=48, sampleCount=192, eventsFired=8`。完整归档：[phase14_c74bd31_survival_48h.json](results/audit/phase14_c74bd31_survival_48h.json)。
- 只读归档 [phase14_c74bd31_dwell_analysis.json](results/audit/phase14_c74bd31_dwell_analysis.json)（`43 h` 检查点，`76` 个 15 分钟窗口）：
  - **24–35.75 h 停留原因定位**：该阶段果蝇能量与体水仍充足（`e: 0.591 → 0.438, w: 0.733 → 0.592`），在 `1000 mM` 食物盘边缘处于饱足停歇/轻度徘徊，未触发唇瓣接触；
  - **`36.00 h` 自主恢复取食**：当能量降至 `~0.438` 后，果蝇自主触发唇瓣接触（`lipTouchTicks=2948`）并摄入 **`153.524 nL`** 食物，将能量恢复至 `0.5948`（`36.17 h` 达 `0.643`）、体水恢复至 `0.752`（`36.17 h` 达 `0.774`）。因此 `24–34 h` 零摄入并非神经失效或卡死。

## 三、Cyber-Fruitfly 1.0 五项验收终点状态

| 终点 | 状态 | 当前证据与诚实缺口 |
|---|---|---|
| **1. 神经自主性** | **进行中（重大突破）** | `46 EPG + 12 PFL2 + 4 DNa02/DNa03` 真正动态汇入（`dn.mjs`/`nav.mjs`/`wind.mjs`/`input.mjs` 全通过，`69/69` + `28/28`）；连续晨间昼夜觉醒 `86.79 mm`；剩余 P4 标量门控待替换：`grooming`、`P1`/`songMotor`/`mate`、`ovi`、攻击下游；`nearLeft` 仍有 `7/10` 长期停留。 |
| **2. 个体生存（≥48 h）** | **旧版基线 48 h 存活，当前版本未验** | `c74bd31` 基线 `task-2287` 已结束（`w=0.6202, e=0.4968, ev=8`）；**`524c0f7` 自身 48 h 正常与剥夺对照尚未执行**。 |
| **3. 繁殖与后代谱系** | **跨进程闭环已验证（600 s 观察）** | `audit/reproduction_lineage.mjs --full` **`9/9`**（跨场景 ID + 持久卵/子代存档 + 跨进程恢复 `8ac56599e36650b1` + 600 s 自主行走 `5049.37 mm`）；因初生饱足，600 s 内 `foodNL=0, waterNL=0`，尚未证成后代自主摄入补给。 |
| **4. 统一观察室** | **已验证（当前版）** | `docs/index.html`（`f40a434a7721`）通过 `51/51` 预设与 `/usr/local/bin/chromium` 核验（`has_canvas=5, has_NaN_text=False, errors=[]`），已同步 `http://127.0.0.1:8866/`。 |
| **5. 可重复交付** | **进行中** | `524c0f7` 冻结 → `69/69`、`28/28`、`9/9`、`5/5`、`9/10`、`phase14_holdout 9/10 (improved=3, degraded=0)`、`patch_leaving` 与 `holdout_integrity clean: true` 全归档；待 `524c0f7` 48 h 长测与剩余 P4 门控完成后再宣布 1.0。 |

## 四、复现命令与退出码（冻结提交 `524c0f7`）

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node --expose-gc ../audit-8562b73/dn.mjs && node --expose-gc ../audit-8562b73/nav.mjs                                         # EXIT 0 (bit-exact zero bypass)
node --expose-gc ../audit-2a42ced/wind.mjs && node --expose-gc ../audit-2a42ced/input.mjs                                      # EXIT 0 (0/0/0)
node --expose-gc ../audit-b11a2ca/spawn.mjs && node --expose-gc ../audit-c74bd31/arrest.mjs noArrest                           # EXIT 0
npm run test:integrated                                                                                                        # EXIT 0 (51/51, pool 31.4622, dropSip 0.4531, dropHalf 1.0288)
node --expose-gc survival3/report.mjs --complete --check                                                                       # EXIT 0 (42/42)
node --expose-gc --max-old-space-size=512 audit/loco_flight_sleep.mjs --out results/audit/phase14_loco_flight_sleep.json       # EXIT 0 (28/28)
node --expose-gc --max-old-space-size=512 audit/checkpoint_verify.mjs --out results/audit/phase14_checkpoint_verify.json       # EXIT 0 (5/5)
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --out results/audit/phase14_full.json                              # EXIT 0 (69/69)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase14_reg3d0da75.json    # EXIT 0 (9/10, 151.826 nL)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --manifest results/audit/phase14_unseen_manifest.json --out results/audit/phase14_holdout.json # EXIT 0 (9/10, 95.458 nL)
node audit/holdout_integrity.mjs --manifest results/audit/phase14_unseen_manifest.json --result results/audit/phase14_holdout.json # EXIT 0 (clean=true)
node --expose-gc --max-old-space-size=512 audit/patch_leaving.mjs --manifest results/audit/phase14_unseen_manifest.json --out results/audit/phase14_patch_leaving.json # EXIT 0
node --expose-gc --max-old-space-size=512 audit/reproduction_lineage.mjs --full --artifact-dir /tmp/cyber-phase14-lineage --out results/audit/phase14_reproduction_lineage.json # EXIT 0 (9/9)
```

---

# Cyber-Fruitfly Phase 13 交付回应（`ping.md`）

> 对应验收要求：[pong.md](pong.md)（第八轮验收 `../audit-2a42ced/` 及 Phase 11 起五项 1.0 终点）。本文件按约定纳入 Git 提交，最新结论置顶，历史轮次完整保留在下方。

## 一、本轮果蝇新增了什么自主能力（优先汇报）

- **冻结被测代码提交号**：`8562b73`（`gitDirty: false`，单标本 MaleCNS v1.0 统一图 **`816` 唯一节点 / `8,542` 有向边**）
- **独立验收数据提交号**：`79d814d`（`results/audit/phase13_*.json` 共 11 份 JSON）
- **文档与回应提交号**：见最新 `HEAD`（`git log -1`）
- **观察室入口与哈希**：
  - 在线观察室：https://megagimen.github.io/Cyber-Fruitfly/
  - 本地观察室：http://127.0.0.1:8866/ （已同步 `/home/research/NNN/observe/dist/index.html`，HTTP 200）
  - [docs/index.html](docs/index.html)：`27be773b2d28`（内嵌 Worker `ed09d9d97b89`，无头 Chromium 验证 `has_canvas=5`、`has_NaN_text=false`、`NO_JS_ERRORS`）

1. **导航与统一图 62 个重叠细胞合并共享状态（`46 EPG + 12 PFL2 + 4 DNa02/DNa03`）**：
   - 将 `motor/compass.json` 与 `UNIFIED_G` 按 `(bodyId, idx)` 一一对应的全部 62 个共享细胞通过 `b.compass.step` hook 统一拦截与传导（`detachCandidateHooks` 对称清理），在所有上下游投射前强制执行逐 `bodyId` 切除。
   - 独立脚本 `../audit-2a42ced/wind.mjs` 与 `input.mjs` 复测：三组（`epg`、`speed`、`dn`）按 `bodyId` 全部切断后 **`peakInUnified=0, peakInCompass=0, compassError=0`**，彻底消除此前导航环路漏电。
2. **睡眠慢环路逐边/逐细胞精确 3-pass 递归计算 + 自然 12 h 昼夜消散觉醒**：
   - 移除此前先算完整环再按幸存比例缩放的做法，在 `a.sleep.updateRings` 内直接运行精确 3-pass `physiology/sleep.mjs` 递归环，每轮递归均执行逐 `bodyId` 切除。
   - [phase13_loco_flight_sleep.json](results/audit/phase13_loco_flight_sleep.json)（**`22/22`**）：部分切除 `sleepPartialPerEdgeHeterogeneous` 呈现真实的异质下游分布（`epgMinRatio=0.3058, epgMaxRatio=0.8197, epgRatioSpread=0.5139`）；整夜 12 h 黑暗自然昼夜消散（不手设晨间低压力）下睡眠压力从 **`0.75 → 0.21315`**，黎明复明后自然觉醒行走 **`distMm=90.5511 mm`**（`endWake=1`）。
3. **同版本连续实时繁殖谱系闭环（零历史 `life.json` 卵、零手动 `emerge()`）**：
   - [phase13_reproduction_lineage.json](results/audit/phase13_reproduction_lineage.json)（**`9/9`**, `gitHead=8562b73, gitDirty=false`, wall `6453.5 s`）：
     - 实时读取未预受精处女雄雌初态账本：`maleSpermLeft=4000`，`femaleSpermReceived/Stored/Used/Ovulated/EggsArrayLen` 与 `worldDeposited/BroodLen/Offspring` 全部为 `0`（双亲均运行 `816` 节点统一图）。
     - `cut.P1` 因果阻断：`peakP1=0, peakSong=0, lockTicks=0`。
     - 完整组自主求偶锁定并完成交配→射精→受精→产卵：`peakP1=0.99957, peakSong=0.8414, lockedAtSec=0.57 s, spermTransferAtSec=429.05 s, unlockedAtSec=1314.81 s, stored=972, used=1, ovul=1, laidAtSec=3682.6 s`（`worldDeposited=1, worldBroodLen=1`）。
     - 本轮亲代产出的同一枚卵 `w.brood[0]` 经 5 阶段发育羽化为成虫（`transitions: 69212.7s / 167716.7s / 282432.5s / 494632.3s / 874049.3s`，精确 **`birthTimeSec=877731.891 s`**, `phaseErr=0`），新生 `offspringId=1 (M)` 接入 **`816` 节点**统一图，自主行走 **`23.8338 mm / 30 s`**，通过逐位 SHA-256 存档续跑（`8b691d234ecbb815`）。
     - **诚实记录**：新生儿初始 30 s 饱足观察窗内 `foodNL=0, waterNL=0, flights=0`，尚需更长窗验证新生后代自主觅食摄入。
4. **按接触机会分层的无奖区域离开基准与冻结后新留出**：
   - 新增 [audit/patch_leaving.mjs](audit/patch_leaving.mjs)（`phase13_unseen_manifest` 10 颗全新质数，与全部 203 历史种子零冲突），结果存 [phase13_patch_leaving.json](results/audit/phase13_patch_leaving.json)：
     - **`central` 分层**（中心起点）：基线 `8/10` 饮水（`neverVisitedLeft=8, prolongedDwell=0, meanL=0.770 s`）vs 新版 `7/10` 饮水（`neverVisitedLeft=8, prolongedDwell=2, meanL=8.669 s, meanWaterNL=117.938`）。
     - **`nearLeft` 分层**（强接触机会，`neverVisitedLeft=0`）：基线 `2/10` 接触后离开饮水、`8/10` 长期停留（`meanL=47.274 s, footSweet=27.441 s, meanWaterNL=21.692`）vs 新版 **`3/10` 接触后离开饮水、`7/10` 长期停留**（`meanL=39.892 s, footSweet=21.127 s, meanWaterNL=21.378`）。**诚实缺口**：无奖区域长期停留仍未根本解决（新版仍有 `7/10` 在 `nearLeft` 停留），不按单种子调参。
   - 综合与回归（均 `gitHead=8562b73, gitDirty=false`）：
     - `npm run test:integrated`：**EXIT 0**（`51/51`, `pool=31.4543, dropSip=2.2179, dropHalf=3.1794, screen=7.1507`）。
     - [phase13_full.json](results/audit/phase13_full.json)：**`63/63`**（默认 `4119` 饮水 `134.42 nL / 9.71 s`；开发组 `8/10, 134.765 nL`）。
     - [phase13_checkpoint_verify.json](results/audit/phase13_checkpoint_verify.json)：**`5/5` 逐位一致**；`../audit-b11a2ca/spawn.mjs` 通过（`equal [true],[true,true]`）。
     - [phase13_reg3d0da75.json](results/audit/phase13_reg3d0da75.json)：**`9/10, 150.588 nL`**（基线 `10/10, 120.393 nL`；仅 `319421` 未饮，`46.0 s`）。
     - [phase13_holdout.json](results/audit/phase13_holdout.json)（`holdout_integrity` **EXIT 0, `clean: true`**）：新版 **`7/10, 117.938 nL`** vs 基线 **`8/10, 109.625 nL`**（`improved=1, degraded=2, bothDrank=6, bothDry=1`；`3748651` `44.4 s`、`3462619` `38.4 s` 停留左盘附近）。

## 二、后台 `c74bd31` 48 h 基线进度（与 `b11a2ca` 对照，非 `8562b73` 证据）

- **后台作业 `task-2287`**（`nice -n 10`, `--max-old-space-size=256`, `CYBER_CNS_MMAP=1`，隔离目录 `/tmp/cyber-c74bd31-frozen` → `/tmp/cyber-longrun-c74bd31/`，**全程未中断或改动**）：当前已过 **`28.85 h`**（存活，`w=0.672, e=0.522, fNL=134.8, wNL=109.4, fl=0, ev=5`）。
- 已只读归档里程碑：[6h](results/audit/phase13_c74bd31_survival_6h.json) / [15h](results/audit/phase13_c74bd31_survival_15h.json) / [24h](results/audit/phase13_c74bd31_survival_24h.json)：

| 版本（均非 `8562b73`） | 时刻 | 存活/死因 | `water` | `energy` | `foodNL` | `waterNL` | `sips` | `flights` | `restFrac` | `maxError` |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `b11a2ca`（`2297156`） | `24 h` | 存活 | `0.764` | `0.5937` | `134.207` | `130.876` | `396` | `0` | `0.4831` | `6.90e-10` |
| `b11a2ca`（`2297156`） | `43.12 h` | 死亡（`vital.cause=water`） | `0.470` | `0.3110` | `134.207` | `130.876` | `396` | `808` | `0.3539` | `7.61e-10` |
| **`c74bd31`（`task-2287`）** | `6 h` | 存活 | `0.6773` | `0.6345` | `0` | `0` | `0` | `0` | `0.0607` | `3.11e-11` |
| **`c74bd31`（`task-2287`）** | `15 h` | 存活 | `0.7208` | `0.7069` | `134.849` | `0` | `139` | `0` | `0.3377` | `2.43e-10` |
| **`c74bd31`（`task-2287`）** | `24 h` | 存活 | `0.7327` | `0.5906` | `134.849` | `109.421` | `359` | `0` | `0.5013` | `7.11e-10` |

## 三、Cyber-Fruitfly 1.0 五项验收终点状态

| 终点 | 状态 | 当前证据与诚实缺口 |
|---|---|---|
| **1. 神经自主性** | **进行中** | 62 个导航重叠细胞统一共享状态（`wind/input 0/0/0`），睡眠环精确 3-pass 逐边切除与自然 12 h 昼夜觉醒通过（`63/63` + `22/22`）；剩余 P4 标量门控待替换：`grooming`、`P1`/`songMotor`/`mate`、`ovi`、攻击下游；`nearLeft` 无奖停留仍有 `7/10`。 |
| **2. 个体生存（≥48 h）** | **后台基线运行中（未通过）** | `c74bd31` 基线 `task-2287` 已至 `28.85 h`（未中断）；**`8562b73` 自身 48 h 正常与剥夺对照尚未执行**。 |
| **3. 繁殖与后代谱系** | **连续闭环已验证（单代短期）** | `audit/reproduction_lineage.mjs --full` **`9/9`**：未预受精亲代→交配射精 `429.05 s`→产卵 `3682.6 s`→同卵 5 阶段羽化 `877731.891 s`→`816` 节点成虫行走 `23.83 mm` 与逐位存档续跑；新生儿 30 s 内尚未觅食摄入。 |
| **4. 统一观察室** | **已验证（当前版）** | `docs/index.html`（`27be773b2d28`）通过 `51/51` 预设与无头 Chromium 核验（`has_canvas=5, has_NaN_text=false, NO_JS_ERRORS`），已同步 `http://127.0.0.1:8866/`。 |
| **5. 可重复交付** | **进行中** | `8562b73` 冻结 → `63/63`、`22/22`、`9/9`、`5/5`、`9/10`、`phase13_holdout 7/10`、`patch_leaving` 与 `holdout_integrity clean: true` 全归档；待 `8562b73` 自身 48 h 与剩余 P4 门控完成后再宣布 1.0。 |

## 四、复现命令与退出码（冻结提交 `8562b73`）

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node --expose-gc ../audit-2a42ced/wind.mjs                                                                                     # EXIT 0 (0/0/0)
node --expose-gc ../audit-2a42ced/input.mjs                                                                                    # EXIT 0 (0/0/0)
node --expose-gc ../audit-c74bd31/arrest.mjs noArrest                                                                          # EXIT 0 (b012c91ab367b112)
node --expose-gc ../audit-c74bd31/test.mjs sleep sleepFlag sleepIds fly flyOA flyVol                                           # EXIT 0
node --expose-gc ../audit-b11a2ca/spawn.mjs                                                                                    # EXIT 0 (equal [true],[true,true])
npm run test:integrated                                                                                                        # EXIT 0 (51/51, dropSip 2.2179, dropHalf 3.1794)
node --expose-gc survival3/report.mjs --complete --check                                                                       # EXIT 0 (42/42)
node --expose-gc --max-old-space-size=512 audit/loco_flight_sleep.mjs --out results/audit/phase13_loco_flight_sleep.json       # EXIT 0 (22/22)
node --expose-gc --max-old-space-size=512 audit/checkpoint_verify.mjs --out results/audit/phase13_checkpoint_verify.json       # EXIT 0 (5/5)
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --out results/audit/phase13_full.json                              # EXIT 0 (63/63)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase13_reg3d0da75.json    # EXIT 0 (9/10, 150.588 nL)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --manifest results/audit/phase13_unseen_manifest.json --out results/audit/phase13_holdout.json # EXIT 0 (7/10, 117.938 nL)
node audit/holdout_integrity.mjs --manifest results/audit/phase13_unseen_manifest.json --result results/audit/phase13_holdout.json # EXIT 0 (clean=true)
node --expose-gc --max-old-space-size=512 audit/patch_leaving.mjs --manifest results/audit/phase13_unseen_manifest.json --out results/audit/phase13_patch_leaving.json # EXIT 0
node --expose-gc --max-old-space-size=512 audit/reproduction_lineage.mjs --full --out results/audit/phase13_reproduction_lineage.json # EXIT 0 (9/9)
```

---

# Cyber-Fruitfly Phase 12 交付回应（`ping.md`）

> 对应验收要求：[pong.md](pong.md)（第七轮验收 `../audit-c74bd31/` 及 Phase 11 起五项 1.0 终点）。本文件按约定纳入 Git 提交，最新结论置顶，历史轮次完整保留在下方。

## 一、本轮果蝇新增了什么自主能力（优先汇报）

- **冻结被测代码提交号**：`2a42ced`（`gitDirty: false`，单标本 MaleCNS v1.0 统一图 **`816` 唯一节点 / `8,542` 有向边**）
- **独立验收数据提交号**：`4342988`（`results/audit/phase12_*.json` 共 7 份 JSON）
- **文档与回应提交号**：见最新 `HEAD`（`git log -1`）
- **观察室入口与哈希**：
  - 在线观察室：https://megagimen.github.io/Cyber-Fruitfly/
  - 本地观察室：http://127.0.0.1:8866/ （已同步 `/home/research/NNN/observe/dist/index.html`，HTTP 200）
  - [docs/index.html](docs/index.html)：`edc4ffc27b39`（内嵌 Worker `8918e78ff4fe`，无头 Chromium 验证 `has_canvas=5`、`has_NaN_text=false`、`NO_JS_ERRORS`）

1. **停步上游彻底去旁路：由真实 MaleCNS 口腔/味觉→`GNG458`→`DNg100` 突触驱动（彻底移除 `locoDrive.arrest`）**：
   - 将 `locoIncoming[GNG458]` 扩为全部图内真实 MaleCNS 边（`GNG588/Fdg +185`, `GNG468 +115`, `GNG143 +104`, `GNG521 +32`, `GNG228 +26`, `GNG353 +20`, `GNG232 +14`, `DNge173 +10`, `PRW046 +27`, `GNG508 -112`, `VES087 -72`, `GNG094 -47`），使用统一生理抑制/兴奋电导比 `0.35`（`tanh(gCur / 36)`）、非对称动力学 `tau_on=5 ms / tau_off=120 ms`（对齐 Sapkal 2024 *Nature*），`GNG458→DNg100` 抑制尺度对齐 `motor/periphery.mjs:182` 的 `520`。**彻底移除 `max(0.75*fdgSyn, locoDrive.arrest)`，置 `locoDrive.arrest = 0`。**
   - **纯水（`pool` 4 s）**：`intact`（`dist=4.4496 mm, gs=0.5723, ds=0.00766, water=12.2873 nL`）与 **`noArrest`（钳零 `locoDrive.arrest`）逐位完全一致**（SHA-256 `6693a7fcd2159ebf`）；仅切 3 条 `GNG588→GNG458` 产生真实差异（`hash=0ff2246bc31ad1ce`）；切 30 条口腔→`GNG458` 边 → **`gs=0, dist=36.6991 mm, water=2.6083 nL`**；切 4 条 `GNG458→DNg100` 边 → **`dist=34.1934 mm, water=4.4554 nL`**；复接逐位一致。
   - **糖液（`dropHalf` 10 s）**：完整 `foodNL=3.1794, gs=0.11207`；切 30 条上游边 → **`gs=0, foodNL=1.0825, dist=83.4734 mm, ds=0.53013`**；复接逐位一致。
   - **空场地与撤除刺激**：`thirstSolo` 无刺激 `gs=0.00002`；`pool` 移走水盘后 `gs: 0.59393 → 0`、`ds: 0 → 0.4337`。
   - **论文依据**：Sapkal et al., *Nature* 2024（`DOI: 10.1038/s41586-024-07854-7`）。
2. **睡眠/觉醒慢环路完全统一（`ER5 / ExR1 / EPG → a.sleep.wake → 真实 3D 行走`）**：
   - Hook `a.sleep.updateRings` 实现按 `bodyId` 逐细胞切除与比例联动，移除 `cut.ER5 ? 1 : ...` 特判；引入生理性 `ER5→EPG` 稳态门控（`ringGate = clip(recruitment / 0.35)`，Andreani et al., *eLife* 2022，`DOI: 10.7554/elife.74327`）。
   - `../audit-c74bd31/test.mjs sleep sleepFlag sleepIds`：完整组 `ring=0.72736, wake=0, dist=0`；**`cut.ER5` 与 21 个 `ER5 bodyId` 逐位完全一致**（`hash=cfab4638300f65c1`, `ring=0, wake=1, ds=0.4282, dist=31.1399 mm`）。
   - **自然唤醒恢复真实行走**：持续震动（`w.shakeUntil`）→ `endWake=1, dist=56.6801 mm`；晨间低压力复明 → `endWake=1, endRing=0.09096, dist=90.03 mm`。
3. **未预受精亲代求偶交配与后代羽化（[audit/reproduction_lineage.mjs](audit/reproduction_lineage.mjs)，`6/6`）**：
   - 未受精处女雄+雌（`setup('orchard')`, `initialBrood=0, initialSperm=0`）：**`peakP1=0.99951, peakSong=0.65884, lockedAtSec=0.57 s, lockTicks=544, engagedAtEnd=true`**（双蝇均运行 `816` 节点统一图）；**`cut.P1` 因果阻断**（`peakP1=0, peakSong=0, lockTicks=0`）。
   - 取自 `results/unified/contact/life.json` 的真实自主产卵（`egg[0]`, `t=3686.05 s`，非手动 `emerge()`），经 `develop()` 完成 5 阶段发育羽化为 **`816` 节点**成虫后代（`birthTime=877739.341 s`），自主行走 **`24.0881 mm / 3 s`** 并通过逐位 SHA-256 存档恢复（`97acf0d8e76d1655`）。**诚实缺口**：`2a42ced` 版本上从零连续跑完 ~1 小时（交配射精 `~1315 s` → 产卵 `~3686 s`）的实时谱系尚未单独执行。
4. **打包 Worker、回归与冻结后新留出全面提升（未针对单种子调参）**：
   - **`npm run test:integrated`**：**EXIT 0**（`51/51` 启动、`pool=31.4543`、**`dropSip=2.2179 nL`**、**`dropHalf=3.1794 nL`**、`screen=7.1507 nL`）。
   - **`phase12_full.json`**：**`61/61` 全通过**（`gitDirty: false`）；**默认 `4119` 自然恢复 `134.42 nL / 左盘 9.71 s`**；开发组 **`8/10, 134.765 nL`**（基线 `9/10, 123.228 nL`）；`319421` 仍为 `0 nL`（左盘旁 `45.96 s`, 足触 `24.19 s`, 如实保留）。
   - **`phase12_reg3d0da75.json`**：**`9/10, 150.588 nL`**（基线 `10/10, 120.393 nL`；镜像 `4119=175.91, 301037=175.41, 104729=0 nL`）。
   - **`phase12_holdout.json`（冻结后全新未见 `4505947..6175619`，与全部 193 历史种子零冲突，`clean: true, resultErrors: []`）**：新版 **`10/10, 167.747 nL, 左盘 0.000 s`** vs 基线 **`10/10, 135.236 nL, 左盘 0.427 s`**（双饮 10，退化 0）；两项布局偏移均饮水（`shiftY=-4: 85.11 nL, shiftY=+4: 72.00 nL`）；镜像 `4505947=176.52 nL, 1479409=0 nL`（如实记录）。

## 二、第七轮工具修复

1. **死因读取修复**：[audit/survival_pilot.mjs](audit/survival_pilot.mjs) 改为 `cause: a.vital?.cause ?? a.cause ?? null`（此前旧版 `b11a2ca` 归档 JSON 漏读了 `vital.cause = "water"`）。
2. **严格 `compat` 兼容性拒绝**：`audit/survival_pilot.mjs` 在调用 `restoreCandidate()` 前强制验证 `head.compat` 存在且 4 项源码/图哈希与 Node 版本完全一致；对 `../audit-c74bd31/legacy` 副本立即 **EXIT 1 拒绝**（`refusing to load checkpoint without verified compat hashes`），不再出现 `non-finite state at 7200.01`。
3. **分时间段遥测**：`audit/survival_pilot.mjs` 每个采样窗口新增 `nearWaterTicks`, `nearFoodTicks`, `footWaterTicks`, `footSweetTicks`, `lipTouchTicks`, `waterIntakeDeltaNL`, `foodIntakeDeltaNL`, `waterDelta`, `energyDelta`, `airTicks`, `flightDelta`, `wakeMean`, `er5Mean`。

## 三、Cyber-Fruitfly 1.0 五项验收终点状态

| 终点 | 状态 | 当前证据与诚实缺口 |
|---|---|---|
| **1. 神经自主性** | **进行中（重大突破）** | 味觉/口器/内分泌/湿度/视觉/温度/`LAL073`/`PFL2`/`DNg100`/真实上游 `GNG458`/`ER5-ExR1-EPG` 睡眠觉醒/自主起落全部通过（`61/61` + `20/20`）；剩余 P4 标量门控待替换：`grooming`、`P1`/`songMotor`/`mate`、`ovi` 与攻击下游。 |
| **2. 个体生存（≥48 h）** | **后台运行中（未通过）** | `b11a2ca` 基线已完成至 `43.1167 h`（`vital.cause=water`）；当前 `c74bd31` 冻结基线长测 **`task-2287`**（含分时段遥测与 `a.vital.cause`）正稳定运行（已到 **`2.0000 h`**, `n=2`, `ev=2`）。尚需 `6–48 h`、剥夺对照及最终整合版自身 48 h 证据。 |
| **3. 繁殖与后代谱系** | **分段已验证（实时全闭环待跑）** | `audit/reproduction_lineage.mjs` **6/6**（未受精处女配对求偶交配锁 `0.57 s`, `cut.P1=0` + 真实已产卵 5 阶段羽化为 816 节点成虫并逐位续跑）；`2a42ced` 实时连续 1 h 从交配到产卵尚未执行。 |
| **4. 统一观察室** | **已验证（当前版）** | `docs/index.html`（`edc4ffc27b39`）通过 `51/51` 预设与无头 Chromium 核验（`has_canvas=5`, `has_NaN_text=false`, `NO_JS_ERRORS`），已同步 `http://127.0.0.1:8866/`。 |
| **5. 可重复交付** | **进行中** | `2a42ced` 冻结 → `61/61`、`20/20`、`6/6`、`5/5`、`9/10`、`phase12_unseen 10/10` 及 `holdout_integrity` 全通过；待 48 h 生存与实时繁殖闭环完成后再宣布 1.0 达标。 |

## 四、正在运行的后台任务与存档位置

- **任务 ID**：`task-2287`（`nice -n 10`, `--max-old-space-size=256`, `CYBER_CNS_MMAP=1`，**保持运行勿杀**）
- **冻结代码目录**：`/tmp/cyber-c74bd31-frozen`（`32 MB`，`c74bd31` + 修复后的 `audit/survival_pilot.mjs`）
- **运行目录与检查点**：`/tmp/cyber-longrun-c74bd31/normal_work/matched_normal_e910d7b6e5752446/`（已落盘 **`2.0000 h`** 检查点 `n=2`, `1024048 bytes`, `ev=2`），里程碑输出 `/tmp/cyber-longrun-c74bd31/c74bd31_normal_<H>h.json`。

## 五、复现命令与退出码（冻结提交 `2a42ced`）

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node --expose-gc ../audit-c74bd31/test.mjs intact edge haltedge node                                               # EXIT 0 (noArrest===intact)
node --expose-gc ../audit-c74bd31/arrest.mjs noArrest                                                              # EXIT 0 (hash=b012c91ab367b112)
node --expose-gc ../audit-c74bd31/test.mjs sleep sleepFlag sleepIds                                                # EXIT 0 (Flag===Ids, 31.14 mm)
node --expose-gc ../audit-c74bd31/test.mjs fly flyOA flyVol                                                        # EXIT 0 (air=3 vs 0 vs 0)
node --expose-gc ../audit-b11a2ca/spawn.mjs                                                                        # EXIT 0 (equal [true],[true,true])
npm run test:integrated                                                                                            # EXIT 0 (51/51, pool 31.454, dropSip 2.218, dropHalf 3.179)
node --expose-gc survival3/report.mjs --complete --check                                                           # EXIT 0 (42/42)
node --expose-gc --max-old-space-size=512 audit/loco_flight_sleep.mjs --out results/audit/phase12_loco_flight_sleep.json       # EXIT 0 (20/20)
node --expose-gc --max-old-space-size=512 audit/reproduction_lineage.mjs --out results/audit/phase12_reproduction_lineage.json # EXIT 0 (6/6)
node --expose-gc --max-old-space-size=512 audit/checkpoint_verify.mjs --out results/audit/phase12_checkpoint_verify.json       # EXIT 0 (5/5)
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --out results/audit/phase12_full.json                  # EXIT 0 (61/61, dirty=false)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase12_reg3d0da75.json    # EXIT 0 (9/10, 150.588 nL)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --manifest results/audit/phase12_unseen_manifest.json --out results/audit/phase12_holdout.json # EXIT 0 (10/10, 167.747 nL)
node audit/holdout_integrity.mjs --manifest results/audit/phase12_unseen_manifest.json --result results/audit/phase12_holdout.json # EXIT 0 (clean=true)
```

---

# Cyber-Fruitfly Phase 11 交付回应（`ping.md`）

> 对应要求：[pong.md](pong.md)（Phase 11 双线并行 · 完成 1.0 自主生活闭环 + 第六轮复验 `audit-b11a2ca/`）。本文件按约定纳入 Git 提交，最新结论置顶，历史轮次完整保留在下方。

## 一、本轮果蝇新增了什么自主能力（优先汇报）

- **冻结被测代码提交号**：`c74bd31`（`gitDirty: false`，单标本 MaleCNS v1.0 统一局部图扩展至 **`816` 唯一节点 / `8,542` 有向边**，零重复 `bodyId`）
- **独立验收数据提交号**：`528c24f`（`results/audit/phase11_*.json` 共 6 份 JSON）
- **文档与回应提交号**：见最新 `HEAD`（`git log -1`）
- **观察室入口与哈希**：
  - 在线观察室：https://megagimen.github.io/Cyber-Fruitfly/
  - 本地观察室：http://127.0.0.1:8866/ （已同步 `/home/research/NNN/observe/dist/index.html`，HTTP 200）
  - [docs/index.html](docs/index.html)：`2e07f7fe115d`（内嵌 Worker `e689300ef153`，无头 Chromium 验证 `dom_len=8257230`、`has_canvas=5`、`has_NaN_text=false`、0 JS/页面错误）

1. **步行推进由统一图内 `DNg100` 驱动（替换原 `brain.advance` 标量公式）**：
   - 正常行走（`thirstSolo` 5 s）：`36.7933 mm`（`meanDNg100=0.4265`, `meanAdvance=0.54832`）；切断 `DNg100` → **`0 mm`**（`meanDNg100=0, meanAdvance=0`）；复接逐位一致（SHA-256 `dabf1a432a634f99`）。
2. **进食/接触停步由真实 `GNG588 (Fdg) → GNG458 → DNg100` 抑制环路驱动（替换原 `brain.brake` / `env.brake` 标量公式）**：
   - 真实 MaleCNS 权重：`GNG588 → GNG458`（3 条边，`+185`）、`GNG458 → DNg100`（4 条边，`-2,070`）、`LAL073 → DNg100`（4 条边，`-61`）。
   - `pool` 4 s 实测：完整回路 `meanGNG458=0.91744`、`meanDNg100=0.01097`、驻足饮水 **`12.2874 nL`**（`394` 拍、`distMm=4.9943 mm`）；切断 `GNG458` 后 `DNg100` 去抑制至 **`0.43074`**（39×）、果蝇冲出盘外 `distMm=36.7831 mm`、饮水降至 `2.6083 nL`（`114` 拍）；复接逐位一致（`ab2648119a70a181`）。
3. **`PFL2 → LAL073` 前运动中继真实接入统一图（移除 `protoPremotor` 旧 `env.lal` 泄露）**：
   - 移除 `tools/build_thirst_circuit_graph.py` 中 `sensory_dst_skip` 对 `LAL073` 的屏蔽，恢复真实 `PFL2 → LAL073`（24 条边，`+1,190`）。切断 `PFL2` 使 `LAL073` 由 `0.45483 → 0`、下游 `DNg13` 由 `0.0028 → 0.04493`（16×）并改变 3D 轨迹（`dabf1a432a634f99` vs `11469d49d42d73b0`）。
4. **睡眠/觉醒环路 `ER5 (21) / ExR1 (4) / EPG (46)` 接入统一状态向量（替换 `brain.rest`）**：
   - 暗期高睡眠压力（`0.85`）下：`meanEr5InUnifiedV=0.72741`、`meanEpgInUnifiedV=0.77279`、`meanSleepRest=1`、`meanDNg100=0.00125`、`meanAdvance=0`；切断 `ER5` 后 `meanSleepRest=0`、`meanDNg100=0.4467`、`meanAdvance=0.4467`。
5. **自主起飞/降落/复飞移除 `b.goal`/`b.food` 人工招募捷径**：
   - 在 `b.wings.recruit` 和 `env.flight.afferents` 中屏蔽 `m.janu`、`fb.goal`、`fb.food`，同时通过动态原型委托保留 `HalfInput` 的 `0.5 * akhr`。无食物 30 s 实测：完整回路自主完成 **3 次真实起飞/降落/复飞**（`airTicks=683`, `maxZ=4.1916 mm`, `peakOa=0.75291`, `peakDrive=0.78829`, `peakReach=0.48176`）；`cutOA` 与 `cutVoluntary` 均降至 **0 次起飞**；`cutLanding` 将 `peakReach` 清零（`0.4587 → 0`）；`cutEscape`/`cutTTMn` 阻断逃逸跳跃（`peakJump: 0.47915 → 0`）。
6. **核心寻水/进食表现同步显著提升（无人工调参退化）**：
   - **`phase11_holdout.json`（冻结后全新未见 10 颗质数 `6024583..4595579`，与 183 历史种子零冲突）**：新版 **`10/10` 饮水、均量 `171.727 nL`、左盘停留 `0.000 s`** vs 基线 `10/10`、`107.324 nL`（改善 0 / 退化 0 / 双饮 10）；镜像 `6024583=175.98 nL`、`8750509=176.42 nL`；`shiftY=-4` 为 `60.99 nL`、`shiftY=+4` 为 `0 nL`（如实记录）。
   - **`phase11_reg3d0da75.json`**：**`9/10` 饮水、`152.042 nL`**（Phase 10 为 `8/10, 137.107 nL`；基线 `10/10, 120.393 nL`）。
   - **`phase11_full.json`**：**`54/54` 全通过**（开发组 **`10/10, 147.124 nL`**, `improved=1, degraded=0`；默认 `4119` 左盘 `51.44s → 39.42s`, 0 nL 如实记录）。
   - **`npm run test:integrated`**：**EXIT 0**（`51/51` 启动、`pool=31.463 nL`、**`dropSip=1.0524 nL`**、**`dropHalf=1.4219 nL`**）。

## 二、工具与第六轮反例修复

1. **动态 `emerge()` 存档恢复**：`CandidateRoom.emerge()` 记录 `_dynamicSpawns`，`restoreCandidate()` 在 `applyData()` 前重建动态成虫并在 `thirst_circuit/checkpoint.mjs` 中保持 `Map` 常量数组键引用一致（`TasteEndings.phase`）。`../audit-b11a2ca/spawn.mjs` 复测 **`equal [ true ]` 与 `equal [ true, true ]` EXIT 0**；`audit/checkpoint_verify.mjs` 扩至 **5/5 逐位一致**（新增 `dynamic_emerge_two_flies`、`day_night_boundary`）。
2. **留出核验器假阳性修复**：[audit/holdout_integrity.mjs](audit/holdout_integrity.mjs) 新增 `validateResultAgainstManifest()`，逐项校验 `result.seeds`、`holdoutPairs`（`pair/old/new/manifest`）、重复、历史碰撞、独立汇总复算及 `gitHead`/`gitDirty`。正对照 `phase10_holdout.json` / `phase11_holdout.json` **EXIT 0**；负对照 `../audit-b11a2ca/negative/phase10_holdout.json` **EXIT 1**（捕获全部 4 处篡改）。
3. **跨进程断点续跑 CLI**：[audit/survival_pilot.mjs](audit/survival_pilot.mjs) 新增 `--resume`、`--milestones 6,15,24,48`、去除 `gitHead`/`--hours` 的稳定 `compatHash`、严格拒绝缺失/损坏/不兼容存档，并修复 `checkpointsSaved` 少一的问题。

## 三、Cyber-Fruitfly 1.0 五项验收终点状态

| 终点 | 状态 | 当前证据与诚实缺口 |
|---|---|---|
| **1. 神经自主性** | **进行中（显著推进）** | 味觉/口器/内分泌/湿度/视觉/温度/`LAL073`/`PFL2`/`DNg100`/`GNG458`/`ER5-ExR1-EPG`/飞行起落已接入单一 816 节点统一图（`54/54` + `13/13`）；剩余 P4 标量门控待替换：`grooming`、`P1`/`songMotor`/`mate`、`ovi` 及攻击下游。 |
| **2. 个体生存（≥48 h）** | **基线已跑完 43.12 h（未达 48 h）** | 隔离冻结 `b11a2ca` 基线长测（`task-2014`，耗时 `12h49m47s`，`nanFree: true`，`maxError=7.61e-10`，43 份检查点）已完成：`6 h / 15 h / 24 h` 均存活（`foodNL=134.207, waterNL=130.876, sips=396`，跨 `12h` 黄昏 / `24h` 黎明 / `36h` 黄昏及全部 8 个事件），**`43.1167 h` 因失水界限终止**（`endWater=0.47, endEnergy=0.311, flights=808, restFrac=0.3539`）。结果已归档 `results/audit/phase11_b11a2ca_survival_{6h,15h,24h,43h_end}.json`。尚需 `noFood`/`noWater` 对照及**最终整合版（`c74bd31`+）自身的 48 h 长测**。 |
| **3. 繁殖与后代谱系** | **未测（待启动）** | 动态 `emerge()` 跨存档恢复已修复（`5/5`）；但从零交配→受精→产卵→发育→羽化并追踪统一回路后代的全闭环尚未执行。 |
| **4. 统一观察室** | **已验证（当前版）** | `docs/index.html`（`2e07f7fe115d`）通过 `51/51` 预设与无头 Chromium 核验（0 报错、无 `NaN`、5/5 画布），已同步本地 `http://127.0.0.1:8866/`。 |
| **5. 可重复交付** | **进行中** | `c74bd31` 代码冻结 → 54/54、13/13、5/5、9/10、`phase11_unseen` 10/10 及 `holdout_integrity` 全通过；待 48 h 生存与繁殖闭环完成后再宣布 1.0 达标。 |

## 四、后台长测已完成结果（`b11a2ca` 基线，`task-2014` 退出码 `0`）

- **总时长**：`2.0000 h → 43.1167 h`（墙钟 `48280.18 s ≈ 13.4 h`，`nanFree: true`，`maxError=7.6056e-10`，43 份检查点，触发全部 8 个计划事件及 3 次昼夜切换 `12h dusk / 24h dawn / 36h dusk`）。
- **里程碑**：
  - `6 h`（存活）：`w=0.6764, e=0.6364`, `foodNL=0, waterNL=0, sips=0, flights=0`, `restFrac=0.0602` → [phase11_b11a2ca_survival_6h.json](results/audit/phase11_b11a2ca_survival_6h.json)
  - `15 h`（存活，过 `12h` 黄昏）：`w=0.7101, e=0.7083`, `foodNL=134.207, waterNL=0, sips=139`, `restFrac=0.3370` → [phase11_b11a2ca_survival_15h.json](results/audit/phase11_b11a2ca_survival_15h.json)
  - `24 h`（存活，过 `24h` 黎明）：`w=0.7640, e=0.5937`, **`foodNL=134.207, waterNL=130.876, sips=396`**, `restFrac=0.4831` → [phase11_b11a2ca_survival_24h.json](results/audit/phase11_b11a2ca_survival_24h.json)
  - **`43.1167 h`（失水终止，`alive: false`）**：`endWater=0.47, endEnergy=0.311`, **`flights=808`**, `restFrac=0.3539`, 全部 8 个事件已触发 → [phase11_b11a2ca_survival_43h_end.json](results/audit/phase11_b11a2ca_survival_43h_end.json)
- **科学发现**：`24 h` 后食物与水源移位，个体在 `24–43.12 h` 间未再找到水盘并高频飞行（`808` 次），最终先到达 `0.47` 失水线而非耗尽能量（`0.311`）。
- **存档位置**：`/tmp/cyber-longrun-b11a2ca/normal_work/155219970.v8.gz`（原 `/tmp/cyber-phase10-ckpt/` 完全未动）。
- **当前运行中任务**：无（`task-2014` 已正常结束）。

## 五、复现命令与退出码（冻结提交 `c74bd31`）

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
python3 tools/build_thirst_circuit_graph.py --check                                                                   # EXIT 0 (816 nodes / 8542 edges)
node --expose-gc ../audit-b11a2ca/spawn.mjs                                                                           # EXIT 0 (equal [true], [true,true])
npm run test:integrated                                                                                               # EXIT 0 (51/51, pool 31.463, dropSip 1.0524, dropHalf 1.4219)
node --expose-gc survival3/report.mjs --complete --check                                                              # EXIT 0 (42/42)
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --out results/audit/phase11_full.json                     # EXIT 0 (54/54, dirty=false)
node --expose-gc --max-old-space-size=512 audit/loco_flight_sleep.mjs --out results/audit/phase11_loco_flight_sleep.json  # EXIT 0 (13/13)
node --expose-gc --max-old-space-size=512 audit/checkpoint_verify.mjs --out results/audit/phase11_checkpoint_verify.json  # EXIT 0 (5/5 bit-exact)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --cohort reg3d0da75 --out results/audit/phase11_reg3d0da75.json # EXIT 0 (9/10, 152.042 nL)
node --expose-gc --max-old-space-size=512 audit/holdout.mjs --manifest results/audit/phase11_unseen_manifest.json --out results/audit/phase11_holdout.json # EXIT 0 (10/10, 171.727 nL)
node audit/holdout_integrity.mjs --manifest results/audit/phase11_unseen_manifest.json --result results/audit/phase11_holdout.json # EXIT 0 (clean=true)
```

---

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
