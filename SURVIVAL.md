# 15CF · `test15ce`（`db0adcb`）兼容续跑至 `1800 s`（`normal`）与 `900 s`（`noFood` / `noWater`）

- 180 s 备份于 `/home/research/NNN/phase15/test15ce-180s-bak`，`normal` 900 s 备份于 `/home/research/NNN/phase15/test15ce-900s-normal-bak`；清单见 [phase15cf_inventory.json](results/audit/phase15cf_inventory.json)：
  - `normal`（[900 s](results/audit/phase15cf_survival_900s_normal.json) → [1800 s](results/audit/phase15cf_survival_1800s_normal.json)）：`0.50 h` 存活、无 NaN、8 餐 `714.321 nL`（`625 sips`）、纯水 `0`、`w=1.0, e=1.0`、`peakOverflow: 0 → 148.08 → 365.25 nL`、`peakStorageNL=66.26 nL < 200 nL` Piezo 阈值、`maxError=1.84e-11`。
  - `noFood`（[900 s](results/audit/phase15cf_survival_900s_noFood.json)）：`0.25 h` 存活、0 餐 `0 nL`、纯水 `0`、`w: 0.7563→0.7498`、`e: 0.7142→0.7109`、`overflow=0`、`maxError=1.31e-11`。
  - `noWater`（[900 s](results/audit/phase15cf_survival_900s_noWater.json)）：`0.25 h` 存活、6 餐 `477.492 nL`（`418 sips`）、纯水 `0`、`w=1.0, e=1.0`、`overflow=131.32 nL`、`maxError=3.21e-11`。
- 三组均已触发 `600 s` 灰尘事件并通过隔离副本恢复 `+0.36 s`；全程亮期、零飞行、零纯水，且新版 `db0adcb` 同样复现满态糖液过量与体水溢出。尚无同版 48 小时与昼夜切换验证。

# 15CE · 新版 `test15ce`（`db0adcb`）独立 180 秒生存与剥夺对照

- 独立目录 `/home/research/NNN/phase15/test15ce`（未触碰 `test15cc`），结果见 [phase15ce_survival_180s.json](results/audit/phase15ce_survival_180s.json) 与 [phase15ce_inventory_180s.json](results/audit/phase15ce_inventory_180s.json)：
  - `normal`：`0.05 h` 存活，2 餐 `130.903 nL`，纯水 `0`，`w: 0.7563→0.8133`，`e: 0.7142→0.7661`，`maxError=1.53e-11`。
  - `noFood`：`0.05 h` 存活，0 餐 `0 nL`，纯水 `0`，`w: 0.7563→0.7550`，`e: 0.7142→0.7136`，`maxError=3.62e-12`。
  - `noWater`：`0.05 h` 存活，2 餐 `140.788 nL`，纯水 `0`，`w: 0.7563→0.8178`，`e: 0.7142→0.7705`，`maxError=1.57e-11`。
- 三组副本均已验证从 `180 s` 恢复续跑至 `180.36 s` 无错误；只读检查 `test15cc` `900 s` `normal` 确认 `1 M` 蔗糖长期超量（`441.22 nL`, `overflow=136.63 nL`, `peakCropNL=65.57 nL < 200 nL` Piezo 阈值，满饱态 `sugarTerminalGain=0.7757`）。尚无同版 48 小时与昼夜切换验证。

# 15CD · 同版 `test15cc`（`ce9813f`）续跑至 15 分钟

- 180 秒原始存档备份于 `/home/research/NNN/phase15/test15cc-180s-bak`；续跑结果见 [phase15cd_inventory_15m.json](results/audit/phase15cd_inventory_15m.json)：
  - [normal](results/audit/phase15cd_survival_15m_normal.json)：`0.25 h` 存活，7 餐 `441.22 nL`，纯水 `0`，`w: 0.7563→1.0`，`e: 0.7142→1.0`，`overflow=136.63 nL`，`maxError=2.74e-11`。
  - [noFood](results/audit/phase15cd_survival_15m_noFood.json)：`0.25 h` 存活，0 餐 `0 nL`，纯水 `0`，`w: 0.7563→0.7496`，`e: 0.7142→0.7109`，`overflow=0`，`maxError=5.13e-12`。
  - [noWater](results/audit/phase15cd_survival_15m_noWater.json)：`0.25 h` 存活，5 餐 `468.401 nL`，纯水 `0`，`w: 0.7563→1.0`，`e: 0.7142→1.0`，`overflow=144.92 nL`，`maxError=2.34e-11`。
- 均已触发 `600 s` 灰尘事件；全程亮期、零飞行、零纯水，且存在糖液超量，尚无 48 小时验收。

# 15CC · 同版 `ce9813f` 180 秒生存与剥夺对照

- [phase15cc_survival_180s.json](results/audit/phase15cc_survival_180s.json)（检查点 `/home/research/NNN/phase15/test15cc`，可续跑）：
  - `normal`：存活，`foodNL=131.548`, `waterNL=0`, `w: 0.7563→0.8190`, `e: 0.7142→0.7714`, `maxError=1.49e-11`, `peakOverflow=0`。
  - `noFood`：存活，`foodNL=0`, `waterNL=0`, `w: 0.7563→0.7550`, `e: 0.7142→0.7136`, `maxError=3.39e-12`。
  - `noWater`：存活，`foodNL=132.325`, `waterNL=0`, `w: 0.7563→0.8185`, `e: 0.7142→0.7711`, `maxError=2.34e-11`。
- 尚无同版 48 小时与昼夜切换验证；BT 6 小时存档仍保持 `81482ae`。

# 15CB · 高渗 Ppk28 截断后的短期饮水对比与留出结果

- [phase15cb_thirst_orbit.json](results/audit/phase15cb_thirst_orbit.json)（冻结 `79c1e4c`，模拟同 `8eb40d5`）：`4119` 纯水 `0 → 4.091 nL`（糖液 `67.008 nL`）、`319421` `2.779 → 3.772 nL`（糖液 `95.681 nL`）、开发 4 种子 3/4 饮纯水、新未见 4 种子 2/4 饮纯水（4/4 补水）。`mirror`（0/0）、`life_default_60s`（纯水 0）、`dropHalf`（纯水 0）、饱态食糖 `70.832 nL` 仍失败。
- 新版本 `8eb40d5` 尚未运行 48 小时与剥夺对照；旧 BT 6 小时存档保持 `81482ae`。

# 15CA · 短期饥渴/纯水对照与 6 小时存档说明

- BT `7163f8d` 的 6 小时存档保持在 `81482ae`（存活，41 组进食共 2,580 nL，纯水 0 nL，飞行 0 次）；新版本 `a95380d` 尚未运行多日长测或剥夺对照。
- 短期对照 [phase15ca_thirst_orbit.json](results/audit/phase15ca_thirst_orbit.json) 显示：`thirstSolo` 60 s 多数个体通过糖液补水（`Δwater = +0.0059` 至 `+0.0158`），纯水摄入在 `pool_default_30s`（3.948 nL）、`state_4119_thirstyOnly`（3.902 nL）与全水对照 `conc_4119_0mM_allWater`（3.821 nL）均止步于 ~3.8–3.95 nL；`pool_priorMouthTouch_30s` 达 10.857 nL，`pool_fullConductance_30s` 为 0 nL，`state_4119_sated` 仍进食 70.885 nL。

# 15BU–BW · 一只成年个体的重复进食

慢速长测以 7163f8d 运行。前 30 分钟 11 组共 723.9 nL 糖液，嗉囊储量最高 64.32 nL，未触及上限，体水超量 372.76 nL。仍然没有纯水和飞行。没有把有外部逼近的另一场起飞或过去的 48 小时计入。校核命令为 `node audit/animal_inventory.mjs results/audit/survival-phase15/{bt-900s,bt-1800s}`。

# 15BT · 自由生活中有两次真实进餐

[进入身体](results/audit/survival-phase15/bt-180s/run.json)与[重建接触](results/audit/phase15bt_returns.json)一致。7163f8d 在前 180 秒两次吞入 46.19、36.04 nL，零容量限流、零水分超量。只有食物补水，未饮纯水、未飞行。两餐的[停食时间与姿态控制](audit/MOUTH_TOUCH.md)支持感觉反馈参与，未建立拉伸饱足。仍需跨个体、昼夜与资源对照。

# 15BP · 局部口器推进，正常摄入仍超量

[正常组](results/audit/survival-phase15/bp-180s/run.json)摄入 797.88 nL 糖液，体水超量 4.343 nL。移盘能停止，高储量时仍继续抽取。当前不符合连续生存的补给、停止及复飞要求。历史生命记录仍按原版本记账。

# 15BK–BO · 同版连贯生活仍待验证

[180 秒正常组](results/audit/survival-phase15/bo-180s/run.json)摄入 740.53 nL 糖液，末端剩 373.33 nL 在嗉囊内，上限为模型参数 374 nL。出现 51423 个受限的液压子步，不能当成主动饱足。没有纯水摄入或飞行。[撤盘复验](results/audit/phase15bo_meal180.json)缓解口器高活动，尚不能说明它会自己吃饱就停。另测的逼近起飞、单独试验的小水滴、历史 48 小时及繁殖分段不拼接计入。五项现状见 [ping](ping.md)。

# 15BI–BJ · 将真实储量与重复摄食分开检查

- [x] [未吸收流体分区和恢复一致性](audit/FOREGUT.md)。断 IN1 减小嗉囊入流。恢复通路可重复，旧口径的错误库存已能捕获。
- [ ] 生理饱足与重复取食。e43c4c8 的糖液吞咽分成两段，待核实完整离开及返回。2095a0d 在 601.2 秒已有 89.91 nL 水分超量。无摄入上限触发也不等于有自动饱足。
- [ ] 稳态复飞、同版谱系、最终版多日生活与未见样本。外界逼近后的持续飞行已观察到，30 秒内未着陆。普通生活仍没有足够的飞行证据。

# 15BF–BH · 取食和体液不能只核对总余额

- [x] 短时足端恢复能拆分频率和干燥时间。小滴、水池、足端与唇部的原始结果可复验，见[对照](audit/ENTERIC_FEEDBACK.md)。
- [ ] 起止和再次取食。ab68251 首三分钟出现两段糖液摄入。需要逐帧证实真正离开和返回。单有时间间隔不算返回。
- [ ] 充盈与胃肠转运。IPC 传感已接，250 nL 干预没有抑制进食。09ed7e2 纯水组嗉囊库存大于全部未吸收水。按[前肠判据](audit/FOREGUT.md)继续。
- [ ] 同版本多日与对照、自然复飞、无预授精双亲至子代、最终观察室和冻结后未见样本。

# 15BE · 飞行依赖与连续摄入

[旧版干预](audit/FLIGHT_HISTORY.md)中清除人工 tonic 破坏了两段复飞。三组早期 3 小时（524c0f7）均存活，均无摄食、饮水和飞行。[AZ、BA 和 BC 各 15 分钟](results/audit/phase15bc_inventory.json)有摄食和补水，均无飞行。BD 同期糖液 548.94 nL，纯水 118.27 nL，体水超量 348.04 nL。BE 对应网页轨迹已与后台逐帧核对，未获得同版多日通过结论。aSP22 的额外下行已与着陆运动池汇合，未验证新版本完整生殖。

# 15AY · 单体连续生活未通过

[多版本存档只读核对](results/audit/phase15ay_inventory.json)。早期 P aea6688 三小时摄食 24.79 nL，没有纯水或飞行。AT 3069664 一小时糖液 1559.27、纯水 154.18、体液超量 1204.97 nL。AW 2017770 十五分钟糖液 511.63、纯水 112.81、体液超量 311.31 nL。AY de4a144 前六分钟糖液 282.06、纯水 118.11、体液超量 137.76 nL。上述时间点均存活且飞行计数为零。体液超量来自吸收量越过体水上界的账项，不能视作直接测量的排泄。仅比较可核对的时间点，不同版本、时长和谱系不能拼接。

# AT–AW 的单只和配对观察

- [x] AT 生活场景 15 分钟自行喝水、吃糖液，页面前 180 秒与同版实际身体轨迹及神经记录相符。
- [ ] AT 尚有高糖摄入和体液超量，长测不能拿历史版本替代。在新的同版实验中继续检查能量、体水、休息、离地和复飞。
- [ ] AQ 实际接触超过一秒。AV 的电流干预可终止异常持续放电，但尚无自然接合和完整转精。新版本需复现此前已在 524c0f7 成立的同谱系后代自主进食。
- [ ] 当前公开观察室为 AT，后续控制器需重新核对同一成品，并在冻结后使用未用于开发的新样本。

# 15AQ–AS 已完成的分段与仍需验证的行为

- [x] 524c0f7 历史正常组 [48 小时终点](results/audit/survival-phase15/normal-48/run_48h.json)存活。12、24、36、48 小时均见灯光改变，休息占比 45.21%，食物 298.434 nL，纯水 0。只用于历史参照。
- [x] [旧版亲代](results/audit/phase14_reproduction_lineage.json)从雌性储精为零开始，429.06 秒出现精子转移，3682.61 秒产卵。该枚卵被移入育幼场景，标识和存档的[独立核验](results/audit/phase15_f1_linkage.json)通过。
- [x] [早期谱系雄性子代](results/audit/survival-phase15/f1-70800/record.json)在 19 小时 32 分 16 秒龄附近首次自主取食。到 19 小时 40 分，累计食物 142.71 nL，未喝纯水，体水 0.8835，能量 0.5703。该组未起飞。
- [x] [AP 生活成品](results/audit/phase15ap_packed-exact-life-18000.json)前 18000 步与相同版本裸模拟一致，在同一只个体有两次取水和两次进食起点。
- [ ] AP 15 分钟溢出约 655 nL。AS 水池三秒的差异还需要真实长期反馈检验。新版本要有自身长测及配对对照。
- [ ] AQ 未受精配对 180 秒无接合。仍需完整授精、产卵、羽化和同一谱系的后代自主生活。

# 15AP 短期生活

- [x] 同一个体在第 1.66 秒开始喝水，第 35.1 秒开始摄取糖液，第 51.92 秒结束本次吞咽，盘内仍有约 230 nL。第 150.6 秒和 168.55 秒再次喝水与进食。见 [180 秒原始记录](results/audit/survival-phase15/ap-180s/run_0.05h.json)。
- [ ] 反复饥渴下的稳态。体水已满时第二次喝水，三分钟已溢出约 48.3 nL。未证明第二餐源于重获饥饿感。
- [ ] 同版 48 小时与对照、飞行与复飞、交配至可独立摄入的下一代。旧版生存和先前分段 F1 数据分别保留。

# 15AL–AO 跟踪

- [x] AM 同一只个体从自由起点依次喝纯水与糖液。摄入由内部咽泵和实际可用液量决定。已有[网页](results/audit/phase15am_worker.json)及[连续记录](results/audit/survival-phase15/am-900s/run_0.25h.json)。
- [ ] 有余量下自主止餐和后续饥饿再摄入。AL 加量后仍在进食，AM 15 分钟溢出约 1.51 µL。不能以储备饱和或盘空判定成功。
- [ ] 同版 48 小时、独立对照、飞行和复飞。旧 524c0f7 第 35 小时存活，有复飞，纯水仍为零。
- [ ] 未预先受精的双亲完成真实接合、转精及后代再次自主取食。AO 相遇时单次脉冲仅能证明相关通路有活动。旧版分段 F1 14 小时未摄入。

# 15AJ–AK 生活复查

[AJ 同体三分钟](results/audit/survival-phase15/aj-180s/)先饮水后摄入，食物在 173 秒耗尽。后续转向第二盘，是否会在尚有余量时停止仍待验证。AE/Dsk 为[存档条件干预](results/audit/phase15ae_lateDSK.json)。AK 有[一次自然下行脉冲](results/audit/phase15ak_long.json)，没有抓握或精子转移。旧 524c0f7 的 [32 小时](results/audit/survival-phase15/normal-32/) 和 [F1 13 小时](results/audit/survival-phase15/f1-46800/)分别归档，不得串联视为新整合成功。

# 15AG–AI · 两次进食在同一条历史轨迹出现

