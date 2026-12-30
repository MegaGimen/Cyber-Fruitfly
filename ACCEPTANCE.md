# 15CF · 单位边界、真运行中复接、双雄/N/A 读数与兼容续跑校验

- **单位与真复接校验**（[launch_court.test.mjs](audit/launch_court.test.mjs) 6/6）：区分 `engage` 原始带符号接触量与 `pc`/`pip`/`pmp`/`launch` 的 `fullIn` 归一化；区分确定性重放（`orchard_determinism`）与真运行中 `500–800 ms` 断开/接回（`orchard_live_reconnect`），确认双向投影恢复且轨迹不回弹。
- **双雄与不适用值校验**（[launch_court_study.mjs](audit/launch_court_study.mjs)）：无雌雄链接的场景（`rivals`、`openFed`）强制以 `null` 表示雌性/接合指标，禁止填 `0`；`rivals` 以 `males: [...]` 记录全部雄性个体。
- **饮水与存档兼容性**：[drink_4119_check.mjs](audit/drink_4119_check.mjs) 强制校验 `4119` 纯水 `> 3.5 nL`、双盘再访及 `maxLedgerError < 1e-9`；[test15ce](results/audit/phase15cf_inventory.json) 保持 `runtimeSha256` 不变并完成隔离副本 `+0.36 s` 恢复校验。

# 15CE · `launch↔court` 无重复快递质校验、关节角零空值与受精记录闭环

- **桥接完整性**（[launch_court.test.mjs](audit/launch_court.test.mjs)）：强制校验 `launch_court.json` 与 7 份源 JSON 哈希、`build_launch_court.py --check` 复现、零拥有/共享槽泄漏、仅限快递质（`nt ∈ {1,2,3}`）、完整 `fullIn` 分母、单路断路因果敏感、`orchard_intact === orchard_restore` 逐位一致，以及 `openFed` 独处雄零自发 `aSP22`/零卷腹。
- **口器姿态零空值**：`audit/oral_pose_budget.mjs` 改为 `parameters(j.pose)` 读取并断言 `head`、`rostrum`、`haustellum`（及 `j.pose.hinge`）30 帧均非空（[phase15ce_oral_pose.json](results/audit/phase15ce_oral_pose.json)）。
- **受精记录与时间过程**：`audit/lineage_probe.mjs` 从 `mother.reproductive.tract.eggs.at(-1)` 校验并写入 `transferMap.sourceWorld.fertilized` 与 `spermUsed`（[phase15ce_lineage.json](results/audit/phase15ce_lineage.json)）；[phase15ce_landing_timecourse.json](results/audit/phase15ce_landing_timecourse.json) 区分持续断路停振与短断回弹。

# 15CD · 物理接合守恒、阳性夹具与 `jaw.last` 非空校验

- **繁殖物理读数**：`audit/lineage_probe.mjs` 强制读取 `w.links[0].seal`、`m.reproductive.store.sperm/ejected`、`f.reproductive.tract.spermReceived/stored`，校验精子守恒并先跑阳性夹具；羽化时刻 `emergenceMs` 在子代步进前记录，并附跨世界 `transferMap`。
- **口器姿态校验**：`audit/oral_pose_budget.mjs` 强制读取并断言 `jaw.last.at`、`low`、`hit` 非空。
- **求偶与着陆对照**：[phase15cd_court_bottleneck.json](results/audit/phase15cd_court_bottleneck.json) 与 [phase15cd_landing_an19.json](results/audit/phase15cd_landing_an19.json) 均保留完整失败项，不以断路对照替代自然行为通过。

# 15CC · 假设标注、逐段角范围与同版对照准则

