# 最终交付的验收单

[能力清单与历史记录](SURVIVAL.md) · [回路依据](essay.md) · [文献索引](results/world/references.md)

交付物是一个极简 3D 观察室：选场景，按一次启动，看它自己生活。所有场景共用一个控制器。`SURVIVAL.md` 记录 21 项必需能力和 3 项繁殖目标各自什么时候、在哪个身体上达到过。**这份文件只回答一个问题：把这些成绩放到要交付的那一版里，现在能说什么。**

## 验收规则

1. **同一配置**。一次验收里所有行为必须出自同一个控制器、同一份连接表、同一套身体参数。为某一项切换到最有利的版本，这一项就不算通过。
2. **不得跨版本拼接**。下表「来源版本」不同的两行，不能合起来说成「同一只果蝇都做到了」。
3. **行为只从姿态和实际结果观测**，不能反过来发指令。台架刺激、断路和复接的结果与自然行为分开记录。
4. **保留反例**。失败、未触发、提前死亡和异常持续放电都要留在表内，不换样本。
5. 每个数字标出处，并取自原始结果文件而不是摘要。本文整理时发现 `SURVIVAL.md` 的 D3 行把学习的「消退后 8/16」写错了：[memory.md](results/habitat/memory.md) 的 8/16 属于冻结可塑性、无糖、随机配对和切断记忆读出四个对照，完整组的消退列是偏航 −0.130 rad。历史清单未改，本文按原表记。

## 一、交付要覆盖的行为

「交付版」指统一多感官观察室（`docs/central.html`，49 初态，165,122 颗 MaleCNS 共用一套膜电位，`results/unified/central/`）。

| 行为 | 见过的最好证据 | 来源版本与时长 | 交付版现状 |
|---|---|---|---|
| 主动离地 | 明期 3,290 次、4.57 次/小时 | 第三批跨昼夜身体，42 场 × 48 h（[README](results/survival3/README.md)） | 未见。最长窗口 0.8 秒，不足以判断 |
| 持续飞行 | 明期 81 次完整循环（五秒净空＋伸足＋减速＋承重＋复飞） | 同上 | 同上 |
| 着陆后复飞 | 明期 2,983 次，暗期 56 次 | 同上 | 同上 |
| 暗期完整循环 | **0 次（三个场地都是 0）** | 同上 | 未测 |
| 避障 | 全程无碰撞并绕过后吞咽：完整组 **2/16**，遮墙组 1/16，**旧版 7/16**；碰撞 13/16 对 9/16 | 关节模型，48 场移动墙（[phases](results/life/phases.md)） | 未测 |
| 绕墙觅食 | 墙后取食 4/4，**墙后场次飞行 0/4**，全程在地面 | 39 场景合并观察室，44 场 × 60 秒（[LIVING](results/unified/radial/LIVING.md)） | 未测 |
| 低储能后复飞 | 开阔地复飞 4/4；饱足时曾离地 0/4 | 同上 | 未测 |
| 独立饮水 | 缺水独处 3/4 实际饮用，有同伴时降到 1/4 | 同上 | **0 nL**（见第二节） |
| 两昼夜重复饮水 | 30 只中 14 只达到两轮，16 只只有一轮 | 第三批跨昼夜身体（[BALANCE](results/survival3/BALANCE.md)） | 未测 |
| 换源再取食 | 三个种子的近端 90 nL 都在 16.13 秒耗尽，远端咽下分别确认于 18.28、21.19、28.56 秒，3/3 | 旧长时模式，9 场 × 1 小时（[refeed](results/habitat/refeed.md)） | 未测 |
| 学习 | 完整组获得后 16/16 朝原侧、反转后 15/16 朝新侧；冻结可塑性、无糖、随机配对、切断记忆读出四个对照都落在 8/16–9/16 的随机水平 | 简化身体，8 种子 × 2 奖赏顺序 × 50.02 秒（[memory](results/habitat/memory.md)） | 未测 |
| 休息与唤醒 | 移相、反弹、唤醒刺激可区分睡眠与静止 | 关节小室（[sleep](results/life/sleep.json)） | 未测 |
| 同伴竞争 | 四只同场 4/4 分到食水 | 关节与简化身体（[competition](results/habitat/competition.md)） | 88 组双雄醋味试验**无扑击**，pC1 零放电 |
| 求偶与接合 | 完整组 8/8 在同一场有接近、鸣唱、抓握与接合 | 繁殖版，32 场短时双体（[courtship](results/reproduction/courtship.md)） | 未测 |
| 精子转移 | 接合 1,302.57 秒，转入 4,000 个模型精子 | 体表接触版，75 分钟（[held-pair](results/reproduction/held-pair.md)） | 未测 |
| 受精产卵 | 第 2,884.83 秒受精，第 3,675.07 秒落卵 | 繁殖版，指定初态 | 未测 |
| 后代出现 | 分养羽化，子代 30 秒内吞入果汁 5.11 nL、离地 0 次 | 体表接触版（[LIFE](results/unified/contact/LIFE.md)） | 未测 |

没有任何一版同时覆盖这 17 行。覆盖最广的是体表接触版的 75 分钟记录：那一对成虫都活到最后，完成接合、精子转移和一枚受精卵，但**摄入果汁 0 nL、独立饮水 0 nL、离地 0 次**。

## 二、交付版目前实测到什么