- 524c0f7 的首餐约 154.6 nL，在 30 小时 21 分附近再吃约 143.8 nL。第 31 小时纯水仍为 0。复飞、补充食物及体水回升分别记账。分段 F1 仍未证实独立摄入。
- 新一轮局部感觉输入 AE、AG 均可喝到水。AE 3 分钟的食物摄入量已经超过 300 nL，仍在继续。AG 的短滴恢复和 AI 的口器抑制通路都不能证明整餐终止，更不能替代最终同版长测。

# 15AC–AF · 当下的生活证据

- [AC 6 分钟](results/audit/survival-phase15/ac-360s/)会自主喝水并进食，但摄入过多，尚未证实饱足停食与再次补给。
- [旧 30 小时](results/audit/survival-phase15/normal-30/)已飞行并复飞，纯水摄入仍为 0。旧版 [12 小时 F1](results/audit/survival-phase15/f1-43200/record.json)仍没有吃喝。二者只是分段证据。
- [AE 14 秒相遇](results/audit/phase15ae_long.json)有感觉活动，交配未通过。AF 撤刺激消退失败。最终同一只果蝇的长测与同一谱系仍未验收。

# Phase 15Z–AC · 营养恢复、停食和复飞

- [x] 843ce1e 在同一个连续试验中有纯水和食物吞入、体内补给、完整的来源记录及累计 360 秒的独处求偶监测。没有利用求偶口器的活动。[180 秒](results/audit/survival-phase15/z-180s/run_0.05h.json)与[360 秒](results/audit/survival-phase15/z-360s/run_0.1h.json)。
- [ ] 6 分钟内还在同一处吸入，体液累计溢出 465.11 nL。AB 的[早期饮水](results/audit/phase15ab_access.json)反而受到静态输入尺度影响。后继版本要从零重测喝水、进食、停止和再进食，不能用 Z 补前半段。
- [x] 旧 524c0f7 分别在 [27.5 小时](results/audit/survival-phase15/normal-27.5)和 [27.75 小时](results/audit/survival-phase15/normal-27.75)保存了首飞及再飞证据。FlightRecord 的起点分别为 9,887,384 和 9,931,936 个 10 ms 步，即 27:27:53.84 和 27:35:19.36。此处时间表示模拟经过时长。
- [ ] 最终同代成虫生活、独立后代及 48 小时控制组均未达到验收条件。旧版 524c0f7 的恢复缺陷仍适用。

# Phase 15Y–Z · 同一口器的两条支路

- [x] V 的[连续重放](results/audit/phase15v_late.json)通过输入分解、来源守恒和复原核对，仅去掉求偶支路仍能摄食。Y 的[360 秒](results/audit/survival-phase15/y-360s/run_0.1h.json)持续观察不再出现独处放电。
- [ ] 同版仍需在真正相遇时有相应的神经招募。在缺水与饱水、缺能与饱食条件下分别复测，保留无反应与过量摄入，单次饮水不足以证明稳态。
- [ ] 原 524c0f7 已超过 26 小时。旧谱系[子代](results/audit/survival-phase15/f1-36000/record.json)羽化后第 10 小时还活着但未摄入。新的未受精亲代与同版长测仍需独立完成。

# Phase 15V–Y · 延迟放电与真实收支

- [x] 历史 524c0f7 的[一天轨迹](results/audit/survival-phase15/normal-24/run_24h.json)及[进餐前](results/audit/survival-phase15/normal-22.5)、[进餐后](results/audit/survival-phase15/normal-23)已归档。第 22 小时 32 分才从第二份食物取食，累计 154.615 nL。24 小时体水 0.6612，能量 0.6229，无纯水摄入及飞行。已知旧版恢复问题单列。
- [ ] V [未换场景喝水再进食](results/audit/survival-phase15/v-180s/run_0.05h.json)仅为观察。独处时求偶口器被招募，且第一盘已空。第六分钟又饮水，体水和能量均达到上限。待区分接触、摄入、吸收和过量外排。Y 的连续验证重新起算。
- [ ] 旧谱系[同一后代 9 小时](results/audit/survival-phase15/f1-32400/record.json)仍无饮食。未预置受精的完整繁殖、最终同版 48 小时及其对照尚未通过。

# Phase 15U–V · 同一只的饮水和进食

- [x] [T 两分钟记录](results/audit/phase15t_raw-life-12000.json)中先有纯水，再有食物，体水和能量均回升。仅是该次短测。
- [ ] [T 独处时错误的求偶输入](results/audit/phase15t_motor.json)仍让口器旧投射断路后的个体喝到水，V 正复核。这限制了对前一项神经机制的解释。
- [ ] [局部味觉受器静默](results/audit/phase15u_dry.json)后在糖上仍然基本静止。[多套感器位置](results/audit/phase15u_transfer.json)没有稳健的转向变化。
- [ ] 旧后代已到 [8 小时](results/audit/survival-phase15/f1-28800/record.json)，仍未摄入。同版完整生活、起降、繁殖和代际补给尚未通过。

# Phase 15T · 伸嘴与摄入

- [x] [匹配的左右前足试验](results/audit/phase15t_pulse.json)可兴奋 MN9。0.5 µL 糖滴能实际吞咽。
- [ ] 单侧唇瓣水响应、部分条件 350 ms 内衰减和 0.2 µL 糖滴仍有缺口。
- [ ] [原未受精亲代 180 秒](results/audit/phase15p_lineage-180.json)未接合。最新版须从头复查连续生活和亲代。

# Phase 15Q–S · 社交听觉、运动视觉和相遇

- [x] 同伴声源有[可切断的接收效果](results/audit/phase15qs_pair.json)，[复眼画面](results/audit/phase15s_target.json)可引起方向相反的转身。
- [ ] [脉冲偏好](results/audit/phase15q_receiver.json)、[最敏感视角](results/audit/phase15s_detection.json)、持续跟踪和[亲代接合](results/audit/phase15r_extended.json)未通过。尚无完整同版新谱系。
- [ ] 历史对照的 [F1 第 7 小时](results/audit/survival-phase15/f1-25200/record.json)还活着，无摄入。

# Phase 15O–P · 单次飞行与同版自主补给

- [x] aea6688 [食物和纯水](results/audit/phase15p_packed-life-12000.json)前 120 秒实际摄入与吸收，未喝纯水。
- [ ] [60 个初态](results/audit/phase15p_worker.json)读数通过，0.5 µL 糖滴仍失败。旧 524c0f7 原谱系 [F1 6 小时](results/audit/survival-phase15/f1-21600/record.json)尚未摄入。

- [x] [快速正前及侧方暗盘](results/audit/phase15o_loom.json)能引起持续飞行，完成视觉和胸部断路对照。无人工动作输入。
- [x] [打包观察室](results/audit/phase15p_packed-loomFast-500.json)与独立运行同为 460 ms 确认飞行。静止和正常较慢对照均未起飞。
- [ ] [触地终止](results/audit/phase15o_tether.json)、自由场景落地后复飞和持续觅食未通过。[巨纤维](results/audit/phase15voltage_voltage.json)的电位梯度也有偏差。
- [ ] [旧版正常组 15 小时](results/audit/survival-phase15/normal-15/run_15h.json)仍存活，未进食、饮水或确认飞行，不能替代新回路的 48 小时验证。

---

# Phase 15J–N 最新证据

- [x] ffb1f09 同一个体[从零连续经过第 600 秒落尘至 900 秒](results/audit/survival-phase15/preview-15m/run_0.25h.json)，飞行 1 次。前两分钟后没有新增摄入。已从存档恢复。
- [x] [4119 足端适应消融](results/audit/phase15n_access.json)可分离该个体的足触、唇触、取液及吞食。独立找水仍未通过。
- [x] 524c0f7 [无食组 1 小时](results/audit/survival-phase15/noFood-1/run_1h.json)已留存，尚无摄入。与新回路分列。
- [x] 同一初态独立模拟与历史实验页 c233b94 12,000 个 10 ms 步的所测指标逐帧一致，[实际吞食与吸收](results/audit/phase15j_fixed_120s.json)成立。
- [x] [双侧转向汇合](results/audit/phase15k_direction_pathway.json)、[跨进程相遇恢复](results/audit/phase15k_contact_restore.json)、[单雌性专属神经投射](results/audit/phase15m_female_link.json)均有实验记录。
- [x] 旧版[正常组进入暗期](results/audit/survival-phase15/normal-12/run_12h.json)，独立[后代成虫 5 h](results/audit/survival-phase15/f1-18000/record.json)。两者都存活，均无摄入。旧版恢复问题仍限制证据效力。
- [ ] 尚须完成同版 48 h 及对照、反复摄食与补水、休息和复飞、同一模型的未授精亲代到后代自主补给。小糖滴、非指定食盘停滞和多模态冲突都留在验证集中。
- [ ] 单测验收不能代替对真实整合行为的观察。仍需区分触足与唇触、取液与吞咽、鸣唱与双翼威胁、突触变化与稳定行为偏好。

---
# Phase 15H 生存证据

- [x] 留存 524c0f7 [正常组 9 h](results/audit/survival-phase15/normal-9/state.json)与 [F1 成虫第 4 小时](results/audit/survival-phase15/f1-14400/record.json)两份原始存档。无吞咽。两只个体相互独立，旧版存在已披露的恢复风险。
- [x] 单独核查 [DNg100 左右输出和步态](results/audit/phase15h_stride_pathway.json)。切断两侧时地面测试位移为零。
- [ ] [接触选择与吞咽](results/audit/phase15g_gustation.json)仍有小糖滴、单侧水味及左右偏转未通过。[亲代 180 s](results/audit/phase15e_lineage-180.json)未转移精子。[展翅对照](results/audit/phase15f_display_pathway.json)未证明自然威胁动作。
- [ ] 最终个体的同版 48 h、资源剥夺、同一谱系 F1 补给和新版观察室尚未共同通过。

---
# Phase 15 生存证据索引

- [x] 已独立归档 [524c0f7 的六小时存活记录](results/audit/survival-phase15/normal-6/run_6h.json)及[F1 三小时状态](results/audit/survival-phase15/f1-10800/record.json)。两份数据属于不同个体，旧版恢复风险详见 DELIVERY.md。
- [x] [b356bf5 的实时步态](results/audit/phase15d_stance.json)及[既有六例饮水](results/audit/phase15d_resources.json)完成逐例记录。
- [ ] 同一最终模型的原始完整生活、对照和跨代验收仍未通过。校准版的接合与受精、现有全部生理和神经输入、重叠单元、攻击和产卵通路、恢复与整合观察室还须分别核查。

---
# 数字果蝇自主生存追踪清单

[统一观察室验收](ACCEPTANCE.md) · [同版本完整记录](results/integrated/) · [全图历史对照](CENTRAL-ARCHIVE.md)

首页统一采用局部回路、真实接触数和生理近似。以下分项沿用各自的历史试验范围。全图问题保留为独立研究。

## 2026-12-28 Phase 14：导航真汇合、无合成刺激晨间觉醒、跨进程后代谱系与 `c74bd31` 43 h 存活分析（代码 `524c0f7` · 验收 `893a4f2`）

详见 [ping.md](ping.md) 与 [DELIVERY.md](DELIVERY.md)。核心进展：
- **导航与湿度/睡眠修正**：62 个导航重叠细胞真汇入（零 `max()`、零 `cp.step` 返回值旁路），`IR40a`/`IR68a` 湿缘生理修正；`phase14_full` **`69/69`**、`phase14_loco_flight_sleep` **`28/28`**（无合成刺激晨间觉醒 `86.79 mm`，45 s 起降复飞 `4` 次）、全新未见留出 `phase14_holdout` **`9/10`（`95.458 nL`）** vs 基线 `6/10`（`improved=3, degraded=0, clean: true`）、`phase14_patch_leaving` 中 `nearLeft` 新版 **`4/10` 饮水 / `meanL=33.365 s` / `41.126 nL`**（基线 `1/10` / `53.577 s` / `4.273 nL`）。
- **跨进程后代谱系**：[phase14_reproduction_lineage.json](results/audit/phase14_reproduction_lineage.json) **`9/9`**（跨场景 ID、卵/子代存档落盘、跨进程子 Node 恢复 `8ac56599e36650b1`、600 s 自主行走 `5049.367 mm`，初生饱足窗 `0/0 nL`）。
- **基线 `task-2287`（`c74bd31` 非 `524c0f7`）已完成 `48.00 h`（EXIT 0，耗时 `18h19m29s`）**：**存活完赛**（对比 `b11a2ca` 在 `43.12 h` 失水终止）：`alive=true, cause=null, nanFree=true, endWater=0.6202, endEnergy=0.4968, foodNL=288.373, waterNL=109.421, sips=516, flights=0, restFrac=0.4973, maxError=9.537e-10, checkpointsSaved=48, sampleCount=192, ev=8`；完整归档 [phase14_c74bd31_survival_48h.json](results/audit/phase14_c74bd31_survival_48h.json)。[phase14_c74bd31_dwell_analysis.json](results/audit/phase14_c74bd31_dwell_analysis.json) 证实 `24–35.75 h` 为饱足停留并于 **`36.00 h`** 自主摄入 `153.524 nL` 食物恢复能量与体水。`524c0f7` 自身 48 h 正常与剥夺对照尚未执行。

## 2026-12-27 Phase 13：导航 62 细胞统一、精确 3-pass 睡眠环、连续繁殖闭环与分层无奖离开（代码 `8562b73` · 验收 `79d814d`）

详见 [ping.md](ping.md) 与 [DELIVERY.md](DELIVERY.md)。核心进展：
- **导航与睡眠统一**：`motor/compass.json` 62 个共享细胞（`46 EPG + 12 PFL2 + 4 DNa02/DNa03`）统一状态（`wind/input 0/0/0`）；`a.sleep.updateRings` 精确 3-pass 逐边递归（部分切除 `epgRatioSpread=0.5139`），12 h 夜间自然消散（`0.75 → 0.21315`）后黎明自然觉醒行走 `90.5511 mm`。
- **连续繁殖闭环与分层离开**：`audit/reproduction_lineage.mjs --full` **`9/9`**（未预受精亲代 `429.05 s` 射精 → `3682.6 s` 产卵 → 同卵 5 阶段羽化 `877731.891 s` → `816` 节点后代行走 `23.8338 mm / 30 s` 与逐位存档续跑 `8b691d234ecbb815`）；`phase13_patch_leaving.json` 分层记录 `central`（旧 `8/10` vs 新 `7/10`）与 `nearLeft`（旧 `2/10` 离开饮水 / `8` 停留 vs 新 `3/10` 离开饮水 / `7` 停留）；`phase13_holdout` 新 **`7/10, 117.938 nL`** vs 基线 `8/10, 109.625 nL`（`clean: true`），`phase13_full` **`63/63`**，`phase13_loco_flight_sleep` **`22/22`**。
- **后台基线长测（`task-2287`，`c74bd31` 非 `8562b73`）**：已过 **`28.85 h`**（存活，`w=0.672, e=0.522, fNL=134.8, wNL=109.4, fl=0, ev=5`），已只读归档 [6h](results/audit/phase13_c74bd31_survival_6h.json) / [15h](results/audit/phase13_c74bd31_survival_15h.json) / [24h](results/audit/phase13_c74bd31_survival_24h.json)（`24 h`: `w=0.7327, e=0.5906, foodNL=134.849, waterNL=109.421, sips=359, restFrac=0.5013`，对比 `b11a2ca` `24 h`: `w=0.764, e=0.5937, foodNL=134.207, waterNL=130.876, sips=396, restFrac=0.4831`）。`8562b73` 自身 48 h 正常与剥夺对照尚未执行。

## 2026-12-27 Phase 12：真实上游 `GNG458` 停步、统一睡眠觉醒、繁殖羽化审计与 `c74bd31` 长测启动（代码 `2a42ced` · 验收 `4342988`）

