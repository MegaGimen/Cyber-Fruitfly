# 15CF · 接触前分叉定位、单位/真复接/双雄读数勘误、着陆预算与 `test15ce` 续跑（`4ca60c7` / `156d2ea`）

**未达 1.0 发布标准，公开页保持 15BE。** 控制器保持冻结（零改动 `thirst_circuit/` 等运行时依赖，保持 `test15ce` `runtimeSha256 = 94c2d13d...` 兼容）。审计脚本 `4ca60c7`，紧凑结果 `156d2ea`。全量顺序单测 **207/208 通过**（唯一失败为历史 `audit/oral_motifs.test.mjs:122`）。详述见 [ping.md 顶部](ping.md)。

- **接触前分叉机制**：[phase15cf_launch_court_branch.json](results/audit/phase15cf_launch_court_branch.json) 证实 `orchard@200+1500ms` 中 `court→launch` 为净抑制（`-0.5410`/帧），断开后即使前足接触更少（`180 vs 210 ms`），发声仍从 `0.0361` 升至 `0.0885`；而 `court@250+1500ms` 全部 9 分支发声一致（`0.0182–0.0185`），轨迹在 `670 ms` 后才开始分叉。
- **勘误与修复**：明确 `launch_court.mjs` 的 `engage` 分支按原始带符号接触量传入脉冲模型（其余按 `fullIn` 归一化）；[launch_court.test.mjs](audit/launch_court.test.mjs) 扩至 6/6 通过（含真实 `500–800 ms` 断开/接回与单位核验）；[phase15cf_launch_court.json](results/audit/phase15cf_launch_court.json) 更名 `orchard_determinism`、新增 `orchard_live_reconnect`、`rivals` 读取两只雄性、无雌雄链接字段统一为 `null`。
- **着陆、饮水与兼容续跑**：[phase15cf_landing_budget.json](results/audit/phase15cf_landing_budget.json)（瞬时全断 IFM 仍需 `750 ms` 受 `tauCa=155 ms` 约束停振，`u.wingBrake=0`）；[phase15cf_drink_4119.json](results/audit/phase15cf_drink_4119.json)（完整组纯水 `3.981233 nL`、`maxLedgerError=1.21e-11`）；`test15ce` 兼容续跑至 `normal` `1800 s`（8 餐 `714.321 nL`, `peakOverflow=365.25 nL`, `maxError=1.84e-11`）及 `noFood`/`noWater` `900 s`（[phase15cf_inventory.json](results/audit/phase15cf_inventory.json)），三组均已隔离恢复 `+0.36 s`。
- **保留失败/未过**：未配对求偶接合与精子转移、自然触地停翅与复飞、满态糖液过量与体水溢出、自由生活纯水 `0 nL`、420 ms 历史断言、同版 48 小时与昼夜对照。

# 15CE · 恢复 `launch↔court` 快递质突触、撤回 15CD 误判与读数/对照补齐（`a6698c4` / `db0adcb` / `64e9e1b`）

**未达 1.0 发布标准，公开页保持 15BE。** 冻结代码 `a6698c4`（测量小修 `db0adcb`），紧凑结果 `64e9e1b`。全量单测 **205/206 通过**（唯一失败为历史 `audit/oral_motifs.test.mjs:122`）。详述见 [ping.md 顶部](ping.md)。

- **新增控制器机制**：[thirst_circuit/launch_court.mjs](thirst_circuit/launch_court.mjs) + [launch_court.json](thirst_circuit/launch_court.json)（`tools/build_launch_court.py --check` 通过）：零新增膜、零重复边，恢复 492 颗自由 `launch` 细胞与 `social`/`middle` 间 **5,552 对 `launch→court`**（29,913 接触）与 **46,031 对 `court→launch`**（311,369 接触）快递质突触，采用完整 `fullIn` 分母。[launch_court.test.mjs](audit/launch_court.test.mjs) 4/4 通过，[phase15ce_launch_court.json](results/audit/phase15ce_launch_court.json) 24 组验证 `orchard_intact === orchard_restore` 且 `openFed`/`rivals` 负对照无自发 `aSP22`/夹持；`court` 与 `unseen_918273` 发声小升，`orchard` 因 `frontLegMs` 缩短（`510→210 ms`）而下降。
- **撤回两项 15CD 误判**：`P1` 标量均值（`0.0233`）并非下游偏低直接单因（[independent-15cd/p1.json](results/audit/independent-15cd/p1.json)）；`tdtWing` 短断 `270 ms` 后 `IFM` 立即回弹（`0.2531→1.1766`），并非自然着陆制动（[phase15ce_landing_timecourse.json](results/audit/phase15ce_landing_timecourse.json)）。
- **读数修复与新对照**：[phase15ce_oral_pose.json](results/audit/phase15ce_oral_pose.json)（`parameters(j.pose)` 30 帧 **0 空值**）、[phase15ce_lineage.json](results/audit/phase15ce_lineage.json)（补齐 `sourceWorld.fertilized=true, spermUsed=1`）、[phase15ce_survival_180s.json](results/audit/phase15ce_survival_180s.json) 与 [phase15ce_inventory_180s.json](results/audit/phase15ce_inventory_180s.json)（独立 `/home/research/NNN/phase15/test15ce` 三组 180 秒存活且副本可续跑）。
- **保留失败/未过**：未配对求偶接合与精子转移、自然触地停翅与复飞、`1 M` 蔗糖长期超量与体水溢出、纯水自主摄入、420 ms 历史断言、同版 48 小时与昼夜对照。

# 15CD · 求偶 `P1` 坍缩定位、`AN19B001` 停振分析与 `test15cc` 15 分钟对照（`f3b2db1` / `a03d063` / `e668801`）

**未达 1.0 发布标准，公开页保持 15BE。** 零控制器改动（保持 `ce9813f` 存档兼容），8 份紧凑结果提交 `e668801`。详述见 [ping.md 顶部](ping.md)。

- **新证据**：[phase15cd_court_bottleneck.json](results/audit/phase15cd_court_bottleneck.json)（定位 `CandidateRoom` `peakP1Mean=0.0233` vs `peakP1MaxCell=0.9919`）、[phase15cd_landing_an19.json](results/audit/phase15cd_landing_an19.json)（`cut_tdtWing` 升台 990 ms / 地面 650 ms 停振，`cut_priorWingSet` 不停振）、[phase15cd_lineage.json](results/audit/phase15cd_lineage.json)（阳性夹具通过，羽化时刻修正为 `921580385 ms`）、[phase15cd_oral_pose.json](results/audit/phase15cd_oral_pose.json)（零空值）、[phase15cd_survival_15m_normal.json](results/audit/phase15cd_survival_15m_normal.json) 等 15 分钟对照与 [phase15cd_inventory_15m.json](results/audit/phase15cd_inventory_15m.json)。
- **保留失败/未过**：未配对求偶接合、自然触地停翅与复飞、`normal`/`noWater` 15 分钟超量 `136.6/144.9 nL`、420 ms 历史断言、同版 48 小时与昼夜对照。

# 15CC · 全水与逐段绕圈修正、口器/着陆电流预算与同版生存/繁殖实测（`ce9813f` / `13bf09d`）

**未达 1.0 发布标准，公开页保持 15BE。** 代码冻结 `ce9813f`，结果 `13bf09d`。详述与 `wingCS_acute2s` 时刻勘误见 [ping.md 顶部](ping.md)。

- **新证据**：[phase15cc_thirst_verify.json](results/audit/phase15cc_thirst_verify.json)（真全水 `3.821 nL` / `foodNL=0`、`319421` 右糖盘单次最大 `0.5765` 圈）、[phase15cc_oral_pose.json](results/audit/phase15cc_oral_pose.json)（`600` vs `850/900/1350 ms`）、[phase15cc_landing_budget.json](results/audit/phase15cc_landing_budget.json)（`stage19mm` `uIfm=228.92` vs `wingCS` 断后 `30.94`）、[phase15cc_lineage.json](results/audit/phase15cc_lineage.json)（受精卵→羽化雌虫存活移动 `455 mm`；未配对求偶未接合）、[phase15cc_survival_180s.json](results/audit/phase15cc_survival_180s.json)（`normal`/`noFood`/`noWater` 180 秒对照）。
- **保留失败/未过**：未配对求偶接合、自然触地停翅与停稳复飞、420 ms 历史断言、镜像纯水 `0 nL`、同版 48 小时与昼夜对照。

# 15CB · 高渗 Ppk28 截断、全部遥测纠偏与 `pool` 因果分支（`8eb40d5` / `d9846ed`）

**未达 1.0 发布标准，公开页保持 15BE。** 模拟冻结 `8eb40d5`，脚本小修 `79c1e4c`，结果 `d9846ed`。详述见 [ping.md 顶部](ping.md)。

- **实质修复**：`ppk28Response` 加入 `>= 0.4 M` 高渗截断（保留 `cut.priorPpk28Tail`），`thirstSolo` 4119 由纯水 `0 nL` 恢复至 `4.091 nL`（`460 ms` 唇触），319421 由 `2.779` 升至 `3.772 nL`，开发种子纯水 1/4→3/4，新留出 2/4。新增 `audit/ppk28_osmolarity.test.mjs` 4/4 通过（含 220 ms 活跃口内含液存档恢复）；51 文件单测 165/166 通过（[phase15cb_unit.txt](results/audit/phase15cb_unit.txt)）。
- **新证据**：[phase15cb_ifm_diagnosis.json](results/audit/phase15cb_ifm_diagnosis.json)、[phase15cb_landing_reflight.json](results/audit/phase15cb_landing_reflight.json)、[phase15cb_pool_causal.json](results/audit/phase15cb_pool_causal.json)、[phase15cb_thirst_orbit.json](results/audit/phase15cb_thirst_orbit.json)。
- **保留失败/未过**：`319421_mirror` 0 nL、4119/319421 镜像、`life`/`dropHalf` 纯水 0 nL、饱态食糖 70.8 nL、自然触地停翅与停稳复飞、420 ms 历史断言、同版繁殖与 48 小时对照。

# 15CA · 动力肌失飞根因定位与恢复默认、着陆/绕糖复核（`a95380d`）

**未达 1.0 发布标准，公开页保持 15BE。** 代码 `a95380d`，结果 `e6ded28`。详述见 [ping.md 顶部](ping.md) 与 [IFM_CALCIUM.md](audit/IFM_CALCIUM.md)。