| 项目 | 数值 | 出处 |
|---|---|---|
| 初态 | 49 个，67 只成虫 | [COMMON.md](results/unified/central/COMMON.md) |
| 窗口长度 | 8 个初态各 800 ms，41 个各 40 ms | 同上 |
| 放电 | 513,948 次，其中感器 512,819 次 | [releases.json](results/unified/central/releases.json) |
| **运动端放电** | **0** | 同上 |
| 取食、饮水、取液 | 全为 0 | 同上 |
| 浏览器验收 | 通过：49 场景、口器、逐帧回看一致、神经图选点/旋转/缩放/复位、手机版、换个体 | [worker.json](results/unified/central/worker.json) |
| Worker 一致性 | 49 初态 804 帧逐帧及倒放，三条加载路径结果相同 | 同上 |

**交付版已验证的是实现一致性，不是自主生活。** 800 ms 内不出现取食或起飞并不构成失败，但也不构成通过——这些行为在这一版还没有被测过。

## 三、已经构成缺口的三项

窗口足够长、结果明确为未通过的：

1. **全图吞不下液滴。** 同一滴 0.5 µL 糖、同一物理初态、4.5 秒自由活动：549 颗局部图吞下 0.61081 nL；完整 165,122 颗图只抽入 0.01681 nL，**未吞下**，末次味觉输入后仍有 78,654 次发放。按总传入衰减可压掉持续发放，但 MN9 随即完全沉默。[WHOLE.md](results/unified/meniscus/WHOLE.md)
2. **足部甜味不启动伸吻。** 平盘 4.5 秒自由活动，4 种布置 × 4 个起点共 16 场：足端尝到糖的 12 个起点，没有一个靠这条回路让唇瓣碰到平盘，甜味图 MN9 全为 0、新摄入 0 nL；同一批起点用先前的连续模型驱动时有 12 场吃到、合计 161.19 nL。去掉 GNG143→GNG108、去掉 LgAG2 输出和完整复接都不改变这个结果。高液滴碰唇可以绕过这一步，不能当作足部回路的通过证据。[LIVING.md](results/unified/sap/LIVING.md)
3. **水不驱动 MN9。** 按原始时间结构重放：水共 70 组，Usnea、Phantom 分别有 49、53 组出现脉冲，**MN9 和 MN7 为 0 组**；同一套条件下蔗糖共 60 组，MN9、MN7 都是 60 组。原时序改变了感器与中继放电，没有让 MN9 对水开始放电；面积修正也没有消除这个缺口。[TIMING.md](results/unified/dew/TIMING.md) · [calibre](results/unified/calibre/README.md)

已排除的解释：不是缺某一条解剖直连。GNG654 两颗在雌雄两只动物中都直达 MN4a/4b/6/9/8，200 ms 内双侧各 32 次人工脉冲只把 MN9 抬到 4.37 mV，阈值 7 mV，运动端零放电（[labial](results/unified/labial/README.md)）；苦味与刚毛、多巴胺折数、醋味经蘑菇体三条通路各自的台架试验里，口器与唇瓣运动端同样零放电（[inhibition](results/unified/inhibition/README.md) · [dopa](results/unified/dopa/README.md) · [mushroom](results/unified/mushroom/COMBINED.md)）。缺的是把感觉抬过阈值的那一段增益或中继，不是连接。

## 四、必须分开记录的量

这些分项已在代码中实现，验收时逐项读取，不合并计数。

- **飞行**：主动离地 `starts`、着陆 `touch`、伸足 `extension`、减速 `slowing`、两项兼有 `safe`、落地前 600 ms 末段复核 `recent`、复飞 `reflight`、同一次起落的完整循环 `cycle`、碰撞强度 `impact`。见 `survival3/report.mjs`。
- **摄入**：接触液面 `touch`、液流 `flow`、取液 `drawn`、首次与其后 `initial`/`later`、真正吞下 `swallowed`、感觉失去后仍吞 `after`、分液源 `sugar`/`water`、最近距离 `maxGap`。见 `labella/ledger.mjs`。
- 吸收与激素变化另行记账，不并入摄入量。

## 五、要通过验收还得做什么

按依赖顺序：

1. 补「唇瓣有糖时再加候选传入」的条件。Yu 等补充图 S6b 说明只给水时激活 sd-L 不引起伸吻，需要糖刺激与激活同时存在；现有三个液滴开场唇瓣都没有糖味输入，这个条件还没测过。
2. 解决第三节第 1 项：在不按场景切换的前提下，找到既不压死 MN9、又不产生刺激后过强持续发放的处理，并报告它对其他行为的代价。
3. 把交付版的窗口从 0.8 秒拉长到能看到一次完整取食（参照全图 4.5 秒与旧版 60 秒）。在这之前，第一节「交付版现状」栏的「未测」不能改写成任何结论。
4. 逐项重测第一节的 16 行，全部在同一配置下，保留未触发和失败。
5. 只有第一节全部在同一配置下通过，才可以说它**在已验证的环境和时长内能自主生活**。野外生存、完整复现生物脑和种群延续需要另外的证据。

## 六、复核命令

```bash
node survival3/trial.mjs --check                  # 42 个冻结初态
node survival3/report.mjs --complete --check      # 生活与飞行分项
node survival3/balance.mjs --complete --check     # 水分与能量收支
node tools/central_check.mjs                      # 交付版 Worker 一致性
python3 tools/central_release.py --check          # 49 初态记录
python3 tools/meniscus_full.py --check            # 全图与局部图对照
node labial/probe.mjs --check                     # 45 组隔离刺激
node labial/probe.mjs --live --check              # 带身体的 60 组
node inhibition/assay.mjs --check                 # 苦味与刚毛 588 组
node dopa/paired.mjs --check                      # 多巴胺折数 280 组
node mushroom/paired.mjs --check                  # 双雄醋味 88 组
python3 tools/reference_index.py --check          # 文献索引
```