- **假设透明性**：Cameron 等 (2010, [PMID 20364123](https://pubmed.ncbi.nlm.nih.gov/20364123/)) 仅支持溶质抑制趋势；`0.4 M` 截断、`0.08 M` 尺度与低浓度重标定均标注为建模假设。
- **全水与逐段绕圈校验**：`allWater` 断言实例化后全部盘 `pure=true, sweetness=0, protein=0, aroma=0`；纯糖场景归类为 `sugarOnlyScene`；报告每次访问的 `spanTurns` / `maxContinuousSpanTurns`，禁止用合并方向性冒充绕满一圈。
- **时刻勘误**：`wingCS_acute2s` 首获支撑 `2380 ms`、累计支撑 `3620 ms`、停振 `2820 ms`，干预后 `wingCS` 峰值 `0`、`IFM` 峰值 `0.9699`。
- **同版繁殖拆分**：严格区分未配对求偶接合（[phase15cc_lineage.json](results/audit/phase15cc_lineage.json): `mated=false`）与预受精卵→隔离发育→羽化子代自主活动（`emerged=true, distanceMm=455.02`）。

# 15CB · 遥测纠偏、真复接与活跃口内含液恢复

- **味觉/口器遥测硬校验**：`audit/thirst_orbit_audit.mjs` 已改为数组最大值读取 `s.waterLips`/`s.tarsal`/`s.lipTouch`、`m.lab[0/1]`、`crop*mealNL` 及直接从 `c.v` 读神经群体（禁静默回退 0），并内置 `pool 6s` 阳性自检与空盘阴性自检。
- **着陆/复飞真断路与时序分离**：[phase15cb_landing_reflight.json](results/audit/phase15cb_landing_reflight.json) 移除无效 `wingFeedback`，修正 `stageHeightMm`，将无停翅回弹（`reboundLiftoffWithoutWingStopMs=3150`）与停稳后真复飞分开，并用 `2000 ms` 断开 + `3000 ms` 恢复验证 `ifm` 真复接（`reIFM=0.0754`）。
- **活跃口内含液恢复**：`audit/ppk28_osmolarity.test.mjs` 验证 `220 ms` `motif.volumeNL > 0` 存档逐位恢复；历史 `audit/oral_motifs.test.mjs:122`（420 ms）继续原样保留。

# 15CA · 动力肌诊断、着陆分离指标与 `b.hunger` 审计

- **飞行肌回归保护**：`audit/ifm_force.test.mjs` 强制要求默认 `{}` 在 `diskLab({ rv: 20 })` 600 ms 内保持起飞（`z > 1.0 mm`，24/24 肌纤维活跃），同时可选 `cut.hillIFMForce` 必须复现闭环失飞与开环回放 `maxStroke > 0.9`。
- **着陆/复飞指标分离**：[phase15ca_landing_reflight.json](results/audit/phase15ca_landing_reflight.json) 分开记录足触、支撑力、翼拍、第三腋片（`iii1/iii3`）、停稳与复飞；仅在强断 `ifm` 时出现停振与停稳，不能计为自然着陆通过。
- **`b.hunger` 产卵门控核查**：`CandidateRoom` 雌性 `court` 场景下强制 `hunger = 0` vs `1` 对 `banc.vpo` 与 `bend` 的影响均为 `0`（因 `receiveSound` 覆盖了 `reproduction/oviposition.mjs:82` 的旧分支）。剩余消费点为 `motor/initiation.mjs:67,74`、`motor/odor-history.mjs:28`、`physiology/sleep.mjs:113` 及旧 `reproduction/arena.mjs:123`。
- **保留旧失败**：`audit/oral_motifs.test.mjs:122`（420 ms `motif.volumeNL > 0`）与纯水 ~3.9 nL 上限未放宽、未隐藏。

# 15BU–BW · 查看真实入口和落地时序

[三组面板 20,000 步对比](audit/CONTACT_VIEW.md)通过，存档内和真实网页的取液、咽下、余量和神经活动都按选定帧比对。研究版不能覆盖旧的纯水失败。按[触足传入标准](audit/MOONLANDER.md)还须按 bodyId 验证，说明是否曾承重、保持安静、折翼及再起飞。仅关闭肌肉神经还不能在原窗内停振，不降低限时。

# 15BQ–BT · 区分摄食中止和饱足

[记录与命令](audit/MOUTH_TOUCH.md)分开核对末次抽取、唇部脱离、末次吞咽、前进启动、实际位移和盘面再访。用原始场景自由生活的现场，以完全相同初始活动、坐标、物质和口器姿势分支比较。只断某批输入需指明突触范围，复接逐帧一致。两餐中止验证仅限 7163f8d。未推出饱足。保留[旧短刺激失败](results/audit/phase15bq_lesion.json)、[逐根感觉的 420 ms 失败](results/audit/phase15bs_unit.txt)和[同一接收者校正后的失败](results/audit/phase15bt_unit.txt)。不得改为只检查 360 ms。

# 15BP · 嘴碰到液面、唇张开、抽取和吞咽

按[断路表](audit/WATER_DEPARTURE.md)分别判定。四颗 MN7 逐帧与执行器相同，断开全部传入包括触觉和新增投射。伸唇和外展互不冒充。测渲染与感受位置时区分液压积分发生前后。分别保存 [5 秒](results/audit/phase15bp_depFree.json)、[10 秒](results/audit/phase15bp_worker.json)和[正常生活](results/audit/survival-phase15/bp-180s/run.json)。水池仍失败。未放宽任何摄入判据。

# 15BK–BO · 区分识别正确、产生作用和完成行为

[口器对照和实测](audit/ORAL_IDENTITIES.md)要求按 bodyId 复核名称、断路与复接，每一分支保持同一初态。旧 GNG228 数据不支持 Clavicle 的因果结论。体内存量、盘中抽取、入口残余、吞下的水及饱足必须分开。撤盘后收嘴通过，保留糖液时的饱足未过。[63 场景启动](results/audit/phase15bo_worker.json)不能抵销水池未超过 30 nL。[翅神经末端的作用](audit/WING_AFFERENTS.md)不能抵销未停翅。维持旧标准及五项终点。

# 15BI–BJ · 分区、神经重合与真实飞行接触

[同一组的物理和神经对照](audit/FOREGUT.md)保留未分区逐值等式、分区后总量等式、真实同侧触足事件、隔离等量脉冲、仅变黏度、仅断感觉或投射。每个里程碑检查尚在嗉囊的水、能量和蛋白不可能已被吸收。103 项通过。等量食管刺激仍不能区分相同时程的甜味，未通过。真实离开再返回须有足、唇、盘液变化与空间分离。极速逼近后的持续飞行单独记账，[两类神经反应、着陆与复飞](audit/LANDING_STATE.md)独立验证。情境下飞行抬足不等于着陆，翼拍未停的接触不能算完成一轮生活。

# 15BF–BH · 饮水、饱足与流体分区

保持原判据，加入[机械载荷与受器恢复](audit/ENTERIC_FEEDBACK.md)、[前肠干预](audit/FOREGUT.md)。250 nL 等效机械载荷使 IPC 响应增强，未减少急性摄入。35 秒重复接触的频率与干燥间隔可单独撤销。连续生活中需要证明接近、实际接触、吞咽、离开、再次接触与再次吞咽。液滴减少量和吞入量分开。任何时刻的嗉囊水必须属于全身尚未吸收的水，原总账平衡也要继续通过。09ed7e2 违反这个约束，未通过。前肠和下游的持续时间检验分开，在同一身体上检查 Gr43a 候选、IN1 和 CEM 的干预及恢复。

# 15BE · 可重复观察和飞行动作分项

保持早期 60 个完整场景，每个新版另外包含 3 个圆盘初始条件。eaa1bb2 [全部 63 个场景](results/audit/phase15be_worker.json)在成品 Worker 中可启动，另核对生活 18000 步、两液滴各 450、快速逼近 500、三组双盘各 200。要求 10 ms 全步摘要相同，原有水感和激素字段不丢失，新增 17 项知觉与肌肉读数和 8 个中足关节参数均须一致。实际通过。[亮盘第 144 帧](results/audit/phase15be_t144_landLight.png)核对了第 143 帧退回再进入 144 帧。按折返前后相同起点检验[着陆](audit/LANDING_GROUPS.md)和[旧版指令](audit/FLIGHT_HISTORY.md)的必要性。伸腿、蹬地、首次持续飞行、实际重新接触和接触后复飞分别计数。自然着陆复飞未通过，不能以 63 个场景启动替代。

# 15AY · 蹬地与离地的区分

[原始机制判据和已保留的阴性](audit/TAKEOFF_POOL.md)。[72 项局部测试](results/audit/phase15ay_unit.txt)、[恢复测试](results/audit/phase15ay_resume.json)、两版回接和 [21 个逼近干预](results/audit/phase15ay_disk.json)通过。[主动启动](results/audit/phase15ay_launch.json)的 motorsDown 失败。只有实际传力、翼肌放电、连续飞行检测和再起飞分项列出后才能描述运动表现。4 秒及 22 秒分别验收，不能挑选窗口。旧版 survival3 文件检查成功不代表新版本生活过关。五项终点均未宣布完成。

# AT 及后续检验增量

保留原有 17 项口器和液体数据，在同一时间步增加 14 项水感、释放和收支。AT 不允许用刺激与释放值互相代替。原始与打包程序逐步比较全部读数，另将旧字段摘要与 AS 的原始程序比较。原版 AS、早期 AU 与 AV 的失败都可追查。重复同一干预要同时保留阴性、复接以及此前显露问题的条件。

未受精双亲的受体和神经活动、可靠的体表接触、足部抓握、姿态、雌性开度、接合和转精均需分别测量。近距离不等于触碰，衰减后仍为正的数值不能累加成实际接触时长。检查 [AQ 的 180 秒](results/audit/phase15aq_physical180.json)时，tracking 与[原实验](results/audit/phase15aq_long180.json)的 geometry 一致。每个新场景必须在步进前后核对实际空间尺寸，稳定改变的是环境或初态，不能加入行为命令。

# 15AQ–AS · 原始成品、雌性回返与末梢干预

- [AP 成品](results/audit/phase15ap_browser.json)过了六个浏览器场景和三个逐步比较。生活 18000 步、糖滴和水滴各 450 步，分别 22、21、21 次回放核验。逐步相等和营养恢复是不同判据。
- [AQ 接受能力](results/audit/phase15aq_receiver.json)的原 upstreamIntact 检查仍为假。它同时包含触角和 pC1，而 pC1 现在实际接受回返。另报独立的触角、撤去回返及复接结果。没有放松偏好、开度和成功接合标准。按[等数波形](results/audit/phase15aq_pulse20.json)另测 B1 群体，不能用同名表格行数充当样本数。
- [AR 水池回归](results/audit/phase15ar_challenge.json)未过，原始失败保留。水池中若摄入的是食物，不能判为饮水。AS 比较普通和高渗的测量、不同干燥处理、撤去增益和前足代理。水味信号只影响感觉神经，原来的接触、泵、来源与口腔守恒仍须各自成立。
- [旧 48 小时个体](results/audit/survival-phase15/normal-48/)未能饮纯水，旧动态恢复存在历史缺陷。不得用短期 15 分钟结果或另一个体的补水替代。同一旧版的未受精亲代已产生一枚受精卵，分养后羽化的雄性子代按原先判据记录到进食和恢复。不能替代新控制器的繁殖证据。

# 15AP–AQ · 物理中断、味觉适应和饥饱必须分开验收

保留[原验收的全盘余量与精确零状态失败](results/audit/phase15am_lateIdentity.json)。当前吸取盘另查是否有余量。关闭输入时，已带电膜不会瞬时清零。用真实 7 ms 时间常数和四个子步，逐细胞逐帧检查 18540 次原值与独立零驱动递推，结果逐次严格相等。按类和按编号的下游摘要仍有差异，该反例不予抹掉。

同一只从第 36 秒恢复的 [AP 原组](results/audit/phase15ap_taste-long-36-72.json)和[仅换前述跗节曲线](results/audit/phase15ap_taste-shortFoot-36-72.json)拥有相同输入存档。分别看末次从液面取出、唇接触、末次实际吞咽和盘内余量。实际开始后不加动作指令。重复返回仅说明能够再次取食，未达到长期营养调节终点。雌性新增听觉输入的[事前规则](audit/AUDITORY_RETURN.md)要求保留旧的整组上游校验，亦分别对受体和 pC1 的电流进行验证。

# 15AL–AO 验收增量

沿用原有五项终点及其失败例。检查饱足时采用[同一时刻原盘](results/audit/phase15al_supply2-original-72-180.json)与[只增余量](results/audit/phase15al_supply2-large-72-240.json)，液体耗尽、入口离开和神经活动减弱分开记录。在首次库存裁剪前逐秒比较读数，不能把包括首次裁剪帧的哈希当成同一段刺激。检查泵时独立核对泵频、单泵体积、均速和相位，另做无刺激、断 ppk28、断 MN11、断 MN12 与复接。检查复眼时单列刺激在场、撤刺激、侧方和小目标。检查求偶时把视觉电压、放电、姿态、接合与精子转移分开判定。当前 [AO](results/audit/phase15ao_optic.json) 正前方有在场响应，侧方仍缺。尚无连续自主繁殖证明。网页检验限于 AM。

# 15AJ–AK · 口器与求偶的独立边界

- 实验方案见 [DSK 证据区分](audit/DSK_RESPONSE.md)、[aSP22 时序](audit/ASP_TIMING.md)和[口器投射](audit/ORAL_TRANSFER.md)。必须保留时序和速率两组真实作用结果。14 秒内仅一次放电，接合未通过。
- [打包页](results/audit/phase15aj_worker.json)的糖滴已恢复，水池仍低于原标准。AJ 的 330 nL 小盘已耗尽，应保留大存量条件臂验证。不得把外部施加的 DSK 变化、总量耗尽或喙碰到液体当作完整自主生理反馈。
- 肌肉、真实摄入、身体收支和离开后的再次摄入分别核对。新版本的连续长测、跨代和独立留出仍未通过。

# 15AG–AI · 短刺激与整餐分开判定

- AG 小糖滴接触和短时摄入通过，池水 10 秒 27.49459 nL 仍未大于 30。仅弱足糖就保持强伸喙。AH 不能正常饮水，完整失败样本保留。见[计划](audit/ORAL_TRANSFER.md)。
- AI 同标本 DSOG1 的两组原有神经与 11 颗中继共用真实投射。静默和复接有效，短滴失活组摄入量未增加，GNG014 无响应。[原始对照](results/audit/phase15ai_drop.json)的 checks 只检验干预、守恒及恢复。后续要求在相同初态的实际整餐中检查方向与体内变化。
- 旧正常组出现第二次摄食，未作为同版长测通过。保留所有原始标准。

# 15AC–AF · 保留短刺激、延迟消退和连续进食三种判据

AE 的打包页 60 个场景都能从局部感觉输入启动，仍有[三项失败](results/audit/phase15ae_worker.json)。水池 27.47 nL 低于 30 nL，半微升糖滴摄入为 0，伸喙峰值也低于 0.5。[AF](results/audit/phase15af_history.json)进一步显示，单看伸喙峰值会漏掉撤刺激后无法回落。新实验沿用[预先列出的对照](audit/ORAL_TRANSFER.md)，旧阴性样本全部保留。旧存档恢复必须跨过会引起放电的阴影事件，不能只查恢复首帧。长测与完整谱系仍未通过。

# Phase 15AA–AC · 因果判断与正常饮食

- 将能看见、传递到局部回路、引起放电、执行动作和产生完整行为分开判断。静止图像、盲化、左右运动、去掉指定中继及按细胞编号静默使用相同输入。全场闪光能引发放电也不能替代同伴接触。
- 新神经元必须区分活动与接触分母的影响。标准切断不可重归一，另列改变估计方法的模型对照。按受器逐颗对照和原群体峰值都保留。没有投射的细胞不应被成组抑制。
- 记录第一次足触、唇触、从液面取出、实际咽下和各自时长。体水和能量已满仍长期从同一盘取液要继续调查。相同受器当前强度、有无之前的强刺激以及撤刺激后的信号分别检查。

# Phase 15Z · 补给稳态

- [神经干预](audit/ingestion_state.mjs)分开记录原始准备、稳定后的空白、真实时序刺激、切断和复接。BiT 超极化与 CCHa2R-RA 激活只判方向，按每只保留荧光数据。不把没有显著差异解释成已经证明两个信号等价。
- 自由实验保持神经和身体完整。只干预一组神经，与完整、去味、同编号静默和复接配对。报告真实接触机会、吸入量及累计时长、吞咽量及累计时长、求偶误触发。对照存在同样时长或反向结果时不能宣称复现饮水调节行为。短时神经信号不可替代行为验收。

# Phase 15Y · 区分早期独处、长时独处和实际相遇

- 保留原短刺激、40 对唇瓣断路、运动神经元直接静默、连接恢复、成品 Worker 的水池阈值。单体起始 3 秒通过后增加自然活动 180 秒及随后 360 秒检查。记录每一颗 aSP22 的放电，前一步送抵 MN6/7 的输入，以及当时液体从来源移出量和实际吞咽量。单次脉冲、持续驱动及实际行为干扰分别报告。独处零放电是保守检查，不能声称活体必须零放电。
- [配对重放](audit/solitary_history.mjs)读取同版的两个独立存档。先验证正常分支与原连续演算的末端读数逐项相等，再从同一存档分别切断升行反馈和只到口器的投射。不得仅因同步发生就断言有因果，也不允许按有无同伴禁用回路。复测真实同伴相遇以检验是否保留招募。
- 生活组的新增记录只读模拟状态。另核对每一盘、溢出及体内收支。区分资源耗尽与仍有资源时的停食。Y 以后多记录一次运行依赖版本，核对结果包括间接引用的神经模块和接触表，旧存档只在对应源码上恢复。
- 触地、停翼、折翼与复飞分别验收。音调、脉冲间隔、生殖接受以及机械接合分别验收。不得以电流送达代替后续行为。

# Phase 15U–V · 共用口器、节段味觉以及接触后的停步

- [原始断路](audit/lesions.mjs)继续保留，单独检验仅去掉原有唇瓣投射时是否还有异常摄入。[共用口器](audit/mouth_sources.mjs)另测同时阻断求偶投射、按类型和全局编号阻断全部 MN6 与 MN7，复接须逐步一致。独处时不应有持续的求偶抓握或借求偶投射替代缺失的取食输入。去除异常兴奋后须继续检查真正相遇、湿度方向和饮食。
- [干燥糖表面](audit/segmental_taste.mjs)不得贡献液体。瞬时活动、线速度、绝对转向速度、接触时间和摄入应分别报告。速度差仅在小数点后多位出现时，不能根据符号就声称恢复了运动或复现了受器必要性。未指认感器的八种分配必须一起披露。

# Phase 15T · 神经覆盖范围与物质守恒

- 增加突触时必须同时报告已覆盖的传入数和活动变化。静默新增细胞时保留相同接触分母。若静默后仍有效，不能把改善归因于新细胞的放电。
- [独立受器刺激](audit/foreleg_balance.mjs)先稳定 300 ms，再刺激 300 ms，另有 20 ms 短脉冲。撤去刺激后的 350 ms 与最后 100 ms 分开记录。报告左右、干湿、饥饱及断路。零预激发和 1 秒内恢复不替代 350 ms 限制。
- 自由活动组只放环境与初始身体。使用现有 IntakeLedger 复核液面接触两端、余量、吞咽、口器剩余量。比较按类型和按编号静默，逐步复接须同轨。所有 12 对布局按固定序号逐例保留，无摄入也进入统计。

# Phase 15Q–S · 接收、发放、姿态和结果分开判定

- [听觉播放](audit/receiver.mjs)同时列出声能与时序，报告静音、已交配及逐级断路，单独判定脉冲间隔偏好和生殖板开度。[配对](audit/paired_sound.mjs)逐毫秒比较相同物理量，不得直接比较归一振幅和速度。
- [相遇](audit/court_integration.mjs)同时记录放电、雌性开度、双方位置、性梳与身体真实接触、接合及转移。双方不同时刻的峰值不可组合。必须保留独处、旁路、编号和类别断路及复接。
- [物体尺寸](audit/retinal_motion.mjs)用指定速度和单侧拟合，报告其他速度和对侧的秩及峰位。[自由活动试验](audit/retina_recipient.mjs)只在画面中放置目标。左右异号和绝对转角同时判定，保留空场、双侧、静止、遮光、旧输入表干扰、逐级断路和复接。方向反应不替代连续追踪成功。

# Phase 15O–P 飞行判据

- [自由运动](audit/loom_power.mjs)使用相同初态，不向神经元注入电流。静止、远离、原速、不同角度与速度均保留。支持飞行按 [FlightRecord](observe/world/flights.mjs) 至少 5 帧、上升 0.75 mm、平均竖直力不低于参考体重 30% 判定，包含原有翼振与脱离支撑条件。5 秒延长必须保留前 1 秒记录。20 ms 已在开发时观察过。
- [刺激与系留](audit/wing_physiology.mjs)要在上游注入，另外验证运动神经、身体、翼力的变化及复接。上游输入良好、肌肉有放电或脚离地都不能替代飞行。足触后终止振翅与再次起飞独立计分。另列论文 0.71 s 窗口的停止及折翼表型，不把 10 ms 分辨率当成可直接评价 7 ms 的短模式。
- [实际巨纤维电位](audit/gf_observations.json)与起飞时长来自不同测量。使用 0° 峰值定标时，其他仰角、积分、时序及图像布置灵敏度须独立呈现。行为比例和角度标签不得作为模拟驱动。
- 60 个场景包含旧 54 组和生活 5 组，新快速组相对原速仅改变盘速度。[按帧比对](audit/living_parity.mjs)同时核对肌肉活动、力、支撑、首飞时间和回放，不得用历史脚本预设飞行。原饮水和小糖滴门槛保留。

---

# Phase 15J–N 补充验证

旧门槛原样保留。修复数值错误不能把报错前的时长重复计入生存。额外诊断的外部输入和真实个体续跑分开。

- [初态核查](audit/living_catalog.test.mjs)须保留以往 54 个开场和全部 5 个生活初态。后者包括食水齐全、无食、无纯水、无热量及两只同场。和 survival3 的外部布局、时间、强度、切换事件直接比对，不能读取任何行动轨迹。
- [体内与画面](audit/living_parity.mjs)从两个进程各产生两分钟连续记录。最终摘要应逐步相符。核查身体、左右下行和口器细胞、激素、各盘余量、取食与吸收。回放不得修改当下状态。
- [新转向](audit/direction_pathway.mjs)观察反号、等强度偏差、双支路、按编号断开和复接，保留旧方向注入作为旁路阴性对照，阳性对照转到实际运动输入。所有盘都记录最长连续足触无唇触与最长连续接触无取液，25 s 预警。位置分开，间断不能累计成连续。最初的左盘指标独立保留。观察结束时尚未结束的接触必须标为右删失，记录最后一段的实际长度，不得当作离开或一次完整的短停留。原 25 秒告警独立计算。
- [控制器替换](audit/live_cycle.mjs)在真实相遇中阻断归档的更新和化学方法。验证 [BANC 性别隔离](audit/female_link.mjs)与两种 P1 断路是否等效。翼尖几何、肌肉输出、实际声压、自然伸展、接合、射精和转移各自判定。
- [条件化接触](audit/conditioning_access.mjs)保留未限制高度的原实验。增加受限装置，配对、气味互换、错开、无糖与冻结可塑性均运行。暴露时间相同不等于吞入量相同，须报告奖励实际到达量。分开评估内部偏好和无奖测试的实际转向。若飞走而没有碰到糖，说明没有获得该次刺激，不能据此否定学习能力。
- [极小电流](audit/segmental_share.test.mjs)与[落尘分支](audit/dust_recovery.mjs)验证无效数值的来源。正常量级保留原计算顺序，极小量级保留有界的肌力份额，不无条件归零。

---
# Phase 15F–H 新增核查

- audit/display_pathway.mjs 分开报告回路与表型。双下行共同激活、按编号断开、共同中继断开、两种腿部电流方向、重放和真实同伴相遇都纳入。不能从翼展开变量或某个细胞兴奋单独判定威胁。
- audit/gustation.mjs 查六条腿的入口、左右唇、足端水味代理单独断开、MN2 及两种停步神经。实际取液须来自口器同侧、同一液面、前后均接触。保留默认小糖滴、小水滴及单侧失败。
- audit/stride_pathway.mjs 在不改变物体、初态或随机数的条件下扰动旧标量和实际突触输入，核查单个 bodyId、双侧、运动神经切断、按类型切断和复接。单纯切掉未放电的 DNb08 无变化，不能作为有作用的证据。
- 以上独立实验不替代原套件、新留出、完整母子谱系或 48 h 自主生活。

---
# Phase 15 核查补记

原有门槛和失败样本保留。后续在同一冻结版本上报告以下实际结果，不能将体水、运动、求偶等的早期通过分别拼合。

- 运动使用 audit/launch_pathway.mjs、audit/stance.mjs 以及原有 audit/loco_flight_sleep.mjs。记录真实离地和落地、相应运动输出、群体和编号切断、旧标量扰动、复接。足端动作与接触姿态应逐条腿相符。
- 进水用 audit/resource_replay.mjs 复查六个已知样本，单列未使用的新样本。左右位置、停留、实际碰撞、抽液与吞入分别统计。原 25 秒门槛保留。
- 同伴用 audit/social_pathway.mjs、audit/engagement_pathway.mjs、audit/reproduction_lineage.mjs。保留两条鸣唱下行神经全部断开时翅肌未归零的反例。比较额外的视觉和姿态轴突干预，分别记录声压和展翅。不能删掉旧断路项，也不能仅凭人工刺激通过完整繁殖。
- 恢复除 audit/checkpoint_verify.mjs 和清洁中段外，补做同一对正在接触的个体在另一个进程恢复。活动感受器图、延迟队列及膜状态都需核查。见 tools/cord/README.md。卡在构造器引用问题的旧实验仅报告受影响区间的实测结果。

---
# 统一观察室的验收范围

[启动观察室](https://megagimen.github.io/Cyber-Fruitfly/) · [本版结果](results/integrated/) · [事前实验条件](integrated/PLAN.md) · [各能力的历史依据](SURVIVAL.md) · [原全图实验页记录](CENTRAL-ARCHIVE.md)

## 如何验收一个场景

先读[观察问题与配对判据](results/integrated/SCENES.md)。启动通过只表示观察室能从初态推进。神经响应、运动和最终行为各有不同的证据，不能彼此替代。终点没有摄入不能直接推出没有尝到糖。视觉神经有响应也不保证起跳。新增的[八种液滴和九种视觉刺激记录](results/integrated/GUIDE.md)来自相同程序下的固定初态，未用来规定动作。

[独处寻水与果汁停留](results/integrated/THIRST.md)单列同布局三个生理初态、其他种子和感官干预。默认口渴个体未完成寻找和饮用水。不能根据盘边停留或某个对照成功修改其结果。其他开场的[短时记录](results/integrated/SCENES.md)也单列，覆盖 51 种初态不代表 51 项行为全部通过。

## 同一只果蝇的标准

采用能直接接入身体的已测试局部模型。允许实测突触数、预测递质、估计增益、群体活动方程、预先积分的步态响应和简化物理。**同一次运行只维护一具身体和一套连续的状态。** 不以完整 MaleCNS 接管所有动作、每次避开障碍或每只存活作为合格前提。某个版本曾单项成功，不能替另一个版本通过。

1. 每个场景都进入 [IntegratedRoom](integrated/room.mjs)。编号只用来[取得初态](integrated/scenes.mjs)。所有个体都接入相同的感官、生理、运动和学习框架，性别、生殖阶段和物理接触改变实际输入。界面和记录器无行为指令接口。
2. 成虫每 10 ms 重新感知，身体移动以后再决定下一步。飞行肌肉每 1 ms 积分。无成虫时快进到下一个发育边界或一小时，以先到者为准。失水、能量耗尽、热损伤及寿命终点分别报告。
3. 以干预前后的神经活动、运动、身体反馈和实际结果判断回路作用。保留未响应、碰撞和死亡。特别记录减速、退行及碰撞前轨迹变化，不能只数最终是否吃到。观察动作应直接查身体和液体账本。
4. 初态改变、机制干预、药浴和人工刺激分开。只有初态选择进入首页，其他处理只存在于离线实验。评价学习需要实际偏航和冻结可塑性对照，评价繁殖需分开求偶、接合、转移、受精、产卵与后代存活。
5. 当前以同版本短期闭环为验收范围。长期自主生活另须在本版持续检验补给、感官剥夺、再饥饿、昼夜、睡眠与同伴干扰。保留[原来的长期评分](survival3/PLAN.md)作独立比较。

## 组件实际接到哪里

| 系统 | 本版如何工作 | 还不能声称什么 |
|---|---|---|
| 感知、行走和避障 | 复眼、光流和环境信号与 [LPLC1、PLP219、LC16、MDN](motion/README.md) 支路共存。接近刺激改变制动、后退和触觉相关的下行活动。左右视觉差仍参与连续转向方程。 | 没有由每条原生肌肉逐一还原六腿。行走使用[腿网计算的 273 组步态响应](habitat/gait.mjs)插值，中足另算接触。42 关节实时求解仍是独立实验。 |
| 起落和气候 | [胸部模型](habitat/thorax.mjs)计算脉冲、翼肌钙和翼力，中足蹬地、近地气流、支撑及触地共同影响动作。温湿度、密度和能量消耗进入身体。 | 单次飞行不能证明跨昼夜起落规律。 |
| 进食、饮水与内分泌 | 口器读取连续驱动和 [549 颗局部神经元](results/unified/sap/NETWORK.md)的 MN9 估计，取两者较大值再受生理状态调制。足部水味可促进伸吻，实际取液必须通过[同侧唇瓣两次接触](labella/room.mjs)。保留咽部水味、胰岛素、AKH、酪胺和摄入反馈。 | 最大值合并是工程假设。足部水味到伸吻仍有功能近似。保留有效的合并唇瓣运动读出。分轴、逐毛、人工 GNG654 和药浴条件留作对照，不能同时重复驱动同一肌肉。 |
| 记忆与节律 | [蘑菇体](learning/forager.mjs)、气味历史、空间搜索、睡眠压力、昼夜门控共用同一份营养输入和运动状态。 | 更新记忆的次数不能直接代表行为学成绩。 |
| 同伴和生殖 | 视觉、体表接触、信息素、前足及翅缘感器与局部求偶、雌性生殖、生理成熟及发育相连。多体时雄蝇沿用原先独立社交图，按需读取整图数据。 | 不用全图统一驱动其余器官。攻击下游仍未证实，不用动作模板填补。已交配雌蝇的试验不能证明自然完成了交配。 |

## 复核与历史

见[本版运行记录及测试命令](results/integrated/README.md)。[复眼版](https://megagimen.github.io/Cyber-Fruitfly/optic.html)、[局部味觉版](https://megagimen.github.io/Cyber-Fruitfly/droplet.html)和[完整连接图实验页](https://megagimen.github.io/Cyber-Fruitfly/central.html)保留。此前 42 场长测用的是另一套身体，30 只正常供给个体都活满 48 小时，14 只通过原生活判据，全部符合另列的每日恢复条件。不能将它们写成本版成绩。

## 新版验收补充：独立验收标准与自动化判据

> **Phase 14 更新（冻结代码 `524c0f7` · 验收 `893a4f2`）**：移除 `EPG`/`PFL2` 的 `max()` 合并与 `cp.step` 并行返回值旁路（`return 0`），经单步增量 `applyCompassDn()` 与双侧共模基线 `navMeanCur` 将 `PFL3/PFL2` 真正动态积分进主图 `DNa02/DNa03`（`../audit-8562b73/dn.mjs` 与 `nav.mjs` 逐位零旁路）；`audit/loco_flight_sleep.mjs` 扩至 **`28/28`**（新增 6 项导航汇合 + 无合成刺激连续晨间觉醒 `wakeContinuousDawn`），`audit/run_all.mjs` -> **`69/69`**；`audit/patch_leaving.mjs` 改为按盘有序事件并将 `prolongedDwell` 与 `drank` 完全解耦；`audit/reproduction_lineage.mjs --full` 新增跨场景全局 ID、落盘卵/子代检查点、跨进程子 Node 恢复与最长 600 s 连续观察（**`9/9`**）。

> **Phase 13 更新（冻结代码 `8562b73` · 验收 `79d814d`）**：合并共享 `motor/compass.json` 全部 62 个重叠细胞（`46 EPG + 12 PFL2 + 4 DNa02/DNa03`，`../audit-2a42ced/wind.mjs` 与 `input.mjs` 切断均 `0/0/0`）；将 `a.sleep.updateRings` 改为精确 3-pass 逐 `bodyId` 递归 `physiology/sleep.mjs` 环与自然 12 h 夜间消散觉醒（`audit/loco_flight_sleep.mjs` 扩至 **`22/22`**、`audit/run_all.mjs` -> **`63/63`**）；升级 `audit/reproduction_lineage.mjs --full` 为同版本连续未预受精亲代→射精→产卵→同卵五阶段羽化→816 节点后代步行与存档续跑（**`9/9`**）；新增按接触机会分层的无奖区域离开基准 [audit/patch_leaving.mjs](audit/patch_leaving.mjs)（`central` vs `nearLeft`）。

> **Phase 12 更新（冻结代码 `2a42ced` · 验收 `4342988`）**：彻底移除 `GNG458` 的 `locoDrive.arrest` 人工旁路，由全部图内真实 MaleCNS 口腔/味觉边驱动；统一 `ER5/ExR1/EPG` 逐 `bodyId` 睡眠环与自然唤醒行走；`audit/loco_flight_sleep.mjs` 扩至 **`20/20`**（接入 `audit/run_all.mjs` -> **`61/61`**）；新增 `audit/reproduction_lineage.mjs`（**`6/6`** 分段验证）；`audit/survival_pilot.mjs` 修复 `a.vital.cause`、严格拒绝缺 `compat` 的旧版 v1 存档并加入分时间段遥测。

> **Phase 11 更新（冻结代码 `c74bd31` · 验收 `528c24f`）**：统一单标本 MaleCNS v1.0 局部图扩至 `816` 节点 / `8,542` 边，新增 `audit/loco_flight_sleep.mjs`（**13/13**，已接入 `audit/run_all.mjs` -> **`54/54`**）覆盖 `DNg100` 步行、`GNG588→GNG458→DNg100` 进食停步、`PFL2→LAL073`、`ER5/ExR1/EPG` 睡眠抑制与移除 `b.goal`/`b.food` 捷径后的自主起落复飞；`audit/checkpoint_verify.mjs` 扩至 **5/5**（新增动态 `emerge()` 双蝇与昼夜边界）；`audit/holdout_integrity.mjs` 修复假阳性（负对照 EXIT 1，冻结后新留出 `phase11_holdout.json` **10/10, 171.727 nL**, `clean: true`）。

> 以下补充适用于自 `fec83df` 之后开展的局部真实回路替换工作；上面关于已发布 `fec83df` 基线的记录和原判据保持不变。标准整合自独立验收报告（`audit-thirst/`）与项目核心目标。

### 核心边界：允许保留 vs 禁止保留

- **允许保留**：真实 MaleCNS 连接组神经元身份、有向突触数量、投射方向与预测递质；有依据估算的突触传递效能；膜电位、积分发放、受体响应、突触耗竭、神经调制与可塑性等生理公式；激素、代谢、渗透压、肌肉收缩、关节、空气动力学、温湿度、发育与寿命等具身/环境模型；有科学依据的局部回路（同一标本中重叠神经元必须合并并共享状态，严禁跨标本/跨性别混拼 ID）。
- **禁止保留**：人工决定饥饿与口渴竞争结果的公式；人工指定食物/饮水/求偶/探索/逃逸优先级的公式；将环境信号直接转换成行为指令的人工捷径；为解决某个失败场景而设定的超时转向、目标吸引、强制进食、强制离开逻辑；把旧人工公式改名、搬家或包装成神经元/神经调制后继续使用；通过训练人工神经网络、强化学习或行为奖励直接产生目标行为。

### 标准 A：同初态配对验收（`audit/matched.mjs`）

- 任何候选版本都必须与原始基线 `fec83df`（`IntegratedRoom`）在**完全相同的种子、布局、初始生理状态、环境和观察时长**下逐一配对比较。
- 固定保留默认失败种子 `4119` 与原 10 颗回归种子（`10007, 15227, 21491, 28603, 35801, 42923, 50119, 61333, 72551, 88747`）作为开发回归集合；禁止只对比新版多种子与旧版单失败案例。
- 每项必须报告：**改善**（旧未饮/新饮）、**退化**（旧饮/新未饮）、**保持成功**（双饮）、**保持失败**（双未饮）四类配对数量，以及平均饮水量与平均左盘停留时间。
- 从未进入左盘区域的样本（`leftVisits === 0`）**不得**统计为“成功主动离开左盘”。
- `thirstSolo` 左侧果汁盘实际浓度为 **1000 mM**（`molarity: 1`），报告中必须如实标注，不得误写为 700 mM。

### 标准 B：真实神经投射断路与复接测试（`audit/lesions.mjs`）

每条宣称由真实神经回路接管的行为，至少检验以下条件：

1. 完整回路（`control`）；
2. 关闭对应感受器（如 `ppk28_off`）；
3. **保留感受器活动，仅切断感受器的全部目标突触输出**（`noLB3a_all_out`，**必须保留原有 `inSum` 归一化分母**，避免剩余突触因重新归一化而被人为放大）；
4. 单独切断关键中继（如 `noClavicle`、`noRoundup`）；
5. 单独切断关键中继之间的直接投射（如 `noDirect_LB3a_to_Clav_089`）；
6. 移除可能存在的人工直接输入（静态扫描与运行对照确认无 `waterClav`/`water89` 等绕过突触的直送项）；
7. 切断运动神经元及其对应肌肉驱动（如 `noLab_MN6_MN7`、`onlyMN9_cut_MN4_MN6_MN7`）；
8. 恢复被切断投射后重新验证（`reconnect_control`），**逐帧 SHA-256 必须与 `control` 逐位一致**。

若切断真实神经投射后行为基本不变，而删除人工直送信号后行为消失，则该项判为**不通过**。如主张存在并行生物冗余通路，必须提供论文、细胞身份、投射依据及组合断路证明。

### 标准 C：人工旁路泄露测试（`audit/bypass.mjs`）

- 对已退役的行为公式变量（如 `b.rawMN9`、`a.integration.initialTaste`、`a.integration.spikeDrive`、`env.janu`、`env.moisture.contrast`、`b.water.input`）逐帧注入随机值、极端值和相反方向信号。
- 必须确认扰动代码实际执行并记录**命中次数**（`hitCount === steps`）。
- 必须设置**阳性对照**（对仍活跃的输出施加微小扰动），证明检测脚本能够捕获真实泄露（`positiveControl.hash !== clean.hash`）。
- 比较指标必须使用覆盖每一步感受器输入、神经活动、运动神经元输出、肌肉活动、姿态、轨迹与摄入的**逐帧 SHA-256 散列**，不得仅比较终点坐标、峰值或累计摄入量。

### 标准 D：行为真实性与独立留出泛化测试

- 验收关注是否出现符合真实果蝇的神经响应、合理的感觉-内部状态-行为因果链、个体差异/犹豫/探索/失败、符合论文方向的干预效果，以及正常/饥饿/缺水/同时饥渴等状态的合理差异。
- 不要求 100% 完成任务，但禁止借“真实果蝇也会失败”掩盖整体能力明显退化、神经通路失效或人工逻辑死循环。
- 既有种子均为开发样本。完成修改后必须**先冻结参数与代码并提交 Git**，再生成全新的独立留出种子、布局、浓度组合与**完整镜像环境（包括 `boxes` 障碍物在内）**。不得根据留出结果反复调参后继续称其为独立验证。

### 标准 E：同版本全系统回归与实验核对（`audit/regression.mjs`、`audit/zero_sugar.mjs`）

- 51 个场景能够启动 12 步仅代表工程检查通过，不能当作行为验收；不得用旧版本单项结果替代新版本的实际表现。
- 同一被测版本须核对：自主行走/探索/转向、飞行/降落/复飞、避障、独立饮水/糖液摄入/水分吸收、学习/记忆/反转、休息/睡眠/节律、同伴相遇/资源竞争/攻击、求偶/接合/精子转移/受精/产卵、子代发育羽化及长期代谢。
- **已知实验口径硬性要求**：
  - 零糖实验必须在**运行时**核对 `w.food[j].sweetness === 0` 且足端糖味输入 `s.tarsal` 全零（`audit/zero_sugar.mjs`）；
  - 产卵统计必须读取真实的 `w.deposited`、`w.brood` 和生殖器官账本，禁止读取不存在的 `w.eggs`；
  - 起飞/降落/复飞必须依据 `a.thorax.air`（支撑、翼力、持续离地与承重确认），禁止单凭 `a.z > 1` 判断；
  - 严格区分神经元真实放电脉冲、连续活动模型、估算信号和最终物理摄入。

### 自动化验收命令与当前状态

```bash
export CYBER_CNS_MMAP=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=1
node --expose-gc --max-old-space-size=512 audit/run_all.mjs --strict --out results/audit/latest.json
```

子模块可单独运行：`audit/lesions.mjs`、`audit/bypass.mjs`、`audit/zero_sugar.mjs`、`audit/regression.mjs`、`audit/matched.mjs`、`audit/holdout.mjs`、`audit/visual_steering.mjs`、`audit/priority4_audit.mjs`、`audit/worker_verify.mjs`。

**当前状态（冻结代码 `77993f3` · 验收数据 `a34b97c`）**：
- **针对第二轮独立验收（`audit-3d0da75/`）全部阻塞问题的修复**：
  1. **单一去重 MaleCNS 局部回路（解决 DNa02/DNa03 三份独立状态问题）**：[tools/build_thirst_circuit_graph.py](tools/build_thirst_circuit_graph.py) → [thirst_circuit/circuit.json](thirst_circuit/circuit.json) 合并口器（121）、湿度（89）、视觉（339+4+4）为**单一 551 节点 / 1,701 有向边**去重图（零重复 `idx`/`bodyId`；`DNa02` `#10360`/`#523769`、`DNa03` `#10975`/`#519624`、`DNa01` `#10442`/`#10760` 各出现且仅出现一次）。`UnifiedLocalCircuit` 每 10 ms 步仅更新一次。新增 [audit/shared_neurons.mjs](audit/shared_neurons.mjs) **5/5 通过**。
  2. **彻底移除 `lipSweet > 0.5` 人工截断与修复口器自锁**：`gateScan` 在 `0.499999 / 0.5 / 0.500001` 下均连续为 `0.999743`（`jumpAtHalf=0.00e+0`、`hasCutoff=false`）；`LB3a` 采用非对称转换动力学（`tau_on=5 ms / tau_off=35 ms`），`oralNoSelfLatch` 测得 `onMN9=0.9129 → off250ms=0.4701 → off350ms=0`。
  3. **恢复原 `dropSip > 0.3 nL` 门槛并更新 `npm run test:integrated`**：[phase7_worker.json](results/audit/phase7_worker.json) 全部 **51/51** 场景在打包 Worker 中以 `mode='rate', unified=true` 启动通过，`dropSip=0.3706 nL > 0.3 nL`、`pool=30.8103 nL`、`dropHalf=1.034 nL`、`screen=7.116 nL`；原 `fec83df` 归档检查保留为 `npm run test:integrated:legacy`；`survival3/report.mjs --complete --check` 仍退出 `0`。
  4. **连续活动 UI 标签与 `atlas.mjs` 修复**：无头 Chromium 核验 `dropHalf`（帧 234、`ate="1.03 nL"`）：`tasteMode="rate"`、`atlasType="统一局部回路（连续活动）"`、`atlasTotalLabel="总活动量"`（`30.32`）、`atlasVisible="96"`、`hasNaN=false`、`errs=[]`（修复了 `draw()` 内 `rateMode` 作用域缺陷）。
  5. **验收严谨性升级**：[audit/bypass.mjs](audit/bypass.mjs) 散列扩展至感觉输入、神经活动、运动命令、姿态轨迹与摄入（**6/6**）；[audit/priority4_audit.mjs](audit/priority4_audit.mjs) 新增 `unpaired_matched` 等量糖奖错时对照（`foodNL=14.3992 nL, delta=-0.01615` vs `paired0=+0.1057` / `paired1=-0.14144`）与无奖分流转向测试（**6/6**）；全部 `phase7_*.json` 记录 `gitHead: "77993f3", gitDirty: false` 与源码 SHA-256。
- **冻结版本完整结果**：
  - [phase7_full.json](results/audit/phase7_full.json)：**`31/31` 全通过**（默认 `4119` 首次饮水 **`165.725 nL / 左盘 0.00 s`** vs 基线 `0.00 nL / 51.44 s`；10 颗开发种子 **`9/10`、`146.465 nL`、左盘 `0.000 s`** vs 基线 `9/10`、`123.228 nL`、`0.198 s`）。
  - [phase7_visual.json](results/audit/phase7_visual.json)：**`18/18` 全通过**。
  - **全新未见留出（[phase7_holdout.json](results/audit/phase7_holdout.json)，`701003..864859`）**：`hygro_unit` **6/6**；旧 `8/10`（`86.199 nL`、左盘 `3.945 s`）vs 新 **`6/10`（`86.578 nL`、左盘 `9.388 s`**，`improved=1, degraded=3, bothDrank=5, bothDry=1`）；完整镜像 `4119=160.54 nL`、`701003=60.13 nL`、`104729=0 nL`；蔗糖浓度扫描 `0/50 mM` 取食、`100–1000 mM` 零取食。
  - **独立回归集（[phase7_reg3d0da75.json](results/audit/phase7_reg3d0da75.json)，`301037..466607`，与新留出严格分开）**：旧 `10/10`（`120.393 nL`、`0 s`）vs 新 **`5/10`（`83.728 nL`、`17.461 s`**；较 `3d0da75` 的 `8/10` 出现左盘停留回升，说明移除人工 `lipSweet > 0.5` 截断后，真实接触抑制/无奖糖适应仍待进一步生物学建模）。
  - **连续生存试运行（[phase7_survival_pilot.json](results/audit/phase7_survival_pilot.json)）**：`normal` 与 `noFood` 各连续 15 分钟（`90,000` 步，`maxError=1.58e-11`，均存活）；实测外推单只 **48 h 需 ~13.4–13.55 小时 CPU**，完整 42 场 48 h 长测尚未在新版重跑。
- **仍存局限**：Priority 4 部分标量门控（`P1`/`rest`/`grooming`/`songMotor`/`mate`/`ovi`、`advance`/`brake`/`landing`、攻击下游及 273 态步态查找表）与完整 48 h 生存重跑尚未完成，详见 [DELIVERY.md](DELIVERY.md)。

## Phase 8 补充验收记录（冻结提交 `1609d41` · `gitDirty: false`）

- 统一局部回路图谱扩展至 **577 节点 / 1,999 有向边**（新增内分泌 `PRW075` 4、`IPC` 16 与口腔反馈 `GNG508` 2、`GNG090` 2、`PRW046` 2；`ISN` 4 与 `PRW004/BiT` `#555259` 由局部回路与 `a.endocrine` 共享单一状态，`maxBiT=maxSBiT=maxISN=maxIPC=0`）。
- 彻底移除 `bitGate` 硬归零捷径，改为平滑 `DopEcR`（`s.dopamineGain`）+ `InR` 调制 `(0.15 + 0.85*dopGain)/(1 + 2.0*insulin)`，并在 `cut.bodyIds` 中对称阻断所有感觉与内分泌节点（17 `LB3a` → `pool 0 nL`、11 `LgAG2` → `turn=0`、`#555259` → `localBiT=endoBiT=0, insulin 0.489→0.997`）。
- `phase8_full.json`：**33/34**（`shared_neurons` 8/8、`lesions` 11/11、`bypass` 6/6、`zero_sugar` 2/2、`regression` 5/5、`default4119` 改善；`matched.cohortNoSevereRegression=false` 如实保留）；`phase8_visual.json`：18/18；`phase8_worker.json`：51/51 且 `dropSip=0.3724 nL > 0.3 nL`；`phase8_p4.json`：6/6；`phase8_holdout.json`（全新未见 `901009..998877`）：`7/10`、`120.813 nL` vs 基线 `9/10`、`101.813 nL`。
- 冻结 `motor/periphery.mjs` 的温度支路（`TRN_VP2/3a → dNa02`、`LAL073 → dNa03/dNg13`）及 48 h 连续生存测试仍明确列为未完成项。详情见 [DELIVERY.md](DELIVERY.md)。

## Phase 9 补充验收记录（冻结提交 `16761ea` · `gitDirty: false`）

- **P0 生存输入与事件链**：新增 `audit/survival_conditions.mjs` 自动化检查 4 种模式、8 个计划事件（单次触发与质量守恒）及全部 51 预设 / 80 盘（[phase9_survival_conditions.json](results/audit/phase9_survival_conditions.json) EXIT 0）；[phase9_survival_foraging15m.json](results/audit/phase9_survival_foraging15m.json) 首次实测 `t=0` 剥夺分化（`noFood` `0 nL`/36 次起飞 vs `normal` `169.094 nL`/0 飞）。
- **P1 回归集校验**：`audit/holdout.mjs` 改为从冻结 JSON 加载 `reg3d0da75` / `phase7` / `phase8` 并校验唯一性与集合一致，新未见 `phase9`（`501013..664907`）`8/10` 持平基线。
- **P2 729 节点单状态统一**：合并温度 `TRN_VP2/3a→DNa02` 与 `LAL073→DNa03/DNg13`（`maxD02=maxD03=maxD13=0`），`shared_neurons` 10/10，`phase9_full` 35/36（仅 `matched.cohortNoSevereRegression=false`），`worker_verify` 中 `dropHalf=0.7452 <= 1.0`（修复 500 mM 糖滴假纯水响应，未降门槛）。详见 [ping.md](ping.md)。
  - **第五轮复验勘误**：`phase9_holdout.json` 中 `519227`、`573851`、`592063` 与 `phase6_holdout.json` 重复，原 `8/10` 为混合样本描述（去重 7 例基线 `7/7`、Phase 9 `6/7`）；`dropHalf` 下降的真实主因是 `applyLalPremotor` 覆盖正值 `env.inner/outer` 钳死 `steerGain=1.0`，而非 `500 mM` vs 纯水。

## Phase 10 补充验收记录（冻结提交 `b11a2ca` · 验收 `e0e660d` · `gitDirty: false`）

- **真实热/LAL 汇入单一 `DNa02`/`DNa03`/`DNg13`**：删除 `_projectThermalChain`、`thermDna02Buf` 与 `155 * thermalAvoid` 旁路，直接从 `circuit.json` 真实 MaleCNS 边建立 `g.thermIncoming` 与 `g.lalIncoming` 并在 `UnifiedLocalCircuit.propagate()` 中收敛更新；`shared_neurons` **10/10**（含单模态、多模态冲突、`TRN`/`pn`/`bridge`/`DNa02`/`edgeCut` 阻断、位精确复接、`whole.mjs` 首帧及第 100 帧轨迹分歧、`LAL073` `steerGain` 调制）。
- **留出反污染自动验收（[audit/holdout_integrity.mjs](audit/holdout_integrity.mjs)）**：扫描全部 173 个历史种子并禁止冻结前源码硬编码未见种子数组（已接入 `audit/run_all.mjs`）。严格在 `b11a2ca` 冻结后生成 [phase10_unseen_manifest.json](results/audit/phase10_unseen_manifest.json) 并一次运行 [phase10_holdout.json](results/audit/phase10_holdout.json)（`clean: true, commitProvenanceOk: true`）。
- **全状态断点续跑等价性（[audit/checkpoint_verify.mjs](audit/checkpoint_verify.mjs)）**：3/3 场景逐位哈希完全一致（[phase10_checkpoint_verify.json](results/audit/phase10_checkpoint_verify.json) EXIT 0）。
- **同版全量成绩**：[phase10_full.json](results/audit/phase10_full.json) **`40/40` 全部通过（EXIT 0）**；`npm run test:integrated` **EXIT 0**（`51/51`, `pool=31.4627`, `dropSip=0.3735`, **`dropHalf=1.1287 > 1.0`**）；原 `reg3d0da75` **`8/10, 137.107 nL, left 3.215 s`**；冻结后全新未见 **`4/10, 53.428 nL`**（基线 `5/10, 60.448 nL`）；可复现 15 min 饥渴对照与 `2.05 h` 连续运行均存活无 `NaN`（触发 `dust@600s`、`shadow@7200s`）。6–48 h 跨昼夜（`12 h / 24 h`）与完整剥夺终点尚未执行。详见 [ping.md](ping.md)。
