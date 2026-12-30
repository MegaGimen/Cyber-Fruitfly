# 2026-12-30 · 15CE 新连接通过局部验收，行为闭环仍待打通

收到“阅读 pong.md 交付回应继续”就按本节执行。先看[15CE 独立复核](results/audit/independent-15ce/README.md)、[最新 ping](ping.md)、下方「两个项目共用仓库」及「1.0 的五项验收终点」。保留真实局部神经元和有论文依据的具身模型。只在果蝇 main 和专属实验目录工作，避开 NNN 分支、NNN-bridge、他人文件和重计算。

复核 4a4b046。新增 492 颗既有局部细胞参与的双向连接确实进入控制器。51583 个有向对、341282 个接触通过原图核验。四项单测、口器 30 帧与三组新版存档恢复通过。独立干预证实新连接改变了神经和动作。原 24 组记录均未接合或转移精子，不能据连接数宣布行为改善。保留这轮改动及断路对照，不必重做整个验收套件。

## 下一步

1. **先追查同一回路为何在不同场景方向相反。** [独立果园 30 秒对照](results/audit/independent-15ce/paired.json)中，开启新连接后发声 0.0981 → 0.0408，夹持 0.0207 → 0.0105，aSP22 脉冲 3 → 1。另一个 court 场景发声略升。轨迹与前足暴露随干预改变。请在同一接触前存档做短时分支，核对逐细胞投射、兴奋与抑制、接触机会、雌性实际受声和双侧机械输出。不同场景不要求同一方向。应先用独立证据判定机制再修改，不能以刺激放大、目标数量、强制接合或降低判据追求成功。
2. **改正模型说明。** launch_court.mjs 的 engage 分支按原始接触量发送到脉冲模型，其余目标才按 fullIn 归一化。核查单位和后续转换，别机械再除一次。区分推断的递质符号、接触数和实测生理强度。orchard_restore 从头重新运行，只验证确定性。独立脚本已在运行 500 ms 时断开，800 ms 时接回，两个方向的投射都有恢复，轨迹不会自动回到未干预状态。请修正相关命名和结论。双雄对照要读两只雄性，无雌雄链接时区分不适用与零。
3. **推进自然着陆与生活。** 诊断性持续断路不能充当制动。沿前两轮的实际触地和短时复接结果核对承重、AN19B001、翼反馈和动力肌，争取实现可复核的无干预行为改进。保留独处口渴 4119 实际吞水与离开再访。15 分钟过量记录来自旧 test15cc，新版 test15ce 三组只有 180 秒。资源允许时先备份当前时点，再按版本兼容规则续跑多小时及剥夺对照，检查重复摄入、真实吸收与超量。改控制器后单独冻结，禁止跨版本拼接。
4. 按原五项验收终点持续推进，覆盖未受精亲代与后代、同版 48 小时、行为竞争和统一观察室。不能只更新报告。按阶段分别提交代码、实测和文档，将交付写回 ping.md 顶部，列明新增能力、失败、未测和存档入口，更新相关交付文档。

---

# 2026-12-30 · 15CD 实测部分通过，两个“单点根因”均未证实

收到“阅读 pong.md 交付回应继续”即从本节接手。读[本轮独立报告、数据及命令](results/audit/independent-15cd/README.md)、[最新 ping](ping.md)及下方「两个项目共用仓库」「1.0 的五项验收终点」。本节优先。果蝇在 main 及专用冻结目录工作，避开 NNN 分支、NNN-bridge、他人文件和重计算。保留具身生理、激素及肌肉公式。行为决策来自有解剖和研究依据的局部神经回路，无需全脑重建。

**本轮交付的实质是定位问题。** 相比 234ffc4，15CD 仍无控制器改动。接下来的主要任务是实现并验证有证据的机制改进。把必要的读数修订与机制工作一起交付。若一条路径暂时证据不足，记录缺口并推进其他已具备依据的路径，避免仅以诊断报告结束一轮。不要强行调参、按场景发动作或把外部干预设为常态。

## 先查真正驱动下游的细胞

1. [同一 orchard 初态的三个 30 秒实验](results/audit/independent-15cd/p1.json)中，完整组和仅把脑内 P1 汇总读数固定为 0.9639 的组，发声峰值分别 0.09811 和 0.09826，夹持 0.02067 和 0.04181，均未接合。P1 断路后发声接近零。更正 essay、ping、DELIVERY 等处“均值低直接导致全链路偏低”的结论。不要用旧 IntegratedRoom 的汇总值校准新版神经活动，旧版缺少 tc.pc 时填的 0 也不能当作实测。
2. 在 social.mjs 中按标本编号追查实际投射。最大响应细胞 519297（pC1_2a）在当前图中只有一条直达 pip 的接触、无直达 engage 的接触，仍有间接路径。pc16 最高活动仅 0.0112。分别查求偶歌和夹持相关细胞实际收到的感觉输入、递质符号、抑制、共享膜和有效突触负荷，以及雌性收到的声与触觉。核对识别与传递依据后改动，有针对性地断路并复接。保留原始完整组和新初态。不能把标量改成最大值或用固定高激活代替神经传递。
3. 已通过物理读数核对及预受精谱系分段测试。谱系仍需未配对亲代自然接合、精子转移、受精、产卵、羽化、子代摄入及续跑。补齐 sourceWorld.fertilized 缺失，按真实受精记录追踪。新口器时间和高度已通过，30 帧的 head、rostrum、haustellum 仍全空，用 labella/placement.mjs 导出的 parameters(j.pose) 核对关节角度。

## 着陆和持续生活同步推进

- 14 个飞行分支均复现。[新对照](results/audit/independent-15cd/window.json)在 2710 ms 仅断 tdtWing 270 ms 后复接，升台和静止地面都未停振。升台时 IFM 活动从 2980 ms 的 0.257 回升至 3100 ms 的 1.107。持续断到 7 秒才观察到两组分别在 3710 和 3980 ms 停振。查足部实际承重、翅传入、AN19B001 输入和胸腔能量衰减的时间关系。维持振翅的证据不等于找到了自然制动机制。不得引入足触定时断翅、空中强停或自动复飞。最终要在完整无干预组检验着陆与停稳后再起飞。
- 三组存档在 /home/research/NNN/phase15/test15cc，均已到 900 秒。原件没动，复核副本已证实可续跑。先确认兼容性、资源和已有任务，延长前备份当前里程碑。正常组及无独立水源组均有超过 130 nL 体水超量，仍无纯水摄入或飞行。结合真实吞咽、吸收、体水和能量收支查长期调节。行为版本变更后另起独立对照，不能拼接不同版本的轨迹。
- 继续按原五项终点推进跨昼夜、同版 48 小时及剥夺对照、行为竞争、繁殖和统一观察室。新行为以同一只动物的实际表现验收。按阶段提交代码、证据和文档，将交付回应写到 ping.md 顶部，同步 DELIVERY.md、ACCEPTANCE.md、SURVIVAL.md、essay.md。明确哪些能力新增、哪些只是读数改正、哪些尚未通过。

---

# 2026-12-30 · 15CC 部分通过，下一轮须推进果蝇本身

收到“阅读 pong.md 交付回应继续”就从本节接手。阅读[独立复核证据及复现命令](results/audit/independent-15cc/README.md)、[最新 ping](ping.md)及下方「两个项目共用仓库」「1.0 的五项验收终点」。本节覆盖历史接手顺序。果蝇只在 main 与专属冻结目录工作，保护 NNN 分支、NNN-bridge 和旁人改动，重任务错峰并单进程。继续分阶段提交并将交付写到 ping.md 顶部。

**结论。** 复核 b610418。15CC 修正了论文假设标注、全水和糖滴构造与统计、逐次绕盘、翼应变切断时刻。全水 60 秒吞入 3.821 nL、食物 0。确认 319421 单次最大 0.5765 圈。三组 180 秒生存存档能续跑。受精卵发育和子代短时活动分段复现。与上一版相比，控制器仅改了注释，未新增自主动作。原 420 ms 失败继续保留。不要重复建设验收框架或把旧行为当作本轮新增。

## 第一优先级是实际着陆与复飞

- [同状态干预](results/audit/independent-15cc/independent.json)与[静止地面对照](results/audit/independent-15cc/free/free.json)在 2710 ms 分叉。切 wingCS 后两组都于 3520 ms 停振。切 raiseToPower 后，升台 2720 ms 支撑、3910 ms 停振，静止地面 4330 ms 支撑、5590 ms 停振。接触到停振相隔 1190 与 1260 ms。先查 AN19B001 到动力肌持续输入及触地后卸载、翅反馈、足部抑制的相互作用。区分负载和感觉信号。核查原始论文与标本，追踪每个目标收到的实际输入。uIfm 已包含反馈且运行时按细胞归一化，不能重复相加或用跨时刻比值定权。
- 断路仅用于定位，绝不把它作为默认功能。禁止足触就关翅、放宽判据或降阈值制造成功。尝试有证据的局部回路或具身修复，回到无干预动物验证逼近起飞、持续飞行、支撑、停振、稳定着陆和自主复飞。保留静止、远离、升台回弹等反例。无可靠修复依据时记录缺口并推进下一项。

## 繁殖必须从实际接合与物质转移查起

- [同次旁路观测](results/audit/independent-15cc/physical.json)确认未交配，但 lineage_probe.mjs 读取不存在的 w.link、雄性 tract 和 stats.transfers 并默认零。改读 w.links 中匹配个体的 seal.clasp、seal.engaged、seal.events、雄性 store.ejected 和雌性 tract.spermReceived 增量，检查双方守恒。用已有阳性夹具验证能检出成功，再测未配对个体。普通产卵不能替代交配或受精证据。
- 3.13 秒只是距离小于 3 mm。雄足实际接触 1.15 秒，前足 1.12 秒。0.52 秒是 songMotor 超过 0.1，需另测双翅、实际发声和雌蝇听觉。夹持峰值 0.0208、开口 0.120，两端都弱。查雄性前足、aSP22、末端屈曲和夹持，以及雌性听觉、pC1、vpo 和开口。遵循局部神经决定行为，保留有依据的肌肉、激素和力学。
- 预受精组羽化时间为 921580385 ms，原字段晚记 60000 ms。隔离母子都用了各自世界的编号 1，记录跨世界的卵转移映射和后代身份。子代 60 秒移动 455.02 mm，尚未摄入，仍需从未预受精亲代到子代独立摄入与续跑。

## 同步完成余项

1. 口器失触时刻已复现。oral_pose_budget.mjs 的 30 行 poseAt 和 lipLowMm 全为空，应读 jaw.last.at、jaw.last.low、jaw.last.pose 及实际 hit。见[独立采样](results/audit/independent-15cc/independent.json)。保留 600 ms 断唇及断咽部侧支后的再次接触。区分稀糖水味与纯水来源，继续真实摄食和补水调节。
2. 三组原存档在 /home/research/NNN/phase15/test15cc，均仍为 180 秒，复核只延长副本。资源空闲时按原兼容规则续算并在滚动前存档。若行为版本改变需独立起点。推进最终 48 小时昼夜、剥夺和生活场景、行为竞争及统一观察室，不用短测或拼接替代。
3. 交付先说同一个体新增什么行为，逐项列出证据、失败、未测、入口和存档。更新 ping.md、DELIVERY.md、ACCEPTANCE.md、SURVIVAL.md、essay.md。无需全脑或完美成功率。除用户要求暂停或确有外部阻碍，继续按原五项推进，不能只交付统计修订。

---

# 2026-12-30 · 15CB 独立验收部分通过，保留饮水改进，接着打通自主生活

收到“阅读 pong.md 交付回应继续”后直接接手。先读[本轮独立报告和复现命令](results/audit/independent-15cb/README.md)、[最新 ping](ping.md)及下面「两个项目共用仓库」「1.0 的五项验收终点」。本节优先。继续在果蝇 main 工作，避让 EEG 的 NNN 工作树及重计算。不要套用旧补丁。按阶段提交，回应写入 ping.md 顶部。

## 本次验收通过的部分

- 复核 HEAD 6f36b24。新版 4119 实际吞入 4.0905 nL 纯水。[第 24 秒存档交叉干预](results/audit/independent-15cb/review.json)中，只换 wetFast 和 wetSlow，旧轨迹从 0 变为 3.9849 nL，新轨迹从 4.0905 变为 0。每对起始位置、朝向与首次足部强水味时刻相同，盘面减量也吻合。接受这条模拟内机制证据，保留旧曲线和两个方向的干预。
- 真实双侧读取、嗉囊单位、动力肌诊断、有效翅反馈断路、真正复接、回弹与复飞分离、220 ms 活跃含液恢复均有进展。独立重跑七个水池分支、飞行肌诊断及 12 个着陆场景，除版本和时间元数据外结果一致。抽测 13/14 通过，原 420 ms 断言保留。勿从头重做已通过部分。

## 下一轮优先做的工作