- **已修复**：Wang 2011 Hill 动力肌换算改为可选实验分支 `cut.hillIFMForce`，恢复默认 `motor/body.mjs` 转换；`audit/ifm_force.test.mjs` 5/5 通过，50 文件单测 161/162 通过（[phase15ca_unit.txt](results/audit/phase15ca_unit.txt)，唯一失败为历史 420 ms 口腔含液断言）。
- **新证据**：[phase15ca_ifm_diagnosis.json](results/audit/phase15ca_ifm_diagnosis.json)、[phase15ca_landing_reflight.json](results/audit/phase15ca_landing_reflight.json)、[phase15ca_thirst_orbit.json](results/audit/phase15ca_thirst_orbit.json)。
- **保留失败/未通过**：自然触地停翅与复飞、纯水 ~3.9 nL 天花板（`priorMouthTouch` 为 10.857 nL、`fullConductance` 为 0 nL）、饱态仍进食 70.9 nL、同版繁殖谱系、48 小时生存与对照。

# 15BU–BW · 研究预览，尚未正式发布

[研究观察室](http://127.0.0.1:8867/research-2f1d8aa.html?scene=life&channel=contactCells)已上线本机。[上手和复验方法](audit/CONTACT_VIEW.md)含近景、场景和 20000 步核对。[当前五项](ping.md)与[足部到翼的测试](audit/MOONLANDER.md)。保留水池短饮、摄入超量、420 ms 口腔含液和触地未停翅等失败。

# 15BT · 研究控制器 7163f8d

[统一清单](ping.md)与[停食、再访和复算方法](audit/MOUTH_TOUCH.md)。首个 180 秒的正常试验已经完整复算。摄食主动中止有了两段证据，补水、饱足、复飞、后代及多日生活仍有缺口。公开页面保持 15BE。

# 15BP · 口器运动、同版试验和未通过的发布检查

[最新状态](ping.md)，口器代码 9053a34，独立测量 ffb9697，原始证据 5aa5752。按 [口器说明](audit/WATER_DEPARTURE.md)运行，传入模型工作树指向相应干净版本。完整组 10 秒 12.447 nL，未过水池。公开版没有替换。

# 15BK–BO · 研究进展，未切换公开版本

[五项判定、存档与后续缺口](ping.md)列明可复核结果。c938580 增加两个经解剖核验的口器分支，确认旧 GNG228 误名并[更正归因](audit/ORAL_IDENTITIES.md)。新面板的[九场景实测](results/audit/phase15bo_browser.json)和 [63 场景启动](results/audit/phase15bo_worker.json)有数据，水池未通过，未部署。当前[公开观察室](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)仍为 15BE。

# 15BI–BJ · 研究版的胃肠分区和共用咽部回路

[2095a0d 与 e43c4c8 的方法、数据及逐项复算](audit/FOREGUT.md)包含神经输入、物质量和断路。见 [180 秒](results/audit/survival-phase15/bj-180s/run.json)、[快速圆盘 30 秒](results/audit/phase15bj_rapidFree.json)、[浅室两只](results/audit/phase15bh_confined.json)。e43c4c8 有真实物理转运，仍缺止饮、复飞、多日生存和同版后代证明。公开页沿用 15BE。

# 15BF–BH · 研究版交付，保留公开观察室

ab68251 的[水感器](thirst_circuit/water_recovery.mjs)在短时抬足后保留部分适应，[水滴取水](results/audit/phase15bh_waterFresh.json)仍可发生。[09ed7e2 的张力干预与 83e45c4 的重复触足](audit/ENTERIC_FEEDBACK.md)暴露了不能止饮和脏器分区不一致的缺口。3f26d11 [重算作者公开资料](audit/FOREGUT.md)，546e310 保存干预和实际生活证据。[93 项测试](results/audit/phase15bh_unit.txt)不等于整机 48 小时或繁殖已通过。观察室仍为下方已核对的 15BE。

# 15BE · 公开观察室与尚未实现的行为

[线上](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=landLight&v=dc2ac7b)和[本机](http://127.0.0.1:8867/local.html?scene=landLight&v=dc2ac7b)使用 eaa1bb2 的打包页，页面提交 dc2ac7b。本机 0.0.0.0:8867。首次线上检查仍为缓存旧页，构建完成后再次完整下载，SHA-256 与本地同为 `d36222f1ee0d9fa9e5a0ae955ade85cf32c6807d3ec32fb3db646610aa557220`。保留默认首页。点启动，暂停在 1.30–1.50 秒，用左右键比较[亮盘](results/audit/phase15be_t144_landLight.png)、[暗盘](results/audit/phase15be_t144_landShade.png)与[亮盘远停](results/audit/phase15be_t144_landStop.png)。证据见[着陆](audit/LANDING_GROUPS.md)、[起飞](audit/TAKEOFF_POOL.md)、[风感](audit/WIND_FLIGHT.md)和[旧版依赖](audit/FLIGHT_HISTORY.md)。[连续生活打包验证](results/audit/phase15be_packed-exact-life-18000.json)在 1.75 秒喝到水、35.15 秒吃到糖，未观察到连续飞行。该交付是局部回路观察版，1.0 未通过。

# 15AY · 已验证的中腿传力和未完成的自主起飞

冻结 de4a144 的[试验记录](audit/TAKEOFF_POOL.md)包含原失败版本、静止输入与神经肌肉断路。程序能在无指令时发生短跳，尚未证明能从短跳连续飞起再反复复飞。没有修改公开 [AT 生活入口](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=3069664)和默认首页。跨版本存档、求偶和交付缺口见 [ping.md](ping.md)。

# AT 公开入口和后续局部实验

打开[公开观察室](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=3069664)或[本机](http://127.0.0.1:8867/local.html?scene=life&v=3069664)。点启动后可观察第 1.75 秒左右首次吞水、44.98 秒左右首次摄取糖液。暂停后可以按左右箭头逐帧，点“口器”放大。右侧可选“水感与体液”，将前足代理、唇瓣响应、相对渗透压、末梢增益和释放、LB3a 活动及实际收支分开。

控制器 3069664，页面提交 8bab6cf。核实本机与 GitHub Pages 的 SHA-256 均为 `f1dc0494e0f1aa2de2285ac1301cdb825ef70897a276579bd66782dcd0203a13`。[启动与 Worker](results/audit/phase15at_worker.json)通过 60 个场景和 79 项检查，[浏览器](results/audit/phase15at_browser.json)验证六个场景、WebGL、暂停、前后逐帧和[新面板](results/audit/phase15at_wet-life.png)。[生活](results/audit/phase15at_packed-exact-life-18000.json)、[糖滴](results/audit/phase15at_packed-exact-dropHalf-450.json)和[水滴](results/audit/phase15at_packed-exact-dropSip-450.json)的逐步记录和回放均与同一后台一致。前版 AS 的[第 175 步差异](results/audit/phase15as_parity_failure.json)保留。AT 的旧字段摘要另与 AS 原始程序完全一致。后续神经实验暂不覆盖此入口。

在仓库运行，D 是对应的干净版本，P 为原始实验目录。每次选用新的输出文件名。

```bash
P=/home/research/NNN/phase15
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
D="$P/frozen-3069664"
git show 8bab6cf:docs/local.html > /tmp/at.html
node --expose-gc --import "$D/tools/retina/preload.mjs" audit/living_parity.mjs raw --root "$D" --scene life --steps 18000 --require-water-state --out /tmp/at-live.json
node --expose-gc audit/living_parity.mjs packed --root "$D" --scene life --steps 18000 --require-water-state --ref /tmp/at-live.json --html /tmp/at.html --out /tmp/at-page.json
node audit/historical_lineage.mjs
python tools/relay_transmitters.py --check
python tools/build_court_recurrent.py --check
D="$P/frozen-027595d"
node --import "$D/tools/retina/preload.mjs" --import "$D/tools/cord/preload.mjs" audit/relay_washout.mjs "$D" /tmp/av-source.json orchard 140 noRelayDepletion --transmitters
```

AQ 的同体触碰和 AU 至 AW 的机制说明见 [essay.md](essay.md) 及 [COURT_RETURN.md](audit/COURT_RETURN.md)。原有 AP 网页按 99eb716 取出归档。下文 AP 和更早的网页链接都指向可更新地址，查看原版本时使用相应提交。

# 15AQ–AS · 观察室和自主生活分阶段记录

打开[生活场景](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=66564da)点启动，可在 1.66 秒附近看首次吞水，35.1–51.92 秒看摄取糖液及收喙，约 150.6 秒再次喝水，168.55 秒再次吃糖液。可暂停、放大、左右逐帧。本机 [8867](http://127.0.0.1:8867/local.html?scene=life&v=66564da)与 GitHub Pages 都实取过相同入口。发布提交 99eb716，控制器 66564da，SHA-256 为 `eb5cd3d20704f98204c9faa5e6c07314c9c4c33d5d31eef0fd3fdb7d84c0f916`。核对了[打包程序](results/audit/phase15ap_worker.json)、[浏览器](results/audit/phase15ap_browser.json)、[生活三分钟](results/audit/phase15ap_packed-exact-life-18000.json)、[小水滴](results/audit/phase15ap_packed-exact-dropSip-450.json)及[糖滴](results/audit/phase15ap_packed-exact-dropHalf-450.json)。纯水组没有摄取营养，recovered 为假，原始程序与页面依然一致。后续 AQ、AR、AS 各版本单独标明。

[旧版成蝇终点](results/audit/survival-phase15/normal-48/)和[早期谱系子代首次进食](results/audit/survival-phase15/f1-70800/)分开交付。二者都保留可恢复的数据。旧版 524c0f7 在亲代未受精的条件下已完成交配、转精、产卵，移入育幼场景后由同一枚卵羽化的子代完成取食。运行 `node audit/historical_lineage.mjs` 可核对原始卵、羽化、进食前存档及 15 份续跑记录。当前局部回路尚未重现整条谱系。[AS](results/audit/phase15as_osmotic.json)三秒的饮水差异尚不能算长期稳态。直接干预和误差见 [essay.md](essay.md) 与 [WATER_RECEPTOR.md](audit/WATER_RECEPTOR.md)。

在仓库目录运行，输出使用新路径。P 下的工作树来自相应提交，缺失的工作树可用 `bash "$P/small.sh" 版本号` 按需重建。

```bash
P=/home/research/NNN/phase15
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
D="$P/frozen-66564da"
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/water_reentry.mjs "$D" results/audit/survival-phase15/ap-72s 149 160 /tmp/ap-return.json
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/living_parity.mjs raw --root "$D" --scene life --steps 18000 --out /tmp/ap-base.json
git show 99eb716:docs/local.html >/tmp/ap.html
node --expose-gc audit/living_parity.mjs packed --root "$D" --scene life --steps 18000 --ref /tmp/ap-base.json --html /tmp/ap.html --out /tmp/ap-page.json
D="$P/frozen-74a2f8d"
node --expose-gc audit/interval_response.mjs "$D" /tmp/aq-interval.json
(cd "$D" && node --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs --expose-gc audit/paired_sound.mjs --ticks 300 --out /tmp/aq-play.json)
export CYBER_DEW="$P/papers/water"
python tools/dew_phasic.py --check
python tools/dew_taste.py --check
python tools/dew_report.py --check
python tools/measure_ppk_osmolality.py --check
D="$P/frozen-6d1426c"
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/water_profiles.mjs "$D" /tmp/as-osmotic.json osmotic 300
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/water_profiles.mjs "$D" /tmp/as-challenge.json challenge 1000
```

AQ 配对因没有达到同步接合而返回非零。AS 的相对渗透信号实验不改原始失败。旧 F1 使用 `audit/offspring_resume.mjs --root "$P/frozen-524c0f7" --lineage results/audit/phase14_reproduction_lineage.json --artifacts results/audit/survival-phase15/f1-origin --out-dir /tmp/f1-independent-replay --hours 24 --until-recovery`，从原有谱系文件载入，使用与上面相同的 Node 参数和视觉加速模块。

# 15AP–AQ · 真实接触的用餐中断和返回

66564da 从初始位置自由移动，在糖液还有余量时停止并返回。[同体重放](results/audit/phase15ap_taste-long-36-72.json)与[仅恢复旧足部测量窗](results/audit/phase15ap_taste-shortFoot-36-72.json)显示第 72 秒累计食物分别为 99.59 和 192.22 nL。实际单一的足部传入能影响伸喙、接触与摄入。旧版跨支路误差及饮水反例见 [ACCEPTANCE.md](ACCEPTANCE.md)。该实验不表明现有果蝇已经完成自主生存。公开入口仍按下一节。

从交付仓库运行，D 为具备依赖且跟踪文件干净的对应版本。存档和记录脚本均保留在交付仓库。每次使用新的输出文件。

```bash
P=/home/research/NNN/phase15
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
D="$P/frozen-66564da"
for arm in long shortFoot shortLip short restore
do
  node --import "$D/tools/retina/preload.mjs" --expose-gc audit/taste_replay.mjs "$D" results/audit/survival-phase15/ap-36s "$arm" 72 "/tmp/ap-$arm.json"
done
D="$P/frozen-65bb70b"
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/late_meal.mjs --source "$D" --start results/audit/survival-phase15/am-360s --ticks 180 --washout --out /tmp/am-leakage.json
```

AM 的 washout 由于按组和按细胞编号的后续轨迹不同而返回非零，原始结果照录。分足与细胞类别分别用 `--legs --ticks 100` 和 `--identity --ticks 180` 替换该最后一条命令中的 `--washout` 及步数，另给输出路径。AQ 的听觉重建和假设见[说明](audit/AUDITORY_RETURN.md)。

# 15AL–AO · 观察室可复查喝水和取食，饱足与持续求偶仍在实验中

当前对外核验版本为 65bb70b。打开[生活场景](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=life&v=65bb70b)点启动即可。该场景会先喝水，再接触糖液。切到[水池](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=pool&v=65bb70b)或[小滴](https://megagimen.github.io/Cyber-Fruitfly/local.html?scene=dropSip&v=65bb70b)可以检查局部摄入。已在浏览器核对实际画面和回放。[打包数据](results/audit/phase15am_worker.json)中水池十秒约 95.22 nL，半微升糖滴 103.51 nL，小滴 93.73 nL。此前 [AL](results/audit/phase15al_worker.json) 水池为 27.48 nL，未过原标准。两次早期内存保护中断也保留了日志。没有用能喝证明会适时停止。

AL bde8565、AM 65bb70b、AN 64a8a1d、AO 01074c4。分别在对应干净工作树执行下列命令，使用未占用的仓库外输出。其他历史结果和默认入口保留。源码重建的原图、原表参数与限制见 [essay.md](essay.md) 和所列审计文件。

```bash
export MALLOC_ARENA_MAX=1 CYBER_CNS_MMAP=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
# AM，接触制备和浏览器独立核对
node --expose-gc --import ./tools/retina/preload.mjs audit/capillary.mjs "$PWD" /tmp/pump-am.json F-4-intact-water M-5-intact-water F-5-MN11-water F-5-MN12-water F-5-ppk28-water F-4-intact-blank F-4-intact-syrup F-4-fixedViscosity-syrup F-4-oldCibarium-water F-4-restore-water
# AM 下使用发布后提取的相同 HTML
git show b4df8c1:docs/local.html > /tmp/am-preview.html
sha256sum /tmp/am-preview.html
node --expose-gc --import ./tools/retina/preload.mjs audit/worker_verify.mjs --html /tmp/am-preview.html --require-local --require-dsk --out /tmp/am-worker.json
# AO
node audit/lplc4_input.mjs /tmp/optic-ao.json
node --expose-gc --import ./tools/retina/preload.mjs audit/court_sources.mjs "$PWD" orchard 1400 /tmp/encounter-ao.json
node --expose-gc --import ./tools/retina/preload.mjs audit/court_sources.mjs "$PWD" normal 3200 /tmp/alone-ao.json
```

预览 SHA-256 为 `4976576597df541caa6c4f71f9b50dfdd80f8742fcd6b17f1ea56d9b6dc0183a`。AN 和 AO 当前用于定位放电来源。零摄入、过量摄入、缺少接合或响应仅在画面消失后出现均单独保留。

# 15AJ–AK · 传入和时序对照

新证据与未通过项见 [ping](ping.md) 与 [essay](essay.md)。本地已验证可操作的旧 AE 页为 [8867/local.html](http://127.0.0.1:8867/local.html?scene=life)。AJ 的 Worker 只有水池失败。AK 的实际闭环仍未接合。提交 010ce98 对应 AJ，ee4ca08 对应 AK。从当前仓库执行，D 指向已装依赖的对应干净版本，以下临时结果不能已存在。P 为本机保留了冻结目录和输入表的目录。

```bash
P=/home/research/NNN/phase15
D="$P/frozen-010ce98"
python tools/measure_dsk.py "$P/papers/dsk/pgen.1009724.s017.xlsx" --check
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/dsk_transfer.mjs "$D" /tmp/aj-dsk.json
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/access_path.mjs --source "$D" --scene dropHalf --ticks 130 --pressure-factorial --out /tmp/aj-sugar.json
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/court_timing.mjs "$D" orchard 1400 /tmp/aj-timing.json
D="$P/frozen-ee4ca08"
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/court_integration.mjs --source "$D" --mode extended --ticks 1400 --out /tmp/ak-pair.json
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/court_integration.mjs --source "$D" --mode extended --ticks 1400 --cuts filteredASP --out /tmp/ak-filtered.json
```

AE 8c32ee2 的复现实验用 `audit/late_meal.mjs --source "$D" --start results/audit/survival-phase15/ae-180s --ticks 180 --dsk --out /tmp/ae-Dsk.json`。AJ 的同体补库存对照用 `audit/meal_supply.mjs "$D" results/audit/survival-phase15/aj-72s large 0 215 /tmp/aj-stock.json`，原条件用 original 0 180。首次余额实验的[失败记录](results/audit/phase15aj_supply_initial.txt)来自只增加盘内余量却没有登记增加的物资，已修正物资账。

# 15AG–AI · 从小糖滴到限制摄食的真实通路

AG aace543 恢复小糖滴接触与吞咽。AH 4ba37e9 的动力学造成新失败，AI 90e01a2 恢复使用 AG 的尺度并接入 DSOG1。当前[本机局部演示](http://127.0.0.1:8867/local.html?scene=life)保留 AE。成果及未通过项见 [ping](ping.md) 与 [预登记](audit/ORAL_TRANSFER.md)。

在各自的干净提交目录运行，先按已存方式准备输入文件、依赖和本地视觉加速模块。设置 D 指向该目录，临时输出须不存在。AG、AH、AI 依次各运行相应实验。AI 建表在含标本数据的环境执行。

```bash
node --expose-gc --import "$D/tools/retina/preload.mjs" "$D/audit/access_path.mjs" --source "$D" --scene dropHalf --ticks 130 --recipient-factorial --out /tmp/ag-factor.json
node --expose-gc --import "$D/tools/retina/preload.mjs" "$D/audit/taste_history.mjs" --source "$D" --out /tmp/ah-history.json
node --expose-gc --import "$D/tools/retina/preload.mjs" "$D/audit/access_path.mjs" --source "$D" --scene dropHalf --ticks 130 --restraint-factorial --out /tmp/ai-drop.json
python tools/frontal_instances.py > /tmp/instances.txt
python tools/build_restraint.py --instances /tmp/instances.txt --check
python tools/build_oral_load.py --check
python tools/build_oral_ach.py --check
```

[AE 雌雄同场](results/audit/phase15ae_eqOrchard.json)的局部信号与历史输入参考的足触、Ir52、VA1v 脉冲数分别一致，机械触觉总数为 3,989 与 3,991。[直接接触](results/audit/phase15ae_eqContact.json)另有 VA1v 差异。[对手组](results/audit/phase15ae_eqRivals.json)逐通道相同，但没有预期 VA1v 阳性，实际 DA1 有 264 个脉冲。三项各自的未通过记录保留，参考运行不能作为实验组的驱动。

Z 843ce1e [生活](results/audit/phase15z_packed-exact-life-18000.json)、[糖滴](results/audit/phase15z_packed-exact-dropHalf-450.json)、[水滴](results/audit/phase15z_packed-exact-dropSip-450.json)、[快速逼近](results/audit/phase15z_packed-loomFast-500.json)、[静止](results/audit/phase15z_packed-loomStill-120.json)与[慢速逼近](results/audit/phase15z_packed-loom-120.json)的打包页均和本版源码按步相同。快速逼近 560 ms 首飞。糖滴为 0，复现准确也不能计为摄食成功。

# 15AC–AF · 同一局部感觉输入和口器反例

[本机局部试验页](http://127.0.0.1:8867/local.html?scene=life)为 AE 8c32ee2，监听 0.0.0.0:8867。页面 SHA-256 为 `a041d471e92ad3f66e91b56c1f123996b2f149bf76b02ec7063572b70aa71064`。[生活](results/audit/phase15ae_life.png)、[同伴](results/audit/phase15ae_orchard.png)、[口器](results/audit/phase15ae_mouth.png)。保留旧版公开入口。该试验页有三项摄入相关失败。AF a66738e 未发布。见 [ping](ping.md) 与 [essay](essay.md) 的 AC–AF 分析。

在独立、干净的指定提交目录装好已有依赖及数据。以下 D 为对应版本目录，第一条用于 AE，第二条用于 AF，第三条用于 Z 843ce1e。最后两条从包含实验脚本的当前仓库执行，使用各自冻结目录中的控制器。

```bash
(cd "$D" && node --import ./tools/retina/preload.mjs --expose-gc --test --test-isolation=none audit/peer_cord.test.mjs audit/solitary_restore.test.mjs audit/feedback_shunt.test.mjs audit/song_feedback.test.mjs)
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/taste_history.mjs --source "$D" --out /tmp/af-history.json
node --import "$D/tools/retina/preload.mjs" --expose-gc audit/access_path.mjs --source "$D" --scene dropHalf --ticks 130 --relay-factorial --out /tmp/z-factor.json
```

[原始糖滴试验](results/audit/phase15z_factorDrop.json)包含单独改变电流和归一化的实验臂。它们用于诊断，不能计作新控制器通过。AE 的[浏览器](results/audit/phase15ae_browser.json)和 [Worker](results/audit/phase15ae_worker.json)的判据不同。

# Phase 15AA–AC · 源码和复查路径

[本轮五项结果](ping.md) · [实测与局限](essay.md) · [独处 6 分钟](results/audit/survival-phase15/z-360s/run_0.1h.json) · [公开研究页](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139)

Z、AA、AB 和 AC 是串行继承的实验代码。同一版本中的场景共用一个 CandidateRoom。Z 正在验证独立打包页，尚未替换公开版。以下从当前仓库执行，Z、AA 和 AB 分别指向 843ce1e、6e6493f 和 bba546a 的干净源码目录。试验结果不可写回原存档。屏幕、时长、接合不符合判据会返回非零退出，查看报告中的 checks 与 phenotype。

```bash
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
out=$(mktemp -d)
node audit/late_meal.mjs --source "$Z" --start results/audit/survival-phase15/z-180s --out "$out/late.json"
node audit/taste_history.mjs --source "$Z" --out "$out/sustainZ.json"
node audit/taste_history.mjs --source "$AB" --out "$out/sustainAB.json"
node audit/access_path.mjs --source "$AB" --ticks 340 --out "$out/accessAB.json"
node audit/court_integration.mjs --source "$AA" --mode extended --ticks 1400 --out "$out/encounter.json"
(cd "$AA" && node audit/frontal_input.mjs --out "$out/screen.json")
(cd "$AB" && node audit/taste_feedback.mjs --out "$out/feedback.json")
```

复眼几何提取需要 [Hoeller 等表 S1](https://ars.els-cdn.com/content/image/1-s2.0-S0092867426009414-mmc2.xlsx) 及仓库数据准备脚本取得的 MaleCNS v1.0。脚本只做离线注册。运行时读取已生成的视野和局部接触表。

```bash
python tools/frontal_fields.py --table "$TABLE_S1" --check
python tools/build_frontal_network.py --check
python tools/build_taste_feedback.py --check
```

# Phase 15Y–Z · 观察入口与独立复查

[现有研究页](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139) · [本轮结果](ping.md) · [文献与未通过项](essay.md) · [原始断路](results/audit/phase15v_late_noOral.json)

公开研究页仍为 P。当前研发目标是统一观察室中局部回路驱动的自主生活。单体场景不启动整图脉冲传播。多蝇场景中，旧的[雄性上游感觉输入](unified/rivals.mjs)仍用 MaleCNS 完整边表按事件传播，接到[局部求偶回路](thirst_circuit/social.mjs)，局部接管的节点会被屏蔽。未把全脑重建、拟合整脑参数或达到指定任务成功率加入验收。

原始成像提取需要 results/neural/female.tsv，以及 [sources](audit/bit_measurement.json) 所列四份公开源文件。TABLES 指向源文件目录。SRC 依次指向 3b633e4 和 843ce1e 的干净源码工作树。完整观察室入口在通过后才更新。

```bash
python tools/measure_satiation.py --tables "$TABLES" --check
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1
out=$(mktemp -d)
for mode in electrode bench free sated
do
  node --import "$SRC/tools/retina/preload.mjs" --expose-gc audit/ingestion_state.mjs \
    --source "$SRC" --mode "$mode" --out "$out/$mode.json" || echo "Inspect $mode"
done
```

初次未稳定的 electrode 使用 c498449 的核查脚本，后续使用 295f98d。bench 只测神经，输出 allPassed=false 表示未判定行为。free 与 sated 严格检验实际摄入。

# Phase 15V–Y · 长时独处、升行反馈、触地和听觉

[本轮概览](ping.md) · [阶段门槛](ACCEPTANCE.md) · [3 分钟原始存档](results/audit/survival-phase15/v-180s) · [历史 24 小时](results/audit/survival-phase15/normal-24) · [成品失败项](results/audit/phase15v_worker.json)

口器复测源版本 4bcd008，飞行 436c3d4，触角 553d14f，升行反馈 3b633e4。公开研究页仍保留 aea6688。交付按阶段验证，尚未达到 1.0。

在仓库根目录，V 指向 4bcd008 的干净源码目录，根目录需包含已提交的两份存档及最新核查脚本。为每次执行创建新的临时目录。出现晚发脉冲等情况时脚本按预期非零退出，核对 integrity 和 specificity 两组字段。

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
out=$(mktemp -d)
for branch in control songAN aspOral
do
  cut=()
  if [ "$branch" != control ]; then cut=(--cuts "$branch"); fi
  node --import "$V/tools/retina/preload.mjs" audit/solitary_history.mjs --source "$V" \
    --start results/audit/survival-phase15/v-72s --end results/audit/survival-phase15/v-180s \
    --out "$out/$branch.json" "${cut[@]}" || echo "Inspect $branch"
done
```

以下在完整的 3b633e4 干净目录执行。提取器需要本机 MaleCNS 原始图及极性表。已提交的投射表可直接用于模拟。

```bash
python tools/build_song_feedback.py --check
node --import ./tools/retina/preload.mjs --test audit/song_feedback.test.mjs
node --import ./tools/retina/preload.mjs --expose-gc audit/survival_pilot.mjs --mode normal \
  --hours 0.25 --milestones 0.01,0.02,0.05,0.1,0.15,0.167,0.25 \
  --checkpoint-dir "$out/y" --checkpoint-interval-hours 0.05 --out "$out/living.json"
```

# Phase 15U–V · 复核同一只在不同需求之间的转换

[连续 120 秒](results/audit/phase15t_raw-life-12000.json) · [24 个试验逐例比较](results/audit/phase15t_compare.md) · [口器异常](results/audit/phase15t_lesions.json) · [求偶和饮水共用输入](results/audit/phase15t_motor.json) · [旧版 15 分钟](results/audit/survival-phase15/current-15m/run_0.25h.json) · [公开观察室](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139)

T 有同一只先饮水再进食的记录。T 独处时有非预期求偶兴奋，故没有把这次饮食记录认证为完整机制。U 测足部局部味觉，V 修复共用输入。使用给定版本的干净源码目录和与该版一致的原生扩展，结果写入新目录。对照的非零退出需要与报告一起检查。

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
out=$(mktemp -d)
python tools/foreleg_summary.py --check
for mode in pulse dry transfer
do
  node --import ./tools/retina/preload.mjs audit/segmental_taste.mjs --mode "$mode" --out "$out/u-$mode.json"
done
for mode in orientation motor source solo
do
  node --import "$SRC/tools/retina/preload.mjs" audit/mouth_sources.mjs --source "$SRC" --mode "$mode" --out "$out/$mode.json"
done
```

逐例汇总用 297be2b 或更新的报告代码。节段试验用 9402be3。口器核查脚本从 34c52c6 起可用，SRC 指向 2cddcbf 或 4bcd008。每次换版本使用不同输出目录。

# Phase 15T · 前足感糖及吞咽

2cddcbf 仅扩充神经回路，口器与液面几何未改变。[物理组与断路](audit/foreleg_balance.mjs)核对液面接触、抽取、吞咽和口器内残留。[独立脉冲记录](results/audit/phase15t_pulse.json)分开报告感受器侧别与撤刺激。新旧模拟均需要同一路径下对应提交的原生扩展。下列命令从含 896c8cc 核查脚本的目录执行，SRC 为干净的目标提交目录，分别取 2cddcbf 和 efd22be。输出到新目录，各试验可能在完整写出失败条件后非零退出。

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
out=$(mktemp -d)
for mode in pulse motion field
do
  node --import "$SRC/tools/retina/preload.mjs" --expose-gc audit/foreleg_balance.mjs --source "$SRC" --mode "$mode" --layout results/audit/phase15t_layout.json --out "$out/$mode.json"
done
```

原始连接组和递质文件就绪时，在 2cddcbf 的源码目录运行 `python tools/build_oral_afferents.py --check`。加宽的失败结构可通过 `python tools/build_oral_afferents.py --broad "$out/broad.json"` 单独导出。不得在正常运行目录覆盖已冻结模型。[进度](ping.md)与[实验说明](essay.md)列出可解释范围。观察室入口暂见下方。

# Phase 15Q–S · 同伴声音和无标签目标

雌蝇能通过 JO 接收同伴翅振并产生有限的生殖板运动。雄性 aSP22 出现连续放电和弯腹，但在本次相遇中时机与位置不合。新视觉分支能区分左右移动的物体，转身分别为 +17.0° 和 −10.0°。追逐与交配尚未通过。论文、假设、拟合边界与逐例结果在 [essay.md](essay.md) 末三节。[当前网页](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=loomFast&v=bc4b139)仍为 P。

在干净的对应提交目录执行，结果写到仓库外。需要相同的连接组数据及已有的原生扩展。首次播放用 5538cee，配对检查用 ddba6cb，雄性干预用 4cc6381，视野与移动目标用 efd22be。旧版视觉对照在 S 目录运行最后一条命令时另加 `--source /path/to/4cc6381`。

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
out=$(mktemp -d)
node audit/receiver.mjs --out "$out/receiver.json"
node --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs audit/paired_sound.mjs --out "$out/pair.json"
node --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs audit/court_integration.mjs --mode founder --out "$out/founder.json"
node --import ./tools/retina/preload.mjs --import ./tools/cord/preload.mjs audit/court_integration.mjs --mode extended --ticks 1400 --out "$out/extended.json"
node --import ./tools/retina/preload.mjs audit/retinal_motion.mjs --out "$out/fields.json"
node --import ./tools/retina/preload.mjs audit/retina_recipient.mjs --out "$out/target.json"
```

各命令独立运行。生理或行为没有达标的试验可在完整写出结果后非零退出。详见 [证据和缺口](ping.md)。

# Phase 15O–P · 视觉引发飞行

[快速逼近](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=loomFast&v=bc4b139) · [食物和纯水](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139) · [无纯水对照](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeNoWater&v=bc4b139) · [同场两只](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeShared&v=bc4b139)

当前研究页由 aea6688 打包，页面提交 bc4b139。本机 0.0.0.0:8867 与 GitHub Pages 的 HTML 经下载比对，SHA-256 均为 `5c94d85ebef2c677aa45b27aa345f0529175593d974bfb44bf7878e0ad485502`。稳定版首页与本机 8866 仍保留早期版本。

**食物和纯水。** 用鼠标点「启动」后即可观察。[打包记录](results/audit/phase15p_packed-life-12000.json)与[独立记录](results/audit/phase15p_raw-life-12000.json)核对 12,000 个连续步和 14 次回放。首餐 15.75 s，17.59 s 体水和能量同时恢复到高于初值且已有水分吸收。120 s 时吞食 24.787 nL，实际吸收水 12.466 nL，体水 0.7563 → 0.7751，能量 0.7142 → 0.7310。该时段纯水和飞行为零。

**未通过的用例。** [Worker 记录](results/audit/phase15p_worker.json)中 60 个开场的 79 个个体读数检查通过，水滴场景饮水 30.663 nL。0.5 µL 糖滴没有吞食，MN9 峰值 0.2997，两个原有门槛仍失败。正常组、去掉食物、去掉独立水源和未授精亲代的完整同版证据尚未齐备。

**同一只果蝇有一次由外部暗影引起的持续飞行。** 结果来自冻结版 c72df5e，脚本 d3fea01。原场景暗盘速度从 3,200 改为 6,400 mm/s，其余初态相同。没有向神经元注入兴奋，没有写入何时起飞。前 5 s 中，自第 460 ms 确认，按原始观察器回计满足空气动力支撑的飞行 4.72 s，最高 20.07 mm。[全部 21 组原始对照](results/audit/phase15o_loom.json)包含较慢刺激和未起飞个案。这是探索性试验，尚未完成独立留出。

| 按同一初态改变的条件 | 1 秒内确认飞行 | 结果解释 |
|---|---|---|
| 正前快速逼近、左右方位各 30° | 3/3 | 首次确认分别在 460、480、490 ms |
| 原速、半速、静止、远离 | 0/4 | 不能从看见物体推断一定离地 |
| 快速逼近，分别切断 LC4、长通路、AN19B001 或动力肌 | 0/4 | 复接后身体、肌肉和网络序列逐帧一致 |
| 快速逼近，分别切断巨纤维或跳肌 | 2/2 | 身体轨迹均保持不变。该次不依赖蹬腿或巨纤维 |
| 快速逼近，切断 22 个候选启动细胞 | 1/1 | 依然飞行，峰值高度下降 |

[100 ms 的启动细胞刺激](results/audit/phase15o_pulse.json)只用于验证神经到肌肉的关系。[系留试验](results/audit/phase15o_tether.json)中落脚后没有可靠停止振翅。[巨纤维电位](results/audit/phase15voltage_voltage.json)未恢复上方比中央更强的响应，详见 [essay](essay.md)。旧版 524c0f7 [15 小时正常组](results/audit/survival-phase15/normal-15/run_15h.json)一直没有进食、饮水或持续飞行。上述情形不能互相补作生存证据。

[同版另五个初态](results/audit/phase15o_free.json)都未确认飞行。生活组前 30 秒摄入 24.787 nL 食物，未摄入纯水。不能由威胁诱发的单次飞行推断日常活动频率。

aea6688 新增快速逼近初态，保留前 59 个开场。浏览器加载[60 个选项与真实回放](results/audit/phase15p_browser.json)。独立模拟与打包 Worker 比对[快速 500 帧](results/audit/phase15p_packed-loomFast-500.json)、[静止 120 帧](results/audit/phase15p_packed-loomStill-120.json)、[原速 120 帧](results/audit/phase15p_packed-loom-120.json)，所测的身体、激素、口器、神经、胸部振动和气动力均逐帧相符。快速组有 22 次前后帧检查。三个视觉条件都只核对本次刺激，另有上方生活组的连续记录。下方 ffb1f09 为前一版预览记录。

复现从当前仓库执行，先用 `git worktree add --detach /tmp/cyber-15o c72df5e` 准备不含局部修改的目录。在原仓库执行第一条，后两条在该目录执行。系留试验保留落地失败的非零返回码。

```bash
node --expose-gc audit/loom_power.mjs --source /tmp/cyber-15o --out /tmp/visual-approach.json
cd /tmp/cyber-15o
node --expose-gc audit/wing_physiology.mjs --mode pulse --out /tmp/dn-pulse.json
node --expose-gc audit/wing_physiology.mjs --mode tether --out /tmp/tether.json
```

---

# Phase 15J–N · 自主摄食、转向与当前缺口

本节保留历史页面 c233b94 和代码 ffb1f09 的证据。当前预览已更新，旧页请用 `git show c233b94:docs/autonomous.html` 复现。该版另有[半小时存档](results/audit/survival-phase15/previous-30m/run_0.5h.json)。

**最明确的新结果是自主进食和吸收。** 预览的[初态](integrated/living.json)直接来自生存试验。没有写入事件时刻的动作。公开预览 ffb1f09 与独立运行 b03fa36 的前 120 s 有 12,000 个时间步，姿态、能量、激素、双侧走路和取食信号、盘内余量和实际摄入等序列摘要相同。14 次前后跳转核对通过。[原始仿真](results/audit/phase15j_raw_120s.json) · [修复前预览](results/audit/phase15j_packed_120s.json) · [修复后预览](results/audit/phase15j_fixed_120s.json)

| 仿真时刻 | 实际观测 |
|---|---|
| 2.66 s | 首次离地。 |
| 44.70 s | 首次吞食。此时累计吞食约 0.040 nL。 |
| 49.26 s | 首次在进食后同时恢复到高于初始的体水及能量，并有实际水分吸收。 |
| 120 s | 累计吞食 232.415 nL，纯水 0 nL。累计吸收水 74.606 nL，消化道待吸收水 108.485 nL。体水 0.7563 → 0.8705，能量 0.7142 → 0.8106。 |
| 900 s | [正常组从零连续运行](results/audit/survival-phase15/preview-15m/run_0.25h.json)，第 600 s 落尘。吞食量仍为 232.415 nL，纯水 0 nL，气动力支持的飞行共 1 次，体水 0.9998，能量 1。 |

**如何理解预览。** [85bcd3b 的浏览器记录](results/audit/phase15j_browser.json)验证了三维界面、激素和神经同时显示、四个明细面板与逐帧回放。[打包 Worker](results/audit/phase15j_worker_verify.json)的 59 个场景和 78 个个体初始帧通过，0.6 µL 水滴吞入 30.795 nL，但 0.5 µL 糖滴吞入 0 nL、MN9 峰值仅 0.0754，两个原有断言均失败。[原有全系统检查](results/audit/phase15j_priority4_audit.json)通过 5/6，未通过学习。产卵试验预置受精状态，不能代替亲代相遇开始的完整谱系。后续 ffb1f09 只改变极小输入下的力分配，对照没有跨版本挪用。

**修复的中断。** b03fa36 和 85bcd3b 共用的腿部算法，在正常时间线约第 600 s 的落尘中断。第 72 s 的存档副本提前施加相同落尘，旧版第 3 帧出现无效电流，修复版通过后续两秒。[原存档](results/audit/survival-phase15/h-72/state.json) · [单项干预](results/audit/survival-phase15/h-72/recovery.json)。预览代码 ffb1f09，页面 c233b94，已核验线上和本机的 HTML SHA-256 均为 9a2b1287e923ea1f076f9997250f0d8810ad03b897d6370cc8ca59c913773a27。不得将提前落尘的对照时间计入生存长测。

ffb1f09 的 [900 s 存档](results/audit/survival-phase15/preview-15m/state.json)已用新进程从第 900 s 继续。只核对了网页和独立模拟的前 120 s。15 分钟记录来自独立模拟，不能当作网页连续回放已测满 15 分钟。复现时在干净的 ffb1f09 目录运行，使用包含结果提交 66b463b 的同一仓库。下面的命令复制一份存档再续跑，以免滚动保存覆盖原件。

```bash
work=$(mktemp -d)
git archive 66b463b results/audit/survival-phase15/preview-15m | tar -xf - -C "$work"
copy="$work/results/audit/survival-phase15/preview-15m"
CYBER_CNS_MMAP=1 node --import ./tools/retina/preload.mjs --expose-gc --max-old-space-size=190 --max-semi-space-size=4 audit/survival_pilot.mjs --mode normal --hours 1 --milestones 0.5,0.75,1 --checkpoint-dir "$copy" --checkpoint-interval-hours 0.05 --resume "$copy" --out "$copy/result.json"
```

## 尚未发布的机制实验

- b172a47 的 [19 组方向试验](results/audit/phase15k_direction_pathway.json)通过 16 个检查。旧的气味放大和运动标量已退出左右方向控制。按编号切断、切掉侧向输入及重连改变或恢复肌肉输出。气味互换在短时间内能使左右转向反号。实际果园中仍会踩着食物而没有唇触，尤其是右侧盘。不能用只查左盘的指标证明已解决。
- 3f1c600 的成年控制器直接走局部回路，[禁用旧更新方法](results/audit/phase15l_live_cycle.json)后前 120 帧的身体序列不变。原有 1.38 等常数生成 P1 的逻辑在当前工作模型中不再执行。P1 类别和编号切断在雌性活动上仍有差异，独处有微弱声压。求偶、接合、转移及产卵还未同版贯通。
- ce155af 修正雌性沿用雄性特有细胞的问题。按版本化 BANC 编号取 10 个 pC1 的 113 条投射，映射到同类型、同侧、两边均唯一的候选功能位置。[单雌 8 项](results/audit/phase15m_female_link.json)通过。跨标本对应仍是假设。翼角使用一致的胸部与翼尖几何。运动能达到某个角度，不代表会自主选择威胁或单侧鸣唱。
- 4cfddba 按时间窗使用已发表的受器记录及预印本中的相对衰减，分开六足和两唇的刺激史。加入逐盘连续足触无唇触、持续接触无取液检查，保留原左盘指标。不能把唇瓣的时间常数当作已实测的足端常数。

[足端与唇瓣四组对照](results/audit/phase15n_access.json)中，口渴个体 4119 在右侧果汁盘 5.04 s 足触、10.12 s 唇触并取液、10.22 s 吞咽。30 s 内两处都适应时摄入 108.546 nL，关闭唇瓣适应摄入 107.681 nL，单独或同时关闭足端适应均为零。四组纯水均为零。未发生唇触的两组在结束时仍踩着果汁，24.93 s 是尚未结束的一段接触的下界。不能认定已脱离。用 4cfddba 运行 `audit/receptor_access.mjs --out /tmp/access.json` 和 `audit/gustation.mjs --out /tmp/taste.json` 均应保留未通过的退出状态。

[其他未通过结果](results/audit/phase15n_gustation.json)包括单侧水刺激、足部偏侧性、糖滴与去味觉的 MN9 严格归零检查。味觉断开后口器仍有 0.01527 的 MN9 峰值，取液为零。另见 b172a47 [六起点原始对照](results/audit/phase15k_resource.json)及 ce155af [同伴展翅](results/audit/phase15m_display.json)，六个起点有三个吃到食物，没有一个喝到纯水，自然威胁也未通过。

见 [回路、数据和文献](essay.md#phase-15j--生活场景中的实际补给)。原 524c0f7 的[正常组 12 h](results/audit/survival-phase15/normal-12/run_12h.json)进入暗期，体水 0.6064、能量 0.5480。另一个体为 [F1 成虫 5 h](results/audit/survival-phase15/f1-18000/record.json)。两者均无摄食和补水，旧版的存档风险仍须保留。此前不同版本的存活不能合并。1.0 未通过。

## 复核

在包含 audit/living_parity.mjs 的检出目录运行。RAW 指向干净的 b03fa36 工作树，ROOM 指向干净的 ffb1f09 工作树。将输出写入独立文件。浏览器与模拟代码由不同进程分别加载。证据中的绝对时间由电脑模拟速率决定，不影响每步 10 ms 的积分。

```bash
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1
node --expose-gc --import ./tools/retina/preload.mjs audit/living_parity.mjs raw --root "$RAW" --steps 12000 --out /tmp/fly-raw.json
node --expose-gc audit/living_parity.mjs packed --root "$ROOM" --ref /tmp/fly-raw.json --steps 12000 --html docs/autonomous.html --out /tmp/fly-packed.json
node --expose-gc --import ./tools/retina/preload.mjs audit/dust_recovery.mjs results/audit/survival-phase15/h-72 "$RAW" "$ROOM" early /tmp/fly-dust.json
node tools/living_layouts.mjs --check
node --test audit/living_catalog.test.mjs audit/wing_excursion.test.mjs audit/segmental_share.test.mjs audit/patch_events.test.mjs audit/taste_dynamics.test.mjs
```

---
# Phase 15H · 走路、品尝与互动仍在整合

同一对 DNg100 现在分别驱动胸部节律网络。b03fa36 的 [14 项行走检查](results/audit/phase15h_stride_pathway.json)全部通过。1.5 s 无飞行地面试验中，完整个体走 13.744 mm。篡改旧的前进标量，肌肉和身体逐帧不变。切左、切右分别走 8.275 和 6.801 mm。按两个 bodyId 或按类型双切，位移均为 0。切腿部运动神经也不再发生位移。这是行走强度输入的改进。剩余的方向、降落、动机竞争和繁殖动作还要核查。

不同冻结点的证据不能相加。以下结果均保留失败。

| 版本 | 获得的证据 | 仍有的缺口 |
|---|---|---|
| 1afad23 | [六例 60 s](results/audit/phase15e_resources.json)都喝到纯水，4119 为 149.63 nL。319421 接触左盘后离开，喝到 116.11 nL。[接合刺激](results/audit/phase15e_engagement_pathway.json)、[步态](results/audit/phase15e_stance.json)和[存档](results/audit/phase15e_checkpoint_verify.json)分别通过。 | [自然亲代 180 s](results/audit/phase15e_lineage-180.json)有接触和鸣唱，未接合、未转移精子。未载入同伴图的单只存盘失败，修正为 be0b444。 |
| 2b7d15d | [姿态 10/10](results/audit/phase15f_stance.json)、[清洁 15/15](results/audit/phase15f_maintenance.json)。[20 次同伴与刺激对照](results/audit/phase15f_display_pathway.json)的 13 个神经、身体、复接和守恒项通过。 | 未达威胁展翅和翅泵标准。切断 AIP 会改变轨迹，不足以判定打斗。 |
| be18541 | [各足、两唇和口器侧向干预](results/audit/phase15g_gustation.json)中，0.6 µL 水滴在 10 s 吞入 30.637 nL，未发现干抽液。断前足水味代理，2 s 内未吞入。 | 0.5 µL 糖滴 10 s 零吞入。单右唇水刺激、单前足糖刺激偏向和单侧唇糖的 MN9 优势都未完全符合预期。去掉味觉后零抽液，MN9 尚有小响应，严格零活动项失败。 |
| b03fa36 | 同一求解器读取 358 个上游细胞，新增 816 条跨区连接。地面实验通过。 | 1.5 s 的小糖滴仍未吞入，地面实验中 DNb08 没有放电。 |

### 长程和观察室

正常组 [9 小时存档](results/audit/survival-phase15/normal-9/state.json)和独立 [F1 4 小时状态](results/audit/survival-phase15/f1-14400/record.json)属于 524c0f7 的不同个体。二者存活，均未摄食、饮水或离地。旧版曾因存档别名问题丢失两处起飞输入绑定。只把这些作为条件性观察，不能拼接成新模型的生存证据。线上和本机观察室仍保留验证过的 33b525f 版本。新面板在实验页打包检查，尚未发布。

### 分版本复查

在干净工作树分别检出表中版本，按下列示例操作。输出保存在仓库外，保留非零退出码。可选的 CPU 内核使用 --import ./tools/retina/preload.mjs 和 --import ./tools/cord/preload.mjs。用图原件重建需要本机的 MaleCNS 文件。

```bash
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
node --expose-gc audit/resource_replay.mjs /tmp/replay-e.json 4119 319421 5492287 3896923 2654059 6292177
node --expose-gc audit/display_pathway.mjs --out /tmp/display-f.json
node --test audit/ground_balance.test.mjs audit/solitary_restore.test.mjs
node --expose-gc audit/gustation.mjs --out /tmp/gustation-g.json
node --expose-gc audit/stride_pathway.mjs --out /tmp/stride-h.json
python tools/build_thirst_circuit_graph.py --check
python tools/build_stride.py --check
```

详见 [科学依据与假设](essay.md#phase-15f--脚的作用点和同伴展翅)和 [当前进度](ping.md)。

---
# Phase 15C–E · 同一个体的飞行、步态、求偶和存档

这是一份阶段记录。线上与本机观察室仍在已验证的 33b525f，不能从这个页面看到后续实验版本的全部变化。五个 1.0 终点尚未同时通过。

| 冻结点 | 观察结果 | 限制 |
|---|---|---|
| 33b525f | [综合检查 84/84](results/audit/phase15a_full.json) | 4119 在左盘附近 38.23 s，纯水 0 nL。分数只说明通过已有门槛。 |
| 0a9f209 | [求偶干预 17/18](results/audit/phase15b_social.json)。切断 pIP10 和 pMP2 后声压归零。 | 翅肌仍活动，展翅峰值 0.123。保留严格的翼肌静息反例。完整对照里 527 个展翅帧有 429 帧双翅同时抬起，单侧选择证据不足。 |
| 88c9e83 | [起飞 15/15](results/audit/phase15c_launch.json)及[原运动睡眠 28/28](results/audit/phase15c_loco.json)。45 s 无食物低能量试验在 1.41、39.94、43.65 s 三次离地。 | 仍在使用原先的周期平均步态。这一段不能当作下个版本的复飞证据。 |
| b356bf5 | [实时腿部检查 10/10](results/audit/phase15d_stance.json)。2.2 s 完整走 19.10 mm，断腿部运动神经位移零。左右前腿分别切断，净偏转约 +2.89 和 −4.14 rad。 | [复飞复测](results/audit/phase15d_refly.json)只飞一次，离地 43.60 s。[恢复 0/6](results/audit/phase15d_checkpoint.json)，[清洁 14/15](results/audit/phase15d_maintenance.json)也因恢复后轨迹变化未通过。 |
| 81f6db1、1afad23 | 接入 aSP22 的脉冲积分、口器与前腿，按生理数据校准。在 1afad23 修复存档的首次引用问题。 | 早期未校准的配对曾在 3.46 s 接合，但单独雄蝇也出现过强弯腹。不能用这次接合证明校准版能繁殖。 |

### 已知的六个饮水案例

[b356bf5 逐盘记录](results/audit/phase15d_resources.json)保持原始布局，全部运行 60 s。4119 在 33.99 s 足触、34.17 s 唇触、34.31 s 开始吞咽，累计 82.132 nL。319421 在 17.09 s 足触左盘，18.68 s 离开，21.17 s 开始吞入纯水，累计 124.067 nL。另四个种子 5492287、3896923、2654059、6292177 依次为 166.107、164.760、4.217、162.411 nL。六个例子均有摄入，不代表新样本的成功率。2654059 先饮水再访问左盘，不能计作离开左盘后饮水。

### 长期证据与恢复风险

524c0f7 的正常组[六小时记录](results/audit/survival-phase15/normal-6/run_6h.json)存活，体水 0.6730、能量 0.6248，摄食、饮水和离地都为零。第 3–6 小时在食盘附近 10425.20 s，足端甜味 6113.27 s。[最初样本与三小时分支](results/audit/survival-phase15/README.md)及[F1 三小时状态](results/audit/survival-phase15/f1-10800/record.json)分开存放。无食物与无独立水源首个 15 分钟均已完成，后续从各自存档延长。

旧存档会先遇到启动后才出现的 wings.ltct 引用，导致先重建一个没有自定义方法的对象，再赋给 environment.flight。原来的 afferents 和维持模块上的 add 可能丢失。**所有受影响的续跑先作为条件性观察**。[八组旧状态配对](results/audit/phase15_legacy_alias.json)中，每组恢复后 120 帧的神经及运动记录吻合，但绑定确有差异，短窗相同不能外推到后面的视觉刺激。新版先索引构造器创建的实例，并对延迟加载的同伴神经网络单独验证图指纹。配对恢复直接验证两个进程的运动及神经状态。

### 复算

在相应的冻结版本上运行。较新的工具通过显式的冻结树路径读取旧版。CPU 可选加速的条件和核对方法见 [retina](tools/retina/) 和 [事件内核](tools/cord/)。

```sh
export CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1
node --expose-gc audit/launch_pathway.mjs --out /tmp/launch.json
node --expose-gc audit/stance.mjs --out /tmp/stance.json
node --expose-gc audit/resource_replay.mjs /tmp/resources.json 4119 319421 5492287 3896923 2654059 6292177
node --expose-gc audit/engagement_pathway.mjs --out /tmp/terminals.json
node --expose-gc audit/social_pathway.mjs --out /tmp/social.json
node --expose-gc audit/checkpoint_verify.mjs --out /tmp/state.json
```

---
# Cyber-Fruitfly 交付报告（Phase 14 · 导航真正动态汇入、连续晨间觉醒、跨进程后代谱系与 `9/10` 全新留出）

- **冻结被测代码提交号**：`524c0f7`（含 `9a3b8b7` 主实现，`gitDirty: false`，单标本 MaleCNS v1.0 统一图 `816` 唯一节点 / `8,542` 有向边）
- **独立验收数据提交号**：`893a4f2`（`results/audit/phase14_*.json` 共 9 份 JSON）
- **交付回应**：[ping.md](ping.md)（按 [pong.md](pong.md) 第九轮验收要求逐项对应）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`f40a434a7721`，Worker `f5bec1c1cdf1`，已同步 `/home/research/NNN/observe/dist/index.html`）

## Phase 14 核心进展（摘要，详见 [ping.md](ping.md)）

- **导航 62 细胞真正动态汇入（零 `max()`、零返回值旁路）**：`EPG`/`PFL2` 改用加性汇入，`applyCompassDn()` 采用单步增量 `alpha*(newTarget-oldTarget)` 将 `PFL3>dn + 0.35*PFL2>dn` 直接积分进主图 `DNa03`/`DNa02`，双侧共模基线 `navMeanCur` 消除解剖静息偏置，且 `b.compass.step` 返回 `0`。`../audit-8562b73/dn.mjs`、`nav.mjs`、`wind.mjs`、`input.mjs` 全部通过（`mute=false === mute=true` 逐位一致）。
- **连续晨间昼夜觉醒与湿度湿缘修正**：`wakeContinuousDawn` 从 `phase=6 h, pressure=0.18` 无合成刺激连续 `w.step()` 自然觉醒行走 `86.7863 mm`；`IR40a` 干燥瞬态限干区间包络、`IR68a` 平滑衰减。`phase14_loco_flight_sleep.json` **`28/28`**（含 45 s 自主起降复飞 `flights=4, reportedFlights=4`）。
- **核心验收与全新留出（`524c0f7`）**：`phase14_full` **`69/69`**（开发组 `8/10, 133.110 nL`, `4119` 左盘 `51.44→39.20 s`）、`phase14_checkpoint_verify` **`5/5`**、`phase14_reg3d0da75` **`9/10, 151.826 nL`**（三组镜像均饮水）、全新未见 `phase14_holdout` **`9/10, 95.458 nL`** vs 基线 **`6/10, 85.687 nL`**（`improved=3, degraded=0, clean: true`）、`npm run test:integrated` **EXIT 0**（`pool=31.4622, dropSip=0.4531, dropHalf=1.0288`）。
- **分层无奖离开与跨进程后代谱系**：[phase14_patch_leaving.json](results/audit/phase14_patch_leaving.json) 中 `nearLeft` 新版 **`4/10` 饮水 / `prolongedDwell=7` / `meanL=33.365 s` / `41.126 nL`**（基线 `1/10` / `prolongedDwell=10` / `53.577 s` / `4.273 nL`；如实记录 `waterDish` 选择器 `d.water` 缺陷）；[phase14_reproduction_lineage.json](results/audit/phase14_reproduction_lineage.json) **`9/9`**（跨场景 ID、落盘卵与子代检查点、跨进程子 Node 恢复 `8ac56599e36650b1`、600 s 自主行走 `5049.367 mm`，初生窗内 `0/0 nL`）。
- **后台基线 `task-2287`（`c74bd31` 非 `524c0f7`）**：已运行至 **`43.16 h`**（存活，已超 `b11a2ca` 死因点，`w=0.680, e=0.556, ev=8`）；[phase14_c74bd31_dwell_analysis.json](results/audit/phase14_c74bd31_dwell_analysis.json) 确认 `24–35.75 h` 为饱足停留并在 **`36.00 h`** 自主摄入 `153.524 nL` 恢复体水与能量。

---

# Cyber-Fruitfly 交付报告（Phase 13 · 导航 62 细胞统一、精确睡眠环与连续繁殖闭环）

- **冻结被测代码提交号**：`8562b73`（`gitDirty: false`，单标本 MaleCNS v1.0 统一图 `816` 唯一节点 / `8,542` 有向边）
- **独立验收数据提交号**：`79d814d`（`results/audit/phase13_*.json` 共 11 份 JSON）
- **交付回应**：[ping.md](ping.md)（按 [pong.md](pong.md) 第八轮验收要求逐项对应）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`27be773b2d28`，Worker `ed09d9d97b89`，已同步 `/home/research/NNN/observe/dist/index.html`）

## Phase 13 核心进展（摘要，详见 [ping.md](ping.md)）

- **导航 62 个共享细胞统一状态**：`motor/compass.json`（`46 EPG + 12 PFL2 + 4 DNa02/DNa03`）经 `b.compass.step` hook 统一拦截传导，独立脚本 `../audit-2a42ced/wind.mjs` 与 `input.mjs` 切断后三组均 `0/0/0`。
- **精确 3-pass 睡眠环与自然昼夜觉醒**：`a.sleep.updateRings` 内直接运行逐 `bodyId` 精确 3-pass `physiology/sleep.mjs` 递归环（部分切除 `epgRatioSpread=0.5139`）；12 h 夜间自然消散（`0.75 → 0.21315`）后黎明自然觉醒行走 `90.5511 mm`。
- **同版本连续繁殖谱系（`9/9`）**：[audit/reproduction_lineage.mjs](audit/reproduction_lineage.mjs) `--full` 从未预受精处女雄雌实时初态（`maleSpermLeft=4000`，雌与世界全 `0`）连续运行至交配射精（`429.05 s`）、产卵（`3682.6 s`）、同一枚卵 5 阶段羽化（`birthTimeSec=877731.891 s`）、`816` 节点后代自主行走（`23.8338 mm / 30 s`，初窗 `0/0 nL`）及逐位存档续跑（`8b691d234ecbb815`）。
- **分层无奖区域离开与留出**：[phase13_patch_leaving.json](results/audit/phase13_patch_leaving.json) 显示 `central` 旧 `8/10` / 新 `7/10`（`prolongedDwell=2`），`nearLeft` 旧 `2/10` 离开饮水 / `8` 停留（`47.274 s`） vs 新 `3/10` 离开饮水 / `7` 停留（`39.892 s`）；`phase13_holdout` 新 **`7/10, 117.938 nL`** vs 基线 `8/10, 109.625 nL`（`clean: true`）；`phase13_reg3d0da75` **`9/10, 150.588 nL`**；`phase13_full` **`63/63`**；`phase13_loco_flight_sleep` **`22/22`**；`npm run test:integrated` **EXIT 0**（`dropSip=2.2179, dropHalf=3.1794`）。
- **诚实缺口与后台长测**：无奖区域 `nearLeft` 仍 `7/10` 长期停留；剩余 P4 门控（`grooming`/`P1`/`songMotor`/`mate`/`ovi`/攻击下游）及 `8562b73` 自身 48 h 长测待完成；后台 `task-2287`（`c74bd31` 基线，非 `8562b73`）正运行至 `28.85 h`（已只读归档 `6h/15h/24h`）。

---

# Cyber-Fruitfly 交付报告（Phase 12 · 真实上游 `GNG458` 停步、统一睡眠觉醒与谱系羽化）

- **冻结被测代码提交号**：`2a42ced`（`gitDirty: false`，单标本 MaleCNS v1.0 统一图 `816` 唯一节点 / `8,542` 有向边）
- **独立验收数据提交号**：`4342988`（`results/audit/phase12_*.json` 共 7 份 JSON）
- **交付回应**：[ping.md](ping.md)（按 [pong.md](pong.md) 第七轮验收要求逐项对应）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`edc4ffc27b39`，Worker `8918e78ff4fe`，已同步 `/home/research/NNN/observe/dist/index.html`）

## Phase 12 核心进展（摘要，详见 [ping.md](ping.md)）

- **真实上游停步（零 `locoDrive.arrest`）**：`locoIncoming[GNG458]` 接入全部图内真实 MaleCNS 口腔/味觉边（`GNG588/Fdg +185`, `GNG468 +115`, `GNG143 +104`, `GNG508 -112` 等），抑制/兴奋电导比 `0.35`（`tanh(gCur/36)`），`tau_on=5ms / tau_off=120ms`，`GNG458→DNg100` 尺度对齐 `520`。`noArrest` 与完整组逐位一致（`6693a7fcd2159ebf`），水/糖切上游 30 边均显著打破停步。
- **统一睡眠/觉醒与自然唤醒**：`a.sleep.updateRings` 按 `bodyId` 逐细胞联动并引入生理性 `ER5→EPG` 门控；`cut.ER5` 与 21 个 `ER5 bodyId` 逐位一致恢复 `31.14 mm` 行走，持续震动（`56.68 mm`）与晨间复明（`90.03 mm`）均自然觉醒行走。
- **繁殖与后代羽化（分段诚实证明）**：[audit/reproduction_lineage.mjs](audit/reproduction_lineage.mjs) **6/6**（处女配对求偶交配锁 `0.57 s`, `cut.P1=0`；真实自主产卵 5 阶段羽化为 `816` 节点成虫行走 `24.09 mm` 并逐位存档恢复）。
- **核心验收**：`phase12_full.json` **`61/61`**（`4119` 自然恢复 `134.42 nL / 9.71 s`；开发组 `8/10, 134.765 nL`）、`phase12_loco_flight_sleep.json` **`20/20`**、`phase12_reproduction_lineage.json` **`6/6`**、`phase12_checkpoint_verify.json` **`5/5`**、`phase12_reg3d0da75.json` **`9/10, 150.588 nL`**、冻结后新留出 `phase12_holdout.json` **`10/10, 167.747 nL`**（基线 `10/10, 135.236 nL`, `clean: true`）、`npm run test:integrated` **EXIT 0**（`pool=31.454, dropSip=2.218, dropHalf=3.179, screen=7.151`）。
- **工具修复与长测**：`audit/survival_pilot.mjs` 修复 `a.vital.cause`、严格拒绝缺 `compat` 的旧版 v1 存档并新增分时间段遥测；后台 `task-2287` 正跑冻结 `c74bd31` 48 h 基线（已存 `2.0000 h` 检查点）。

---

# Cyber-Fruitfly 交付报告（Phase 11 · `DNg100`/`GNG458`/`PFL2`/`ER5-EPG` 统一接入与自主飞行）

- **冻结被测代码提交号**：`c74bd31`（`gitDirty: false`，单标本 MaleCNS v1.0 统一图 `816` 唯一节点 / `8,542` 有向边）
- **独立验收数据提交号**：`528c24f`（`results/audit/phase11_*.json` 共 6 份 JSON）
- **交付回应**：[ping.md](ping.md)（按 [pong.md](pong.md) Phase 11 双线并行与第六轮复验要求逐项对应）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`2e07f7fe115d`，Worker `e689300ef153`，已同步 `/home/research/NNN/observe/dist/index.html`）

## Phase 11 核心进展（摘要，详见 [ping.md](ping.md)）

- **新增自主神经回路**：
  - 步行 `DNg100`：`36.7933 mm → 0 mm`（切 `DNg100`），复接逐位一致。
  - 停步 `GNG588 (Fdg) → GNG458 (3/+185) → DNg100 (4/-2070)`：切 `GNG458` 使 `DNg100` 由 `0.01097 → 0.43074`、位移由 `4.9943 → 36.7831 mm`、饮水由 `12.2874 → 2.6083 nL`，复接逐位一致。
  - `PFL2 → LAL073`（24/+1,190）：切 `PFL2` 使 `LAL073` `0.45483 → 0`、`DNg13` `0.0028 → 0.04493`，移除旧 `env.lal` 泄露。
  - 睡眠环 `ER5/ExR1/EPG` 接入 `UnifiedLocalCircuit.v`：暗期高压力抑制 `DNg100` 至 `0.00125`，切 `ER5` 恢复 `0.4467`。
  - 自主起飞/降落/复飞移除 `b.goal`/`b.food` 人工招募捷径：无食物 30 s 自主 **3 次起飞**（`airTicks=683, maxZ=4.1916 mm`），`cutOA` / `cutVoluntary` 均 **0 次**，`cutLanding` 清零 `peakReach`。
- **核心验收**：`phase11_full.json` **`54/54`**（开发组 **`10/10, 147.124 nL`**）、`phase11_loco_flight_sleep.json` **`13/13`**、`phase11_checkpoint_verify.json` **`5/5` 逐位一致**（含动态 `emerge()` 双蝇与昼夜边界）、`phase11_reg3d0da75.json` **`9/10, 152.042 nL`**、冻结后全新未见 `phase11_holdout.json` **`10/10, 171.727 nL`**（基线 `10/10, 107.324 nL`，`clean: true`）、`npm run test:integrated` **EXIT 0**（`pool=31.463, dropSip=1.0524, dropHalf=1.4219`）。
- **工具修复**：`../audit-b11a2ca/spawn.mjs` 修复通过（`equal [true, true]`）；`audit/holdout_integrity.mjs` 负对照正确 EXIT 1；`audit/survival_pilot.mjs` 新增 `--resume` 与 `--milestones 6,15,24,48`。
- **仍在运行/未完成**：后台 `task-2014` 正用冻结 `b11a2ca` 续跑至 `6, 15, 24, 48 h`（当前 `3.903 h`，已存 `3.0000 h` 检查点）；剩余 P4 门控（`grooming`/`P1`/`songMotor`/`mate`/`ovi`/攻击下游）与从零繁殖谱系闭环尚未完成。

---

# Cyber-Fruitfly 交付报告（Phase 10 · 统一热/LAL 汇入、回归修复、反污染留出与断点续跑）

- **冻结被测代码提交号**：`b11a2ca`（`gitDirty: false`）
- **独立验收数据提交号**：`e0e660d`（`results/audit/phase10_*.json` 共 9 份 JSON）
- **交付回应**：[ping.md](ping.md)（按 [pong.md](pong.md) 第五轮要求逐项对应）
- **基线参照提交号**：`fec83df`（所有 `survival3` 封存文件均未修改，`node survival3/report.mjs --complete --check` 退出码 `0`，`42/42`）
- **在线观察室**：https://megagimen.github.io/Cyber-Fruitfly/ （`docs/index.html`，`a46880656c31`，Worker `24531239e418`，已同步 `/home/research/NNN/observe/dist/index.html`）

## 一、Phase 10 核心修复（对应 `audit-16761ea` / `pong.md` 第五轮）

1. **P2.2 温度与 `LAL073` 真正汇入同一对 `DNa02`/`DNa03`/`DNg13`**：
   - 删除 `thirst_circuit/candidate.mjs` 中的 `_projPeri`、`_projectThermalChain`、`applyThermalDrive`、`thermDna02Buf`、`lalBuf` 及 `155 * thermalAvoid` 直接相加旁路（现 `env.turn = bothDNa02Cut ? 0 : unified.dna02Turn`）。
   - 直接从 `thirst_circuit/circuit.json` 真实 MaleCNS 有向边建立 `g.thermIncoming`（192 `TRN→pn`, 175 `pn→bridge`, 89 `bridge→DNa02`）与 `g.lalIncoming`（3 `LAL073→DNa03/DNg13`），在 `UnifiedLocalCircuit.propagate()` 内收敛更新；`DNg13` 移入 `CENTRAL_TONIC_TYPES`（`vRest = tanh(0.22)`），`env.steerGain` 按相对 `vRest` 的抑制偏移计算。
   - 外部 `../audit-16761ea/thermal.mjs` 复测：`[32,24] turn=-0.9954`、`[24,32] turn=+0.9805`、**`[28,28] read=avoid=turn=0`**、切 66 个 `pn` 为 `0`、切 85 个 `bridge` 为 `-0.0053`（消除 99.5%）、切 2 个 `DNa02` 为 `0`；`whole.mjs` 第 1 帧 `DNa02` 即分歧且第 100 帧 `y=-2.493` vs `+1.105`。
2. **留出污染治理与冻结后全新未见清单**：
   - 新增 [audit/holdout_integrity.mjs](audit/holdout_integrity.mjs) 扫描全部 173 个历史种子（含 `results/audit/*.json`、`matched.mjs`、`PHASE8_SWAPPED_SEEDS` 与 `results/{survival3,survival2,cohort}/frozen.json`），自检证明重复种子 `519227` 必失败，已接入 `audit/run_all.mjs`。
   - **历史勘误**：Phase 9 `phase9_holdout.json` 中 `519227`、`573851`、`592063` 与 `phase6_holdout.json` 重复，原 `8/10` 仅为混合样本描述（去重后剩余 7 例基线 `7/7`、Phase 9 `6/7`）。
   - 严格在代码冻结 `b11a2ca` 后生成 [phase10_unseen_manifest.json](results/audit/phase10_unseen_manifest.json) 并一次运行 [phase10_holdout.json](results/audit/phase10_holdout.json)（`clean: true, commitProvenanceOk: true`）。
3. **修复 `dropHalf` 与开发组回归（保留原门槛）**：
   - **修正 Phase 9 错误归因**：`dropHalf` 下降并非 `1609d41` 误作纯水（两版均为 `500 mM / aqueous=0.024961`），而是 Phase 9 `applyLalPremotor` 钳死 `steerGain=1.0` 及 `DNa02` 热基线不平衡所致。修复 `vRest` 与 `dGain=1200` 后，**`npm run test:integrated` 退出码 `0`**（`pool=31.4627 nL > 30`、`dropSip=0.3735 nL > 0.3`、**`dropHalf=1.1287 nL > 1.0`**、`51/51` 启动）。
   - 细化纯外周 `IR68a`/VP5 双时间尺度适应（持续 `>72% RH` 慢适应 `tau_build=14 s`，干燥 `<64% RH` 恢复 `tau_rec=7 s`，`transGain=0.35+0.65*adaptFactor`）后，开发组与 `reg3d0da75` 均显著恢复。
4. **全状态 SHA-256 断点续跑与可复现 CLI**：
   - 新增 [thirst_circuit/checkpoint.mjs](thirst_circuit/checkpoint.mjs)（就地数据树序列化 + `unified/world.mjs` `_drawState`）与 [audit/checkpoint_verify.mjs](audit/checkpoint_verify.mjs)，3/3 场景逐位哈希一致（EXIT 0）。
   - 升级 [audit/survival_pilot.mjs](audit/survival_pilot.mjs) 提供 `--foraging`、`--mode`、`--hours`、`--checkpoint-dir`、`--checkpoint-interval-hours` CLI。

## 二、核心验收结果（均基于冻结提交 `b11a2ca`, `gitDirty: false`）

- [phase10_full.json](results/audit/phase10_full.json)：**`40/40` 全部通过（EXIT 0）**，含 `shared_neurons` **10/10**、`lesions` **11/11**、`bypass` **6/6**、`zero_sugar` **2/2**、`regression` **5/5**、`holdout_integrity` **4/4**、`matched` **2/2**（`4119`: `0→166.71 nL / 51.44s→0.00s`；开发组 `8/10, 116.644 nL`）。
- [phase10_survival_conditions.json](results/audit/phase10_survival_conditions.json)：**EXIT 0**（4 模式、8 事件各触发一次、51 预设 / 80 盘 0 错误）。
- [phase10_checkpoint_verify.json](results/audit/phase10_checkpoint_verify.json)：**EXIT 0**（3/3 逐位哈希一致）。
- [phase10_reg3d0da75.json](results/audit/phase10_reg3d0da75.json)：**`8/10, 137.107 nL, left 3.215 s`**（基线 `10/10, 120.393 nL`；Phase 9 `6/10, 98.010 nL`）。
- [phase10_holdout.json](results/audit/phase10_holdout.json)（冻结后全新未见 10 颗质数）：**`4/10, 53.428 nL, left 11.527 s`**（基线 `5/10, 60.448 nL`，改善 2 / 退化 3；镜像 `7514791=172.93 nL`、`6139849=158.78 nL`）。
- [phase10_survival_foraging15m.json](results/audit/phase10_survival_foraging15m.json)（可复现 `--foraging --hours 0.25`）：EXIT 0，`normal` 169.093 nL / 0 飞、`noFood` 0 nL / 28 飞、`noWater` 169.036 nL。
- [phase10_survival_2h_ckpt.json](results/audit/phase10_survival_2h_ckpt.json)（`2.05 h` 连续运行）：EXIT 0，存活无 `NaN`，触发 `dust@600s` 与 `shadow@7200s`，保存 2 份检查点，`maxError=1.73e-11`。**6–48 h 跨昼夜（`12 h`/`24 h`）与完整剥夺终点尚未执行**（实测 `~17.5 min wall/sim-h`）。

详见 [ping.md](ping.md)。

---

## 历史记录：Phase 9（代码 `16761ea` · 验收 `090c6e1`）

> 注：Phase 9 中 `phase9_holdout.json` 的 3 颗种子（`519227`, `573851`, `592063`）后经第五轮核验确认与 `phase6_holdout.json` 重复，应视作混合样本而非独立未见留出；且 `dropHalf` 从 `1.6831→0.7452 nL` 的真实主因是 `applyLalPremotor` 钳死 `steerGain=1.0`，而非 `500 mM` vs 纯水。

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