详见 [ping.md](ping.md) 与 [DELIVERY.md](DELIVERY.md)。核心进展：
- **去旁路与统一控制**：移除 `locoDrive.arrest`，由全部真实 MaleCNS 口腔/味觉→`GNG458`→`DNg100` 边驱动（`noArrest` 逐位一致）；统一 `ER5/ExR1/EPG` 睡眠环（`cut.ER5 === cut.bodyIds` 恢复 `31.14 mm` 行走，震动 `56.68 mm` 与复明 `90.03 mm` 自然觉醒）。
- **冻结验收（`2a42ced`, `gitDirty: false`）**：`phase12_full` **61/61**（`4119` 自然恢复 `134.42 nL / 9.71 s`；开发组 `8/10, 134.765 nL`）、`phase12_loco_flight_sleep` **20/20**、`phase12_reproduction_lineage` **6/6**、`phase12_checkpoint_verify` **5/5**、`phase12_reg3d0da75` **9/10, 150.588 nL**、冻结后新留出 `phase12_holdout` **10/10, 167.747 nL**（基线 `10/10, 135.236 nL`）、`npm run test:integrated` **EXIT 0**（`dropSip=2.218, dropHalf=3.179`）。
- **长程生存（`task-2287` 运行中）**：隔离冻结 `c74bd31` 48 h 基线已开启分时间段接近/足触/唇触/饮水/飞行遥测与 `a.vital.cause`，当前已存 **`2.0000 h`** 检查点（`n=2, ev=2`）。`6–48 h` 终测、剥夺对照、最终整合版自身 48 h 及实时 1 h 繁殖闭环尚未完成。

## 2026-12-26 Phase 11：`DNg100`/`GNG458`/`PFL2`/`ER5-EPG` 统一接入、自主飞行与后台长测续跑（代码 `c74bd31` · 验收 `528c24f`）

详见 [ping.md](ping.md) 与 [DELIVERY.md](DELIVERY.md)。核心进展：
- **816 节点统一图与自主行为**：新增 `DNg100` 步行（`36.79→0 mm`）、`GNG588→GNG458→DNg100` 进食停步（切 `GNG458` 去抑制 `0.011→0.431`、`4.99→36.78 mm`）、`PFL2→LAL073`（24 边 / `+1,190`）、`ER5/ExR1/EPG` 睡眠环抑制 `DNg100`（`0.00125→0.4467`），并移除 `b.wings.recruit` / `env.flight.afferents` 中 `b.goal`/`b.food`/`m.janu` 捷径（无食物自主 3 次起飞，`cutOA`/`cutVoluntary`=0）。
- **冻结验收（`c74bd31`, `gitDirty: false`）**：`phase11_full` **54/54**（开发组 **10/10, 147.124 nL**）、`phase11_loco_flight_sleep` **13/13**、`phase11_checkpoint_verify` **5/5**（含动态 `emerge()` 双蝇与昼夜边界）、`phase11_reg3d0da75` **9/10, 152.042 nL**、冻结后全新未见 `phase11_holdout` **10/10, 171.727 nL**（`clean: true`）、`npm run test:integrated` **EXIT 0**（`dropSip=1.0524, dropHalf=1.4219`）。
- **长程连续生存（`b11a2ca` 基线已完成至 `43.12 h`）**：`task-2014` 在隔离目录 `/tmp/cyber-b11a2ca-frozen` 连续运行 `2.00 → 43.1167 h`（`12h49m47s`，`nanFree: true`，`maxError=7.61e-10`，43 份检查点，触发全部 8 个计划事件及 3 次昼夜切换）：`6 h` 存活（`0/0 nL`）、`15 h` 存活（`foodNL=134.207, sips=139`）、`24 h` 存活（`foodNL=134.207, waterNL=130.876, sips=396`）、**`43.1167 h` 失水终止**（`endWater=0.47, endEnergy=0.311, flights=808, restFrac=0.3539`）。结果已存 [phase11_b11a2ca_survival_43h_end.json](results/audit/phase11_b11a2ca_survival_43h_end.json) 及 `{6h,15h,24h}`。`noFood`/`noWater` 对照、最终整合版自身 48 h 长测及完整繁殖谱系尚未完成。

## 2026-12-26 Phase 10：热/LAL 单一状态汇入、回归修复、反污染留出与断点续跑（代码 `b11a2ca` · 验收 `e0e660d`）

详见 [ping.md](ping.md) 与 [DELIVERY.md](DELIVERY.md)。核心进展：
- **热/LAL 真正汇入单一 `DNa02`/`DNa03`/`DNg13`**：删除 `_projectThermalChain`/`thermDna02Buf`/`155 * thermalAvoid`，`shared_neurons` **10/10**；`../audit-16761ea/thermal.mjs` 与 `whole.mjs` 验证首帧分歧及 `pn`/`bridge` 阻断生效。
- **综合验收与回归修复**：[phase10_full.json](results/audit/phase10_full.json) **`40/40` 全部通过**（`4119` `0→166.71 nL / 0s`，开发组 `8/10, 116.644 nL`）；`npm run test:integrated` **EXIT 0**（`pool=31.4627`, `dropSip=0.3735`, **`dropHalf=1.1287 > 1.0`**）；原 `reg3d0da75` 恢复至 **`8/10, 137.107 nL, left 3.215 s`**。
- **冻结后全新未见留出**：[phase10_holdout.json](results/audit/phase10_holdout.json)（与 173 历史种子零冲突，`commitProvenanceOk: true`）**`4/10, 53.428 nL`**（基线 `5/10, 60.448 nL`；镜像 `172.93 / 158.78 nL`）。
- **断点续跑与连续生存**：[phase10_checkpoint_verify.json](results/audit/phase10_checkpoint_verify.json) **3/3 逐位一致**；可复现 15 min 饥渴三组对照 [phase10_survival_foraging15m.json](results/audit/phase10_survival_foraging15m.json) EXIT 0；`2.05 h` 连续运行 [phase10_survival_2h_ckpt.json](results/audit/phase10_survival_2h_ckpt.json) 触发 `dust@600s` 与 `shadow@7200s`、存活无 `NaN`（`secPerSimHour ≈ 1050 s`）。6–48 h 跨昼夜（`12 h / 24 h`）与完整剥夺终点尚未执行。

## 2026-12-26 Phase 9：生存输入与事件链修复、729 节点统一回路与双时间尺度湿度适应（代码 `16761ea` · 验收 `090c6e1`）

> 勘误（第五轮核验）：Phase 9 的 `phase9_holdout.json` 中 `519227`、`573851`、`592063` 与 `phase6_holdout.json` 重复，原 `8/10` 为混合样本描述（去重 7 例基线 `7/7`、Phase 9 `6/7`）。`dropHalf` 下降的真实主因为 `applyLalPremotor` 钳死 `steerGain=1.0`。

详见 [ping.md](ping.md) 与 [DELIVERY.md](DELIVERY.md)。核心进展：
- **P0 修复**：`unified/world.mjs`（`Community`）不再重复包装 `target()`，保留 `24°C/42% RH` 环境与 8 个计划事件（[phase9_survival_conditions.json](results/audit/phase9_survival_conditions.json) 全通过：4 模式、8 事件 boundary 仅触发一次、51 预设/80 盘 0 错误）。
- **15 分钟真实剥夺分化**（[phase9_survival_foraging15m.json](results/audit/phase9_survival_foraging15m.json)，`e=0.34, water=0.62`, `dust@600s` 触发 1 次）：`normal` 取食 `169.094 nL`（0 飞）、`noFood` 取食 **`0.000 nL`**（**36 次起飞**）、`noWater` 取食 `169.058 nL`（食物补水）。[phase9_survival_15m.json](results/audit/phase9_survival_15m.json) 默认初态 3 组均存活无 `NaN`。48 h 连续长测（单只外推 `13.4–13.7 h` CPU）尚未重跑。
- **P1/P2 验收**：`reg3d0da75` 已恢复原 10 颗种子（`6/10, 98.010 nL, 左盘 8.103 s`）；729 节点统一图（`maxD02=maxD03=maxD13=0`）与双时间尺度湿度适应使 `shared_neurons` 达 **`10/10`**、`phase9_full` **`35/36`**（仅 `matched.cohortNoSevereRegression=false`）、新未见留出 `phase9` **`8/10`**（`103.201 nL`，持平基线）。`worker_verify` 51/51、`pool=31.4412`、`dropSip=0.3734`，`dropHalf=0.7452 <= 1.0`（修复 500 mM 糖滴假纯水响应，未下调门槛）。

## 2026-12-26 Phase 8：内分泌神经元统一、移除 `bitGate` 与真实反馈回路（代码 `1609d41` · 验收 `9653f8b`）

针对第三轮独立验收（`audit-77993f3/` / `tmp.md`）指出的 `ISN`/`BiT` 双份状态、`bitGate` 与 `inrGain` 硬归零甜味 GRN、`cut.bodyIds` 对感觉节点失效及生存试跑 `gitDirty=true` 问题，已在不修改任何冻结 `survival3` / `integrated` 文件的前提下完成修复与冻结复验：

- **577 节点单状态统一图（[tools/build_thirst_circuit_graph.py](tools/build_thirst_circuit_graph.py)）**：合并 `ISN`(4)、`PRW004/BiT`(1)、`PRW075`(4)、`IPC`(16) 及真实 MaleCNS 口腔反馈神经元 `GNG508`（抑制性 `→GNG588`）、`GNG090`（抑制性 `→GNG353`）、`PRW046`（兴奋性），共 `577` 唯一节点 / `1,999` 有向边。`a.endocrine.secrete` 在不修改 `endocrine/feeding.mjs` 下与 `UnifiedLocalCircuit.v` 共享同一状态向量（`maxBiT=maxSBiT=maxISN=maxIPC=0`）。
- **核心套件与未见留出（均 `gitHead=1609d41, gitDirty=false`）**：[phase8_full.json](results/audit/phase8_full.json) **`33/34`**（`shared_neurons` **8/8**、`lesions` **11/11**、`bypass` **6/6**、`zero_sugar` **2/2**、`regression` **5/5**、`default4119` `0→172.52 nL / 51.44s→0.00s`；仅 `matched.cohortNoSevereRegression=false`：`10` 颗开发种子 `old=9/10, 123.228 nL` vs `new=7/10, 104.909 nL`）。[phase8_visual.json](results/audit/phase8_visual.json) **18/18**；[phase8_worker.json](results/audit/phase8_worker.json) **51/51** 且 **`dropSip=0.3724 nL > 0.3 nL`**；[phase8_p4.json](results/audit/phase8_p4.json) **6/6**；[phase8_browser.json](results/audit/phase8_browser.json) **通过**（0 报错、无 `NaN`、5/5 画布）。全新未见留出 `phase8`（[phase8_holdout.json](results/audit/phase8_holdout.json)，`901009..998877`）：`7/10`、`120.813 nL` vs 基线 `9/10`、`101.813 nL`。
- **15 分钟连续试跑**：[phase8_survival_15m.json](results/audit/phase8_survival_15m.json) 默认初态 3 组均存活无 `NaN`；[phase8_survival_foraging15m.json](results/audit/phase8_survival_foraging15m.json) 饥渴初态（`e=0.34, water=0.62`）15 min 自主取食 **`161.35 nL`（165 口）**，`energy 0.34→0.4918, water 0.62→0.8290`。前 15 min 尚早于 `survival3/layout.mjs` 的定时剥夺事件，且 48 h 单只外推需 ~13.5–14.8 h CPU，完整 48 h 长测尚未重跑。详见 [DELIVERY.md](DELIVERY.md)。

## 2026-12-25 统一单状态 MaleCNS 局部回路整合与复验（代码 `77993f3` · 验收 `a34b97c`）

针对第二轮独立验收（`audit-3d0da75/`）发现的 `DNa02`/`DNa03` 三份独立状态、`lipSweet > 0.5` 人工截断、口器自锁、`dropSip` 门槛下调与前端脉冲文案问题，已完成统一重建与冻结复验（`habitat/world.mjs`、`integrated/room.mjs`、`results/integrated/` 与 `results/survival3/` 保持未改）：

- **综合严格验收（[phase7_full.json](results/audit/phase7_full.json)，`gitHead=77993f3, dirty=false`）**：**`31/31` 全通过**（`shared_neurons` **5/5**、`lesions` **11/11**、`bypass` **6/6**、`zero_sugar` **2/2**、`regression` **5/5**、`matched` **2/2**）。默认失败种子 `4119` 首次达成 **`165.725 nL / 左盘 0.00 s`**（基线 `0.00 nL / 51.44 s`）；10 颗开发种子 **`9/10`、`146.465 nL`、左盘 `0.000 s`**（基线 `9/10`、`123.228 nL`、`0.198 s`）。
- **全新未见留出（[phase7_holdout.json](results/audit/phase7_holdout.json)，`701003..864859`）**：`hygro_unit` **6/6**；旧 `8/10`（`86.199 nL`、`3.945 s`）vs 新 **`6/10`（`86.578 nL`、`9.388 s`）**；含 `boxes` 完整镜像 `4119=160.54 nL`、`701003=60.13 nL`、`104729=0 nL`。另独立记录 `audit-3d0da75` 回归集（[phase7_reg3d0da75.json](results/audit/phase7_reg3d0da75.json)，`301037..466607`）：旧 `10/10`（`120.393 nL`）vs 新 **`5/10`（`83.728 nL`、`17.461 s`）**，如实反映撤除 `lipSweet > 0.5` 后部分种子左盘停留回升。
- **视觉、打包 Worker 与 Priority 4**：[phase7_visual.json](results/audit/phase7_visual.json) **18/18**；[phase7_worker.json](results/audit/phase7_worker.json) **51/51** 场景启动且 **`dropSip=0.3706 nL > 0.3 nL`**（恢复原标准通过）；[phase7_p4.json](results/audit/phase7_p4.json) **6/6**（含 `unpaired_matched` 等量糖奖错时对照 `delta=-0.01615`）；无头 Chromium `dropHalf` 帧 234（`1.03 nL`）`hasNaN=false`、`atlasType="统一局部回路（连续活动）"`、`atlasTotalLabel="总活动量"`、`errs=[]`。
- **连续生存试运行与未完成项**：[phase7_survival_pilot.json](results/audit/phase7_survival_pilot.json) 在 `normal` 与 `noFood` 上各连续运行 15 分钟（`90,000` 步，`maxError=1.58e-11`，均存活；外推单只 **48 h 需 ~13.4–13.55 小时 CPU**）。完整 42 场 48 h 长测与 Priority 4 剩余标量门控（`P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`、`advance`/`brake`/`landing`、攻击下游及 273 态步态查找表）尚未完成，详见 [DELIVERY.md](DELIVERY.md)。

**第三批 42 场全部结束，联合验收未通过。** 30 只供给正常的单体都活满 48 小时，原生活判据第一场地 1/10、第二场地 10/10、第三场地 3/10，要求每场至少 8/10。未通过的 16 只唯一失败项都是独立水源饮水只有一轮（`waterSessions`），不是渴死，食物中的水不替代这一项。三场双体 6 只全部存活并通过，单独统计。缺食与无热量甜液对照 4/6 先耗尽能量，原要求 6/6。飞行四项（暗期起飞率、暗期落地、复飞、明期完整循环）通过，暗期完整循环三个场地均为 0。[逐场统计](results/survival3/)和[水分与能量收支](results/survival3/BALANCE.md)见 `node survival3/report.mjs --complete --check`、`node survival3/balance.mjs --complete --check`。同场地第二批（未镜像、初态不同）原生活通过为 3/10、10/10、9/10，第三场地本批降到 3/10，独立饮水多为一轮。镜像、初态和本批新增的湿度增益与咽部水味传入同时改变，尚不能归因。这批采用冻结的跨昼夜身体，不能把成绩归于后来的多感官全图版。

**第三批缺食对照的反例。** [第一场地的 01 号缺食对照](results/survival3/1-01-noFood.json)饮水 11 轮共 166.85 nL，水源在第 9 小时按计划换位后再无摄入。14.66 小时时体水先到 47% 的失水界限，储能仍有 5.84%。[逐步复算](survival3/DEPRIVATION.md)核查移位后的感受、摄入及实际损失。原要求为缺食和无热量甜液的六只都应先耗尽能量，不改判。

**三个场地的缺食与无热量对照均已结束。** 三只无热量个体耗尽能量。三只缺食个体只有[第二场地](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-2-01-noFood)先耗尽能量，第一和[第三场地](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-3-01-noFood)先失水。原对照要求 6/6，实际 4/6。三只无热量个体都吞完 2,580 nL 甜液，拍翅消耗占能量的 45.5%–53.2%。不能用条件下存在其他死因改写原判据。