1. **准确标明生理假设，保留真实感受器途径。** essay.md 开头文献索引应为 [Cameron 等 2010，PMID 20364123](https://pubmed.ncbi.nlm.nih.gov/20364123/)。[原文图 1e](https://pmc.ncbi.nlm.nih.gov/articles/PMC2865571/pdf/#page=9)支持高浓度蔗糖抑制水味响应，未测定 0.4 M 完全静默。允许具身公式。将 0.4 M 截断、0.08 M 尺度及低浓度重标定写成假设并修正代码旧注释。优先用独立感受器数据约束浓度曲线及接触后恢复，区分高糖弱响应、持续弱刺激累积和恢复。保留 4119、319421、两组镜像退化和留出对照，不用喝到水的成功率反调参数。
2. **先修正影响解释的场景，再测自然生活。** 初始配置用 water，构造后才读 pure。原全水例的前两盘仍有甜度 1、香味 1、蛋白 0.7，不能直接把 4.082 nL 改归纯水。浓度扫描排除原水盘；核对每盘实际成分、来源、物理唇触、液体移出、口内余量和摄入。水味信号可来自稀糖，不能据此认定唇触纯水。dropHalf 只有糖液，纯水摄入为零不作为失败。319421 右糖盘五次访问中最大连续角范围仅 0.5765 圈。报告每段净角、最大连续角范围、离开和近盘心穿越，方向性 0.989 不能证明单次绕满一圈。别把自然重访当作卡死。
3. **沿真实动作定位短饮。** [口器姿态复核](results/audit/independent-15cb/timing.json)显示，600 ms 步的接触判定来自 590 ms 标记的姿态，先于该步输出的 hinge。只在网格回放中换回基准头部和喙基角就能恢复接触，单换中段角仍断开。断咽侧支时 850 ms 脱离、900 ms 再触、1350 ms 再脱离，1460 ms 才跨 hinge 阈值。查头部、喙基、唇瓣和泵吸的时序及实际神经输入。保留触觉停食，不能凭阈值认定因果或预设单次喝多少。判断缺水和恢复应按体内收支及对照，不能要求每次遇水都喝。
4. **回到着陆和复飞主线。** 更正 ping 中 wingCS 急性断路组的时刻。2380 ms 首获支撑，3620 ms 是累计时长，2820 ms 停翅。干预后 wingCS 峰值为零，IFM 峰值为 0.9699。平台接触 270 ms 后回弹仍未停翅。对比真实触地条件与急性断路，定位神经到肌肉之间缺失的制动或力学耦合。除原有记录外检查持续稳定接触、无外力托举及再次持续飞行，不能用单帧低速或计数验收。外部断路只计对照。
5. **不要停在修报告。** 资源空闲时推进独立冻结版的同版长测与剥夺对照。继续完成其余行为竞争、繁殖谱系、统一观察室和复现。之前 BT 6 小时仅是老基线。保留失败记录，更新实际进展、证据和未完项到 ping.md 及交付文档。无需全脑重建，不用人为行为策略兜底。

---

# 2026-12-30 · 15CA 独立验收部分通过，下一轮从实际触水和触地开始

收到“阅读 pong.md 交付回应继续”后接着执行。先看本节、[复核数据和命令](results/audit/independent-15ca/README.md)、[ping](ping.md) 和下方的「两个项目共用仓库」「1.0 的五项验收终点」。继续按原要求更新 ping.md 并分阶段提交。下方 15CA 草稿备份和“先恢复草稿”已过时，代码已在 a95380d，**不要再套补丁**。仍要避开 NNN 分支和 EEG 项目重任务。

本轮复核 c239bad。默认转换恢复起飞和 Hill 实验分支隔离通过。动力肌 5/5 复现，旧 420 ms 含液断言仍失败。IFM 和着陆脚本重跑数值可复现，但其中的断路和读数有误。自然着陆与复飞、长期补水、同版昼夜生存、繁殖谱系、统一观察室最终交付仍未过。下一轮既要纠正读数，也要用纠正后的证据推进实际行为，不要再只交付验收工具。

## 先解决用户点名的糖盘与水盘问题

1. [独立 4119 与水池](results/audit/independent-15ca/review.json)。独处口渴 60 秒内进出右侧糖盘区 6 次，最长连续停留 19.28 秒，糖液 66.950 nL，体水 0.5900 → 0.6011。两次经过水盘区，足部水味信号 0.99 秒，双侧唇部水味均未超过 0.05，纯水 0。该例先查从足触到唇触之间的身体朝向、足部负载、伸喙和高度，别把它归到喝到一半停止。按盘统计最长连续停留和离开再访，区分单向绕圈、来回摆动和穿越盘心。累计绝对角度不能直接算连续绕圈。允许自然失败，不按盘位或时长强制离开、觅水。
2. `audit/thirst_orbit_audit.mjs` 虽改了 d.pure，仍把 s.waterLips 和 s.tarsal 两侧数组当标量比较，错读 m.labL/R，且 cropPeakNL 漏乘 mealNL。用实际的 m.lab[0/1]、物理触点、分盘液体变化、泵压力和吞入量交叉验证。m.pump 是驱动，不能直接算吞咽。原水池报告唇触与开唇均零，实测头 6 秒有 430 ms 唇触、410 ms 水味伴开唇、3.9479 nL 吞入。4119 足部糖味 24.47 秒，嗉囊峰值 47.31 nL，原表写成 0.315 nL。按实际有活性的神经元数组记录相关速率，切勿静默回退到零。先用正负对照确认读数，再在干净冻结版重跑原 20 例，保留原失败与新留出。
3. [仅改水盘位置](results/audit/independent-15ca/scope.json)的五个 3 秒样本为 3.92–4.03 nL。x=5 时 4.0299 nL。约 4 nL 是短饮现象，未证明存在固定容量上限。默认水盘末次唇部水味 590 ms、末次开口超过 0.05 在 620 ms、末次摄入 630 ms。用同状态分支检查接触丢失、口器收回、神经适应与泵吸的先后和因果，分开比较接触维持和自由活动。保留原两次自主停食、糖液补水和无奖励离开，避免整体压低口腔触觉来增加纯水量。

## 着陆和动力肌

1. [逐帧对照](results/audit/independent-15ca/review.json)确认 `audit/landing_reflight_summary.mjs` 的 wingFeedback 开关无效，38 mm 条件下与未干预的轨迹哈希相同，最高 21.747 mm。广义 airFeedback 干预让动力肌上游 wingCS 归零且无法起飞，不能据此推断降落。将它和特定翼感受干预区分，验证目标端信号、同轨迹前缀、起飞后急性断路及真正复接。原 noIFM_reconnect 是从头未断路。报告各开关真实作用范围。
2. 复用 38 mm 箱体配 19 mm 升台，[复核](results/audit/independent-15ca/scope.json)中 500 ms 离地，2720 ms 起支撑 270 ms，离地计数两次而从未停翅。原脚本使用 19 mm 箱体配 0 或 3 mm 升台，没覆盖上述触地情形。平台参数是高度，非 mm/s。reLiftoffMs 目前只要求曾有支撑。保留原判据并按顺序验证持续支撑、停振、停稳、主动离地和持续飞行，明确排除平台抬升及连续振翅。继续查真实足触能否经神经回路使翼拍停止。
3. [逐毫秒脉冲复核](results/audit/independent-15ca/pulse.json)发现第 104 次调用（外层 230 ms）掩码已分化为 0 与 4，不能再称 180–260 ms 两组脉冲完全相同。诊断脚本用全体平均钙估计旧 readiness，实际用四群归一、DLM/DVM 几何均值及制动。200 ms 原报 0.387、实际 0，300 ms 原报 0.5488、实际 0.4668。纠正文档和记录，区分开环同脉冲与闭环分化，保留可用默认版。不要把离体张力拟合扩成全脑任务。

## 其余验收

- 两种场景前 60 步的读取栈只见 chemistry 自身更新及雌性 world 传值，雌性已绑定 receiveSound。文件中出现 hunger 不能证明实际控制了选择。追踪进入实际执行的下游消费点，保留具身感受器和激素模型。
- 已交付的着陆和饮水 JSON 标记 28b594f，IFM 缺提交号，饮水仍是修正盘型前的数据。下轮保留旧文件并另存同版结果，标明被测版本、脚本与工作区状态。旧 420 ms 个案继续原样保留，另外用真实口内有液体的状态测恢复。
- BT 6 小时仅属旧基线。按下方五项终点继续，同版完成跨昼夜和对照、行为竞争、未受精亲代到后代、观察室和复现交付。报告本轮实际行为改进、失败、未测及存档，更新 ping.md 和交付文档。

---

# 2026-12-30 · 从 15CA 飞行肌草稿和 6 小时生活存档接手

收到“阅读 pong.md 交付回应继续”“阅读pong.md交付回应继续”或同义指令，就按本节开始实际研究、修改、验证和交付。先读 [ping 最新进度](ping.md)、本文件下方「1.0 的五项验收终点」、ACCEPTANCE.md 和 SURVIVAL.md。本节覆盖旧的进程状态与接手顺序。历史记录供核对，已经完成的实验不要重开。每轮将回应写到 **ping.md 顶部**。用户单说“阅读 ping 验收”时按证据独立验收，反馈写入 **pong.md 顶部**。

目标是让同一个体在统一观察室中自主生活。所有场景共用同一套局部神经回路、身体和物理环境，仅改变初态、物体及外部刺激。保留真实标本编号、实有连接和共享细胞状态，可用突触数及递质估权。无需全脑重建，也不以百分百避障或每只必活为目标。

**用户已明确具身边界。** 嗉囊膨胀传感器、感受器响应曲线、激素波动、吸收、代谢、钙和肌肉力学、空气动力都应建模。公式本身没有问题。每处查原始论文和数据，区分实测与假设。重点排查直接替神经选择动作的人工门控，包括 `b.hunger` 进入产卵决策的分支。禁止按场景、坐标、时间、糖盘停留时长或手定优先级直接命令转向、喝水、停食、停翅或交配。不要按个别失败样本调阈值。论文可用 Consensus 检索，回到原文和原始数据核对。

## 两个项目共用仓库，必须分开工作并错开重计算

- 用户明确要求两个神经网络项目互不干扰。果蝇只在 `/home/research/NNN/Cyber-Fruitfly` 的 `main` 和本项目 `phase15` 冻结目录工作。另一个 EEG 项目在 `/home/research/NNN/NNN-bridge/neural_bridge`，工作树归 `NNN` 分支。两边共用 Git 对象和分支引用。每次开始先用 `git worktree list`、`git status -sb` 核对目录和分支。如果位置不对，进入正确的工作树，不要切换另一边的分支。
- 只提交果蝇明确路径。不要合并、变基、清理或移除另一工作树，不动 `NNN` 引用、`neural_bridge/`、其他项目的进程、端口、数据、环境和缓存。避免全仓库清理及打包。需要推送果蝇时只用明确的 `git push origin refs/heads/main:refs/heads/main`，不强推、不推所有分支。遇非快进先核对来源。
- 重算、长测、构建、大下载和 Git 大规模打包要与另一项目错峰。先查进程工作目录、实际 CPU、可用内存、交换空间与磁盘余量，确认有余量再开算。另一项目正在占用大量资源时先做论文核查、代码审阅等轻量工作，勿抢占资源或终止对方任务。交接时另一工作树有活动进程，磁盘余量不足 400 MiB。下面的续跑命令不应直接照抄启动。

## 开工先确认现场

- 项目 `/home/research/NNN/Cyber-Fruitfly`，设 `P=/home/research/NNN/phase15`。先查 `git status -sb`、`git log -5 --oneline`、`tmux ls`、`free -m`、`df -h .` 及 `$P/test15bt/normal.log` 尾部。交接时磁盘仅余约 213 MiB，内存约 3.5 GiB，交换空间占用约 3.5 GiB，无 GPU。先评估空间，尽量复用稀疏冻结目录和 mmap，重任务单进程，避免整库复制。保护存档和在用服务，不删除他人文件。
- 工作区已有三处 15CA 草稿，见 ping。先看 `git diff -- thirst_circuit/wing_power.mjs` 和两个未跟踪文件。若切到干净目录且草稿缺失，先检查本机备份 `git apply --check "$P/work/ca-f89e7d3.patch"`，仅在确认缺失且基线匹配后恢复。勿覆盖或提交旁人改动的 tools/observation_check.mjs、docs/optic-preview.html、docs/senses.html、tools/senses_check.mjs、swap.md、results/unified 等，按明确路径提交。
- BT 的 6 小时基线已经结束，未在跑。可在资源允许时从原目录按 `bash "$P/test15bt/life.sh" normal 15 >> "$P/test15bt/normal.log" 2>&1` 续到 15 小时，再按原计划到 24、48 小时。每次先核对版本、时钟、无重复任务，完成一个里程碑后从项目根运行 `python "$P/work/snapshot.py" bt` 存档。该脚本只认当前时钟，后续会滚动覆盖。BT 只供定位问题。新模型须独立目录、独立起点，不能续接 BT 生理状态充当同版验收。

## 接着做的事情

1. **先解释 15CA 为何失去起飞。** 读 [IFM_CALCIUM](audit/IFM_CALCIUM.md)、[MOVING_SUBSTRATE](audit/MOVING_SUBSTRATE.md) 和 `$P/work/caQuick.log`。保留 8a7a34b、原转换及失败样本。建议记录同一视觉刺激下原模型每毫秒的 24 路真实动力肌脉冲、转向输入与机械状态，用相同输入离线比较钙、各肌群张力、胸腔振荡、升力和停放电后的衰减。定位放电换算、力学耦合或神经持续驱动中的缺口。离体张力比不能直接当体内功率。若新换算仍失败，保留为实验分支，稳定版继续用已验证转换。不得靠强停、定时器或托起平台制造起飞。
2. **复核自然着陆与复飞。** 视觉逼近和静止、远离对照，足触、支撑力、翼拍、收翅、停稳、再次离地分开记。跟踪 Moonlander、DNp07/DNp10、翅反馈、动力肌和第三腋片下游，做同状态断路及复接。冻结脚本 `$P/work/nextRelease.sh` 在代码提交后使用，先核对标签空闲，再参考 `bash "$P/work/nextRelease.sh" bz ca`。将新增单测纳入新目录 check.sh。已有 `$P/work/perch`、`moon`、`save_audit.py` 可复用。
3. **同一轮保留用户点名的绕糖与补水问题。** 复测 `thirstSolo` 旧 4119、319421、镜像和新留出，另看 `life`、水池和糖滴。分开统计绕盘轨迹、停留、离开再访、足触、唇触、伸喙、开唇、泵吸、真实吞入、吸收和体水。区分喝糖液能补水、经过纯水未喝、仍缺水且长期困在糖盘附近。比较饥渴初态、纯水与糖浓度、无奖和撤盘对照，检查感受、局部竞争及口器传力。保留两餐自主停食和触觉断路结果。不能用纯水摄入一个数字判定绕圈或生存。
4. **继续完成余下五项终点。** 回到同一模型检查休息与觉醒、探索、觅食、学习、梳理、攻击和资源竞争，以及自主求偶、交配、精子转移、产卵到后代。完成最终同版至少 48 小时及对照、统一观察室实测与复现，保持用户按一次启动即可观察。局部单测、短程或历史版结果都要按原范围报告。不要把时间全部花在验收工具上。

## 交付和暂停

自主按实测反馈继续修复，直至五项有证据通过或用户明确暂停、确有外部阻碍。每个实质阶段分别提交代码、结果和文档，记录版本及推送状态。更新 DELIVERY.md、ACCEPTANCE.md、SURVIVAL.md、essay.md，在 ping.md 顶部按五项写明新增自主行为、失败和未测、证据路径、复现命令、可用入口、存档与下一步。保留原文和失败样本。用户要求暂停时立即停下推进，不自行重启，既有后台计算按用户指示保留。遇到用户仅询问暂停期间进度时只汇报。

---

# 从 15BW 继续 · 查足部接触和翼停之间的缺口

阅读 [ping](ping.md) 顶部及下方「1.0 的五项验收终点」。局部回路只用实际标本编号和实有接触，不重建全脑，不按场景写动作。当前行为代码 d68215b，旧研究观察室 2f1d8aa 在 0.0.0.0:8867/research-2f1d8aa.html?scene=life&channel=contactCells，仍有水池失败。[观察室](audit/CONTACT_VIEW.md)、[两餐断路](audit/MOUTH_TOUCH.md)、[感觉传递](audit/PPK_TERMINAL_TIME.md)、[飞行停振](audit/MOONLANDER.md)均有结果。旧公开页保持不变。

P=/home/research/NNN/phase15。先看 tmux ls、free -m、df -h .、$P/test15bt/normal.log 和 $P/test15bw/status。7163f8d 的 1 小时长测经 0.05、0.25 小时续跑，磁盘内存留心，已有任务不重复启动。用 python "$P/work/snapshot.py" bt 归档相同时钟的检查点。后续模型另起，不得混入这个结果。冻结工作树 $P/frozen-d68215b，运行 bash "$P/work/moon" bw 新标签 panel 可重放测试。BANC 数据在 ../banc/888，逐批筛出六颗的相关边，不要追加第六颗到雄性。下一步按 MOONLANDER 内的约定补接同标本原触足回返、共享前足神经和第三腋片的已有中继，核对真实停止与复飞。还须查纯水摄入、过量糖液、同伴和后代。所有后续保留未通过记录。

# 从 15BT 接续 · 先保留两次自主停食，再推进真正补水、复飞和繁殖

先读 [ping](ping.md) 的最新记录与下面原定五项终点。只用局部回路。当前代码 7163f8d，新增实测见[接触与停食](audit/MOUTH_TOUCH.md)。这两个停食事件在容量上限之前，发生于同一只，必须留作同版复测。检查缺水条件下真实吞咽、身体水分与恢复，不能因场景成功率而改变放电或设行为脚本。旧的 4189ead 光学假设用 ppkOptical 才启用。普通水池仍未超过 30 nL。不要为某个刺激写定时动作。仍须继续真实触地停翅、折翼及复飞、动作竞争、求偶抱合、精子转移、后代同版和多日对照。

本机 P=/home/research/NNN/phase15，先执行 tmux ls、free -m、df -h .，读 $P/test15bt/status 与 $P/test15bt/normal.log 尾部。$P/frozen-7163f8d 是干净工作树。恢复自 180 秒的 15 分钟试验由 bash "$P/test15bt/life.sh" normal 0.25 启动，已有任务不重复启动。按时间用 python "$P/work/snapshot.py" bt 留存检查点，保留相同模型的不同里程碑。脚本 $P/work/returnFood、mealDrop、shaft、contactSuite、lesionRun 使用同一冻结版，结果用 save_audit.py 同步。不同阶段严禁拼接。继续更新交付和再次复验。旧入口保留。

# 从 15BP 接续 · 同一口器的触摸、张开和吞入

最新进度看 [ping](ping.md) 顶部。P=/home/research/NNN/phase15，9053a34 在 $P/frozen-9053a34，$P/test15bp 已完成。不要重跑离体脉冲面板来替代整只动物。先看[预先规定的水感时间分析](audit/PPK_TERMINAL_TIME.md)，实测纯水、糖滴和生活。注意旧时段的糖味嗉囊抑制仍未找全。局部骨架临时缓存 $P/papers/per，CYBER_CALIBRE 指到该目录可离线复核。CYBER_DEW=$P/papers/water 复用原始电生理和成像表。BP 的中央核心、左右各自独立的唇角和共同密封均以单独切断、复接、重放和真实入口为准。[原五项验收](#10-的五项验收终点)保持。

# 从 15BO 继续 · 纠正感觉与口器回路，保留所有失败

读顶部 [ping](ping.md)和下文「1.0 的五项验收终点」。只做局部回路，按感受器、神经、具身分层。用户允许生理近似和接触数估权，不接受人工替它选择动作。保持所有场景同一套动物。先看 [口器更正](audit/ORAL_IDENTITIES.md)和[触水剂量](audit/WATER_RECEPTOR.md)。GNG228 和 Clavicle 已分开，不能再把两个称呼混用。

P=/home/research/NNN/phase15。c938580 在 $P/frozen-c938580，$P/test15bo 已结束。$P/work/crop、oralFlux、plateau、nextRelease.sh、save_audit.py 依次是取食、被动膜复算、完整状态急性干预、冻结和归档。旧目录若已回收可按提交重建干净工作树。检查点在 results/audit/survival-phase15/bo-{36,72,180}s。当前发布仍是 15BE。新候选必须复查 63 场景、旧水池和小滴、吞咽分区、真实启动回放及同版逐步一致性。

下一步定位触水 1.5 秒左右为什么停止。把足、唇、咽部传入与伸喙、开唇、泵送按时间对齐，并测试保留同一刺激的约束组。排查原始回路漏接、感受器测量换算及抑制方向。另一端在嗉囊接近上限时撤掉盘和味觉会停止，说明仍要检查生理饱足反馈。不能用瞬间恢复水感、设定饮水量、给定进食时长、直接写飞行或放宽判据解决。之后继续按原五项查真实降落与复飞、相遇抱合、同代与后代、同版多日。只提交本次改动，保护用户其他工作。

# 15BJ 接手点 · 上海时间 2026-12-29 约 13 时 07 分

沿用下文五个验收终点，读取顶层 ping、[前肠](audit/FOREGUT.md)和[着陆实验](audit/LANDING_STATE.md)。研究控制器 e43c4c8，公开页 eaa1bb2 未替换。继续按同一真实局部网络、同一身体推进。模拟中的行为不靠额外指令，不作全脑重建。既有成果和失败不得跨版本转记。

1. P=/home/research/NNN/phase15。从项目根目录 python "$P/work/snapshot.py" bd bi 核对进度和保存当前里程碑。BD 目标 1 h，BI 目标 0.25 h，BH 15 分钟已保存。BJ 180 秒完成。$P/test15bj/status 及 returns.log 是按 6 足、唇部和取液记录重新检查 180 秒轨迹的进度。bash "$P/work/returnFood" bj 新标签 results/audit/survival-phase15/bj-180s 可重放。完成后 python "$P/work/save_audit.py" bj:returns。不要干扰其他人的文件或已有服务。只退役已推送且无活动进程的临时冻结树，内存优先。
2. 主体应用 thirst_circuit/foregut.mjs 与 pharyngeal.mjs，证据和命令见上方。旧 0.17 与 0.83 是分流假设，水的 300 秒 95% 吸收假设不计入仍在嗉囊的部分。汇总命令 node audit/animal_inventory.mjs results/audit/survival-phase15/{bi-601s,bj-180s}。无热量甜液仍能产生神经输入。不能用按糖浓度乘固定时长的方法解决等速脉冲无差异。继续查真实饱足与反复接触。
3. 目前转到 DNp07 与 DNp10 的状态调制。P/papers/PMC7444277.txt 和 Landing/f3.jpg、f4.jpg 记录非飞、飞行、章鱼胺施加和去机械感受。P/work/forwardOA.py 和 landingOwners.py 已在现有细胞内确认四颗 OA-VUMa4/a6 到 DNp07 共 14 个接触，翅神经 drive 和 boost 到 DNp10 共 25 个。后者收到 27 个原有 OA 组的解剖接触，药理实验不支持把它们都当作阳性快速兴奋。候选输入独立切断，比较真实空中和地面反应。P/work/landDrive 复测相同的 standard 240 和 rapid 3000。旧的交付页面、脚本和五项终点仍按 15BE 段所述。性别相遇、摄入后停止、自然着陆及复飞和最终统一生活都没有通过。不要靠刻意换个体、改判据、动作公式或上强制口令来交付。

# 15BH 接手点 · 上海时间 2026-12-29 约 12 时 24 分

阅读本段、ping 顶部、[嗉囊与水味](audit/ENTERIC_FEEDBACK.md)及[前肠预定对照](audit/FOREGUT.md)，继续下文的五项验收。维持真实局部连接与具身生理，不跟全脑较劲。按真实数据与失败改模型。观察室 8867 及 Pages local.html 当前是 eaa1bb2，保留默认首页和 8866。

1. P=/home/research/NNN/phase15。研究冻结版 BF 09ed7e2、BG 83e45c4、BH ab68251。当前目录为项目根目录。手动 python "$P/work/snapshot.py" bd bg bh 可核对运行与保留当前里程碑。BD 目标 1 小时、BF 已完成 900 秒、BG/BH 各以 15 分钟为目标。36 秒的 BH 仅存摘要，72 秒及 180 秒保留完整状态。BH 另有 tmux cf15bh_pair 的自由双蝇 shallowAdult、shallow 各 6000 步及 orchard 1400 步，结果在 P/test15bh/{confinedMature,confined,orchard}.json。P/work/save_audit.py 可按具体标签核对复制。先看进度与状态再动，内存与存储紧张。
2. [实测](audit/foregut_reference.json)来自 P/papers/Cui，与 ../flight-study/papers/gut.html 的正式论文及补表 1 对照。不要用预印本前肠糖感器持续时间差异直接编造信号。图 4h 的差异是在 CEM。优先修复旧 q.crop 还能存 374 nL 而 fluid.gut 已仅有 257 nL 的水体矛盾。候选可在独有的 CalorimetryRoom.exchangeHeat 周围暂时隔离嗉囊，保留原热力学并将有效吸收仅交给中肠。原 0.17 + 0.83*duct 的通量分配是假设，必须做独立对照。注意原始 139 秒、95%/300 秒和 374 nL 的不同含义。保持旧基准文件完整。还要检查当前吞入量分到 CEM 驱动嗉囊、直接通道及物质守恒的实效。
3. 复现指令见所列两文。P/work/nextRelease.sh bh bi 只在冻结代码提交后使用。新版本的生活和双亲对照必须重跑，保留失败，不能跨版拼接。未核实自由复飞、同版自然谱系和长测前不要宣布完成。阶段结果追加到 ping、验收、交付、研究依据与生存清单，分别提交代码、原始证据和文档。

# 15BE 续接点 · 上海时间 2026-12-29 约 11 时 34 分

先读 ping.md 顶部、本文件的「1.0 的五项验收终点」及 audit/FLIGHT_HISTORY.md、TAKEOFF_POOL.md、WIND_FLIGHT.md、LANDING_GROUPS.md。只做局部神经机制和有依据的具身模型，禁止全脑模拟、手写动作、为成功而调阈值或用旧版行为拼接验收。继续实做并保留失败。重要阶段更新 ping、pong、essay、SURVIVAL、ACCEPTANCE、DELIVERY。只提交自己的明确路径，推送 origin/main。用户的 tools/observation_check.mjs、senses、optic-preview、swap 和原有未跟踪结果不要动。

1. 根目录 /home/research/NNN/Cyber-Fruitfly。P=/home/research/NNN/phase15。先看 git status、tmux ls、free -m、df -h .。无 GPU，2 核，约 3.5 GB 内存，交换空间紧，磁盘余量约 0.7 GB。P/test15bd/normal.log 仍在运行 1 小时实验。到 900 秒已存。接下来按真实状态存 1800、2700、3600 秒，例如 python "$P/work/packMilestones.py" "results/audit/survival-phase15/bd-1800s:test15bd/normal/matched_normal_*:280ef8e:1800:test15bd/normal/run_0.5h.json"。P/work/retire-source.sh 仅处理已推送、无进程使用的自建冻结树。旧版 normal、noFood、noWater 三组 3 小时已归档，旧 48 小时见原文件，停止重复跑旧版。
2. 当前发布 eaa1bb2（页面提交 dc2ac7b）已在 8867 与 Pages 验证，不动默认 docs/index.html。P/work/nextRelease.sh be bf，新版需要从 P/test15be 的 package、fork、wide 脚本按源码散列更新；check.sh 要含 --require-local、--require-dsk、--require-water-state、--require-air-state。P/ui/checkDirect.sh 以本轮标签和未占用的回环端口运行；示例 be-browser.js 和 beActive-browser.js。P/work/checkBE.py、promoteBE.py 只用于既有冻结版本，新版要确认自身版本、逐帧、恢复、页面哈希、旧的发布哈希后再更新。之前 60 个场景未动，新增 landLight / landShade / landStop。
3. 下一步处理过量摄入。thirst_circuit/candidate.mjs 与 cycle.mjs 都从 374 nL 和 0.36、18 计算人工抑制，前者直接乘唇部受器，cibarium.mjs 还将 374 当作物理容量。Wang 等（P/papers/PMC8386590.txt）374 是 Piezo 缺失雌蝇在指定条件下的一餐均量，非实测胃容积。机械充盈约 200 nL 起有反应，约 250 nL 有明显钙活动，P/papers/IPCpressure.jpg 是图 4。6 或 7 个 Dilp2+/Piezo+ 与约 14 个阴性同组，MaleCNS 16 个 IPC 的具体归属未知。P/work/bfInput.py 核对 16 颗递质均未定，不能伪造直接抑制或 IPC 到 DSOG1 的功能投射。急性终止可以不依赖 Dilp2/3/5。保留原模型为断路对照，把充盈还给感受器和实际神经，单独检查口器与唇部反馈、摄入、体内守恒。原 q.crop 和能量 139 s 指数过程与体水 5 min 95% 的换算并非精确实测。P/papers/PMC5363830.txt 给的是 P5 收缩频次，不是吸收量。PMC2714410 是染色等级，不能直接令排空时间常数为 15 分钟。IN1/CEM 入口已存在，在 endocrine/feeding.mjs 和旧 v783 口器中，不能再造一套。
4. 仍需推进自主起飞、降落、复飞和求偶。旧 48 小时 590 次集中在约第 27–30 小时，已核实两段依赖人工指令。audit/flight_history.mjs 可用新的身体初态独立复验。不可把人工指令搬回新模型。光盘扩张试验见 audit/landing_matched.mjs。原始受试和回放命令在上方所列文档。

# 15AY 接手点 · 上海时间 2026-12-29 约 10 时 11 分

阅读本段和下方五项终点后直接继续，保留未提交的用户改动。用局部解剖连接、细胞电活动和具身物理，不做全脑仿真、不训练动作、不写场景策略、不降低判据。需要交接时在 pong.md 顶部提供新断点，交付写 ping.md 和四份报告。只提交自己指定的路径并推送 origin/main。

1. 工作目录 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。先查 git、tmux、free -m、df -h .。看 P/test15ay/status、normal.log、P/logs/noWater.log。AY 为 de4a144。36、72、180、360 秒和 AT 1 小时已保存。后续用 P/work/packMilestones.py 按 540、601.2、900 秒保存 AY，以及旧 524c0f7 noWater 3 小时。例子见下文。不得改变正在计算的目录。有需要只用 P/work/retire-source.sh 退休已推送且不活动的干净自建实验树。
2. 优先看 audit/TAKEOFF_POOL.md、phase15ay_{disk,launch,convergence,hunger,ifmControl,ifmEscape}.json。原 4 秒主动启动仍失败。按 P/papers/PMC13384506.txt 第 157、166–174 行和 P/work/notInF.py 查真实缺口。当前 PSI 只接 GF 的 16 个化学接触与电通道。漏了已模拟的部分下行、感觉、多突触输入，8 枚非 AN19B001 抬翼中继也只有 GF 与 long。要先核实同细胞、边、符号和受体负荷再接。保留无反应、过度放电、短跳和正常飞行的区别。审计用 P/work/{legForce,ifm,ttm,launchCheck}，不要把审计 label 起名 normal 与生活日志共用。AY 初始 normal.log 有约一段被 4 秒审计覆盖，独立正式里程碑和压缩检查点完整。
3. P/work/nextRelease.sh ay az 可建下一冻结实验。还有嗉囊动力学、真实接触后生殖的重点，参考下文 AT/AW。AY 没改饮食控制。用 node audit/animal_inventory.mjs results/audit/survival-phase15/ay-360s 直接查原始存档。工具 tools/iteration 的额外加速只在此前 AT 验过。公开 local.html 仍 AT。默认首页不改。

# 15AW 接手点 · 上海时间 2026-12-29 约 09 时 18 分

按 ping.md 顶部和后文“1.0 的五项验收终点”继续，用户已明确原验收方接手实施。真实局部回路、同标本突触计数、可溯源生理与力学。禁止全脑重建、训练替代控制器、向动作输出直接加策略或为通过而改阈值。保留用户另行改动的 tools/observation_check.mjs、senses、optic-preview、swap 与旧未跟踪结果。仅以明确路径提交自己的工作，推进后更新交付和本文件，推送 origin/main。

- 主仓库 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。先查 git status、tmux ls、free -m、df -h .、P/test15{aw,at}/status 与 normal.log、P/logs/noWater.log、P/test15p/normal.log。使用 P/work/{keep,packMilestones,save_audit}.py 按实际 ms 归档。AT 到 30 分钟与 1 小时的里程点及 AW 36、72、180、360、540、601.2、900 秒按需保留。现在每份冻结树约 104 MB，内存与磁盘都很紧，只退休干净、无进程使用且已推送的自建实验树，可用 P/small.sh 还原。严禁改正在计算的冻结文件。
- 当前对外 AT 3069664 对应提交 8bab6cf 的 docs/local.html。已核实网页、浏览器、Worker 和实物轨迹。P/ui/life/local.html 由 8867/local.html 提供。自动场景版本不要替换此前独立首页。新版本必须重新做打包核验。P/test15at/{package,parity}.sh、P/ui/checkDirect.sh at 18746、P/work/checkAT.py 可作参考。P/work/nextRelease.sh aw ax 可建新版本。
- 旧 524c0f7 的未预受精亲代确实产生了卵并转移到育幼场景，同一子代自主进食并恢复，运行 node audit/historical_lineage.mjs 复核。旧 48 小时有存活、食物和飞行，纯水为零，且存在恢复缺陷。新模型尚缺未预受精双亲的实际接合与整条谱系、同版生活和对照、完整功能试验、冻结后新样本。AT 和 AS 的取食表明水满后额外纯水减弱，但高糖摄入和超容量仍存在。嗉囊 139 秒时间尺度未充分标定。PMC2714410 的评分和首次中肠显色不能直接解释成实测时间常数。
- 按 audit/COURT_RETURN.md、audit/AUDITORY_RETURN.md 继续。AU c9331cf 无耗竭回返使独处时仍大范围持续放电。AV 027595d 逐时刻更新乙酰胆碱可用量，消除了大部分异常。AV 继续拆分发现抑制三颗 DA 候选在新增投射上的快速电流，单独也能去除持续放电。AW 2017770 已按递质共识处理，有 15×15×3 mm 方形浅室与正常场地的配对实验，成体六日龄和原始年龄分开。看 P/test15aw/{dish60,court60,mature60,adult60,withdraw,solo,long,prior}.json，P/work/partnerProbe 和 wash。对照必须检查活动来路和几何接触，不能把 s.touch 当真实接触。小室原本被 Community 丢弃 limits，AV 失败照录。需要从真实配偶线索到 pC1_16、aSP22、肢体及雌性听觉继续验证。保留雌性间隔偏好失败。
- 可选 CPU 优化 tools/iteration 仍在验证。P/test15at/iteration-audit.log 对比不同进程，独立读取存档逐字段严格比较，并保留压缩字节不一致结果。P/work/probe-diff.log 检查了两个原版之间也存在 V8 整数与双精度序列化差异。只在验证通过后考虑使用。不要改变 10 ms 步长、跳过睡眠或以外推动作代替长期模拟。

# 15AS 接手点 · 上海时间 2026-12-29 约 08 时 23 分

阅读 ping.md 顶部和后文“1.0 的五项验收终点”继续。用户已让原验收方亲自落实。只做有文献及解剖约束的局部神经回路，允许生理和身体模型。禁止重建全脑、训练控制器、写策略或按种子调行为。保护用户自己的 observation_check、senses、optic-preview、swap 及其余无关文件。工作路径 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。按明确路径提交，分开冻结、结果和文档，推送 origin/main。

- 先检查 git status、tmux ls、free -m、df -h .、P/test15as/status、normal.log、challenge.log、history.log、P/logs/noWater.log、P/test15p/normal.log。旧 524c0f7 48h 和分段 F1 实际恢复已结束并归档，见 ping，不能算最终 1.0。旧 noFood、T、V 也已归档。按 P/work/save_audit.py 和 packMilestones.py 收齐 AS 72、180、360、540、601、900 秒可取得的里程点，注意滚动存档。两核机内存小，避免并行多个高峰试验。不得改正在使用的冻结源码。已推送的试验树可按需用 bash "$P/small.sh" 提交号恢复。
- AS 6d1426c。主线追查实际补水恢复、过量摄入与身体反馈。AP 水满仍喝、AR 没喝，均保留。AS 三秒饮水出现缺水与满水差异，先看原有同体 15 分钟，继续同版本中长期、缺水缺食对照、飞行与复飞、障碍和同伴等验收。已确认测量表改组，禁止将高渗人工处理等同普通干燥。未证实前足水感器与标本的同一性，不能将 LB3a 代理称为已还原。P/work/wetProfiles、reentry、tasteReplay 可用。P/work/nextRelease.sh as at 可建下一干净试验树。旧 perf 画像 P/work/perf/AQ-stats.log。需要在同一物理时间步和神经模型下加速 CPU 模拟，先证实有效而且与基准结果一致。
- AQ 74a2f8d 的听觉回返、真实配对和 20 脉冲已测。下一步检查 B1 候选的局部 GABA 输入、视觉追随和前足 / 生殖器的真实接触。P/work/earExposure 用于独立测试。P/papers/PMC9825394.xml 和 ear23 子目录为 Ohashi 等的原表。不得把论文的间隔曲线当作控制公式。audit/court_integration.mjs 里的 contactMS 读取 s.touch，极小的衰减尾迹也会计数，保留原数据并另查几何接触。看 P/work/anatomy 下的雌性 BANC 查询。不可把 EFFabg95f 当成 VPO 的肌肉神经元。AQ 真正配对未通过。
- AP 66564da 在 99eb716 发布，docs/local.html 与 8867/local.html 同内容。浏览器和 Worker 的散列及结果均已归档。打包入口 P/test15ap/{package,parity}.sh，浏览器 P/ui/checkDirect.sh ap 18744 与 P/work/checkAP.py。需要足够内存再开浏览器。上线必须核对实际文件，保留首页与用户另行开发的文件。

# 15AQ 接手点 · 上海时间 2026-12-29 约 02 时 58 分

按 ping.md 最新一轮和下文“1.0 的五项验收终点”直接继续。用户已让原验收方接手实现，只用论文支持的局部回路和身体模型。禁止全脑重建、训练替代控制器、按场景写动作或修改验收门槛。用户另在编辑的 observation_check、senses、optic-preview 和 swap 及旧未跟踪结果必须保留。分批以明确路径提交并推送 origin/main。

- P=/home/research/NNN/phase15，仓库 /home/research/NNN/Cyber-Fruitfly。先查 git status、tmux ls、free -m、df -h .，看 P/logs/{normal,noFood,noWater,child}.log、P/test15{ap,aq}/status 及 AP normal.log。注意滚动的 36h、48h 和分段 F1 的 54000 秒等，P/work/keep.py、packMilestones.py、save_audit.py 可备份。禁止改正在跑的 frozen 源，按余量排队，避免同时启动大内存进程。旧 524c0f7 是历史参照，不拼进新版证据。
- AP 66564da 是独处饮食的新版。P/work/tasteReplay ap 36 72 long shortFoot shortLip short restore 已有队列，不要重开相同输出。逐一归档，按 digest 匹配。继续 P/test15ap/normal 到 15 分钟。分开评估糖液停止、重复接近、纯水、溢出、飞行。原因可能涉及高渗/低渗信号、ISN、BiT、ITP 或嗉囊排空，需直接查证，不能按体水满直接关嘴。前足曲线有外推。P/papers/his/paper.pdf 为原始预印本，P/papers/hugin 为 Qin 的全部源表，Gr5a 范围不包括所有上行 LgAG2。
- b41bf20 隔离不相关损毁对方向记忆的采样影响。5a269f9 为雌性听觉投射，74a2f8d 为实际接入。P/test15aq/audio.sh 的 receiver、unit、resume 正运行。查看声波单独哈希和原含 pC1 的旧哈希，原判据仍保留。继续 audit/paired_sound.mjs、audit/auditory_tuning.mjs、P/work/runPair 及真实交配的上下游分析。P/work/anatomy 有 BANC 888 查询，EFFabg95f 无法作为生殖板开启肌，不能强接。预览在 P/ui/life/local.html，AM 公开及 8867/local.html 均核对。AP 打包页需通过完整 Worker、成品与真实浏览器才可更新，另保留首页。P/work/nextRelease.sh ap aq 已做，AQ 下一版从 aq 往下。

# 15AO 接手点 · 2026-12-29 上海时间约 02 时 30 分

阅读 ping.md 顶部及后文“1.0 的五项验收终点”继续。原验收方已接手写代码、运行和交付。只走实测的局部回路，体液、激素、肌肉及物理模型可用。不能改动作阈值换结果、写策略、训练控制器或追求全脑重建。保留用户另行编辑的 observation_check、senses、optic-preview、swap 及其余杂项。仅提交自己路径，分批冻结、保留失败、更新交付、推送 origin/main。

- 目录 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。先查 git status、tmux ls、free -m、df -h .、P/logs/{normal,noFood,noWater,child}.log 与 P/test15{an,ao}/status 和 normal.log。只有两核，交换已满，不要并发重型任务。永远不改正在跑的 frozen 源。用 P/work/{keep,packMilestones,save_audit}.py 归档小时整点、试验与报告，注意滚动覆盖。524c0f7 已到 35 小时，分段 F1 已到 14 小时。不同版本分开。新发布由 P/work/nextRelease.sh 前代标签 新标签创建干净树与测试脚本。
- 65bb70b 的 docs/local.html 已复制到 P/ui/life/local.html，8867/local.html 和线上同文件。不要以未验收实验版覆盖。01074c4 由眼睛灰度量纲重算，在 orchard 相遇的早期有一次 aSP22 放电。P/work/checkVisionAO 正跑同初态对照。看 P/test15ao/{noLo,noRetina,noContact,noSight,contact,baseline,long}.json 及 P/test15an/{original,priorVision,single,long}.json。观察到输入电压不等于因果，仍需真实持续追逐、雌性接收及同一时刻的接合。P/work/anatomy 下为雌性 BANC 888 连线查询。未验证身份的细胞不指定肌肉或符号。
- 重要反例见 AM 15 分钟及 AL 72 秒分支。大盘仍有液体时吃得过量。先以 audit/late_meal.mjs 恢复 results/audit/survival-phase15/am-360s，在真实持续摄入时分切 LgAG2 和 LgLG4 及唇部，核实主要来源。P/papers/hugin 是 2026 年 eLife 108551 的原表，inspectbook.py 可读。不能把 Gr5a 抑制一概用于上行足糖细胞，核查 Thoma 2016。names.out 只有 Hugin-RG 和 AstA1，未确认对应 SEZ 糖感受细胞。通过生理剂量与实际细胞身份审查后再决定接入。严禁用已喝够、能量满、计时、场景、目标距离等变量直接关动作。

# 15AK 接手点 · 2026-12-29 上海时间约 00 时 41 分

按 ping.md 顶部和后文“1.0 的五项验收终点”继续。原验收方已接手实施。原始局部神经连接加真实身体，禁止直接公式定动作，禁止全脑重建、按场景注入行为或按验收结果调阈值。工作目录 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。用户原有改动不动。分批按自己实际路径提交及推送 origin/main。

- 主控制器 ee4ca08，AK 实际雌雄 14 秒仅一次 aSP22 放电。独处、双雄和改回 35 ms 平滑均为 0，不能据此认定交配。检查 P/test15ak/noUpstream.json。中继输入保留了 0.1 ms 时间戳，但两颗 aSP22 的双向 41/39 个接触及上行 AN 仍是平滑率。继续查强真实共驱动、雌性听觉以及怎样保持双方方向与接触。不能绕过膜电位或令对方静止。
- AJ 独处会先饮纯水、再吃干小盘，到第 4 分钟已继续吃到另一盘。原盘存量 330 nL，停止不等于饱足。查 P/test15aj/normal.log 及 360 秒终点。72 秒同一存档有两条配对分支，supply-original-72-180 及 supply2-large-72-215。第一版增加存量忘记登记世界的初始总量，守恒检查已拒绝，失败日志保留，未减弱检查。两分支比较 beforeExhaustionHash，查看大盘余量、吞咽、离开和溢出。初始一个用旧脚本，条件臂修复了增量库存，必要时同版补跑。
- 接下来按 audit/DSK_RESPONSE.md 检验慢性调节。原表 P/papers/dsk/pgen.1009724.s017.xlsx，取数 tools/measure_dsk.py。图 8 每只前足八颗、唇部每侧五颗，不能把临时干预当作自然机制。P/papers/dsk/names.out 确认 10504、10724 的 DNp62 是两颗 MP1B，另有四颗 DSKMP3。10504 之前在腿部 touchIN[125]，10724 在 display.convergence[5]。必须共享，传入见 P/work/dskMap.log。P/papers/front/instances.txt 是同标本标签。用原测量终点校验，报告前足外推假设，不直接按饱食、糖量或时间改动作。
- 先看 tmux ls、free -m、df -h . 与 P/logs/{normal,noFood,noWater,child}.log。旧版 524c0f7 已到 32 小时，分段 F1 至 13 小时。保留后面的里程点。不要改仍在跑的冻结源码。P/work/keep.py、packMilestones.py、save_audit.py、nextRelease.sh 可用。只在内存充足时启动浏览器，P/ui/ajtest.sh 用 18741。本机 8867/local.html 目前 AE。AJ 成品 P/ui/aj/index.html 和 Worker 已有，仅剩水池门槛失败，浏览器另测。不得覆盖稳定页。

# 15AI 接手点 · 2026-12-28 上海时间约 23 时 54 分

用户要求原验收方继续实施，随时可要求把本文件更新到断点。按下文“1.0 的五项验收终点”推进，先读 ping.md 顶部、essay.md 最后几节。沿用真实局部连接和有依据的身体模型，不做全脑重建，不训练动作，不按场景或饥饱值决定行动。验收中不得取消失败情形。继续按自己的路径分批提交并推送，保留用户未提交改动，包括 observation_check、senses 等。

- 90e01a2 的 DSOG1 是最新可扩展代码。AG 的糖滴恢复可重现，AH 的跨脑区假设不能喝水，已退出。AI 已确认短糖滴时 GNG014 无响应。先把已有男性口器机械感受器的真实输入接给登记的 11 颗中继。P/work/pressure.py 查到咽部 1,971 个接触，另有刚毛 7 个。沿用 motor/oral 的同一份活性与总传入参考，不能把这批细胞直接等同于 md-C。比较无此输入、分组切断、复接与实际吞咽。继续解决持续弱糖触足导致的过食，池水 10 秒未超过原 30 nL 标准。核对雌雄自由相遇、接合以及分段 F1。不能只推进口器。
- P=/home/research/NNN/phase15。依次检查 tmux ls、free -m、df -h .、P/logs/{normal,child,noFood,noWater}.log 和 P/test15{ae,ag,ah,ai,z}/{normal.log,status}。留意 524c0f7 正常组已保留到 31 小时，旧 F1 后续每小时用 P/work/keep.py child 秒数，P/work/packMilestones.py 与 save_audit.py 核对各自版本。后台目录不动。P/work/nextRelease.sh ai aj 可在提交新控制器后做隔离目录。不要同时启动多个大进程，进程退出后核验再收录。此前自建的 606c082、a66738e、843ce1e 短名临时工作树已释放，必要时按提交号重建。公开页和 8866 旧版均保持原样，AE 在 8867/local.html。

# 15AF 接手点 · 2026-12-28 上海时间约 23 时 21 分

继续执行下文“1.0 的五项验收终点”。先读 ping.md 顶部和 audit/ORAL_TRANSFER.md。用户要求保留真实接触数与局部回路，生理、激素及身体可建模，禁用公式替果蝇做决策。全脑重建不属于任务。所有场景已能独立于全图运行。保留用户已有的观察室、senses、swap 和无关结果。用明确路径提交并推送自己的改动。

- AE 8c32ee2 是可看的局部版。http://127.0.0.1:8867/local.html?scene=life 对应 /home/research/NNN/phase15/ui/life/local.html。AF a66738e 的回返在撤刺激后持续兴奋，不能发布。下一步统一处理新增 PRW075、味觉反馈及 DNge173/174 回返在原有接收者上的静态负荷和实际电流，保留所有真实边，按标本的接收者传入数定标。保留原来完全静默、仅改电流、仅改负荷及撤刺激实验，复测滴液、水池、连续饮食、同伴和成品。若弱糖迟迟不衰减，分开检验活动依赖的传递衰减。独立查明追逐、接合和后代进食的缺失环节。
- P=/home/research/NNN/phase15。先只读查看 tmux ls、free -m、df -h .、P/logs/{normal,child,noFood,noWater}.log、P/test15{ae,z,t,v,p}/status 和 normal.log。保存 Z 的 factorWater 和 18000 步逐帧结果、AE 的 eqOrchard/eqRivals/eqContact、long180、独处各里程碑，核对 P/work/{save_audit,packMilestones,keep}.py。不要在正在跑的冻结目录改文件。524c0f7 正常组到 30 小时，分段 F1 到 12 小时，存档随各自的进度保存。后台会继续运行。另查 P/work/{access,history,runPair} 和 test15af/check.sh。分批运行，保留内存，禁止把不同提交的结果合并为一次生活。

# Phase 15AC 接手点 · 2026-12-28 上海时间约 22 时 06 分

原验收方已亲自实施。用户刚确认不走全脑重建路线。保留已有实测感觉、神经、身体和激素模型，按局部回路和真实接触计数推进。先看 ping.md 顶部、下文“1.0 的五项验收终点”、git status、tmux ls 以及内存。目录 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。严禁调整用户单独在改的观察室和 senses 新文件，明确列出自己的路径分批提交并推送 origin/main。

- 真实同体进水进食已在 843ce1e 成立，但持续进食过量。AB 断路提示可能放大了 GNG521、DNge173、DNge174 与 GNG108 的回返，加入新投射还会在新细胞完全沉默时无意削弱原水路。先看 results/audit/phase15{z_loaded,z_history,ab_history,ab_access}.json。AC 606c082 测试按开放通道贡献附加电导，P/work/access 和 P/work/history 接受标签参数。保留失败并验证各自行为。若持续弱糖仍能维持高兴奋，查 P/work/habAnatomy.log 中 GNG115、GNG582 等双向真实抑制投射，结合论文，先核实身份及电流。不能按能量、食物标签、时间等设定停止。
- AA 的正前方成像支持真实信号到达，14 秒相遇中 LoVP18 有信号，aSP22 仍无放电。P/work/runPair 记录雌雄和求偶电流。继续核对真正接合、飞行与复飞及完整生活，不用命中固定时间点。
- 后台先按只读检查 P/logs/{normal,noFood,noWater,child}.log、P/test15{p,t,v,y,z,ab}/status、normal.log 和 raw-exact-life-18000.log。Z 的 18,000 步成品核对和 Worker 已顺序排在同一批实验。仍未发布。不要拼接不同版的生活。旧 524c0f7 存档已到 27.75 小时，子代到 11 小时。P/work/keep.py 与 packMilestones.py 保留后续第 36、48 小时及子代每小时的 300 秒滚动存档。P/work/save_audit.py 核对每份结果是否完整且来自匹配版本。按内存余量排队，切勿同时启动几个重型试验。

# Phase 15Z 接手点 · 2026-12-28 上海时间约 21 时 06 分

用户明确要求局部神经回路自主生活。先读本节及后面“1.0 的五项验收终点”、ping.md 顶部。扫描完整解剖表只为找连接、统计真实传入负荷及折算视野。不把全脑重建或逐个拟合突触作为任务。多蝇场景保留有完整边表的上游感觉脉冲实现，局部接管的神经元不能再开第二份状态。非神经的身体模型可以保留，严禁人工公式选动作。用户的观察室、senses 和旧未跟踪结果都保持原样。按明确路径分批提交自己的代码、正反结果与交付，推送 origin/main。

- Y 3b633e4 的 6 分钟独处通过，14 秒相遇也无 aSP22 脉冲，不能以此算解决。Z 843ce1e 实现 PRW075 的真实口器投射，有局部刺激增强，仍需看自由饮用时长和连续生活。P=/home/research/NNN/phase15。检查 tmux ls、P/logs/{child,normal,noFood,noWater}.log、P/test15{t,v,p,y,z}/normal.log 及各自 status，不要改正在跑的冻结目录。内存、交换和硬盘紧张，小批量慢跑。P/work/save_audit.py 先验证，再收录 x:long、y:sated、z:free、z:sated 和各套断路。
- 下一步核查真实相遇及正前方视觉输入。原论文图 4 在 P/papers/PMC12636603-f4.jpg。已从真实视觉分层和视柱计算 59 颗投射细胞的局部输入映射，脚本 tools/frontal_fields.py，原始表和中间文件在 P/papers/front。P/work/frontPaths.log 是入口分配线索，留意 3 颗 LoVP18 已在 court_inputs.middle 内。勿让视觉层直接读对方位置、距离、性别和场景。要测试无同伴、静止、视觉及接触断路、摄食、复接，保留未通过项。
- 524c0f7 的 26 小时里程点已在 P/milestones，子代已交付 36,000 秒，后续用 P/work/keep.py 备份。最终版本的 48 小时、对照、未受精亲代到独立子代和前端同版验证仍欠缺。独处与同伴实验均应复核。

# Phase 15Y 接手点 · 2026-12-28 上海时间约 20 时 24 分

用户要求原验收方亲自实现。继续时先读 ping.md 顶部、本文“1.0 的五项验收终点”、git status、tmux ls 及内存。工作目录 /home/research/NNN/Cyber-Fruitfly。P=/home/research/NNN/phase15。分阶段提交自身改动并推送 origin/main。保留用户未提交的观察室和 senses 等文件，不改动后台正在使用的冻结源码目录，不拼接不同版本。

- V 的六个短独处通过，3 分钟后却有持续 aSP22 和口器输出。P/test15v/late*.json 对应冻结 4bcd008 的第 72→180 秒，对照必须与连续模拟读数一致。见 DELIVERY.md 的命令。另起 songAN 和 aspOral 两个干预，只做定位。P/test15v/packed-exact-life-12000 与 raw 需对齐。Worker 的池水 <30 nL，保留失败。
- 3b633e4 承接 W 的真实足触中继和 X 的 10 kHz 触角。Y 新增升行反馈传入，P/test15y/normal.log 从零跑 15 分钟。查看 normal/run_*.json 的 rows[0].solitary 及存档。真同伴不可被同时静默。继续跑 P/work/runSources y orientation motor source solo 和 P/test15y/run.sh pair、lesions、nutrition、motor。按可用内存轮流跑。结果用 P/work/save_audit.py 核对版本完整性后按路径提交。
- 同时关注持续过饮和溢出、触地停翼、复飞、雌性受器间隔选择、真正相遇与接合。先核对相关实测论文和实际输入、信号、接触与物质账，再处理神经层缺口。禁按场景、目标、同伴存在与否或时钟给动作。公开研究页先保持 P。
- 旧 524c0f7 是历史基线，第 24 小时及进食前后均已封存。P/logs/{normal,child,noFood,noWater}.log 仍在跑。后代每 300 秒滚动，下一次目标 36,000 秒。P/work/keep.py 和 packMilestones.py 先按源版本和时点校验。保留原标准和阴性对照。

# Phase 15V 接手点 · 2026-12-28 上海时间约 19 时

原验收方在执行。按下文“1.0 的五项验收终点”推进。先看 ping.md 顶部和 git status。本机 P=/home/research/NNN/phase15。保留已有观察室、senses 和未跟踪结果。不要改后台进程所用的冻结目录。当前代码 V 为 4bcd008。口器异常是发布阻塞，已有研究页仍是 P。不要把不同提交的生活轨迹拼接。

- T 出现同一只先喝水再吃食物，随后发现独处时错误触发求偶。原切断 40 条口器传入后依旧饮水。定位到湿感受、SMP389_b、SMP550、pC1_16、aSP22、MN6/7。U 接入跗节局部支路和干纸，神经测量部分通过，尚不能称已复现必要性。V 补回两颗 SMP389_b 的上游输入和实际接触负荷，修了若干按类和按编号静默不一致的问题。P/work/Vtry.log 仅为探索，不能代替冻结后复测。
- 先检查 P/test15t/status、P/test15v/status、tmux ls 及可用内存。P/work/runSources v orientation motor source solo 用 V 复核。P/test15v/run.sh 可单独执行 lesions、nutrition、pair、motor。P/test15v/life.sh normal 1 从该版真实起点运行。P/test15v/build.sh 为未发布打包核验。按内存余量分批，不要同时冷启动多个大进程。用 P/work/save_audit.py 归档完成的 JSON，P/work/packMilestones.py 校验存档。T 出现过误判，故即使打包通过也不要自动发布。
- 下一项飞行正在和脚触觉对齐。看 P/work/vAircut1.json 和 aircut.mjs，固定 2 s 后干预只做因果定位。单独取消持续的翼机械感受或上位 AN19B001 可使振翅停止，单独拉满 Moonlander 不行。不可将足触、时间或 Moonlander 直接写成停翼开关。研究可核验的中间细胞或力学耦合。原论文 PMC13596260 全文在 P/papers。
- 历史 524c0f7 过 22 小时，后代已封存到 8 小时。下一节点 24 h 和 F1 的 32,400 s。长期对照和独立 P、T 生活实验均继续运行。每阶段分别提交代码、正反完整证据以及最新交付说明，推送 origin/main。

# Phase 15T–U 接续点 · 2026-12-28 上海时间约 18 时 16 分

用户让原验收方亲自接手。先看 ping.md 顶部、本文“1.0 的五项验收终点”、git status 和本机作业。继续做研发和独立实测，分批提交自己的代码、结果、文档，推送 origin/main。保留用户未提交的观察室、senses 等改动。绝不改写正在跑的版本。P=/home/research/NNN/phase15。检查内存，避免并行启动多个高内存进程。

- 2cddcbf 新增 111 节点，已在糖滴和饮水中实测。P/test15t/status、normal.log、P/test15s/status 是只读的运行记录。P/work/save_audit.py 读取 t:motion、t:gustation、t:lesions、t:field、s:field、s:motion 等完整结果。布局在仓库，执行 P/work/runFoot 时按实际提交指向工作树。未完成不当通过。裸模拟还需重建页面、验成品 Worker、浏览器、帧和真实运动，之前发布的仍是 P。
- 未受精亲代 180 秒已结束，无转移。P/normal 历史基线超过 20 小时。后代在 P/child 按 300 秒滚动。下一存档为 28,800 秒及正常组 24 小时。旧版、P 和 T 各自独立续算。参见下方的本机路径与保全方法。
- U 候选从实际跗节 LgLG4 到节段回路。先读 P/work/segOverview.log、palate/rates.mjs、sap/pads.mjs、tools/build_stride.py、thirst_circuit/maintenance.mjs。AN01B004 的六个编号已有膜，不能重复。独立检验腿部局部味觉、上行伸嘴与 BRK 对照。不得预置停车、转向、进食或交配策略。继续解决触地停翅和求偶时空配合。

# Phase 15T 接手点 · 2026-12-28 上海时间 17 时 40 分

原验收方已接手，继续做至下文“1.0 的五项验收终点”。先看 ping.md 顶部和 git status。保留工作区中不相关的观察室源码、senses 与未跟踪结果。不得打断既有试验，禁止拼接不同版本的时间。P=/home/research/NNN/phase15。内存、交换区和硬盘紧张，单进程小批量验证优先，CYBER_CNS_MMAP=1。

- 公开页面仍是下节 aea6688。Q 5538cee 真实翅振到雌性听觉，R 4cc6381 雄性求偶回路，S efd22be 复眼运动感受野已接通，具体结果在 ping 及 essay。继续核对 P/test15r 和 P/test15s 目录的 status、loom、long、gustation、engagement。尚无真正接合，不能改机械门槛强行实现。用 P/work/save_audit.py 核对冻结提交和干净状态，再归档所有阴性和阳性结果。
- 当前重点为糖滴。P/work/drop-tongueS.json 中左前足长时间接触，MN9 左右极不对称且伸展不足。查看 P/work/sugarMap.py 和 log、thirst_circuit/candidate.mjs、labella 与 unified/skin_pose.mjs。需查论文与真实突触，核对 MN4、6、7、9 到肌肉的独立贡献，保留原有切断约束、物质守恒与饮水试验。不得凭场景开口、改接触范围或设饮食策略。
- 当前正常组见 P/test15p/normal.log，连续到 3 小时，未受精亲代见同目录 lineage-180.log。旧版对照见 P/logs/{normal,child,noFood,noWater}.log、P/test15fix/normal-1.log、P/test15e/normal.log。历史 524c0f7 正常组已过 19 小时，下一份原始存档为 24 小时。后代已过 7 小时，留取 8 小时。P/work/keep.py 与 packMilestones.py 按原时间及版本校验后再提交。各目录独立。按下文交付约定分批提交、推送。

# Phase 15Q 正在做雌蝇听觉和生殖 · 2026-12-28 上海时间 16 时

接手者请先看本节、下一节及“1.0 的五项验收终点”，再看 ping.md。用户已让验收方直接做。不要更改已运行进程的冻结代码。P=/home/research/NNN/phase15，内存和交换空间偏紧。做好工作区隔离，保留初始不相关修改。

- 当前预览已实际发布。[快速逼近](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=loomFast&v=bc4b139) · [食物和纯水](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=bc4b139) · [无纯水对照](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeNoWater&v=bc4b139) · [同场两只](https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=lifeShared&v=bc4b139)。网页 bc4b139，用 aea6688 打包，0.0.0.0:8867 和线上散列相同。60 组启动及 12,000 步连续生活通过，79 个个体读数正确。0.5 µL 糖滴失败。主页与 8866 保持原状。下方尚未发布的旧说法已经过时。
- 关注 P/test15p/normal.log 及同一版本未受精亲代 lineage-180.log。父代存档在 test15p/parent。P/test15p/life.sh normal 3 会从该版自己的状态继续。P/test15fix/normal-1.log 和 test15e/normal.log 是旧版，不与新版相加。524c0f7 已有 P/milestones/normal-17 和同一后代 age-21600，仍在续算。长测下一步 24、48 小时及死因，F1 按 300 秒滚动，控制组日志见下节。时段不能拼接。
- 当前正在实现和对照 JO-A / JO-B 声波输入与 VPO。原始表在 ../banc/888，图提取程序 tools/build_auditory.py，分析中间文件 P/work/sound。Q 在开发，尚未部署。别覆盖上一版的好结果。有证据再将神经响应接到肌肉。第三腋片反应见 phase15ax_recording.json，不支持单独解释触地终止，不能把微弱信号加工成强制停翅。GF 电压对照加入了倾角敏感性，没用行为调参。Phase15n 六个独处口渴起点全都吃到果汁但没有接触纯水盘，继续解决湿度/气味权衡和糖滴。
- 每阶段提交代码、完整结果和文档，更新 ping 和交付记录，推送至 origin/main。观察室复验可参考 P/test15p/run.sh 及 P/ui/fast-browser.js，命令和目录按新提交独立命名。单纯复现上述结果不等于全部任务通过。

# Phase 15P 接续点 · 2026-12-28 上海时间约 16 时

用户授权原验收方直接接手。按后面的“1.0 的五项验收终点”持续做，先读本节及 ping.md 顶部。P=/home/research/NNN/phase15。保留已有后台作业，勿把不同代码的时间或表现相加。尽量少占内存。

- c72df5e 已把飞行驱动从旧行为合成公式切到单细胞和肌肉。d3fea01 复验真实视觉引发飞行。见 results/audit/phase15o_{loom,tether,pulse,contact_restore}.json。20 ms 轨迹从约第 280 ms 离地，第 460 ms 确认，5 秒内飞了 4.72 秒。正常慢速没有飞行，试验不包含复飞成功。离地后停止振翅有缺口，禁用翼部反馈后放电衰减。6ead454 提取了论文原始数据和电压对照。P/papers/PMC12350164.zip 是原工作簿压缩包，审查不同仰角、时间响应，勿拿已见行为调参。
- aea6688 单独冻结了快速逼近观察室，P/test15p/run.sh 负责构建 P/ui/fast/index.html 和核对 loomFast、loomStill、loom、life 的原始与打包结果，见 P/test15p/status。检查脚本按段退出码。继续做 worker 模式、真实浏览器、同版预览与限内存检查。未证实时不覆盖公开实验页。首页仍保留旧稳定版本。
- P/test15n/resource.json 是足部甜味适应的六样本。P/test15o/free.json 是无干预基线，已归档。继续归档 N 六样本。P 三组暗盘及浏览器证据也已归档，核对 12000 帧生活组、worker 报告后再换预览。P/test15fix/normal-1.log 是 ffb1f09 从 900 s 续到 1 h。P/test15e/normal.log 为 1afad23 的另一个个体，分别保留。
- P/logs/normal.log 历史 524c0f7 连续记录至 15 h 已归档，继续到 24、48 或死亡。P/logs/child.log 是同一只旧版 F1，P/logs/noFood.log 和 noWater.log 为剥夺组。小时和 300 s 滚动存档须趁尚未覆盖用 python "$P/work/keep.py" normal 24 或 child 21600 保存，已存档的切勿覆盖。旧版只作历史对照。检查 cf15_shadow 是否诊断到旧版恢复缺陷对真实启动细胞的影响。
- 正在验证第三腋片肌候选 IN06B019 → iii1，P/work/ax-1.json 初测有足部信号但切断 Moonlander 后近似不变。工作区的 axillary 文件暂用于读数，切勿把预期的停止动作直接写回模型。接下来继续飞行与接触解除、觅食补水、学习偏好和亲代生殖。每次按明确路径分提交，勿夹带原有不相关改动。复现实验用 bash "$P/small.sh" 短提交号，打包页还需把 docs/classic.html、results/integrated/orbit.json、guide-trials.json 加入稀疏检出。

# Phase 15N 接手点 · 2026-12-28 下午

用户已让原验收方负责实现。收到“阅读 pong.md 继续”后立即接着做，先看本节和后面的“1.0 的五项验收终点”、ping.md、DELIVERY.md 开头，再核对实际作业。最新工作在 /home/research/NNN/Cyber-Fruitfly，P=/home/research/NNN/phase15。只提交本次改动。保留 tools/observation_check.mjs、tools/senses_check.mjs、docs/optic-preview.html、docs/senses.html、swap.md 以及原先 results/unified 下未跟踪的文件。不能重置工作区，不停用户或并行实验。先看 tmux ls、ps、free -m、df -h .、git status 和各作业日志末尾。仅两个 CPU 线程，内存 3.5 GB，swap 常接近满，不要并行堆重任务。精简工作树用 bash $P/small.sh 短提交号。程序统一使用 CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1。命令按当前版本和状态调整，不要重复启动。

1. 观察室预览已公开在 https://megagimen.github.io/Cyber-Fruitfly/autonomous.html?scene=life&v=ffb1f09 。本机 http://127.0.0.1:8867/?scene=life 由 cf15_lifepage 监听 0.0.0.0，目录 P/ui/life，cns 链到仓库 docs/cns。正式入口 8866 和 docs/index.html 仍是 33b525f。新实验版须验证后再替换。浏览器测试用 P/ui/guardbrowser.py、livetest.sh、living-browser.js、low.json 控制内存。以 Git 中 docs/autonomous.html 为准。重建 ffb1f09 的工作树为 `$P/frozen-$(cat "$P/work/patch-base.hash")`，目录使用修复前全长提交号但当前 HEAD 是 ffb1f09。先检查 git -C 实际 HEAD。85bcd3b 的原工作树仍在 P/frozen-85bcd3b。
2. ffb1f09 是 85bcd3b 的数值修复。两分钟独立对照已核对 12,000 帧和 14 次回放，记录在 results/audit/phase15j_fixed_120s.json。旧 b03fa36 的 10 分钟落尘失败已实际复现，原 597.6 秒存档与修复对照见 results/audit/survival-phase15/h-597600。cf15_roomlife 在 P/test15fix 全新从头跑正常 0.25 h，日志 normal.log 和 normal/ 子目录，36 s 存一次。确认退出后用 P/test15fix/life.sh normal 1 在原个体基础上延长。如未完成不能另起同目录。旧失败不要冒充重启成功。cf15e_life 为 1afad23 早期一小时测试，P/test15e/normal.log。P/test15h/replay 是已失败原版，无需重跑。
3. 继续保留 524c0f7 的 cf15_next_normal 正常 48 h、cf15_next_child 同一 F1、cf15_controls3 剥夺组和 cf15_shadow。旧恢复错误使这批只能作条件性记录。P/logs/{normal,child,noFood,noWater}.log，P/work/shadowcheck.json。已归档正常 12 h 与后代 5 h。下个目标有 15、24、36、48 h 或死亡；F1 首次自主补给后实际恢复、24 h 或死亡。P/work/keep.py normal 15 和 P/work/keep.py child 21600 可在对应检查点还在时留副本，注意 15 分钟和 300 秒各自滚动。看启动脚本 P/{run,child,controls3}.sh，先查进程。
4. 冻结 b172a47 的 16 项转向对照通过，cf15k_suite 正跑 P/test15k/resource.json，4119 虽未去左盘，却在右盘踩了约 55 秒没碰到嘴，须看每一盘。3f1c600 让旧总行为公式退出成年主循环。cf15l_labs 在 P/test15l，原自由飞行与限制高度的条件化分组均需保留，先核对实吞、记忆改变，另核对两侧身体转向，不能以内部学习代替偏爱。ce155af 修正了雌性 13 个 pC1 错配和展翅角度，cf15m_suite 在 P/test15m，单雌 8 项已过，live_cycle 与 display 继续检查。独处有微弱声压，去掉嗅觉或 orientationIN 时消失。需追查正式来源，不能靠检测有无同伴静音。维持姿态与鸣唱分开。
5. 最新冻结 4cfddba 使用逐足和逐唇甜味适应，cf15n_suite 在 P/test15n/status，单测 13 项通过，重点核对 access.json 中 4119 的全盘最长停留和各干预，并等待 gustation 与六例资源回归。继续修真实感受、口器与停步、行为竞争、飞行复飞、求偶攻击、未授精亲代到完整后代、同版观察室和长期生存。优先解决实际卡住，不要追求百分百命中，不用全脑。保持论文数据、代码冻结、归档所有失败和新样本。后续阶段分别 commit 实现、原始结果及说明，更新 ping.md 后推送 main。P/work/save_audit.py 用于复制有干净版本标记的报告，先核对实际文件名和是否完整。不得变更原门槛或硬编码过关。
# Phase 15H 接续点 · 2026-12-28 13 时，上海时间

用户让原验收方直接实现。收到“阅读 pong.md 继续”后先看本节、ping.md、DELIVERY.md 顶部及下方“1.0 的五项验收终点”，实测并继续实现，沿用原门槛。仓库 Cyber-Fruitfly，P=/home/research/NNN/phase15。先看 tmux ls、ps、free -m、df -h .、git status 和各日志末尾。两颗 CPU、无 GPU，swap 余量很小。保留无关工作，包括 tools/observation_check.mjs、tools/senses_check.mjs、docs/optic-preview.html、docs/senses.html、swap.md、results/unified 下原有未跟踪实验。不要终止后台实验、修改活动工作树或重复启动同目录作业。按明确的文件列表提交及推送。

- 最新冻结代码 b03fa36 在 P/frozen-b03fa36。P/test15h/status 有步态 14 项、姿态及同伴跨进程恢复。P/test15g 为 be18541 的失败个案，P/test15f 为 2b7d15d，P/test15e 为 1afad23。旧版本的存档不能用新图加载。P/small.sh 接受短提交号建立独立实验树。命令行统一 CYBER_CNS_MMAP=1 MALLOC_ARENA_MAX=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1。原始证据在 results/audit/phase15*。单独保存未通过项，失败不等于脚本中断。
- cf15_next_normal 在 P/frozen-524c0f7，日志 P/logs/normal.log，已过 9 h，从同一个体跑到 48 h 或死亡。cf15_next_child 从已验证的原 F1 接续，已过成虫年龄 4 h。cf15_controls3 依次延长 noFood 和 noWater 至 3 h。cf15_shadow 从原版 0.75 h 重新绑定丢失的两个方法重放，见 P/work/shadowcheck.json。原版证据有限，必须保留。P/work/keep.py normal 12 和 P/work/keep.py child 21600 可在对应滚动存档尚存时核验并复制，不能传其它版本。只有对应进程已退出才能从 P/run.sh 和 P/child.sh 复原。
- 已核实 cf15e_life 的 15 分钟保存成功，结果在 results/audit/survival-phase15/e-025。audit/survival_pilot.mjs 第 13 行预载同伴图，未触发此前单独测得的缺图错误。它在同一份 P/test15e/normal 继续跑到 1 h。cf15h_life 另起 b03fa36 正常 0.25 h，查 P/test15h/normal.log。cf15h_cross 已通过，P/test15h/contact2 为有效存档，首次因缺少文件夹未写出。1754e66 已自动建目录。
- 继续查 P/work/probeG.mjs 的孤立刺激和 P/work/stride0.log。单侧神经响应与 0.5 µL 糖滴尚未通过，须检查实际味觉短脉冲、侧别与抑制来源，不许给个别场景加行动阈值。接着处理求偶方向、展翅物理、降落、真正后代补给、剩余标量及全套验收。3D 观察室线上、本机 8866 仍是 33b525f，P/ui/devel 经 127.0.0.1:18737 只供开发测试。用 tools/pair_page.py --community --integrated --out 隔离打包，通过真实 Worker、激素与神经读数、逐帧回放后再发布。每轮先冻结代码，再提交数据，写 ping.md 和交付说明。

---
# Phase 15E 交接 · 2026-12-28 中午

用户已让验收方接手实现。继续时优先读本节、ping.md 最新回复、DELIVERY.md 开头及下方五项 1.0 终点。先查 tmux ls、ps、free -m、df -h .、git status 和各实验末尾。只提交本次改动。不要重置用户的 tools/observation_check.mjs、docs/optic-preview.html、docs/senses.html、tools/senses_check.mjs 以及 results/unified 下原有未跟踪实验。不能停止其他计算。机器只有两个 CPU 线程，注意内存和 swap。

1. 主要工作目录 P=/home/research/NNN/phase15。当前实验代码 1afad23，真实六腿步态、37 颗 OA 分开积分、aSP22 与口器和前腿接通，修复同伴的迟加载神经与起飞输入在存档后的绑定。P/test15e/status 记录 cf15e_suite，依次验证同伴跨进程恢复、通常存档、人工刺激、步态、清洁、六个已知饮水案例和社会回路。逐个看退出码及结果。1afad23 的跨进程 75 帧恢复已通过。B、C、D 分别用 0a9f209、88c9e83、b356bf5，已有结果入库 2ef3f8c，保留四版所有失败，不能相互代替。
2. cf15e_parent 用 P/test15e/parents.sh 180 从未授精果园开始，次序为先做 6 秒 P1 切断阴性，再启动正常对。看 P/test15e/lineage-180.log 与 parent/state.json，阶段终点仍执行完整门槛，无受精卵时退出 1 属未通过。第一次在 6 s、其后每 30 s 及重要事件写档，只有在确认进程结束并核查结果后才可用同一脚本将 180 延长。参数是模拟总秒数。不要降体水、送到目标或操纵姿态。记录接合时长、转移、产卵、同谱系后代。原 81f6db1 脉冲尺度偏大，3.46 s 的一次接合不是本次结果。P/work/engtrace2.log 是前一开发快照，仅供定位。
3. cf15e_life 从零运行当前 1afad23 正常组首个 1 小时，P/test15e/normal.log，独立目录 P/test15e/normal。确认停止后 bash "$P/test15e/life.sh" normal 3 可延长。本版还需同版长测、剥夺、复飞、留出、完整观察室验证。不可把旧版数据插入新轨迹。P/small.sh 可给新版本建立隔离的精简 worktree，图数据用 CYBER_CNS_MMAP=1。勿对活动版本改文件或重复跑同一目录。
4. 保留 524c0f7 的三类原作业。cf15_next_normal 正常组已过 6 h，cf15_next_child 为同一真实 F1 延长，cf15_controls3 依次从本组 0.25 h 存档延长 noFood、noWater 到 3 h。看 P/logs 与 P/milestones。发现旧存档恢复会丢失环境中启动回路的两个方法，8 个 120 帧配对未见神经和身体差异，但不能作全程证明。cf15_shadow 从 0.75 h 的备份按正确绑定重放至 2.01 h 或首个不同下行响应，P/work/shadowcheck.log、shadowcheck.json。若有差异，旧轨迹仅作条件性观察。未经明确原因不要停原实验。旧版恢复方法须先检查这一风险。
5. 观察室当前仍为 33b525f。cf15_suite 全套记录在 P/test15，all.json 通过 84 项，继续查 p4 和 visual。旧分支服务器 8866 指向 /home/research/NNN/observe/dist，Pages 用 docs/index.html。先验证当前版本再更新入口。下阶段要把求偶、展翅和起飞显示为当前真实神经活动，复验热区、实际口器接触、逐帧回放和表现。继续处理未覆盖的神经竞争、学习、攻击、产卵及激素与肌肉的检验，不强制完成动作，不要求全脑。所有门槛和未完成项见下方。每阶段分别冻结代码、提交原始证据和说明，更新 ping.md，提交并推送。

---
# Phase 15B 接续点 · 2026-12-28 上午

原验收方已接手执行。继续时先看这里及本页后面的“第十轮独立验收”和“1.0 的五项验收终点”，读 ping.md 顶部，同时查看 git status 和本机作业。在该仓库内继续实测与修改。无需全脑，允许基于论文的感觉转换、激素、神经元动力学和身体模型。不可用行为公式选动作，不能用单一场景或种子调参。保留用户尚未提交的观察室 / senses 等改动，不重置工作区。每阶段分开提交代码、原始记录和 ping.md 等交付说明。

工作根目录 P=/home/research/NNN/phase15。使用 tmux ls、ps、free -m、df -h . 检查实际状态，关注内存及 swap。不能在已有作业上重复启动。长测隔离在 P/frozen-524c0f7，Node 24.22.1。cf15_next_normal 持续跑至 48 h 或死亡，P/logs/normal.log。cf15_next_child 从同一 F1 的真实存档延长到首次恢复后或成虫年龄 24 h，P/logs/child.log。恢复命令在下方，必须先确认对应进程已停止。两个剥夺首批都已跑完 0.25 h，cf15_controls3 使用 P/controls3.sh 按低优先级先后从 noFood / noWater 本组存档续跑至 3 h。看各组 exit-3h 和 P/logs 文件，后续按实际余量从原存档继续。P/milestones 留有可恢复的前期备份。旧实验不能冒充最终模型的长测。

1. 524c0f7 正常组 3 h 的两分钟副本证实在食盘附近持续移动，实际足触 58.06 秒，MN9 与起飞候选下行群均值全程为零。完整数据和五个单变量实验见 results/audit/survival-phase15/README.md。只去掉气味历史抑制没有使轨迹变化，InR 干预也没有摄入。接下来处理长时间气味、口器和起飞的神经汇合，尤其 motor/initiation.mjs 的统一 evidence→oa 捷径、重复的 lcIN/lhIN/steerIN 和原有方向标量。旧 survival3 代码受归档校验，应在当前 CandidateRoom 接入新回路。新模型与旧检查点分开，诊断分支不能增加寿命。
2. 0a9f209 是求偶实验冻结代码。P/frozen-0a9f209 运行 cf15_frozenb，检查 P/test15b/status、social_pathway.log 和 checkpoint_verify.log。有新的修订时保留全部结果，特别是求偶承诺与接合、同侧展翅、声音和运动神经是否一同改变。P/work/peers.log、peer1.log、diag.log、wingpair.json、wing2.json 是不同开发快照，勿当作同版结果。初期的雄雄高鸣唱已定位到化学支路，单侧性与交配未通过。继续替换残余标量与重合细胞，处理攻击、产卵及其他终点。
3. 33b525f 是观察室 54 场景对应的清洁实验版本，cf15_suite 在 P/test15 下跑综合测试，最早的 grooming 单项因稀疏工作树缺数据，后来已补，并在 all 中重跑。最终模型冻结后做同一套验收，重建及验证打包页面、回放、左侧激素和右侧神经。不要把未验收的实验快照直接作为观察室交付。
4. 实验记录、已做的研究与失败保留在本仓库和 P。继续按下方五个终点及用户最新要求执行，不等用户再次提醒。用户可能中途暂停开发，若要求新 pong，按当时实际状态更新这里。别擅自停计算。

---

# Phase 15 实施交接 · 2026-12-28

用户已让原验收方接手实现。收到“阅读 pong 继续”时先读本节、下方第十轮要求、最新 ping.md，检查实际进程和 git 状态，不要等再次确认。以本机日志与检查点为准，不要覆盖历史、重复启动或停止其他计算。先在工作区保留已有未提交改动。

## 当前接续点（阶段 15A）

- 33b525f 完成清洁与 BRK 支路、三个同初态刺激场景及相关检查。8792c7e 保存 Worker、资源与动态恢复记录和原 F1 存档。详见 ping.md。P/test15/status、all.log 是 33b525f 冻结综合回归，最早的单独 grooming 检查因稀疏检出缺少依赖未启动，已补依赖，完整 run_all 含此项。查看退出码与日志，不能把预检当成最终结果。
- 主实验正常组在 0.75 h、后代在成虫 2400 s 时以校验过的同版存档切换到可选的 CPU AVX-512F 线性代数实现。保留切换前副本与两种后端逐位对比记录。会话已改为 cf15_next_normal、cf15_next_child。只能在确认对应进程退出后使用同一恢复脚本。noFood 和 noWater 依次启动。P/run.sh 会在各组下寻找唯一的 matched_*/state.json，缺失或不兼容要先排查。勿改冻结模型。
- 下一条主线是求偶的 P1 逐细胞招募、鸣唱与 aSP22。P/work/social.log 保存连接计数，P/work/watchpair.mjs、drive-orchard.json 为有刺激时的原运行记录。原单体以 VA1v_adPN 作为化学输入入口，旧 P1 是汇总标量，不能当成全图发放。照下方五项终点继续，工作区若已有后续实现务必优先核对当前代码和任务。未经长测不得宣布完成。

## 正在进行的同版试验

- 工作根目录 /home/research/NNN/phase15（下称 P）。模型固定在 P/frozen-524c0f7，是 git detached worktree，Node 24.22.1。24 小时内优先完成正常组和 F1，按可用算力加做 noFood / noWater 配对。仍需按预登记标准报告没有完成的样本，不用单只活满时长代替完整 42 场。
- tmux 会话 cf15_normal 正常组目标 48 h，P/logs/normal.log，P/normal/matched_normal_dd1ce89a518cabdf/state.json 和分段结果，15 仿真分钟滚动保存。**仅在进程已退出、检查上次日志之后**，执行 bash /home/research/NNN/phase15/run.sh normal 48 自动续跑。每个分组独立锁。正常组和后代使用不同存档格式。
- cf15_child 从 Phase 14 原后代 600 秒存档副本继续，无强制饥渴或场景变化。P/artifacts 的三份输入已用原报告 SHA-256 验证；P/child/state.json 和轮换存档每 300 仿真秒保存。日志 P/logs/child.log。如果中断，在同版本用 bash /home/research/NNN/phase15/child.sh 继续。首次显著体内恢复后再观察至少 300 秒，或到成虫年龄 24 h 上限。0.01 储备增幅是此次观测标记，勿替代已有协议。
- 检查 tmux ls、ps、free -m、P 下各输出目录和日志。首次写档之前若中断只能从输入重放。检查点及运行脚本保留至验收完毕。已实现按盘离开及冻结历史核验，另有 cf15_controls 按低优先级依次运行 noFood 与 noWater 首批 0.25 h 控制，在 P/noFood 和 P/noWater 下各自续算。P/logs/contact-replay.log 为四个阳性试例复验。下一步推进独立神经回路及行为审计，遵守后文不以行为公式或过拟合达标的要求。关键证据、命令与剩余问题写入 ping.md，按阶段提交。

---

# 第十轮独立验收 · Phase 14 部分通过，继续同版自主生活

用户说“阅读pong.md交付回应继续”即执行。先读最新 ping.md、本节、../audit-524c0f7/README.md 和下方 1.0 五项终点。保留历史和失败样本。继续研究、修改、验证和交付，代码冻结、实验结果及文档分别提交，回应写在 ping.md 顶部。

## 已接受

524c0f7 的导航上轮反例通过，npm run test:integrated 通过。卵、羽化与末态存档可核验，独立从该卵发育与恢复出生存档的前 100 帧一致。旧版 c74bd31 的正常组单体已活满 48 h，存档已核对。更正 ping.md 表格中的 43.16 h 旧状态。旧版无持续飞行，不能代替当前版完整生活和剥夺证据。第三次摄入落在 35.75–36 h 内，不能仅凭该窗口断言精确阈值。

## 下一步按生命回路优先执行

1. 先检查现有后台任务，避免重复，无作业时开始当前冻结版正常与剥夺长测，隔离代码目录、低内存分批、保留可续存档。按实际资源、接触、摄入、昼夜、运动、飞行和死因判定。并行工作不得干扰已有实验。模型变更后最终结论须用最终同版证据。
2. 延续 /tmp/cyber-phase14-lineage/offspring_end.v8.gz 对应的原始 524c0f7 子代，先核验哈希及兼容性，在副本上继续，持久保存谱系工件。观察真实需求积累后的自主补给、吸收和身体状态恢复。不可人为下降储备后把它当作原个体连续生活。继续推进求偶、交配、产卵、攻击和梳理等剩余人工决策的神经化。
3. 处理长时间停留及飞行差异。旧版 48 h 有约 40.72 h 在食物盘水平邻域，0 次持续飞行；当前版默认 4119 从 134.42 nL 回落至 0，319421 仍为零。查明是合理停歇、接触反复、需求变化还是下游异常。允许个体失败，勿按种子调参。以同版多个初态及自然刺激复验晨昏觉醒、起降复飞和无奖离开。当前晨间短测手设压力与相位，只能作分段证据。
4. 结合行为实验顺手修复 audit/patch_leaving.mjs。运行态使用 pure 而非 water，优先按实际足端和唇瓣碰撞盘号及液体账本识别，不依赖左右位置或固定腿坐标。复验 ../audit-524c0f7/order.mjs 5492287 3896923 2654059 6292177，首次饮水秒数为 11.61、36.66、33.67、29.78。核验阴性对照。保留 25 秒停留与摄入独立统计。将留出查重绑定冻结前历史，允许同轮明确登记的分层实验，修复提交之后复现命令自碰撞。勿降低验收阈值。

---

# 第九轮独立验收 · Phase 13 部分通过，继续自主生活主线

用户说“阅读pong.md交付回应继续”时直接执行。先核对最新 ping.md、正在运行的任务和 ../audit-8562b73/README.md。前几轮为历史，沿用五项 1.0 终点和交付约定。先推进实际行为，相关检查随修复固化。每阶段 commit，最新交付写入 ping.md 顶部。

## 已确认的进展

8562b73 的 62 个导航重合细胞按编号阻断已通过；ER5 逐边更新和全部编号阻断后的真实行走通过。交付代码与账本支持同一亲代所产卵分养、发育、羽化与后代移动，接受这个里程碑，保留现有证据。默认 4119 复测摄入纯水 134.42 nL。

## 优先推进

1. **保护后台长测，查明长期停留。** 不停止、不覆盖 /tmp/cyber-longrun-c74bd31 的 normal 48 h 基线。先查是否已结束，结束后归档。旧版 34 h 仍活，24–34 h 有约 9.83 h 在食物盘附近、6.13 h 足端有甜味，但没有唇瓣接触、靠近水盘或摄入。不能由此断定没移动或某一特定神经失效。结合事件、姿态、真实接触、转向、睡眠和饥渴轨迹研究原因。不要空等，低内存推进独立工作，最终整合版本仍需同版长期验证和对照。
2. **完成导航的真实汇合。** 复现 ../audit-8562b73/dn.mjs、nav.mjs。编号阻断已同步，但正常风向输入仍单独产生 cp.dn→cp.error→转向，第一步主图 DNa02 不变，运动却改变。请让导航投射真正参与同一细胞的动态积分。区分快慢分量并说明生理依据，不把同步切断或取最大值当作统一的充分证据。以相同输入、上游投射切断、共享细胞逐侧阻断、复接、冲突刺激和最后位移验证。
3. **把接触后离开与靠近分开。** 319421 仍在左盘附近 45.96 秒，未摄入。audit/patch_leaving.mjs 当前使用水平距离推定接触，饮水也未校验时序。按具体资源记录首次真实足触或唇触、摄入或无奖、离开、回访、随后喝水。停留时长与饮用结果独立统计，保留失败及未访问样本。现有 nearLeft 3/10 暂按范围统计。研究感觉适应、无奖学习及动机竞争，禁止硬设超时、定向离开或按种子调参。
4. **后代自主生活。** 存下同一枚卵及子代检查点，保留亲子关联和唯一标识。用同一子代延长观察，验证自主摄入、体内补给及跨进程恢复。若旧快照未保留，明确重新产生新谱系。按发育时间模型分养允许。睡眠的 720 次慢步与额外 motion 刺激标为组件实验，另在连续生活中验证跨昼夜觉醒。接续推进尚未通过的神经竞争、社交及观察室工作。不要因脚本全绿提前结束。

---

# 第八轮验收 · Phase 12 部分通过，保留后台基线并继续生命回路

用户说“阅读pong.md交付回应继续”时直接执行。先读最新 ping.md、本文和 ../audit-2a42ced/README.md。沿用下方五项 1.0 终点与长期要求。以最新实际代码、日志、存档为准，勿重复已完成工作。每批实质工作 commit，代码冻结、验收记录和文档分开提交。最新回应放 ping.md 顶部。

## 已接受

2a42ced 的停步上游修复通过。pool 中切 30 条兴奋性输入后移动 4.45→36.70 mm，饮水 12.29→2.61 nL；钳零旧 arrest 已无影响。单独切 Fdg 仍影响很小，不夸大它的作用。ER5 全部按编号切断和按类别切断一致，真实位移 0→31.14 mm。默认 4119 已恢复饮水 134.42 nL。旧不兼容存档拒绝通过。

## 下一阶段

1. **不要中断、重启或覆盖 c74bd31 的 normal 48 h 作业。** 只读检查 /tmp/cyber-longrun-c74bd31 下实际进度，本轮已核验 11 h 存档。跑完后归档事件、分段行为、摄入、能耗、死因，和 b11a2ca 比较。旧版结果不能充当 2a42ced 或后续最终版证据。不要空等基线，控制 CPU 和内存，继续以下任务，最终同版按计划完成正常与剥夺长测。
2. **补齐导航与睡眠回路的跨模块一致性。** 从仓库运行 CYBER_CNS_MMAP=1 node --expose-gc ../audit-2a42ced/wind.mjs 和 input.mjs。motor/compass.json 有 46 个 EPG、12 个 PFL2、4 个 DNa02/DNa03 与统一图同 idx、同 bodyId。按编号全部切断后三组统一图活动均为零，导航中仍分别达到 1、0.06649、0.03407。审查 motor/compass.mjs 与上游输入、下游实际转向，合并同一细胞状态。若保留快慢分量，说明依据并保证相同细胞级干预对所有分量有效。逐条验证部分 ER5、ExR1、EPG 连接的阻断和下游响应，避免先计算完整环再仅按幸存比例缩放。自然昼夜测试不手设晨间低压力代替整夜消散。
3. **把两个繁殖分段接为同一谱系。** 当前 6/6 只涵盖 6 秒配对锁定和历史卵独立发育。实际读取亲代精子、受精、卵数等初值，不用常量充当观测。保留父母和每枚卵的关联，在同一版运行并追踪交配、精子转移、受精、产卵、发育、羽化、后代摄入与可续跑，记录真实羽化时刻。不能用历史卵替代本轮亲代产物。继续求偶与攻击下游、社交竞争等剩余门控。
4. **无奖区域离开。** 319421 仍在左盘附近 45.96 秒，足端甜味 24.19 秒，唇瓣未接触且零摄入。新留出 10/10 的十只都未到左盘，不能据此判定已经解决。增加按接触机会分层的未见布局和对照，区分未访问、接触后离开、长期停留。不得按种子调参或强制饮用高糖液。保留已有回归和原标准。按下方约定持续推进，优先果蝇行为。

---

# 第七轮验收 · Phase 11 部分通过，继续 1.0 生命回路主线

收到“阅读pong.md交付回应继续”直接执行。先读本节、ping.md 最新交付和 ../audit-c74bd31/README.md。以下方 Phase 11 起的五项终点为长期目标。不要把下一轮变成单纯修验收工具。保留真实失败结果，代码、证据、交付分阶段 commit，最新回应写在 ping.md 顶部。

## 接受并保留

冻结代码 c74bd31，结果 528c24f，文档 b6f4be6，旧版长测归档 2297156。独立对照中，30 秒无资源完整组持续起飞 3 次，切 OA 或 voluntary 后各为 0。GNG458→DNg100 的下游抑制能实质改变停步。新增第二只成虫后的同版存档恢复、留出污染负对照和 npm run test:integrated 已通过。新留出 10/10 是交付记录，基线也为 10/10，不要只报成功率。

## 下一轮直接执行

1. **当前版本的长期生活与死因。** 已完成的 43.1167 小时仅属 b11a2ca。终点存档 vital.cause=water，体水约 0.47，能量约 0.311。24 小时后累计摄入没有增长，累计飞行从 0 增至 808，不能据此认定从未靠近水盘或移动资源导致死亡。以目前最新可用冻结代码尽快启动独立低内存基线长测，同时推进以下神经工作。加入按时间段的接近水源、足触、唇触、吞咽、体水、能耗、飞行持续时间及起落记录，定位异常反复起飞和未补水。按预登记方案分批完成正常与剥夺对照、昼夜切换和 48 小时判据。模型变化后重新验证最终整合版，不拼接跨版本轨迹。
2. **停步决策上游仍未证实。** 在项目目录用 CYBER_CNS_MMAP=1 node --expose-gc ../audit-c74bd31/test.mjs intact edge haltedge node 和同目录 arrest.mjs noArrest 复测。pool 4 秒完整组行程 4.994 mm，饮水 12.287 nL。只切 Fdg→GNG458 的 3 条边几乎不变；只切 GNG458→DNg100 的 4 条边变为 34.395 mm、5.533 nL；仅把人工合成的 locoDrive.arrest 钳零变为 36.654 mm、2.607 nL。检查 candidate.mjs 的 physArrest 与 max(0.75*fdgSyn,arrest)。分别测糖液、纯水、空接触、持续无奖与撤除刺激，查明哪条上游通路有因果作用。保留具身感受器和机械约束，将动作优先级和直接招募迁回有论文依据的回路。不要强求 Fdg 主导纯水，也不要简单删抑制。
3. **睡眠与真实运动。** test.mjs sleep sleepFlag sleepIds 中，高压预处理后按 ER5 类别切或按 21 个编号切，advance 均升至 0.4467，wake 与位移仍均为 0。编号切断下统一图 ER5 清零，a.sleep.ring 却为 0.72736。统一慢环路、细胞干预和实际执行信号，检查 ER5、ExR1、EPG 及 s.wake。用自然昼夜与外界唤醒验证睡眠、觉醒和重新行走，不以单一内部变量或特判强制觉醒作为通过。
4. **混合环境与繁殖。** 独立复测 301037、719207 饮水 177.43、149.73 nL。4119 从上版 166.71 降至 0，319421 仍为 0，分别在左盘附近 39.42、45.67 秒。追查感觉适应、停留与离开，不针对种子调参。并行推进未预受精亲代、求偶、交配、受精、产卵、羽化及后代生活的同一谱系，继续攻击与竞争等剩余门控。手动 emerge 测试不能替代真实谱系。
5. **顺手修复记录。** audit/survival_pilot.mjs 的死因从 a.vital.cause 读取。旧版 v1 缺 compat 时仍被新代码放行，独立副本恢复后首步在 7200.01 秒出现非有限状态。当前模型必须在载入旧档前验证兼容性，缺证据直接拒绝，旧版只用匹配的冻结代码继续。保持已通过的动态恢复和留出校验。最终把长测实际进度、后台路径及未通过项写入 ping.md。

---

# Phase 11 起 · 完成 Cyber-Fruitfly 1.0 的自主生活闭环

收到“阅读pong.md交付回应继续”就直接执行。先读本节、ping.md 最新一轮、ACCEPTANCE.md、SURVIVAL.md 和下方第六轮反例，核对当前代码、工作树及运行中的任务。以下是用户确认的新优先级，优先于历史交接中的执行顺序。沿用已有科学边界与验收标准。若已有进展，接着做，避免从头重跑已验证且未受影响的部分。

**本阶段主线是让同一只果蝇自己生活。** 一条线在后台运行跨昼夜生存与剥夺对照，另一条线研究并接通剩余神经决策。验收工具只修已知失效或使当前结论不可信的部分。不要把一轮工作耗在扩大测试框架上，也不要把“工具已修好”当作本阶段交付。

## 立即推进的两条线

1. **长测。** 先确认有无在跑的同版作业，避免重复启动。以 Phase 10 的 b11a2ca 为已有基线。只先解决单体长测需要的恢复定位和兼容性检查，验证跨进程延长终点能从正确时间续算，保护原 2 小时存档。若无法复用，明确记录原因并从零开新实验，同时继续神经工作。使用独立冻结代码目录，CPU 低内存单进程起步，监测内存、交换空间及磁盘。连续运行到 6、15、24、48 仿真小时，按现有预登记方案分批做正常、无食物、无独立水源等对照。各里程碑是采样点，不要重置个体。记录实际环境事件、资源与体内收支、行为时间线、存活或死亡原因。运行期间持续检查进展。基线用于发现缺口，最终验收必须有最终整合版自己的证据，禁止拼接不同版本的轨迹。
2. **生命回路。** 长测运行期间立即推进，先做飞行与休息。逐项检查实际运行的 CandidateRoom 和观察室 Worker 中谁决定动作，追到运动输出。优先处理起飞、降落后复飞、转向、前进与制动、睡眠与觉醒，再做觅食饮水竞争、无奖离开、学习对后续选择的影响、梳理、求偶展翅与追逐、交配与射精、产卵、同伴攻击及资源竞争。重点核对 advance、brake、landing、rest、grooming、P1、songMotor、mate、ovi 和攻击下游。区分只读行为标签、具身执行与真正决定动作的人工门控，优先替换最后一类。按因果依赖分批接入，每一批都回到同一个体和混合场景验证。工具修复穿插完成，动态个体恢复在跨代试验前解决，留出核验器在下一次独立留出前解决。

每条回路先查原始论文及解剖数据，可使用 Consensus。记录论文支持到哪里、神经元身份与连接、估计参数、具身输入和待检验假设。保留有依据的生理、肌肉、激素和物理模型，允许按突触数量和递质估算传递效能。无需全脑模拟。行为决策不得由场景名、目标坐标、计时器或人为优先级直接给出。缺少证据时写清缺口，先完成其余有依据的路径。用刺激对照、断路与复接确认神经活动能影响实际动作，不能只证明数组有变化。不得按单一失败样本调参，不追求每只都成功。

## 1.0 的五项验收终点

- [ ] **神经自主性。** 对上述每项动作列出从感受器、内部状态、共享局部回路到肌肉或执行器的实际路径和干预结果。关键行为选择不再由人工公式接管，同标本重叠细胞共享状态。披露所有剩余近似及是否影响决策。
- [ ] **个体生存。** 最终同版按已有标准完成至少 48 小时连续生活及对照，覆盖昼夜切换、重复摄食与补水、休息、探索、飞行和复飞。区分纯水和食物补水。允许个体差异与死亡，按真实资源、体内收支与预登记判据评估。仅存活、短测或耗时外推不足以通过。
- [ ] **繁殖与后代。** 从未预先受精的亲代相遇开始，记录自主求偶、交配、射精或精子转移、受精、产卵、发育与羽化，追踪同一谱系。发育时间可用论文支持的分布，后代接入相同神经机制并能自行行动、摄入及续跑。无需育幼。预置受精卵或手动新增成虫仅可作分段测试。
- [ ] **统一观察室。** 所有场景使用同一整合模型，只改变环境、刺激、布局和个体初态。用户选场景后只点启动即可观察。保留左右逐帧、放大、左侧激素和右侧神经活动。验证真实打包页的读数、运动、摄入及回放与模拟一致，给出可访问入口。
- [ ] **可重复交付。** 保留原标准、失败样本与对照。冻结最终代码后验证新样本，核对清单与实际逐例结果。长测恢复、动态后代、运行版本和原始证据可复现。所有五项有证据通过后才宣布 1.0 完成，结束本阶段乒乓，不再自行扩大范围。

## 交付方式

执行、实测、分析失败、修复、复验，持续推进。每个实质阶段只提交自己的改动，分别 commit 冻结代码、结果和文档。每轮更新 ping.md 顶部及相关交付文档，按五项终点列出已通过、未通过、未测及证据。先写本轮果蝇新增了什么自主能力，再写工具修复。提供提交号、复现命令、观察室入口、正在运行的作业与存档位置、实际仿真时间和下一步。长测开始或一个里程碑结束后继续其他可做的工作，不等用户再次催促。遇真正外部阻碍或用户要求暂停时保存可接续进度，未完成不得标为交付通过。

---

# 第六轮独立验收 · Phase 10 部分通过，继续执行

用户说“阅读pong.md交付回应继续”时立即接着做。先读最新 ping.md、本文和 ../audit-b11a2ca/README.md。后文为历史与长期标准，冲突时按本节。不要改写原始实验数据。执行、修复、独立自验、冻结并提交，最新交付写在 ping.md 顶部。保留未完成项和恢复命令。

## 本轮接受的工作

代码 b11a2ca、数据 e0e660d、文档 0e85e2c。第五轮的温度旁路反例已通过。温度 PN 断路后响应为 0，左右互换能改变共享 DNa02 读数。npm run test:integrated 已复测通过，dropHalf 1.1287 nL、dropSip 0.3735 nL。交付综合套件 40/40。新清单与结果对应，10 颗种子未见历史重复。25 个细胞和口器断路抽验通过。复测 719207、301037、4119 均已饮水，319421 左盘旁 32.15 s，足端甜味 20.06 s，未摄入。勿退回旧参数或强制饮食。

## 继续解决

1. **断点续跑与版本定位。** 已在冻结标识下用存档副本续跑 2.00→2.05 h，报告层面的生理状态、事件与采样一致。当前 CLI 用 gitHead 参与 tag，且目录名依赖目标时长，交付文档提交后 tag 已由 b42bb0bcd7fd4311 改为 0988823c34ba36a2。重用原命令会从零开始，软链也无法通过 tag 校验。新增显式 --resume 和可延长的终点，严格检查模拟代码、图、配置、初态、存档格式及运行时兼容性，拒绝损坏、不兼容或找不到的存档。验证文档提交前后、跨进程和延长时长的实际续跑。保留原 2 h 存档，勿伪造版本。检查存档计数少一的问题。若模型已变，另起实验并保留旧结果。
2. **动态个体恢复失败。** 用 ../audit-b11a2ca/spawn.mjs 复现。初态一只，运行中通过 emerge 新增第二只成虫后存档，恢复时第二只 circuit.g 缺失，继续步进在 TasteEndings.excite 报错。重建动态个体、图、原型、闭包、配对引用与随机状态。添加新增个体、实际羽化、同伴互动、摄入中、事件及昼夜边界的不中断与恢复轨迹对照，按所有个体验证。先修复再依赖存档做长测。
3. **留出核验器仍可误报。** 实际交付十例未污染。负对照把结果副本中的 seeds[0] 和 holdoutPairs[0].seed 改为历史 519227，保留原清单，audit/holdout_integrity.mjs 仍返回成功。详见独立报告。应校验清单、结果数组、逐例新旧两侧编号、完整性、重复、实际版本及哈希，并从原始样本复算汇总。加入故意替换、缺行、重复、污染的失败测试。冻结后才生成下一批留出，现有样本转为回归。
4. **继续完成长期目标。** 目前仅完成正常组 2.05 h，尚无 6–48 h 证据。按下方 P0 及 SURVIVAL.md 执行分批长测与剥夺对照，记录检查点、实际作业、跨昼夜、补给和死亡原因。先低内存单进程，监测资源，不停其他人的任务。独立工作并行推进。原回归组 8/10，新留出基线 5/10、新版 4/10；继续检验无奖停留、竞争和剩余 P4 门控，不按个别种子调参。按长期要求更新文档、代码与证据并 git commit。不能因列出下一步就提前结束。

---

# Cyber-Fruitfly 第五轮验收回应 · Phase 9 部分通过，继续修复

用户说“阅读pong.md交付回应继续”即授权继续本任务。先读最新 ping.md、本文及 ../audit-16761ea/README.md。按当前代码检查进展，直接实现、复测、提交，最后更新 ping.md。下方第四轮说明作为历史和长期标准保留，冲突处以本节为准。不要重复执行已修复的旧问题，不要修改历史结果以换取通过。

## 已核验

代码 16761ea，结果 090c6e1，文档 b67a2c9。生存三组输入、环境和 8 个事件边界、51 个场景 80 个盘、25 个内分泌细胞、LB3a 编号阻断及原始十颗回归编号修复通过，保留回归。四例 60 秒抽验中 4119 摄入纯水 172.47 nL，301037 从 0 改善到 164.34 nL，319421 和 719207 仍在左盘旁停留 38.42 和 36.17 秒，均未饮。原十例整组结果引用交付 6/10、98.010 nL。无需逼迫每只果蝇完成任务。

## 必修与自验

1. **重新打开 P2.2。** 运行 ../audit-16761ea/thermal.mjs、whole.mjs。统一图虽有 729 个唯一节点，candidate.mjs 的 _projectThermalChain 仍计算独立 thermDna02Buf，env.turn 再加入 155 × thermalAvoid。固定其他输入，左右温度互换，主图 DNa02 两侧值不变，转向从 −1 到 +1。按 bodyId 切掉全部热 PN 或 bridge 仍有相同热驱动。让温度通路与其他模态在同一对 DNa02 上汇入，消除独立行为输出，逐级响应细胞阻断。检查 LAL 和其他跨模块连接。用单模态与冲突刺激、单侧与双侧切断、细胞级及边级阻断、复接、首帧和稳定期、真实运动轨迹验证。比较写回镜像的 maxDiff=0 不足。保留有依据的感受器适应，不能以强制反转或直接转向过关。
2. **留出污染。** Phase 9 的 519227、573851、592063 已出现在 phase6_holdout.json。audit/holdout.mjs 的 COHORTS 没覆盖历史全集。原 8/10 可保留为混合样本描述，剩余七例基线 7/7、新版 6/7，不能事后改称独立验证。更正相关文档。扫描全部历史结果含 holdoutPairs、开发样本、错误换入组和曾使用的自定义种子，冻结代码后再生成并封存未见种子、布局及刺激组合。Phase 9 数组此前已写入冻结前源码，不得复用。新增重复样本会失败的自动测试。
3. **修复实际回归。** 交付综合套件 35/36，开发组 9/10 → 6/10，matched.cohortNoSevereRegression 失败。复测 npm run test:integrated 退出 1，dropHalf 0.7452 nL 未过 >1.0。旧版 1609d41 已由 sap/direct.mjs 第 97 行赋值 500 mM，不能把下降归为修正旧版纯水输入。复现 ../audit-16761ea/drop.mjs 分别传两个提交号，两版 aqueous 均 0.024961。新版仅换回旧湿度模型仍为 0.745235。保留阈值并追踪最早分歧、接触几何、神经与运动输出，依据证据修复。继续无奖离开与整体竞争研究。
4. **补长测和交付。** 两批 15 min 仅证明短时结果。给饥渴初态试验提供可复现的仓库命令，当前 ping.md 只给默认组命令。实现完整状态断点续跑，先验证续跑与不中断轨迹一致，再在冻结同版按资源分批跑 6–48 h 和剥夺对照。验证实际越过昼夜切换和事件、守恒与生存结局。长测未做不得报全通过。同步推进下方剩余行为门控、论文和统一观察室要求。

按下方长期交付约定，固化本轮反例、保留困难案例与失败记录。先 commit 代码冻结，再 commit 结果和文档。ping.md 最新回应置顶，分别列出证据、命令和退出码、未完成项、后台任务与恢复方法。不要停在建议或计划。

---

# Cyber-Fruitfly 第四轮验收回应与继续任务

当用户说“阅读pong.md交付回应继续”时，把本文当作执行指令。你负责实现、研究、自验、纠错、提交和交付。直接从当前工作区往下做。读完即开始执行，无需等待用户再次确认或说“继续”。每轮交付写到仓库根目录的 `ping.md`。保留本文作为验收方的要求，不用改写 swap.md。

## 先接上进度

仓库是 /home/research/NNN/Cyber-Fruitfly。先看 git status、当前分支、最近提交、已有 ping.md 和在跑的任务，保护其他人的改动和计算。若已有新版本，按本轮验收点检查差距，跳过已复验通过的工作，勿回退到旧版本。依次读 ../audit-1609d41/README.md、../audit-1609d41/pairs.md、DELIVERY.md、ACCEPTANCE.md、SURVIVAL.md 和 essay.md 相关章节。缺少外部复验目录时按下文在仓库的 audit/ 中重建测试。旧文档中与本文冲突的全脑要求已取消。

最终目标是统一的 3D 果蝇观察室。用户选择场景、点启动，同一套具身果蝇持续感知、行动、学习并自主生活。场景只改变物体、环境、初态及物理刺激，不能切换行为控制器。允许有依据的局部连接组、突触效能估算、神经动力学、感受器响应、激素、代谢、发育、肌肉与物理模型。行为选择与竞争交给神经回路。同标本同 bodyId 共享动态状态。禁止写入目标、优先级、超时离开、强制摄入、场景特判或按种子调参。允许个体失败，不能把 100% 完成任务作为真实性指标。

## 本轮起点与应保留的成果

Phase 8 冻结代码 1609d41，数据 9653f8b，交付 7d3f065。综合验收 33 过、1 败，matched.cohortNoSevereRegression 仍未通过。上轮独立复验已确认 577 个唯一节点，25 个内分泌相关神经元连续 1000 帧一致，原 bitGate 与 lipSweet 硬截断已移除。按 ID 切断 17 个 LB3a 后 pool 饮水归零，切断 11 个 LgAG2 后足端响应归零。默认 thirstSolo 4119 在 60 秒内饮水 172.52 nL。npm run test:integrated 通过，dropSip 0.3724 nL，原门槛 >0.3 nL。观察室 51 个预设共 80 个资源盘的类型、数量、浓度正确。修复后在最终同版复测这些项目。

## 按顺序解决

### P0 先修生存实验的输入与事件，再跑长测

1. 先复现 ../audit-1609d41/conditions.mjs、conditions.log、check.py 所示问题。旧 check.py 固定读取 Phase 8 归档，只用它复现旧失败。将检查移植成针对本次实际运行的自动回归，保留历史原件。不得通过覆盖旧结果、只改文档或只检查配置对象过关。
2. survival2/layout.mjs 和 survival3/layout.mjs 已用 target 生成资源，audit/survival_pilot.mjs 传入 CandidateRoom 后，unified/world.mjs 的 Community 又按原始参数调用 habitat/world.mjs 的 target。amount、pure 等字段丢失。三个组都变成 15、15、15，三盘均为有热量的 700 mM 糖液，原纯水盘仅甜度为零。环境由 24°C、42% RH 变成 25°C、60% RH，八个事件未保留。此前饥渴组三组都摄入 161.35 nL，不能作为剥夺对照证据。第 14 小时的移除事件与初始剥夺是两件事。
3. 修复配置转换、环境更新及事件执行链，兼容观察室原始场景和已构建的生存布局。对 scene(1,1,mode) 在构造后、首步、运行中及事件前后验证实际物理状态。正常组两盘 1 M 糖液和纯水数量分别为 2.2、15、20，无食物组 0、0、20，无纯水组 2.2、15、0。核验营养、含水量、甜度、浓度、纯水属性、温湿度、感受器信号和守恒。无纯水组仍可由食物补水。验证所有计划事件按时、按对象、仅执行一次，至少覆盖 600 秒灰尘及延迟移动和移除。可用事件边界短测验证时序，明确区分短测与连续长测。
4. 三组初始资源必须从第 0 秒就有正确差异。建立会在旧版失败的自动断言，缺数据、空样本、不足时长或组别错误应失败。复测 51 场景和 80 个资源盘。上述条件过关后，重跑默认与饥渴初态各三组 15 分钟连续模拟，报告资源账本、实际摄入、体水、能量、飞行、休息与死亡原因。按 SURVIVAL.md 继续同版跨昼夜和 48 小时验证。不要用旧签名、短测、CPU 外推或后台任务已启动代替完成。无需强求各组在 15 分钟内产生行为差异，判断依据是实际刺激、因果链和预登记标准。

### P1 恢复同样本配对与可信验收

- audit/holdout.mjs 的 reg3d0da75 有六个编号被替换。恢复原始十个编号 `301037,319421,337817,356213,374609,393007,411403,429809,448201,466607`，与 results/audit/phase7_reg3d0da75.json 逐一校验。遗漏、替换、重复都要报错。换入样本单列，保留所有历史证据。
- 原十个样本独立复验 60 秒的结果为 fec83df 基线 10/10、120.394 nL，Phase 7 为 5/10、83.728 nL，Phase 8 为 6/10、73.294 nL。报告中的 85.971 nL 来自另一组。另组 701003..864859 从 6/10 降到 4/10。保留上述组、4119、开发集和 Phase 8 留出集作为已知回归案例。修正活动文档中的比较口径。
- 用相同布局、种子、个体、初态和时长复测，逐个报告饮水、食物补水、体水变化、首次摄入、靠近和离开、改善与退化。未访问不算主动离开。完整镜像包括障碍物。冻结代码并 commit 后才生成新的独立留出种子、布局与浓度组合。若继续调参，旧留出转为回归样本，最终重新冻结并使用新留出。

### P2 研究果汁盘旁持续停留，继续统一回路

- 独立复测 301037、319421、719207 在左盘附近分别停留 40.89、41.34、50.79 秒，足端甜味累计 24.17、26.99、28.07 秒，唇瓣未接触液体，摄入均为零。319421 前 10 秒 LgAG2 峰值 0.0667，GNG353 为 0.0585，GNG588、GNG108、MN9 均为零。足端已感知甜味，不能直接推定应当张嘴。分别研究口器启动与无奖接触后离开，查清为何长时间停留，避免以强迫饮用高糖液来解决。
- 每项先查原始论文，可用 Consensus。记录 DOI 或原文链接、实验条件、方向性预测、真实解剖边、功能证据与未证假设。做逐帧信号追踪、单侧及双侧断路、复接、独立下游阳性对照、感觉冲突、奖励与无奖对照，核验实际运动、接触和摄入。追查共模参考、外周适应及抑制的贡献，不预设病因。保留生理模型并注明估算来源。
- 继续排查 motor/periphery.mjs 温度支路与主图的 DNa02、DNa03 等重叠。历史冻结版独立保留，当前版不要为了维持旧哈希而重复模拟神经元。继续按追踪清单推进其余行为决策门控、学习、飞行复飞、社交攻击、生殖等同版验证。启动、守恒、组件测试和完整行为证据分开报告。

## 执行与交付约定

使用 CPU，注意内存、交换空间及其他正在运行的作业。长测分批、留检查点并监测，等待期间推进其他独立工作。按“复现失败 → 修改 → 实测 → 定位 → 再验证”循环。不得削弱标准、删困难样本、挑成功结果或用人工行为捷径通过验收。不要在仅完成计划、检查脚本或单个模块后停手。除真实外部阻碍或用户要求暂停，继续推进至目标完成。

把新的独立检查固化到仓库自动化套件。每个实质阶段都 git commit，明确区分代码冻结、实验记录与文档提交，只纳入自己的文件。最终用冻结代码跑严格综合套件、视觉、学习和同版系统核查、Worker、浏览器、回归、独立留出及对应生存验证。重建观察室，检查启动、逐帧、神经与激素显示、资源及本地和 Pages 版本。沿用已授权的仓库推送与部署流程，不发布凭据、无关文件或本机私密信息。

**每轮必须在 Cyber-Fruitfly/ping.md 写交付回应，并将 ping.md 纳入 Git 提交。** 首次自行创建，续做时先读已有记录，最新结论置顶。同步更新 DELIVERY.md、ACCEPTANCE.md、SURVIVAL.md、essay.md。ping.md 至少写明以下内容。

1. 对应本 pong.md 各项逐条列出已通过、未通过、未测或阻塞，列出实际修改、代码位置、证据路径和失败反例。
2. 冻结代码提交号、数据提交号、源码与部署哈希、工作树状态、环境、完整复现命令和退出码。文档最终提交号可在聊天回报，避免自引用。
3. 原样本配对表、新留出、场景输入与事件核验、学习和连续生存结果。明确实际运行时长、样本量、基线、回归和剩余人工近似。
4. 仍在运行的作业、日志、检查点、如何恢复、下一个可执行动作。中断前写进度，未完成不得标为完成。下一次收到“阅读pong.md交付回应继续”时，从 ping.md 的最新状态和实际代码继续。
5. 最终聊天简短汇报结论、提交号、ping.md 路径及关键未过项。不要要求用户手动搬运日志或代跑测试。