[第一场地无独立水源](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-noWater)从食物吞入 931.02 nL 水，取食 8 轮，活满 48 小时。[第二场地无独立水源](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-2-01-noWater)取食 4 轮，吞入 284.14 nL 水，蒸发 421.93 nL，23.06 小时死于失水。[第三场地](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-3-01-noWater)取食 8 轮，从食物吞入 972.59 nL 水，蒸发 897.85 nL，活满 48 小时。三者都没有独立饮水。这些对照沿用事先冻结的感觉与口器版本，不能代替新观察室的长程复验。

[42 场冻结初态](results/survival3/frozen.json)保留第二批每个场地的相对几何并更换释放初态，执行[原生活与飞行条件](survival3/PLAN.md)。在关掉新增的湿度增益和咽部水味传入后，[七场跨版本对照](results/survival3/prior.json)的前 60 秒合计 34,874 步及末态与第二批原程序相同。[短时饮水试验](results/survival3/transfer.json)和中途续算不作为两昼夜成绩。正式结果见[逐场统计](results/survival3/)。另列[单体补给、靠墙与持续净空](results/survival3/BALANCE.md)。第一场地 01 号两天只从独立水源喝了一轮，食物带来的水足以出现两日体水回升，原生活判据仍未通过。[逐步核对触水](results/survival3/CONTACT.md)发现 24.0–26.5 小时内前足接触 40.35 秒，没有触唇。可以从[正常](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-normal&s=94500)、[缺食](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-noFood)或[无热量](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-01-sweetOnly)三个相同释放状态检查摄入与飞行。

**39 场景的复眼与中足版已逐帧核对。** [44 场一分钟的同体复验](results/unified/radial/LIVING.md)中，低储能开阔地复飞 4/4，饱足开阔地 0/4 起飞。墙后取食 4/4，都是步行。缺水独处实吞从 4/4 降至 3/4，有雌蝇时为 1/4。[动态对照](results/unified/radial/BODY.md)只有 2/39 出现短飞。[跨眼反应](results/unified/radial/DESCENDING.md)、[LC4 瞬时闪光](results/unified/radial/LC4.md)和此前 LC10a 尺寸响应仍不匹配。旧版的局部结果不能替代当前版 G2 联合条件。

**复眼果园已完成 75 分钟。** [亲代与子代记录](results/unified/radial/LIFE.md)有一次接合、一枚受精卵和一次分养羽化。双亲均存活，雄蝇起落一次，雌蝇未起飞。两只全程零摄入。雄蝇 VA1v_adPN 共放电 82,878 次，跟踪的 148 颗 pC1_ 都没有放电。雄性求偶仍经过局部 P1 计算。该样本不能替代自主摄食、复飞或全图求偶机制的独立验证。

**视觉机制复核**。[1,411 个已标注的视柱定位](results/unified/optic/README.md)和[早期反馈](results/unified/optic/TIMING.md)已有一致结果。[LC10a 的 48 组剩余细胞尺寸比较](results/unified/optic/TUNING.md)均为负相关，不能由解剖位置的一致性推断真实追逐已通过，A1 和 G2 的验收边界保留。

**此前体表接触版的 75 分钟实验与配对干预已结束**。[一对成虫](results/unified/contact/LIFE.md)均存活，4,000 个模型精子完成转移，一枚卵受精并在 3,686.05 秒产下。双亲全程没有进食、饮水或持续飞行。[独立分养](https://megagimen.github.io/Cyber-Fruitfly/?scene=deposited)产生一只雄性子代，前 30 秒摄入果汁 5.11 nL。另有[两个窗口各 28 场](results/unified/contact/CHOICE.md)，窗口共享初态，不是 56 个独立起点。完整组 1/4 喝到水，断追逐的 4/4，断嗅觉传入的 0/4。保留 G2 未通过。

**同场补给和复飞受初态影响**。[5c46765，四个旧种子各 11 场](results/unified/contact/RESOURCES.md)，每场 60 秒。3/4 有同伴的口渴雄蝇全程没有碰水。墙后果实 4/4 从墙侧绕行并吞咽，越过墙中线时均在地面。开阔地饱足 0/4 和较低储能 4/4 持续离地。[翼肌和候选下行群](results/unified/contact/LIFT.md)复查支持继续追查启动门槛。这里没有重新通过 B2、B3、B4 或 G2。[配对干预](results/unified/contact/CHOICE.md)只用于定位竞争通路。

**体表化学与鸣唱已有局部闭环**。[48 场新初态](results/unified/contact/README.md)中，切断 v2LN36 到 VA1v_adPN 的投射后，双雄组 12 只雄蝇的鸣唱均增加。雌雄组给雌性增加 cVA 后，6 只雄蝇鸣唱均减少。保留 cVA 并断开同一投射，6 只均增加。所有短窗没有接合。下游仍为局部回路，[五节足部输入](results/unified/contact/PHYSICAL.md)在实测参考强度下未令全图 pC1 放电。口渴果园 4119 前 4.5 秒从旧版饮水 4.64 nL 变为零。新证据没有改变 G2 的验收状态。

**同伴气味的左右定位进行中**。[两根触角与分区复验](results/unified/antenna/README.md)对照了 54 个同场条件。15 个新增镜像条件中，14 个同时出现两侧 il3LN6 局部对侧偏好，只有 2 个同时出现两侧 lPN 同侧偏好。新双雄去 cVA 对照 6/6 改变了 lPN 放电，0/6 改变身体轨迹。保留未追踪输入缺口。未据此增加任何行为勾选。

**雄性接触化学感受进行中**。[四组新增初态](results/unified/identity/README.md)中，3 秒内 2/4 见到 LgAG1 候选输入、AN05B023a 放电和 PPN1 膜电位下降，去除接触输入或断路后下降消失。PPN1 本身没有放电。SS86900 的 14 个 body ID 已与原文视频逐个核对。CAP、MAP 缺少唯一的独立身份验证，尚无接触性扑击。该分项不改变原 G2 判据与结果。

**亲代到子代分养**已观察到自然接合、精子转移、受精、产卵、分养后羽化及子代实际摄入。统一果园中，10 组原接合失败初态的成熟对照有 8 组在 12 秒内接合。饥饿果园 4/4 在 60 秒内摄入果汁，口渴果园仅 1/4 饮用纯水。原判据保留。分养结果不计入连续混养或 G2。下一轮需要复核社交、饮水和复飞之间的竞争，保留所有 4 组食水对照、开阔地和墙后取食。

**按环境、身体、神经分层推进**。本轮[性成熟](results/unified/maturation.md)已接入，交配概率仍待长窗校准。[旧版前扑](results/unified/social/README.md)已撤下。[全图复验](results/unified/native/README.md)已接入雄性嗅觉、视觉及接触，CAP、MAP 细胞对应及自主攻击未通过。完整社会史、威胁和胜负学习未验证。仍需分别核查社交间距与隔离、光与重力定向、晨昏活动、发酵和产卵基质选择。

**统一观察室**已接通混合行为和子代发育。[12 个短窗与一对 75 分钟记录](results/unified/README.md)验证同场运行。该对产生一枚受精卵，未观察到摄入。预置卵羽化单列。尚未完成新模型的跨昼夜补给复验或自然谱系繁殖复验，以下原有标准和失败记录保留。

**第二批飞行分项达到预定条件。第一场地的重复独立饮水未达标，联合生存验收仍未通过。**

21 项必需能力中，20 项在限定范围基本完成，1 项进行中，0 项未验证。B4 已在关节模型的特定地面场景观察到主动避碰。B3 在第二批的 30 只单体中达到分项条件。G2 的第一批生活判据通过，第二批联合验收未通过，故重新开放。繁殖另列 3 项，均在限定范围内基本完成。已核对[两组初态的连续记录及中断对照](results/reproduction/continuous.md)。

截至 2026-12-22，**C2 换源与再次摄食**已见于实吞与消化记录。[24.25 小时预试](results/habitat/development/develop-119531-normal-0d53399e.json)中同一只成虫取食 4 轮、独立饮水 2 轮。结论限于各自的实验范围。普通水果双选的缺水组仍有 0/6 饮水的反例，不能外推到任意食源。[昼夜、清洁、应激与跨进程检查点](results/life/README.md)已单独复测。[首批跨昼夜试验](results/habitat/)已分别记录失败和存活。[第一批正式试验](results/cohort/)全部 42 场结束。正常组在三种布局均为 10/10，另有 3 场双体的 6 只都通过生活判据。但这一版暗期 27,461 次接地没有一次同时伸足和减速，不能由存活推断飞行正常。

[第二批联合检验](results/survival2/)已完成 42/42 场。三个新布局的所有处理均采用同一个控制器，同时核对生活与飞行。正常供给的 30 只中，29 只活满 48 小时，22 只满足生活判据。三场双体的 6 只都通过生活判据，单独计分。[七只仅喝过一轮的个体](results/survival2/resources.md)都从食物摄取了水分，仍按未通过计。[四只逐步复算](results/survival2/water.md)确认移水后出现触足而不触唇的情况。两批成绩分开。[原箱三只增益补测](results/night/akh-half/days/)达到合计判据，第三只的昼夜频率方向仍然相反。

目标是在资源可达、气候适宜但会变化的模拟环境中，单只成虫无需外部指令，靠持续感知、神经活动和身体反馈维持生命。只有 A 至 G 的必需项全部达到“基本完成”，才可以说它**在已验证的环境和时长内能自主生存**。野外生存、完整复现生物脑和种群延续需要另外的证据。

## 新中枢回路的独立复核

生活清单里的历史成绩各有适用的身体和时间窗。下列结果涉及新的神经模型。要证明自主生存，仍要在同一模型中把感觉、运动、摄入和随后的生理变化重新测一遍。

- [x] **原始感觉输入和突触身份。** [雌性 v630 水刺激](results/unified/dew/BENCHMARK.md)的 13 档输入与原补表逐颗核对。雄性候选按同型标注另查，不按身体编号合并两只动物。
- [x] **相同电流下比较网络。** [口器电流互换](results/unified/meniscus/RECRUITMENT.md)和断路复接区分接触差异、网络差异和肌肉分组错误。
- [x] **伸出和外展分轴。** [按视频和头唇距离标定](results/unified/bristle/README.md)并核对渲染与液面检测的顶点坐标。实际弯曲力和三维关节活动范围仍待独立验证。
- [ ] **足部甜味启动。** [局部图的 12 个平盘起点](results/unified/sap/LIVING.md)均曾接收到足部甜味，均未自主伸到平盘。高液滴碰唇可绕过此问题，不能作为足部回路的通过证据。
- [ ] **口渴和喝水。** [按原始时间窗重放](results/unified/dew/TIMING.md)有 LB3a 和部分中继放电，没有可靠的 MN9 响应。[面积修正](results/unified/calibre/README.md)也未消除这一缺口。独立水源饮水需另看持续自由运动的记录。
- [ ] **食物和同伴竞争。** [苹果醋实验](results/unified/mushroom/README.md)已能经感器驱动同一批学习相关细胞。尚不能据此得到 Tk-FruM 发放或自主攻击。
- [ ] **全图稳定性。** 原图在不施加额外衰减时存在刺激后过强的持续发放。按总传入加衰减又会压低部分必要运动输出。任何候选补偿都须报告其他行为的代价，不能按场景切换。

## 候选的自主补给判据

[以体水和能量恢复复核两批记录](results/homeostasis/)后，第二批正常组的候选成绩为 10/10、10/10、9/10。七只只独立饮水一轮的个体都在两个昼夜分别通过了实际摄入和储备回升的检查。原始死亡仍然算失败。独立饮水记录继续保留，在食物供水不足时另测主动寻水。详见[判据与适用范围](results/homeostasis/PLAN.md)。

该分析使用已知结果，不能替代事先冻结条件后的新初态检验。G2 保留原结论。

## 怎么勾选

- **未验证**表示还没有符合该项要求的试验。**进行中**表示已有部分机制或结果，右栏仍有缺口。**基本完成**才打勾。出现可复现的反例时，重新打开相应项并保留旧结果。
- 每次更新同步修改顶部统计和更新记录，写明版本、参数、仿真时长、初态、成功数与总数、失败样本及数据链接。先写判据，再用未参与调参的初态复测。每项都要能从清单找到证据。
- 允许物理接触、气候、激素、营养和感受器等变量。行为标签只作观察。允许预先设置外部扰动，禁止根据果蝇的表现定时指挥起飞、选路、喂食、强制复位或救援。
- 身体周期、代谢和激素要注明物种、实验条件、时间尺度和论文出处。区分原文测量、由测量推算的参数、待验证假设。身体变量通过感受器或神经调制影响行为。仅有端点测量时不能声称中间曲线已知。
- 分开记录**做得到**和**靠什么做到**。连接组有边、神经元在发放、切断通路改变行为是三个证据层次。记录实测接触数、推断的符号与增益、人工竞争项，以及断路后保留的替代机制。详见[回路依据](essay.md)和[文献索引](results/world/references.md)。

## 必需项

### A　感知与身体反馈

| 编号 | 状态和已有证据 | 达到基本完成还要证明什么 |
|---|---|---|
| A1 环境与感官 | ☑ **基本完成（关节小室）** · [温差交换、横风、气味屏障和移动视觉刺激](results/life/sensory.json)。留出初态 0.4 秒时 6/6 朝较冷一侧移动，1 秒时为 5/6，另有[独立湿度干预](results/world/water.md) | 分别移动、遮挡或移除刺激，感受器响应随之变化。改变风向、温差或湿度后，独立初态能重新定向或避开不适区域。控制器不能直接读取食源身份和目标坐标。 |
| A2 接触与自身感觉 | ☑ **基本完成（关节、负荷与打滑代理）** · [60 场平面、斜面和竖直面测试](results/life/incline.md)，[足部反馈](results/world/support.md)、[平衡棒](native_fly/BALANCE.md) | 在地面、斜面和壁面上测负荷、打滑、落足和脱离。扰动或切断相应传入后，姿态和步态产生可重复的差异。 |

### B　移动、避障与脱困

| 编号 | 状态和已有证据 | 达到基本完成还要证明什么 |
|---|---|---|
| B1 步行与附着 | ☑ **基本完成（分表面测试）** · [关节上爬 4/4](results/life/incline.md)、[大箱离墙 8/8，小箱 1/8](results/life/peel.md)。[凹槽 9 秒通过 3/6，30 秒 6/6，新增独立组 30 秒 5/6](results/life/recovery.md)。未证明地板连续过渡到竖直面 | 能转向、倒退、攀爬、附着并重新离开表面。遇到死角或失足后能恢复，身体位置与朝向始终由力学积分产生。 |
| B2 降落后复飞 | ☑ **基本完成（限定场景）** · [默认小室](results/world/contrast.md)的独立验证 12/12 场在三个 25 秒窗口都有起飞，146 次复飞有[地面支撑记录](results/world/contrast.csv) | 回归时保留两种风况、所有未复飞的末尾和[飞行判据](observe/world/flights.mjs)。更换控制器或身体后须复测。最终以 G2 同一配置复测通过为准。 |
| B3 持续飞行与安全着陆 | ☑ **基本完成（第二批原箱，限登记条件）** · [同版本 30 只单体](results/survival2/)明处各有五秒净空和承重复飞的完整循环。暗处离地率低于明处，1,665/1,720 次接地伸足减速，1,632 次随后复飞。暗处含五秒净空的完整循环为零。 [明期 75 秒小室 12/12 通过](results/habitat/flight.md)。第一批 30 只的[暗期 27,461 次触地中零次既伸足又减速](results/night/)。[503 次离地的逐次复核](results/night/incident.md)、[气流反馈](results/night/sensory.md)、[首轮暗处 46/64](results/night/round1/)、[第二轮 132 场复核，暗处 64/70](results/night/floor1/) · [逐步重跑](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=floor-dark)、[第 4 秒关灯](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=light-dusk)、[跨昼夜第 1 只在 40.26 小时能量耗尽](results/night/floor1/days/) · [末期时间轴](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-floor-1&s=140400) · [第 2 只完成 48 小时](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-floor-2&s=57600) · [第 3 只 48 小时](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-floor-3&s=57600) · [启动增益补测 3/3 达到联合条件](results/night/akh-half/days/) · [大房间轨迹](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-room-1&s=132510) · [改变物理边界](results/night/space.md) · [短跳和高度](results/night/short-bouts.md)、[实蝇原始数据](results/night/measured.md)、[诊断方案](night/PROTOCOL.md)和[关节记录](results/world/extended-chamber.md) | 保持同一长期配置复测长飞行、主动减速、伸足、接地和再次起飞。记录触顶、撞壁和实际支撑。长时模型缺滚转自由度，倒置须另查关节结果。 |
| B4 主动避障与逃逸 | ☑ **基本完成（关节模型，限定地面条件）** · [48 场移动墙留出试验](results/life/phases.md)中有两例先发生轨迹分离，完整组无碰绕行后实吞，遮挡组真实碰撞。反向一例。仅一例同时优于原版。完整组无碰绕行后吞咽 2/16，原版 7/16。 [96 场关节对照](results/life/obstacles.md)，固定高墙与宽墙各 6/6 绕行并吞咽，遮挡时均 0/6。移动屏障均发生碰撞，5/6 最终吞咽。[36 场新移动试验及静态对照](results/life/motion.md)中完整组 1/6 无碰绕过并吞咽，遮挡 4/6。[限制飞行后退行方向仍失配](results/life/ground.md) · [96 场长时身体](results/life/room-screens.md) · [撤下原转向公式](results/life/steering.md) · [密集视野的 192 场复测](results/life/aperture-body.md) · [局部风场留出 60 场](results/life/held-air.md) · [改变横移相位](results/life/counter.md) · [飞行取食对照](results/life/optic-field.md) · [空中遇墙与 DNp03](results/life/bearing.md) · [正例](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=136147&phase=2&side=1&arm=intact) · [同场遮挡](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=136147&phase=2&side=1&arm=occluded) · [反例](https://megagimen.github.io/Cyber-Fruitfly/obstacle.html?seed=89179&phase=0&side=1&arm=intact) | 用不同高度、侧方通路、不可飞越的墙及移动障碍，比较完整、遮挡视觉、关闭触觉和无障碍四组。量化碰撞、绕行、危险后恢复和到达食源的结果，区分主动避障与偶然飞得高。此项仅确认存在地面主动避碰，尚未证明多数移动墙可绕过、稳定空中取食或同一长期配置可复现。 |
| B5 失衡与长期卡住 | ☑ **基本完成（回正和持续受压核查）** · [初始翻转和失黏各 6/6 站稳后起飞，自然碰撞后回正、失水静止核对](results/life/recovery.md)。[靠墙时仍可能长期不复飞](results/world/edge.md) | 从自然碰撞和多种初姿恢复。分别统计接触、沿壁移动、翻倒、重新站稳和复飞。核查长时间静止的原因，排除数值卡死或持续抵墙。 |

### C　空间导航与资源获取

| 编号 | 状态和已有证据 | 达到基本完成还要证明什么 |
|---|---|---|
| C1 循香与寻路 | ☑ **基本完成（关节小室的短程试验）** · [气味中断后 6/6 吞咽，中断并移动液滴 5/6，高墙绕行 6/6](results/life/wind.md)。近距离关闭风向输入仍能找到 | 交换风向和食源位置，测试间断气味、暂时失去气味和绕障后重新找到食源。用无味及感觉断路对照，分别记录到达、触液与吞咽。 |
| C2 取食与再次觅食 | ☑ **基本完成（换源、餐次与代谢）** · [耗尽后 3/3 从另一处吞咽，长时个体再次变饿并进食](results/habitat/refeed.md)。无热量组持续饮入过量，未复现实蝇的快速营养偏好 | 从饥饿到摄入、消化、停止取食，再自然变饿并重新取食。原食源耗尽后能找到另一处食源。比较有营养与无热量甜味。 |
| C3 空间记忆 | ☑ **基本完成（短时局部搜索，简化身体）** · [移除液滴后 9/12 返回，关闭 PFNd 后 1/12，自然耗尽后 11/12](results/habitat/memory.md) | 主动离开后能重访资源点。旋转地标、移除气味或搬走资源，分别检验路径积分、地标利用与重新搜索。 |

### D　神经竞争与学习

| 编号 | 状态和已有证据 | 达到基本完成还要证明什么 |
|---|---|---|
| D1 动机竞争 | ☑ **基本完成（醋香双选）** · [换位、受体和投射干预](results/world/decision.md)、[同伴及威胁](results/world/conflict.json)。普通水果旁的缺水选择仍失败 | 同时提供食物、水、威胁或同伴。只改变内部需求或一条真实投射，选择概率和潜伏期随之改变。逐项替换人为行为优先级，保留并验证允许同时发生的动作。 |
| D2 神经因果性 | ☑ **基本完成（饮水与醋香选择的因果归属）** · [35 场全图和局部断路、复原、执行器力](results/world/decision.md)。主要决策依赖局部回路，全图不能独立完成 | 对关键选择追踪感觉、调质、中继、下行、运动池与实际肌肉响应。分别切断全图输出和局部替代驱动，再恢复，说明哪条通路实际改变了选择，不能只展示放电。 |
| D3 日常学习 | ☑ **基本完成（短期双气流选择，简化身体）** · [连续摄入学习 16/16，反转 15/16，消退后平均偏航 −0.130 rad](results/habitat/memory.md)。未测跨天保持 | 同一生命过程中由实际摄入或不良经历改变后续选择。换位、反转奖赏和消退后能更新。与阻断可塑性、随机配对及先天偏好对照比较。 |

### E　与其他个体共处

| 编号 | 状态和已有证据 | 达到基本完成还要证明什么 |
|---|---|---|
| E1 动态避让和资源竞争 | ☑ **基本完成（有限食水竞争）** · [24 场关节与 72 场简化试验](results/habitat/competition.md)。四只同场组 4/4 均分到食水。关节组迎面交叉仍几乎没有摄入 | 在同一场地同时放置多只成虫、障碍和有限食水。允许干扰、绕行和争抢。核对每只的实际摄入、脱困和资源总量，排除穿模、重复摄入及读取同伴内部状态。 |

### F　身体维护与时间

| 编号 | 状态和已有证据 | 达到基本完成还要证明什么 |
|---|---|---|
| F1 能量与营养 | ☑ **基本完成（成虫收支）** · [逐步守恒、禁食、再补给与激素断路](results/world/reserves.md) | 分开核算可用糖、长期储备、蛋白、消化和活动支出。无食物时会耗竭，适时补给可恢复。核对每一步物质收支及激素对神经输入的作用。 |
| F2 独立饮水 | ☑ **基本完成（单水源）** · [左右互换、湿度断路、先禁水再供水](results/world/water.md)。[自由活动](results/world/free-water-80509.json)体水由 64% 升至 82.71%，持续接触才回到 94%。[多源环境的饮水与 BiT 对照](results/habitat/choice-3-02.md) | 提供无糖水源，区分缺水与缺能量。能主动寻水、接触、实际吞入、恢复水分并停止饮水。禁水与恢复供水应产生不同结果。 |
| F3 昼夜与睡眠 | ☑ **基本完成（稳态与唤醒）** · [移相和反弹](results/life/sleep.json)、[关节唤醒](results/life/sleep-body.json) | 用昼夜移相、唤醒刺激、睡眠剥夺和反弹区分睡眠、普通静止、卡住和濒死。睡眠不能只由时钟切换。 |
| F4 清洁与防护 | ☑ **基本完成（头和胸部）** · [33 场](results/life/grooming.json)，未覆盖翅面和腹部 | 不同部位落尘引起对应动作，实际擦拭减少污染并恢复感觉。被打断后依据剩余刺激调整。 |
| F5 失能与死亡 | ☑ **基本完成（单项应激）** · [失水、热负荷和不可逆测试](results/life/stress.json)，热修复借用近缘物种数据 | 区分饥饿、脱水、热应激的可逆失能与不可逆死亡。验证临界前补救与死亡后停止活动，不能靠固定寿命、无限储备或静止不耗能通过测试。 |

### G　整合验收

| 编号 | 状态 | 达到基本完成还要证明什么 |
|---|---|---|
| G1 长时运行 | ☑ **基本完成（长时模式，24.25 小时）** · [活动续算](results/habitat/restart-active.json)跨进程 42,585 步一致，另有[开销与失水死亡](results/habitat/)、[关节短窗](results/life/checkpoint.json) | 连续运行跨昼夜，记录仿真时间、真实耗时、内存、异常值、能量和水分误差。断点恢复保留神经、身体、记忆、激素与随机状态，并与连续运行比对。 |
| G2 无人干预生存 | ☐ **未达到联合条件（三批均已完成，第三批保留反例）** · 第一批的生活判据各 10/10，但暗期着陆未通过。第二批生活判据为 3/10、10/10、9/10。第一布局 7 只独立饮水各只有一轮，第三布局 1 只死亡。[第二批联合检验](results/survival2/) · [冻结参数](results/cohort/frozen.json)和[逐场结果](results/cohort/README.md)、[交互时间轴](https://megagimen.github.io/Cyber-Fruitfly/life.html)、[按原初态重跑](https://megagimen.github.io/Cyber-Fruitfly/adult.html) | 执行下方同一套整合实验并公开完整结果。所有关键行为必须在同一配置中共存，不能为每项切换到最有利的控制器。 |

## 跨昼夜整合试验

已按[冻结方案](habitat/PROTOCOL.md)开始执行。工程阈值未用活体统计校准。正式测试前已冻结版本、参数、环境、种子生成方法和失败判据。

1. **先证明环境能检验生存。** 记录无食、无水、无热量、正常供给四组的储备曲线。若靠初始储备即可撑过测试，延长观察至需要补给，禁止通过临时加快消耗制造差异。
2. **运行同一只成虫的完整生活。** 先运行 24 个仿真小时检查稳定性，正式验收至少连续运行 48 个仿真小时，覆盖两个完整昼夜，并观察到两轮实际取食和饮水。提供两类食物、独立水源、温湿变化、障碍及昼夜光照。预先安排资源移位、局部耗尽和短时威胁。外部刺激可以持续，不能向个体发送动作。
3. **用陌生场景复测。** 至少三种未用于开发的布局，每种至少十个独立初态。建议每种布局至少八成个体存活，且这些个体都完成重复补给、休息唤醒和环境变化后的恢复。另做多只共处组，单列每只的结果。
4. **排除伪成功。** 资源不守恒、无接触摄入、卡住却不消耗、数值发散、人工救援或重置都不得计作成功。报告全部死亡、超时和失败，不只展示成功视频。用配对断路和恢复实验解释关键环节。
5. **留下可复查的结论。** 记录版本、运行命令、真实与仿真时长、每场资源曲线、事件与失败原因、内存峰值、对照结果和论文偏差。若使用加速生理或简化求解，先在重叠时段验证与完整求解的一致性。

## 单独追踪的繁殖目标

按当前范围验收到产卵，不要求养育。繁殖不决定单只成虫的生存验收，产卵也不能单独证明种群可持续。

- [x] R1 **求偶与接受（短时双体）**。[32 场自由运动和断路](results/reproduction/courtship.md)。完整组 8/8 在同一场有接近、鸣唱、听觉传入、开启、前足抓握与接合。性肽预置的两组拒绝相关伸出增加且未接合，关闭 SPR 后恢复。接合时长不足以独立证明转移。
- [x] R2 **交配与射精（指定初态、带反向载荷的对照）**。[自然配对 75 分钟](results/reproduction/held-pair.md)中，接合持续 1,302.57 秒，实际转入 4,000 个模型精子，之后无外力分离。[240 秒中断](results/reproduction/interruptions.md)零转移，500 秒中断前转入 966 个，之后零新增。断路与复原见[器官对照](results/reproduction/README.md)。[旧模型](results/reproduction/continuous-develop-intact.json)同样发生过转移，但直到结束仍然没有松开。
- [x] R3 **产卵（已有成熟卵、软面、两个起点）**。同一只雌蝇开局没有储精和子宫卵，经过接合、储精、分离和排卵，在第 2,884.83 秒使用一个储存的模型精子，在第 3,675.07 秒将卵排到外界。[查看落卵前后](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-motor-heldA-intact&s=3675.07)。[最初 46 场单雌对照](results/reproduction/sites.md)包括未交配产卵和关闭子宫运动输出。[上行反馈同初态复测](results/reproduction/sites-repeat.md)未交配组退化到 0/8，[新初态的 60 秒试验](results/reproduction/sites-held.md)中已有储精组 8/8、未交配 4/8、关闭 CMU 后 0/8。不能据此断定真实生育率、换位重试或种群延续。[增加掘入反馈的同一初态](https://megagimen.github.io/Cyber-Fruitfly/cycle.html?run=continuous-probe-heldA-intact&s=3689.53)与[另一个开发初态](results/reproduction/continuous.md)分别在 3,689.53 和 3,678.98 秒落下一枚受精卵。[独立的器官力学比较](results/reproduction/travel.md)中，未交配落卵 6/8，关掉 CMU 后 0/8。原主观察室仍保留 `fertile` 代理。

## 更新记录

| 日期 | 版本 | 变化与证据 | 仍待解决 |
|---|---|---|---|
| 2026-12-18 | [f4c1614](https://github.com/MegaGimen/Cyber-Fruitfly/commit/f4c1614602e534be4025cfba60ffe6f7d473083f) | 建立基线。B2 在限定场景基本完成，见[复飞时间线](results/world/contrast-activity.svg) | 尚无跨昼夜、独立饮水和多需求冲突的整合验证 |
| 2026-12-19 | [饮水实验版](results/world/water.md) | F2、D1、F1 接入体水、AKH、ISN、BiT 与口器。保留[早期吞咽漏流](results/world/water-pilot/water-recovery.json)及修复后对照 | 不能证明主动循湿，连续接触末段仍有吞咽。三项继续开放 |
| 2026-12-20 | [水、营养和因果干预](results/world/decision.md) | F1、F2、D1、D2 在限定条件基本完成。[旧积分的失败](results/world/water-pilot2/README.md)已保留。新的 0.5 ms 口腔子步通过 0.8 秒回归 | 普通水果和醋香条件必须分开。全图中 DNa02、MN9、ISN 及 BiT 未见放电。仍无整合生存结论 |
| 2026-12-20 | [身体维护实验](results/life/README.md) | F3、F4、F5 分项基本完成，G1 完成保存与续算的短期检查 | 夜间预适应没有模拟身体。胸部采用刚毛覆盖区近似。热致死风险与恢复时间均需独立校准 |
| 2026-12-20 | [感官、记忆、重访](results/habitat/memory.md) | A1、C3、D3 在各自试验范围内基本完成。保留反转失败、失去气味后飞走和[早期失水死亡](results/habitat/pilot-old.tsv) | 关节与长时版本的普通双选仍有差异。重访测试只覆盖短程。两次存活不足以推断群体生存率 |
| 2026-12-20 | [跨昼夜、唤醒与续算](results/habitat/restart-active.json) | G1 在 [f225db3](https://github.com/MegaGimen/Cyber-Fruitfly/tree/f225db3) 的长时模式基本完成。相同检查点恢复后有 17,320 个运动步，状态流和末态一致 | 使用周期平均的步态和翅力，不能视作逐关节生存证据。留待 G2 复测持续性 |
| 2026-12-20 | [228 场气味试验](results/life/wind.md) | C1 在局部投射和关节身体中基本完成。保留 0/6 失败基线与中断、风向、移位、绕行对照 | 移位时一场未抵达，一场不足 1 nL。不据此推断主动视觉避障 |
| 2026-12-20 | [关节承重](results/life/incline.md) | A2 基本完成。60 场五组干预，足端滑移速度为代理量。初次竖直面 1/4 成功，修改接触反馈后 4/4 留出初态上爬 | 开放翼动力后脱离竖直面的飞行仍不稳定，B1 继续开放 |
| 2026-12-20 | [从竖直面离地](results/life/peel.md) | 24 场关节试验区分离墙和抗重力。36 cm 箱体均在触边前离地，小室 90° 的 8 场仅 1 场通过 | 仍需验证自主离开死角和失足恢复。大箱离开墙后 6/8 仍触及边界 |
| 2026-12-20 | [长飞行、着陆与复飞](results/habitat/flight.md) | B3 在长时身体中基本完成。首次小室 4/12 满足在线标准，复查轨迹 3/12。修正后新初态 12/12。另有[两种身体的误差](results/habitat/agreement.md) | 缺少滚转。第一只 48 小时存活的开发样本夜间仍有视觉，未计入 G2 |
| 2026-12-20 | [有限食水与同伴接触](results/habitat/competition.md) | E1 在近端争用中基本完成。四只个体同时面对 15 nL 糖液和 15 nL 水，每步核对库存和口腔留存 | 关节组 4 场交叉接近只有 1 场饮水约 0.9 nL。单列群居长测 |
| 2026-12-20 | [食源耗尽与再饥饿](results/habitat/refeed.md) | C2 在 9 场营养对照与同一生命重复摄食的限定范围基本完成。首滴耗尽后 3/3 在第二处实吞，三个大滴组都在有食物时停止。保留[旧口器失败](results/world/oral-contact.md) | 无热量甜味组 3/3 在一小时内用尽 2,790 nL，液体周转过快。再次进食的个体仍在 22.79 小时后死于失水 |
| 2026-12-20 | [障碍物和感官对照](results/life/obstacles.md) | 3 个种子各做镜像。完整组高墙、宽墙接触共 0.02 秒，遮墙共 42.95 秒。低墙完整组仅 2/6 吞咽 | 运动墙首次未能主动避开，6/6 发生碰撞，保留 B4 待查 |
| 2026-12-20 | [局部水汽与自发转向](essay.md#929-走动时的方向波动与局部湿度) | [预试](results/habitat/development/develop-119531-normal-0d53399e.json)在相同初态运行 24.25 小时，取食四轮、独立饮水两轮，体水终值 81.2%。没有复位或补给指令 | 预试不计入 G2。[同一感官输入](results/habitat/overlap-s3.json)吻合，[自由运动](results/habitat/compare-s3.json)存在偏差，含气味的关节选择与长时近似不能互相替代 |
| 2026-12-20 | [正式试验 V1](results/cohort/README.md) | G2 进入整合验证。参数与版本在 [5f76281](https://github.com/MegaGimen/Cyber-Fruitfly/tree/5f76281) 登记。第一布局去食和无热量分别在 6.72 和 6.75 小时耗尽能量，撤掉独立水源后 21.59 小时失水死亡 | 剥夺组不是正常供给组的分母。无食样本约 65% 的能量支出来自振翅，活动强度仍需与活体比较 |
| 2026-12-20 | [站稳与脱困](results/life/recovery.md) | B1、B5 限定范围基本完成。保留关节 9 秒窗口与相同初态 30 秒扩展。高速碰撞后倒置从 24.62 秒降至 1.06 秒。简化版两轮各 24/24 自行脱困，关闭翼动力后各 24/24 | 失黏时还有足端负荷。关节关闭翻身翼驱动后反馈抓握组 0/12。预登记的方向波动新组另列，不能用长时身体证明翻身 |
| 2026-12-20 | [繁殖分项 R1](results/reproduction/courtship.md) | 独立初态各 14 秒。8/8 同一窗口内具有接近、发声和接触。两组交换化学或神经输入后开启与接合改变，复原重跑一致。跨标本编号严格分开 | 关闭前足性梳后两例仍短暂接合。有一场完整试验的最长接合 0.85 秒。R2 和 R3 尚需独立实测，不并入 21 项 |
| 2026-12-20 | [自由选址](results/reproduction/sites.md)与[上行反馈](essay.md#938-产卵器压到硬地以后怎样收回) | 46 场各 30 秒，关闭 oviDN、子宫前运动支路和 CMU 均 0/2 落卵。完整组两面均访问后落卵两次，两侧各一枚。另有 176 段论文标注和 70 场固定位置对照 | 初始有卵。不能单凭落卵数推断偏好，也不能当作已经完成生殖。新反馈的中等顺应性固定组比旧版差，保留这一退化 |
| 2026-12-20 | [9 场剥夺对照](results/cohort/controls.md) | 无食和甜液无热量各 3/3 都耗尽储备。撤去独立水源后 2/3 依靠食物中的水活到 48 小时，另一只失水。所有对照均来自预先登记的初态 | 饥饿时振翅能耗高，无热量组过量饮入。正常供给 30 场和 3 场共处单列，G2 尚未通过 |
| 2026-12-20 | [末端反馈复测](results/reproduction/sites-repeat.md) | 50 场含原有 46 场及 4 场断路。已有储精组仍为 5/8，未交配组由 4/8 变为 0/8。原先压在软面外的个体能收回，未见在 30 秒内换位再压 | 未交配组有四只触及软面却未能排出。[同一组神经输出的力学比较](reproduction/burrow/PROTOCOL.md)单列，不替换原记录 |
| 2026-12-20 | [首两只正式个体与昼夜拆分](results/night/) | 两只均通过 48 小时的原定生存条件。1-01 取食 9 轮、饮水 4 轮。2-01 取食 9 轮、饮水 8 轮。明期 32 次着地，31 次减速并伸足，暗期 1,579 次中为零 | B3 重开。保留 75 秒短窗与 48 小时原记录，不能把终点存活当成各次着陆均受控。新模型在主试验之外另测 |
| 2026-12-20 | [选址新初态](results/reproduction/sites-held.md) | 四个种子成对换位，每场 60 秒。已有储精的 8 场均实际落卵。有 4 场在此前访问过两面，这 4 枚都在无糖面。两片均无糖时左右各 4 枚。未交配组有 4 枚未受精卵，CMU 断路后 8 场均触地且留卵 | 没有观察到收回后改变压入点。不能从 4 个独立种子推断总体偏好，也不能由预置卵证明完成同一对的全过程 |
| 2026-12-20 | [实际机械中断与旧版受困](results/reproduction/interruptions.md) | 两场各 700 秒，最初 240 秒及其前的 426 个记录点一致。中途分开后已有转移量没有继续增加。旧版 84971 已受精，4,500 秒仍未松开，无卵排出 | R2 需核查自然松开时的对位和转移，旧版与留出组初态不同。保留失败，使用相同初态另做对照 |
| 2026-12-20 | [移动高墙](results/life/moving.md) | 新回路的累计接触时间从 3.01 秒减至 2.02 秒，碰撞数却从 4/6 增至 5/6，吞咽从 5/6 降至 4/6。唯一的无碰绕行并摄入在原版和遮挡组也能做到 | 接触变短不足以证明主动避让。保留原始评分和所有失败，另用[方向与相位分离的复测](motion/PHASES.md)判读 |
| 2026-12-20 | [同一对 450,000 步](results/reproduction/held-pair.md)和[时间轴](https://megagimen.github.io/Cyber-Fruitfly/cycle.html) | R2、R3 在规定条件下基本完成。两种中断分别与自然组的前 426、557 个保存帧一致。终止压力与接合解除分开记录，转移、储存、损失及受精逐项守恒。最终一枚受精卵在体外 | 只确认均匀软面上的一次连续链条。起始已有成熟卵。接合姿态、卵的受精过程和材料力学仍为简化，不能视为完整种群生活史 |
| 2026-12-20 | [1-01 暗处重算](results/night/incident.md)和[129 场照明与飞行对照](results/night/preliminary.md) | 从原初态至第 16 小时，192 个五分钟采样一致。503 次离地有 402 次不超过 0.1 秒。原版五分钟 42 次离地中有 40 次伴跳肌脉冲 | 翅部反力组五分钟内接地 11 次，均有伸足，减速 0/11。B3 保持开放 |
| 2026-12-20 | [3-02 液体摄入](results/habitat/choice-3-02.md) · [正式记录](results/cohort/3-02-normal.json) | 第 3,600 秒同状态，完整组 12 秒内足触糖液 4.20 秒，唇未接触、摄入 0。关闭 BiT 时吞入 62.71 nL。未经干预的个体随后先饮水再摄糖，48 小时实际取食 9 轮、饮水 3 轮 | 这是事后复核，不能证明先饮水是普遍规则。G2 六只正常个体均通过，待测正常组仍有 24 只 |
| 2026-12-20 | [触角和振翅维持](results/night/sensory.md) · [冻结参数](https://github.com/MegaGimen/Cyber-Fruitfly/tree/59ce86b/night) | 新增维持调制后，3 个开发初态的暗处接地 7/7 同时伸足和减速，同一异常时段为 9/9，关闭调制为 0/10。明期原初态 12/12 通过 75 秒完整循环。新增[可运行的 5 种光照条件](https://megagimen.github.io/Cyber-Fruitfly/adult.html?run=light-dusk) | 开发数据用于选择参数。新初态已经观察到暗处未减速触地，B3 保持开放 |
| 2026-12-20 | [明暗各 12 场及 12 场回归](results/night/round1/) | 59ce86b，六个新种子各两种风况，每场 150 秒。明暗起飞分别 100 和 71 次。暗处 64 次落地均伸足，46 次兼有减速，其中 42 次随后有复飞。按末段独立读数仅 38 次同时符合 | 暗处 71.9%，未达 80%，有 7 段结束时尚未落地。6 组断路和关灯实验另列，不参与完整组分母。不能把开发组的 7/7 外推 |
| 2026-12-20 | [两个新正常个体](results/cohort/)与[12 次关灯](results/night/round1/#固定时刻关灯) | 版本 7168eac，1-03 在 48 小时内取食 10 轮、饮水 5 轮，2-03 分别为 8 和 4 轮，均通过。照明实验版本 59ce86b，六个种子两种风况各 150 秒，关灯时 1 只已经伸足，余下 11 只都出现了伸足 | 关灯后 150 ms 内前进速度停止或反转 0/12。完成伸足没有复现完整的关灯响应。22 个正常初态及 3 个共处试验尚待完成 |
| 2026-12-20 | [单侧和双侧刺激](results/life/laterality.md)、[跨标本核对](results/life/mdn.md) | 两个种子各七种输入、每组 2.5 秒。13691 的未刺激对照前 0.7 秒只有 0.09 秒承重。16 对 MDN 与后胸中继的连接有无在两个标本一致。新增两条分支的 54 场局部试验已核对 | 左右转向仍有反例，不能把空中运动当成地面转身。另测限制飞行的刺激组。B4 尚未通过 |
| 2026-12-20 | [近地力开发组](results/night/floor.md) · [第二轮登记](wake/VALIDATION.md) | 三个初态各 75 秒和既知失败种子两种风况各 150 秒。暗处联合接地从 13/19 增为 17/20 | 最快接地速度升高且严格循环减少。保留全部反例，再用六个未参与选择的初态复测 |
| 2026-12-20 | [三个额外存档](results/night/round1/matched.md) | 59ce86b。各 300 秒共 12 场。1-03、2-01 原版分别 53、49 次起飞，加入同一套气流调制后降为 12、4 次，完整落地 11/12、4/4。仅撤下这项调制则为 0/9、0/14。3-02 各条件均未起飞 | 选取时段受已有异常影响。不能与新初态的落地分母合并，未起飞也不当作着陆成功 |
| 2026-12-20 | [单眼输入](results/night/ocelli.md)及[递质来源](results/night/nt-source.md) | 3 个开发初态各 11 种条件，4.6 秒，关灯时单眼正响应模型 0/3 停止前飞，反相 3/3。165,122 个图中编号按共识字段核查 | 改变初级输入极性没有充分物种证据，故未采用。3,602 个细胞仍无标准共识标签，标签核对不替代膜电导测量 |
| 2026-12-20 | [正常组前十只](results/cohort/)和[昼夜分开核算](results/night/) | 7168eac 各 48 小时。第 1、2、3 布局完成 4/10、3/10、3/10，十只均通过个体判据。1-04 独立饮水 4 轮，3-03 为 3 轮 | 暗期 8,904 次落地均未达到原来的联合判据。存活不代表全部运动都符合生理。第 12 号补充初态和新模型仍单列 |
| 2026-12-20 | [落地通路的配对干预](results/night/round1/)及[近地流场方向](results/night/floor.md) | 第一轮六个新种子两种风况各 150 秒。去掉着陆下行后 53 次接地伸足为 0，仍有 50 次减速。去掉 L3 后 91 次接地伸足为 0，仅 9 次减速 | 额外触角扰动反向也有 17/18 的联合接地，不能仅凭开发成功数决定生理极性 |
| 2026-12-20 | [近地力的第二轮明暗复测](results/night/floor1/) | 21e2881。明室回归 12/12，新种子 6 个各两种风况，每场 150 秒。明处起飞 101 次、暗处 79 次，暗处联合着陆 64/70，61 次其后有复飞，9/12 场有严格完整循环 | 末段 600 ms 复测只确认 47/70。9 段结束时还在空中。需要控制组和额外跨昼夜验证，不能把近地的被动力全部归因于神经 |
| 2026-12-20 | [先排除空中转向](results/life/ground.md) | d38ce41。四个初态共 28 场，每次 2.5 秒。持续承重时，刺激后的前 0.7 秒双侧 LC16 或 MDN 都令 4/4 个体实际后退 | 左右单侧刺激同时符合预期的初态，LC16 和 MDN 各 0/4。没有交换左右标注，另核查后胸新支路 |
| 2026-12-20 | [生存试验前 21/42 场](results/cohort/) | 7168eac。2-04 和 3-04 各 48 小时，均取食 9 轮，分别独立饮水 8 轮、3 轮。正常组现有 12 只完整通过，另 9 场为剥夺对照 | 每个布局 4/10。尚不能按已完成的 4 只推断其余 6 只。共处组单独计数 |
| 2026-12-20 | [同初态的物理和气流调制对照](results/night/floor1/) | 21e2881。六个新初态、两种风况、150 秒，完整 64/70，去近地力 55/70，去气流维持调制 14/67。各场最大末速的中位数分别为 19.77、22.18、119.12 mm/s | 支持两种因素都有作用。其余干预和跨昼夜验证尚未全部跑完，B3 保持开放 |
| 2026-12-20 | [逐关节绕行观察](observe/screens/README.md) | 95387 正侧，原相位 0.91 秒首次撞墙，6.4 秒内未吞咽。仅将运动相位加 π，完整组无碰撞，2.59 秒清出、3.44 秒吞咽。原回路和遮挡组有碰撞 | 工程复算的四条轨迹均与实验读数匹配。这是已有种子的单例，不计作新种子的独立避障验证。镜像还有未吞咽的情况 |
| 2026-12-20 | [复眼降照度](results/night/facets.md) | B3 另测 18 种亮度输入与 33 场 4.6 秒空中试验。三个初态第 4 秒关灯，完整组 3/3 伸足，前进速度过零 0/3 | 真实极性的前级通道未能解释关灯后的急停，不改用反相或选取断路组 |
| 2026-12-20 | [两轮触角断路](results/night/floor1/) | 59ce86b 与 21e2881。两批各六个初态，两种风况各 150 秒。关闭触角气流传入后，伸足且减速分别为 9/68 与 15/74 | 完整组分别为 46/64 与 64/70。两批初态不同。只关闭新增维持调制另计 |
| 2026-12-20 | [六场连续双体记录](results/reproduction/continuous.md) | R2、R3。四场 4,500 秒，两个 700 秒中断。早期开发组仍卡住。相同初态局部抑制版自然分离并落卵，留出组加入掘入反馈后仍有一枚受精卵排出，晚 14.46 秒 | 两个起点，其中只有一个独立留出，不能估计生育率 |
| 2026-12-20 | [生存试验前 23/42 场](results/cohort/) | 7168eac。14 只正常单体中 14 只存活，14 只满足个体判据。830.35 仿真小时，含九个对照。| 新增 1-05、2-05 均取食 9 轮，饮水 4、8 轮。两只暗期合计 1,680 次接地仍无主动伸足 |
| 2026-12-20 | [左右视野与转向电流](results/life/visual-steer.md) | 6a22fc9。三类视觉投射 339 枚，中继和下行各两对，12 种处理各 9 种输入。单侧遮光后左右信号方向相反。空场和全黑不改变原短窗运动 | 全场遮光仍有偏置。谷氨酸突触改为兴奋性，方向会反过来。尚需实际绕行复测 |
| 2026-12-20 | [固定墙迁移](results/life/room-screens.md) | 两版本各 48 场，原长时身体与近地力版均在 30 秒见到 3/6 以上无碰撞绕开并实吞。分别报告 6.4 秒及 30 秒 | 原版高墙提前向食物一侧横移仅 1/6，近地力版两种墙均不足 3/6 |
| 2026-12-20 | [视觉投射开发组](results/life/steering.md) | 5ddb837。三初态、两侧共 60 场。用 339 枚真实投射的七向近似替换原转向公式后，碰撞时间短于遮挡组，长于原公式组 | 两种墙各 0/6 无碰撞绕行后吞咽，保留原版本和独立新初态 |
| 2026-12-20 | [首轮低照度 120 场全部结束](results/night/round1/) | 59ce86b。旧室回归和九组明暗处理，12 场一组。单独撤掉触角对振翅维持的调制，暗处伸足与减速同时出现 14/68 | 完整组 46/64，未过 80%，第一轮正式判为失败。第二轮保持新初态与不同版本单列 |
| 2026-12-21 | [近地力版 132 场完整记录](results/night/floor1/) | 21e2881。明室 12/12 通过。独立明暗起飞分别 101 和 79 次。暗处 64/70 同时伸足和减速，随后重新承重起飞 61 次。关闭 L3 时 0/93 伸足 | B3 短时判据通过。关灯时 0/12 在 150 ms 内停止前进。预留的 3 个新初态仍需跨昼夜检验 |
| 2026-12-21 | [光轴与敏感度](results/life/aperture.md) | 393f7e6。778 条光轴，40 个台架输入，1,920 个后级更新逐项一致。参考表内中位角差由 16.90° 改为交错验证 0.63° | 雄蝇与参考雌蝇的真实误差未知。自由绕行和实际摄入另验 |
| 2026-12-21 | [改变半个周期](results/life/counter.md) | 802bf9f。六个相同起点各有完整、原版和遮挡。原相位中有利配对 0/6，反向 3/6。相位加 π 后有利配对 3/6，反向 0/6 | 其中只有一场完整组避开且原版和遮挡均撞。额外四相位仍须保留独立种子 |
| 2026-12-21 | [108 场七向视觉复测](results/life/steering.md) | 5ddb837。三种新初态、左右互换，30 秒完整组高墙实吞 4/6，宽墙 3/6 | 两种墙无碰绕过并吞咽仍为 0/6。原转向公式在同一批起点的这项读数为 5/6、3/6，未用新控制器替换正式生存版 |
| 2026-12-21 | [近地力观察室](observe/adult/) | 21e2881。页面可选 132 个短窗配置和 3 个额外的跨昼夜初态。网页求解程序在每种短窗各重跑一场，核对 15,760 个记录时刻和三个长时初态各 2,000 步 | 浏览器程序的短窗复算不能替代实际长时试验 |
| 2026-12-21 | [固定墙后气味与风](results/life/ventilation/) | f642b41。六个稳态场在两种格距上独立复核。固定采样处无墙的左右浓度差为负，高墙、宽墙为正，内壁通量为零 | 只适用于固定高墙，不包含运动诱发的涡流。触角得到不同输入不保证自主绕行 |
| 2026-12-21 | [分离转动与轮廓扩大](results/life/retinal.md) | b7f1b2e。28 组对照。纯左转的快速响应峰值由 0.504 降至 0，扩大刺激仍为 0.581 | 纯转动每步与采样列对齐，尚需与真实的身体反馈比较 |
| 2026-12-21 | [眼部几何的 96 场开发对照](results/life/aperture-body.md) | 0c9c116。每种墙的完整组有 5/6 避免直接碰墙，身体接触累计都降到 0.06 秒 | 30 秒内两组均无一只通过远端或吞咽。相同初态撤下内墙后 6/6 吞咽。避免相撞仍未转化成找回食物 |
| 2026-12-21 | [生存试验前 25/42 场](results/cohort/) | 7168eac。16 只正常单体中 16 只存活，16 只满足个体判据。926.35 仿真小时，含九个对照。| 新增 1-06、3-05 两场都取食 9 轮并独立饮水 4 轮。暗处共 2,336 次接地没有主动伸足，不能作为 B3 的通过证据 |
| 2026-12-21 | [翼幅与高度反馈](sustained/) | 4a0d2ca。重算实测基线变化 +17.82%、减幅响应衰减 52.20%。同初态短跳 44 场干预，4 次去掉 DNa10 都过度升高 | 66 场模拟有 18 场未保持振翅。向下 112.5°/s 的全窗配对仅 1 组可比。不能将直接去除 DNa10 用作修复 |
| 2026-12-21 | [后胸中继和电耦合的关节对照](results/life/mdn-transfer.md) | 28 场新增刺激与相同原始状态配对。两侧一起刺激 LC16 或 MDN 时，4/4 能净后退并承重 | 单侧刺激后左右方向均符合的仍为 0/4。没有反转标签或按刺激侧规定执行器 |
| 2026-12-21 | [PLP213 投射](results/night/plp.md) | e1a8a90。49 组单独输入、32 场短跳和 66 场约束测试。四次短跳均延长，峰高中位数从 0.94 增至 2.38 mm | 延长一秒且安全落地为 0/4，净空五秒 0/4。约束组全窗振翅从 48/66 降至 47/66，不采用该版 |
| 2026-12-21 | [相同起点固定墙对照](results/life/motion.md) | 关节身体。固定高墙、宽墙各 6/6 提前侧移且最终吞咽，遮挡分别为 0/6 吞咽。无墙 6/6 吞咽 | 宽墙仍有 3/6 发生接触。最初移动相位下遮挡时的无碰成功率更高，仍须看独立相位 |
| 2026-12-21 | [产卵器接触和累计推进](results/reproduction/travel.md) | 50 个原有配对和 24 个新配对。新初态使用累计推进后，未交配落卵从 3/8 增至 6/8，有储精维持 7/8，关 CMU 后 0/8 | 尚无证据说明落卵一定成功埋入，不能把左右交换当成八个独立种子 |
| 2026-12-21 | [密集视野的 96 场留出对照](results/life/aperture-body.md) | 三个新种子分别镜像。30 秒时高墙和宽墙各 4/6 没有直接碰撞，内墙接触合计 0.21 和 0.24 秒 | 两种墙都没有完整组通过后吞咽。只有避开，没有恢复寻食，不通过 |
| 2026-12-21 | [近地力版跨昼夜补测首场](results/night/floor1/days/) | 1-12 在 40.26 小时能量耗尽，7 轮摄食、4 轮饮水。首个明期 47 次均不足一秒，次日明期有 59 段净空五秒、44 次完整循环 | 暗处 407/418 次接地伸足且减速，但每小时起飞 25.77 次，明处为 5.92 次，方向相反。保留死亡，B3 继续开放 |
| 2026-12-21 | [第 39 小时同状态复算](results/night/frequent.md) | 54c7a83。十种处理各 300 秒。暗处 7 次起飞，撤去逃逸后仍 7 次，关闭 OA 或启动募集各 0 次 | 停飞的两组仍未吃到食物。照亮后的同初态有 5 次起飞并实吞 220.07 nL，不能据此区分多种光感受作用 |
| 2026-12-21 | [20 个暗处复算窗口](results/night/saturation.md) | 5a5d0ed。相同状态下改变照度增益，初态 1-12 第 39 小时起飞从 7 降至 2 次，仍零摄食。照亮且撤下罗盘地标后吞咽 235 nL | 第 16 小时的照亮对照也未摄入。起飞增益没有候选通过 |
| 2026-12-21 | [局部气流与实际吞咽](results/life/ventilation/behavior.md) | 050007a。96 场，密集静态组高墙、宽墙前均 6/6 提前侧移，均 0/6 吞咽。仅撤下新增视觉电流时都有 6/6 吞咽 | 需区分绕过气味传播范围、长时间视觉回避和真正的绕行 |
| 2026-12-21 | [生存试验前 27/42 场](results/cohort/) | 7168eac。18 只正常单体中 18 只存活，18 只满足个体判据。1022.35 仿真小时，含九个对照。| 三个场地各完成 6 只。2-06、3-06 各取食 9 轮，独立饮水分别 9、6 轮。近地力补测的死亡记录始终另列 |
| 2026-12-21 | [视觉响应时程](results/life/retinal.md) | 84 场开发试验。6.4 秒内，高墙下快速补偿与不补偿分别有 2/6 和 3/6 无碰实吞 | 宽墙均为 0/6。没有选出只凭时间响应就能通过的条件 |
| 2026-12-21 | [触角和前足分开的 16 组试验](results/night/front-touch.md) | 第 39 小时仅增加触角时实吞 220.20 nL。额外加入前足时没有摄入，关闭 TLA 后触壁从 1.51 增至 97.25 秒 | 两个窗口的主假设不通过，另行登记其他个体的匹配对照 |
| 2026-12-21 | [近地作用 105 场](results/night/floor.md) | 四个开发初态、五种环境配置。暗处完整近地作用下 17/20 伸足兼减速，去掉触角维持调制后 7/21 | 五场中只有一场满足完整循环。独立复测和跨昼夜试验另计，保留 B3 未勾选 |
| 2026-12-21 | [局部气流与视觉时程](results/life/combined.md) · [另一个暗期触觉起点](results/night/front-repeat.md) | 开发组 6.4 秒内高墙和宽墙各 6/6 从地面绕过后实吞。2-12 第 16 小时仅补触角后五分钟摄入 187.87 nL | 静态墙不代表移动避障，短时摄食也不能推断存活。60 场新墙试验和三只全程接触试验已登记 |
| 2026-12-21 | [长时身体留出 60 场](results/life/held-air.md) | ab01f37。三个新初态各两侧，6.4 秒和 30 秒高墙、宽墙各 5/6 无碰实吞。宽墙遮挡和视觉断路均为 3/6 | 高墙两种对照也有 5/6。没有复现两种墙均有利，全部完整组均走路通过 |
| 2026-12-21 | [空中遇墙 120 个副本](results/life/airborne.md)与[方位断路 144 个副本](results/life/bearing.md) | 12 个自主离地状态各两侧。原版连续绕过 0/24，补方位并撤下静态转向公式后 3/24 | 遮挡组也没有身体撞击，不能证明避免了身体碰撞。关闭 DNp03 后翅干涉增多 |
| 2026-12-21 | [216 个独立飞行副本](results/life/air-load.md) | 4d0bb16。新 12 个初态各两侧，完整组 3/24 有内墙翅接触，遮挡与关闭 DNp03 各 12/24 | 只有 1/24 全程无翅接触清出，另外两种处理在该起点也能清出。身体和翅两项配对条件均未满足 |
| 2026-12-21 | [跨昼夜补测 2/3](results/night/floor1/days/) · [触觉复测](results/night/front-repeat.md) | 第二只活满 48 小时，取食 9 轮、饮水 4 轮。暗处 129 次中 123 次伸足减速，121 次随后复飞。两时段原轨迹逐字段一致 | 第一只仍计死亡。第二只暗处每小时 5.375 次起飞，高于明期 2.625 次。39 小时的五种处理均未醒来 |
| 2026-12-21 | [生存试验前 29/42 场](results/cohort/) | 7168eac。20 只正常单体中 20 只存活，20 只满足个体判据。1118.35 仿真小时，含九个对照。| 三个场地通过数为 7/10、7/10、6/10。1-07 与 2-07 取食 9、10 轮，饮水 3、6 轮。1-07 的复飞次数高达 1849 次，存活不代表频率合理。 |
| 2026-12-21 | [移动屏障 48 场独立复测](results/life/phases.md) | 两个新初态各两侧和四个相位，每组 6.4 秒。完整组累计碰撞 6.18 秒，遮挡组 11.74 秒。符合主动避让配对 2/16，反向 1/16。B4 在限定范围勾选 | 两个正例都来自 136147。原版累计碰撞仅 3.53 秒，整体更少。89179 正侧相位零为反例 |
| 2026-12-21 | [32 场地面释放](results/life/air-food.md)及[24 个启动干预窗口](results/life/air-odor.md) | 四个开发起点，完整组 0/4 飞、2/4 吞。保留气味只撤掉起飞历史抑制后 4/4 飞 | 解除启动抑制还不能证明能飞到水果后落地实吞。飞过墙侧和取食另行核对 |
| 2026-12-21 | [观察室正反例检查](tools/check-obstacle-view.mjs) | `node tools/check-obstacle-view.mjs --pairs` 用观察室求解器跑完 5 场，每场 12,800 个物理步。正例实吞 3.26 秒，两组对照各碰墙 3 次。反例完整组碰墙 3 次，遮挡组零碰撞 | 逐个核对每 50 ms 的身体、墙面、接触和吞咽，以及首次事件。不能当新增独立样本 |
| 2026-12-21 | [视动反馈与逆风飞行](results/life/slip.md) | 提取 HS、H2 到 DNp15 的 955 个突触接触。台架 72 场，修复常亮缺省值后 24 个开发窗口中，组合组 2/4 飞到远侧 | 全中继假说慢速单侧方向错误。只留上游中继且保留罗盘时，前十秒平均沿上风 13.36 mm。尚未证明落地实吞 |
| 2026-12-21 | [34 场起飞和取食](results/life/forage.md) | 新起点移除历史抑制后 6/6 自主起飞，1/6 从空中清出，0/6 吃到。无墙组 6/6 实吞 | 起飞增加不能独立解决在障碍后寻找食物，不能替换整合生存控制器 |
| 2026-12-21 | [生存试验前 31/42 场](results/cohort/) | 7168eac。22 只正常单体中 22 只存活，22 只满足个体判据。1214.35 仿真小时，含九个对照。| 三个场地通过数为 8/10、7/10、7/10。3-07 和 1-08 取食 8、9 轮，饮水 6、3 轮，复飞 853、1834 次。全部完成前不判整批通过。 |
| 2026-12-21 | [28 场跨越和摄食](results/life/optic-field.md) · [回放](https://megagimen.github.io/Cyber-Fruitfly/flight-food.html?seed=921193&side=1&arm=noContrast&s=7.43) | 独立主条件 0/6 完成链，单独解除罗盘压制的对照组 1/6 完成。921193 正侧 7.43 秒飞到墙后，42.17 秒首吞 | 首次落地离果心仍有 29.94 mm，之后又起飞一次。不能认定直接飞到水果上，不能替代跨昼夜判据 |
| 2026-12-21 | [近地力版三只跨昼夜完成](results/night/floor1/days/) | 2/3 通过生活判据，1/3 暗期离地少于明期。暗处接地 623 次，603 次伸足并减速，599 次随后复飞 | 0 次满足暗处五秒净空完整循环。第一只第 40.26 小时能量耗尽。B3 继续开放 |
| 2026-12-21 | [触角与光照增益 30 个窗口](results/night/joint.md) | 每只两个时段各五种处理。只补触角共吃 408.07 nL，增益同时改为 1 后 0 nL | 两组都起飞 26 次，未达到改善条件。与原 42 场分别报告 |
| 2026-12-21 | [凹槽新初态](results/life/recovery.md) | 局部蒸发和方向波动下，9 秒时 2/6、30 秒时 5/6 正立通过 | 8839 号离开凹槽时倒置，10.30 秒才在远处直立支撑，原判据仍失败 |
| 2026-12-21 | [暗期空间对照](results/night/space.md) | 六个起点各四种环境，原箱零循环。只升顶两轮，只移侧墙零轮，同时外移六轮，来自两个个体 | 短窗不能替代整日结果。已登记[大空间同初态配对](dimming/ROOM.md) |
| 2026-12-21 | [生存试验前 33/42 场](results/cohort/) | 7168eac。24 只正常单体中 24 只存活，24 只满足个体判据。1310.35 仿真小时，含九个对照。| 三个场地分别达到 8/10 的个体通过下限，另有六个正常起点和三场双体仍待复核。2-08 与 3-08 分别取食 9 与 8 轮，饮水 6 与 3 轮。 |
| 2026-12-21 | [从零时启用触角传入的第一对](results/night/antenna/) | 1-12 在两种条件均取食 7 轮。原箱基线活到 40.26 小时，新触角组活到 39.94 小时 | 第 39 小时临时加入触角曾摄食，但全程启用未延长存活，且独立饮水从 4 轮降为 3 轮 |
| 2026-12-21 | [生存试验前 34/42 场](results/cohort/) | 7168eac。24 只正常单体中 24 只存活，24 只满足个体判据。1358.35 仿真小时，含九个对照。| 首次双体场 3-11 的两只均生存 48 小时，各取食 10 轮，分别饮水 9、5 轮。与 30 个单体分开计数，剩余 6 个单体和 2 个双体场。 |
| 2026-12-21 | [大空间对照第 1 只](results/night/room100/days/) · [原箱](results/night/floor1/days/) | 1-12 在原箱 40.26 小时能量耗尽，扩大空间后 48 小时存活，8 轮取食、3 轮饮水。暗期有 22 个完整循环 | 暗期起飞 277 次，明期 65 次，最高着地下降速度 509.48 mm/s。不是原箱通过，也未解释硬着陆 |
| 2026-12-21 | [生存试验前 36/42 场](results/cohort/) | 7168eac。26 只正常单体中 26 只存活，26 只满足个体判据。1454.35 仿真小时，含九个对照。| 场地计数 9/10、9/10、8/10。1-09 和 2-09 各取食 9 轮，分别饮水 3 和 6 轮。前者复飞 2395 次，频率差异保留。 |
| 2026-12-21 | [扩大空间第 2 只](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-room-2&s=57600) | 两只都活满 48 小时。第二只暗期完整循环 58 轮、明期 20 轮。暗处 387 次接地，340 次伸足且减速 | 暗期仍有 387 次离地，明期仅 35 次。最高接地降速 478.1 mm/s，不用净空次数抵消硬着陆 |
| 2026-12-21 | [24 个启动干预窗口](results/night/hunger.md) | 3 只原箱补测个体的 624 次夜间离地中，592 次落在起始饥饿活动至少 0.9 的五分钟窗口。仅撤起飞处的综合饥饿项后 36 次离地降至 0 | 主假设未通过。仅撤起飞处的直接 AKHR 加项组尚有 4 次，另作[回归试验](dimming/EXTRA.md) |
| 2026-12-21 | [72 场独立气流调制对照](results/night/transfer/) | 两种房间各六个新种子、两种风况、三种处理。扩大组撤双重衰减后 47/67 同时伸足减速，明亮组 12/12 有完整循环 | 暗期离地 73 次，明处 72 次。未在短窗重现超 100 mm/s 着地，无证据证明消除整日硬着陆 |
| 2026-12-21 | [起飞额外加项 60 场](results/night/extra/) | 撤去启动处独立 AKHR 加项，原室回归与新明处各有 12/12 完整循环 | 暗处起飞由 77 次变成零次，未进入长跑，不采用该改动 |
| 2026-12-21 | [三个已知高速着陆的 15 个配对窗口](results/night/descent.md) | 在首次接触前 5 秒复制。额外气流维持路径撤两项后 3/3 触地降速低于原始，并在末段也验证减速。最大案例从 509.48 降至 57.42 mm/s | 事后选极值，未替换主模型。另登记[温度交叉试验](dimming/WARM.md) |
| 2026-12-21 | [大房间全部 3 场](results/night/room100/days/) | 3/3 活满 48 小时并通过生活判据，3/3 暗期出现完整循环，共 98 次 | 合计暗期 929 次离地、明期 311 次。三只最大夜间降速均超过 400 mm/s，B3 仍未通过 |
| 2026-12-21 | [触角组第 2 只](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=life-antenna-2) | 48 小时内自主取食 9 轮，饮水 5 轮，明期起飞 108 次 | 暗处 0 次起飞，无法评价暗期着陆安全 |
| 2026-12-21 | [生存试验前 38/42 场](results/cohort/) | 7168eac。28 只正常单体中 28 只存活，28 只满足个体判据。1550.35 仿真小时，含九个对照。| 通过计数 10/10、9/10、9/10。1-10 与 3-09 各取食 17 与 9 轮。1-10 仍有 3497 次复飞和偏少的休息。尚有两场正常供给和两场双体。 |
| 2026-12-21 | [起飞处 AKHR 单独贡献减半](results/night/half/) | 新暗处离地由 75 次减至 25 次，23 次实际落地均伸足减速。两组明室各 12/12 有完整循环 | 中点为工程敏感性条件。暗处完整循环场次由 9 降至 2，触壁增加。另按原箱起点复测整日 |
| 2026-12-21 | [室温与气流反馈 72 场](results/night/warm/) | 原组在 25 和 28.3 °C 各有 0/73 和 40/71 次接地降速超过 100 mm/s。温暖时只撤翼根乘数后 1/62，撤两项后 0/64 | 观察结束时仍在飞行由 7 增至 11 次。主判据未过。另延长观察所有温暖条件 |
| 2026-12-21 | [生存试验前 39/42 场](results/cohort/) | 7168eac。29 只正常单体中 29 只存活，29 只满足个体判据。1598.35 仿真小时，含九个对照。| 通过计数 10/10、10/10、9/10。2-10 取食 9 轮、饮水 8 轮，复飞 63 次。最后一场单体与两场双体继续单独核对。 |
| 2026-12-21 | [全部温暖条件延长 60 秒](results/night/warm/tail.md) | 原来 29 次未结束飞行全部落地，新增接地未见超过 100 mm/s。第一窗口内确认离地的最终重着陆分别为 40/78、1/73、0/75 | 保留 150 秒原判据未通过。不能由三个处理中新的飞行截断倒推已结束飞行的表现 |
| 2026-12-21 | [生存试验前 40/42 场](results/cohort/) | 7168eac。30 只正常单体中 30 只存活，30 只满足个体判据。1646.35 仿真小时，含九个对照。| 三个场地各 10/10 满足个体判据。在同一控制器中，暗期 27461 次触地未见伸足兼减速，明期 689/730。仍需分别复核最后两场双体，不能用另一个模型的着陆代替。 |
| 2026-12-21 | [触角接触三对全部完成](results/night/antenna/) | 与原箱相同，2/3 通过生活判据。第三只 10 轮取食、4 轮独立饮水，暗期 108 次离地少于明期 137 次 | 只有这一只满足离地方向。第一只未活满两天，第二只暗处零起飞。不支持用短时触壁改善推断存活 |
| 2026-12-21 | [原箱增益补测](results/night/akh-half/days/) · [第二批登记](survival2/PLAN.md) | 3/3 生活判据通过，明期离地 376、暗期 346，暗期 337/346 伸足兼减速，332 次随后复飞。首次满足跨昼夜联合补测标准 | 第三只方向仍反转。三个初态都用于诊断，另以 7f45f1d 版本登记独立联合检验 |
| 2026-12-21 | [生存试验前 41/42 场](results/cohort/) | 7168eac。30 只正常单体中 30 只存活，30 只满足个体判据。1694.35 仿真小时，含九个对照。| 第 1 场地双体两只均通过，各取食 9 轮、饮水 4 轮。第 2 场地双体待完成。 |
| 2026-12-21 | [第一批 42/42 完成](results/cohort/) | 冻结版本 7168eac，1,742.35 仿真小时、22.46 CPU 小时。正常组 30/30、双体 6/6 均达到生活判据。无食或无热量的 6 只均能量耗尽。G2 生活分项在该版本通过 | 移除独立水源时 2/3 能靠食物水分存活。原版夜间接地有严重异常，B3 必须与同版本生活结果一起另作验证 |
| 2026-12-21 | [联合复测 6/42 场](results/survival2/) | 7f45f1d。累计 128.74 仿真小时，正常组完成 0/30，0 只满足生活判据。| 前两个场地的无食和仅甜味组均能量耗尽。两只无独立水源个体从食物获得水分，均活满 48 小时。 |
| 2026-12-21 | [联合复测 9/42 场](results/survival2/) | 7f45f1d。累计 191.88 仿真小时，正常组完成 0/30，0 只满足生活判据。| 第二批的 9 场剥夺对照全部完成。缺食和无热量组 6 只均耗尽能量，移除独立水源组 3 只均靠含水食物维持两天。 |
| 2026-12-21 | [联合复测 12/42 场](results/survival2/) | 7f45f1d。累计 329.75 仿真小时，正常组完成 3/30，2 只满足生活判据。| 三个布局首个正常起点中两只通过。3-01 第 34.54 小时最后进食，第 41.87 小时能量耗尽，保留死亡记录。 |
| 2026-12-21 | [第二批 3-01 的死亡前对照](results/survival2/failure.md) | 第 41 小时的 8 个副本各运行 300 秒。原始组喝水 116.67 nL，未进食。临时增加触角传入后喝水量相同并摄食 225 nL | 临时撤水、关闭 BiT 或关闭 ppk28 均未恢复摄食。触角副本不替换原始死亡 |
| 2026-12-21 | [联合复测 15/42 场](results/survival2/) | 7f45f1d。累计 473.75 仿真小时，正常组完成 6/30，4 只满足生活判据。| 六只中五只活满 48 小时。1-02 的独立饮水有 123.93 nL，但只有一轮，仍记为未通过。 |
| 2026-12-21 | [联合复测 18/42 场](results/survival2/) | 7f45f1d。累计 617.75 仿真小时，正常组完成 9/30，6 只满足生活判据。| 1-03 也只有一轮独立饮水。已结束的九只中八只存活，六只满足全部生活判据。 |
| 2026-12-21 | [联合复测 21/42 场](results/survival2/) | 7f45f1d。累计 761.75 仿真小时，正常组完成 12/30，8 只满足生活判据。| 1-02、1-03、1-04 都活满两天但独立饮水只有一轮，第一布局最高可达 7/10，本批已无法满足全部联合判据。其余场次继续。 |
| 2026-12-21 | [3-01 正式记录](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v2-3-01-normal&s=147600) · [末段加触觉](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=follow-41&s=147600) · [全程触觉](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=follow-0&s=147600) | 在第 41 小时与从零时加入触角接触的两个副本均活满 48 小时，分别取食 10、9 轮 | 只用于解释这一个初态。正式组仍保留死亡，其他起点的负结果保留 |
| 2026-12-21 | [联合复测 24/42 场](results/survival2/) | 7f45f1d。累计 905.75 仿真小时，正常组完成 15/30，10 只满足生活判据。| 15 只正常个体中 14 只存活。第 1 场地又有 1 只只喝过一轮独立水。明处 331 次完整循环，暗处 0 次。 |
| 2026-12-21 | [联合复测 27/42 场](results/survival2/) | 7f45f1d。累计 1049.75 仿真小时，正常组完成 18/30，12 只满足生活判据。| 正常组 17/18 存活，12 只满足生活判据。第 1 场地六只都存活，其中五只独立饮水仅一轮。暗处 1014/1049 次接地伸足并减速。 |
| 2026-12-21 | [联合复测 30/42 场](results/survival2/) | 7f45f1d。累计 1193.75 仿真小时，正常组完成 21/30，14 只满足生活判据。| 21 只中 20 只存活，14 只达到生活判据。第 1 和第 2 场地的第 7 只都未在暗处离地。 |
| 2026-12-21 | [联合复测 33/42 场](results/survival2/) | 7f45f1d。累计 1337.75 仿真小时，正常组完成 24/30，17 只满足生活判据。| 第 8 号三个起点都通过。24 只中 23 只存活，17 只达到生活判据。三个布局各有 2、8、7 只通过。 |
| 2026-12-21 | [联合复测 36/42 场](results/survival2/) | 7f45f1d。累计 1481.75 仿真小时，正常组完成 27/30，19 只满足生活判据。| 已结束的 27 只中 26 只存活，19 只达到生活判据。第二、三场地均已达到 8 只的下限，第一场地仍未通过。 |
| 2026-12-22 | [联合复测 39/42 场](results/survival2/) | 7f45f1d。累计 1625.75 仿真小时，正常组完成 30/30，22 只满足生活判据。| 第二批 30 场单体已齐。29 只存活，22 只达到生活判据，3-10 在食物边缘长时间不动，另查其可逆性。暗处 1665/1720 次落地同时伸足和减速。 |
| 2026-12-22 | [第二批 30 场单体](results/survival2/) | 明期 512 个完整飞行循环，所有个体至少一次。明暗离地率各 4.68 和 2.41 次/小时。暗期落地 1,665/1,720 同时伸足减速，达 B3 注册条件 | 6 只暗处零离地。第一布局 3/10 通过生活条件，故 G2 重新开放。不能把两批的分项通过组合成联合通过 |
| 2026-12-22 | [3-10 原地取食复算](results/survival2/edge.md) | 47 小时起观察 600 秒，移除与移位糖源后分别用 0.65、0.71 秒移出 5 mm。两组都能在原果面外连续步行 | 原记录 6.67 小时几乎原地反复摄入。尚不能证明活体会有同样的时长或频率 |
| 2026-12-22 | [联合复测 40/42 场](results/survival2/) | 7f45f1d。累计 1673.75 仿真小时，正常组完成 30/30，22 只满足生活判据。| 第一场地双体中两只均通过生活判据，分别取食 10、8 轮及饮水 3、2 轮，不并入正常单体的分母。 |
| 2026-12-22 | [第二批联合复测 42/42 完成](results/survival2/) | 1,769.75 仿真小时，20.28 CPU 小时。三个场地 3/10、10/10、9/10，双体另计 6/6。飞行各项达到登记要求，生活分项未过 | 第一场地 7 只只喝过一轮独立水，第三场地 1 只死亡。两批不合并，G2 不勾选 |
| 2026-12-22 | [独立饮水逐步复算](results/survival2/water.md) | 4 只各重算 28 小时。移水后 01 号实吞 14.09 nL。02、04、06 号虽有 29 至 50 秒足端水输入，均未触唇、取液或吞咽 | 需要可比条件下的实际足触、口器伸展和摄入联合观测，避免按目标轮数设定饮水动作 |
| 2026-12-22 | [两批共 84 场的体水与能量复核](results/homeostasis/) | 第二批原生活判据 22/30，按实际摄入和每天储备回升复核为 29/30。没有改变身体、行为或原始成绩 | 看过结果后提出的标准，尚未独立验证。不能证明食物供水不足时必能主动找到水 |
| 2026-12-23 | [第三批联合验收开始](survival3/PLAN.md) | 42 场均在开始前固定，评分与第二批一致。更新湿度相对响应和已有口器中的咽部水味反馈 | 受器到转向仍有群体近似，足端水感受到伸吻还缺确定的神经中继。不能用未完成的记录宣布通过 |
| 2026-12-23 | [第三批 15/42，累计 478.14 仿真小时](results/survival3/) | 32ef628，固定的三个场地。前 6 只正常个体都活过两天，6/6 恢复体水和能量，3/6 达到原生活要求。| 第一场地已有三只独立饮水仅一轮。6 只缺食或无热量对照中，两只因失水先死。G2 未通过。|
| 2026-12-23 | [第三批到 17/42，累计 574.14 仿真小时](results/survival3/BALANCE.md) | 32ef628。新增第三场地两个 48 小时的正常个体，分别离地 115 和 67 次。 | 都活满两天，每日储备恢复。独立饮水一轮的 03 号未达生活条件，已结束的正常组共 4/8 达到原判据。|
| 2026-12-23 | [第三批到 19/42，累计 670.14 仿真小时](results/survival3/BALANCE.md) | 32ef628。第二场地新个体 [03](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-2-03-normal)、[04](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-2-04-normal) 分别从独立水源喝了 3、4 轮，离地 128、119 次。 | 两只均存活并通过生活条件。正常供给组截至这里共 6/10 通过，10/10 满足另列的每日恢复判据。|
| 2026-12-23 | [第三批到 21/42，累计 766.14 仿真小时](results/survival3/BALANCE.md) | 第一场地 [04](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-04-normal) 从食物和独立水源分别摄得 1011.81、139.43 nL 水，独立饮水一轮。[05](https://megagimen.github.io/Cyber-Fruitfly/life.html?run=v3-1-05-normal) 独立饮水两轮。两只离地 119、88 次。 | 12 只正常供给个体中 7 只通过原判据，12 只通过每日恢复等条件。第一场地独立饮水不足仍集中出现。|
| 2026-12-23 | [液滴观察室的逐帧核对](results/unified/meniscus/VIEW.md) | 同一浏览器计算程序在 49 个初态的 9,470 帧与独立源码匹配。 | 局部图能在半微升糖滴触唇后取液和吞咽。水味仍用连续读出，不能外推到全图或跨昼夜。 |
