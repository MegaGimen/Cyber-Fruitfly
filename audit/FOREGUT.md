# 前肠、嗉囊入口与吸收的分区验证

## 先区分可观测量

- [Cui 等正式论文](https://www.nature.com/articles/s41586-026-11315-8)图 2、4、5 和扩展图 10 是本次参照。早期[预印本](https://pmc.ncbi.nlm.nih.gov/articles/PMC11398398/)把前肠 Gr43a 的响应时长与糖浓度相关联。正式版[补表 1](https://www.nature.com/articles/s41586-026-11315-8#MOESM2)中图 2e、2f 的四组样本量为 9、10、8 和 9，方差分析 p 值为 0.9803、0.163。未检出显著差异，不等于四组相同。图 2h、2i 也没有检出显著差异。不能强加前肠高糖响应持续时间更长，或把无热量甜味剂的前肠响应规定为零。
- 图 4h 中，下游 CEM 抑制的持续时间在约 1 M 和约 100 mM 蔗糖之间有显著差异，在饥饿和饱食条件下分别比较均为校正后 p 小于 0.0001。图 4g 中饥饿两组峰值差异不显著，饱食两组则有差异。图 4k 还区分了蔗糖、果糖及三氯蔗糖。扩展图 10 比较食管和嗉囊管中的食物流动。细胞钙信号、肌肉直径、食物荧光和实际体积四者分开处理。
- [作者分析代码和实例](https://github.com/Nilayyapici/Cui_et_al/tree/2fa8bd599cb63961caa25802da48547148f6b102)有图 2d 饥饿高糖组 9 只、图 1a 的 6 组光刺激记录及图 5b 的 5 组食物流动。采用作者标注的首段吞咽和实际光刺激，查看分动物的响应和中断条件。不能用该单一饮食组估计浓度曲线。作者的[完整发布目录](https://doi.org/10.5281/zenodo.23027595)与原始显微影像也应区分。
- [Yapici 等图 6](https://doi.org/10.1016/j.cell.2016.02.061)的饥饿组 20 nL 小滴可作等量物质试验的参照。蔗糖引发的 IN1 反应受营养状态和浓度影响。模型内每秒事件数、均一化膜状态不与显微镜荧光直接等同。

## 在看到模拟结果前固定判据

1. 先重算上述公开实例。按动物区分，给出提取范围、标注、缺失和敏感性。曾用作模型参数的资料不能再当独立验证。光刺激只可做隔离干预。正常个体不接收任何摄入或起停命令。
2. 对 0、100、500、1000 mM 和无热量甜液，分别记录口腔液量、糖物质的量、实际吞咽、到达食管、进入嗉囊、离开嗉囊、吸收、排出。入口液体没有离开嘴前，不得刺激前肠。混合、追水、接触中断和存档恢复后仍需守恒。无热量甜液的具体分子身份未知，不算作真实蔗糖。单独改变液体所含热量不等于切断甜味。
3. 沿用 [v783 提取](../endocrine/extract_feeding.py)的 17 个第 6 组传入、4 个 IN1 和 6 个 CEM。图谱只有候选身份，未将所有 17 颗鉴定成 Gr43a。IN1 到 CEM 的 24 对投射有 1052 个接触，4 个咽味细胞到 IN1 有 21 个接触。检查原始传入、IN1、CEM 和再接入。在无额外证据时不虚构肠壁感受器对进食的抑制性直连。不以液体种类、是否饿、摄入量、性别或时间决定开口、闭口或逃离。
4. 独立比较相同时程的 20 nL 液体、保留肌肉泵送的约束组和自由取水、取食，分别检查峰值与半峰持续时间。先记录 10 秒窗口，再记录完整段。半峰指标按下游自身变化计算，不以摄入量推断神经反应。高低糖差异应进入下游，IN1 断路应削弱进入嗉囊的量，强制激活 CEM 应抑制进入，解除后恢复。若仍无差异或方向相反，保留失败。验证时保留旧液压和分区对照，不能根据终点调整饥饿阈值。
5. 液体排空的最小条件是任何时刻还在嗉囊内的水都不能已被中肠吸收。计入直接通过的部分，嗉囊、肠道和身体的库存之和应与实取液体相符。原体水、能量、资源账仍逐步检查。研究给出 [P5 收缩次数](https://doi.org/10.1371/journal.pone.0174172)，单次流量未知。不得把每分钟次数、染色等级或行为成败直接用作排空量。

## 逐动物重算

[重算程序](../tools/enteric_examples.py)核对了[固定提交](https://github.com/Nilayyapici/Cui_et_al/tree/2fa8bd599cb63961caa25802da48547148f6b102/Example_data)的每份输入文件，保存[逐例结果与校验值](foregut_reference.json)。本地另核对了正式版补表 1 原文件 SHA-256 `11ff28a15d077e75aff34ffb782dae7f85b2b34eb613fe937291ab6e72e7db1b`。完整源数据下载端此轮未返回工作簿，因此只从作者 Git 仓库的公开示例做独立分析。

- 图 2d 采用首段行为时间标记，按分钟和秒解析。用摄入前 10 秒未扣背景的区域信号作基线，以秒分箱，前 50 秒均值加 3 倍样本标准差为响应界限。九只前肠标记中每只至少有一处响应，43 个区域中 21 个过线，降为两倍标准差时有 29 个。首段进食时间中位数 24 秒。按每只响应区域的半峰宽中位数再汇总，得 8.5 秒。按原时间标注直接对齐，未声称精确复刻作者的取帧算法。区域不当作独立果蝇，也不把 21/43 映射为 17 个图谱细胞中固定响应的比例。
- 图 1a 以实际光信号对齐，前 10 秒基线、后 4 秒峰值，先在每只动物内平均。六只共 30 个光脉冲，各只的平均峰值为正。峰值有正偏，未带阴性基因型的示例本身不足以估计因果强度，通路方向依据正文及对照。
- 图 5b 使用实测光轨迹。五只都观察到约 30 秒光刺激，个别文件名中有 1s，没有用文件名替代轨迹。取释放前后处在同一段吞咽内的对称窗口，每侧最长 6 秒，实际为 1.75 到 6 秒。食管和入口分别归一。五只中入口的配对变化均为正，中位变化量为 1.106 个基线单位。有一只从 −0.278 变成 −0.162，仍低于基线。此结果支持方向，不能声称五只都已经验证了实际流量或完全关闭。
- 对应模拟时，必须保留个体和区室差异。上述实验不能标定嗉囊容积、吸收系数、肌肉力、神经电压或激素浓度。

```bash
python tools/enteric_examples.py "$cache" --fetch --check
```

## 2095a0d 分区与后续验证

原有 [Feeding](../endocrine/feeding.mjs) 将 CEM 活动转换为入口松弛程度，咽泵排出通量的总系数是 0.17 加 0.83 倍入口松弛。新[分区](../thirst_circuit/foregut.mjs)将这两个既有项解释成相同驱动压下的两个并联支路。前项通往中肠，后项通往嗉囊，比例随膜活动改变。比例与流阻并无直接实测。入口全闭时前项仍通行。没有根据糖浓度、摄入需求或口器动作给定分流比例。等效嗉囊与口腔合计的旧安全边界仍保留作比较。摄入不能越过它，需同时报告是否触顶。新增对照只选一路、阻断嗉囊排出或使用恒定收缩频次。

[Solari 等图 3](https://doi.org/10.1371/journal.pone.0174172)测量雄性果蝇在 0、63、125、188、250 nL 处收缩频次分别为每分钟 9.00、29.33、18.00、16.91、12.75 次。采用分段插值，两端截平。以论文用作后续比较的 125 nL 作为现有 139 秒时间尺度的参照。每次排出已有储量的一定比例是模型假设。温度用原生理时钟。每步先处理离开嗉囊的物质，再把只有中肠能接触的部分交给旧的体水、能量和蛋白模型，最后恢复可供总账核查的全部未吸收量。新取蔗糖量依真实浓度随液体混合、压缩、转运和吸收变化。无热量甜液计为零蔗糖，口感本身仍有输入。

[旧口径反例](../results/audit/phase15bi_initial_ledger.txt)发生在混合试验第 11 步，首次吞咽使未分区的嗉囊等于全部吞咽量。现在把[原来的 700 步等值检查](cibarium.test.mjs)保持在关闭分流的对照里，再对实际分流的另 700 步要求旧流量等于新嗉囊加直接通过量，其他总量保持逐步相等。此隔离测试没有推进身体时钟。[前肠单测](foregut.test.mjs)另检验 5 分钟阻断、复流、混合、残留、损坏库存、活体轨迹的检查点重载。99 项均通过，[连续与分进程恢复](../results/audit/phase15bi_resume.json)也通过。

- [等量食管刺激](../results/audit/phase15bi_isolate.json)的糖液速度按独立毛细管读数 9.94 nL/s 设定，20 nL 在 2.01 秒内直接经过食管。100、500、1000 mM 的实际蔗糖量分别为 2、10、20 nmol，前肠甜味模型三组的神经轨迹却逐步相同。IN1 切除使储存从 15.14 降至 7.76 nL。这个孤立试验没有口腔刺激。它无法区分浓度，保留该失败。
- [1 M 约束](../results/audit/phase15bi_duct1000.json)的前 15 秒累计进入嗉囊 57.56 nL，断 [IN1](../results/audit/phase15bi_weakIN1.json)为 18.67，断[前肠候选](../results/audit/phase15bi_weakSens.json)为 26.57，断 [CEM](../results/audit/phase15bi_noMotor.json)与同时断 [IN1、CEM](../results/audit/phase15bi_rescue.json)均为 63.59。与[复接](../results/audit/phase15bi_rejoin.json)全程一致。
- 在相同的 1 M 条件下，单给 CEM 加实验电流。[第 1–7 秒](../results/audit/phase15bi_opto.json)进入嗉囊的流量均值 0.029 nL/s，撤去电流后 6 秒为 3.005。按图 5b 五个不同观察窗口重读这一条轨迹都上升。只有一条模拟轨迹，不能算五个独立样本。[断开 CEM 后仍加刺激](../results/audit/phase15bi_optoNull.json)，记录与仅断开 CEM 全程相同。不可据此认定流量绝对值符合实测。
- 含自主泵送的 100 mM、1 M 试验中，前十秒 CEM 抑制超过各自半峰的时长、持续时间、峰值分别报告。1 M 抑制变长，[低糖组](../results/audit/phase15bi_duct100.json)峰值却更高。不同浓度下食管到达量、足部和唇部感觉以及黏度均有变化。追加按同一水黏度、同一黏度加无热量、全自由条件逐一实测。期间临时固定位置仅限明确的约束对照。

```bash
node audit/duct_assay.mjs "$tree2095a0d" "$out/equal.json" isolated 15
node audit/duct_assay.mjs "$tree2095a0d" "$out/duct.json" held 15 1000
node audit/duct_assay.mjs "$tree2095a0d" "$out/opto.json" optical 15 1000
node audit/duct_assay.mjs "$tree2095a0d" "$out/knockout.json" held 15 1000 IN1
node audit/duct_assay.mjs "$tree2095a0d" "$out/rescue.json" held 15 1000 IN1,CEM
```

## 咽部共用输入的预定检查

[Cui 等补表 4](https://www.nature.com/articles/s41586-026-11315-8#MOESM5)、[成年味觉图谱](https://doi.org/10.1016/j.cell.2026.08.016)与[咽部甜味实验](https://pmc.ncbi.nlm.nih.gov/articles/PMC4375776/)支持对同一雌蝇标本中 4 颗 PhG1a/b 和 6 颗 PhG3/4 候选做合并。对这十个感受器和 10 个已存在的 IN1、CEM 受体，提取一跳和两跳解剖投射。旧模型中 720575940658442625 同时作为一颗 PhG1a 和水味传入的中继。需要保留传入和直接投射各一次。新增中继及源细胞之间用完整输入占比，符号按已有递质规则。未提供受体证据的谷氨酸以不贡献快速电流为主条件，两种备选符号另测，单胺不假定快速传递。暂不改变原来口中甜味和前肠输入的时程，仅测接线的影响。

独立复算受体电流。检查只给糖、只给水、混合、清零、甜味或水味断路、共同的中继和感受器间传递、谷氨酸符号、直接与间接投射。对照 2095a0d、复接、检查点和实际泵送均须保留。若信号微小或方向不符，仍按原值记录。不能靠整体放大、改分流比或给特定液体设置强制时长来补差。

## 物理对照与 e43c4c8 的结果

[自由 100 mM](../results/audit/phase15bi_free100.json)与[自由 1 M](../results/audit/phase15bi_free1000.json)在 15 秒内分别吞入 65.93 和 74.47 nL，唇部接触 5.47 和 11.00 秒。保持躯干约束，把两液的黏度都设为水，CEM 以各自峰值一半为界的持续时间分别为 [5.23](../results/audit/phase15bi_sameMu100.json) 和 [10.50 秒](../results/audit/phase15bi_sameMu1000.json)。同时去掉热量，结果仍为 [5.23](../results/audit/phase15bi_sameMuNoCal100.json) 和 [10.50 秒](../results/audit/phase15bi_sameMuNoCal1000.json)。不同甜味受器时程、口器接触和有效泵送时间仍可能解释差异。尚不能归因为前肠细胞鉴别糖浓度。黏度对摄入量本身有大影响。1 M 在此对照进入嗉囊 117.17 nL，正常黏度仅 57.56 nL。

[咽部提取器](../tools/build_pharyngeal.py)在两个端点集合间按批次读取解剖接触。保持旧的 6 个水味候选和 4 个甜味感受器、4 个 IN1 和 6 个 CEM，合入 120 个中继，合计 140 个不重复根 ID。有 83 个水味中继、93 个甜味中继，两组共用 56 个。其余三颗 IN1 与三颗 PhG1 已经有接收位点。右 PhG1a 的三个水味传入接触回到它自身，旧两条路径现在共用一份状态。四颗甜味传入到 IN1 仍为 21 个接触。10 个感受器间有 149 个，感受器到中继 4167 个，中继到 IN1 和 CEM 3288 个。83、93 为去除所有端点后的数字。基于接触数的有符号计算不能单独确认这些通路在活体中的充分性。

[单元核验](pharyngeal.test.mjs)按原 ID 对应的投射重算，比较神经元接收的总量。先前已有四颗甜味感受器直接投射到 IN1 的部分只叠加末端释放差值。感受器之间只传一次，保留同时采样。复接后以新鲜初态重放。[全套 103 项](../results/audit/phase15bj_unit.txt)与[跨进程恢复](../results/audit/phase15bj_resume.json)通过。关掉这次合并沿用旧路的[高糖](../results/audit/phase15bj_priorHigh.json)和[纯水](../results/audit/phase15bj_priorWater.json)分别与 2095a0d 逐帧的运动和观察量摘要一致。

- [原有与新增咽部输入均保留](../results/audit/phase15bj_duct1000.json)时 1 M、15 秒、约束身体，吞入 75.4902 nL，其中 57.5149 nL 进入嗉囊。[原版](../results/audit/phase15bj_priorHigh.json)进入 57.5565 nL。断[直接甜味传入](../results/audit/phase15bj_phDirect.json)为 54.5779 nL，断[中继](../results/audit/phase15bj_phRelay.json)为 57.5806 nL，断[共用集合](../results/audit/phase15bj_phShared.json)为 57.5130 nL。全断[甜味端](../results/audit/phase15bj_phSugar.json)为 56.2246 nL。各项干预后动物会移动口器，不得按吞入差额相加推算投射强度。
- 断[IN1](../results/audit/phase15bj_IN1.json)为 18.3767 nL，同时断[CEM](../results/audit/phase15bj_rescue.json)检查恢复。强制刺激仅在[干预实验](../results/audit/phase15bj_opto.json)使用。激活 CEM 期间每秒 0.0290 nL，释放后每秒 3.0037 nL。[复接](../results/audit/phase15bj_rejoin.json)与未切断逐帧一致。不能用约束条件的药理试验代替自主生活。
- [分区核查](animal_inventory.mjs)只读存档。2095a0d 的[六分钟](../results/audit/survival-phase15/bi-360s/run_0.1h.json)内未触发暂用体积上限，累计取食 242.85 nL，嗉囊水 16.56 nL，中肠水 28.56 nL，体水超额 0，最大分区误差低于 4×10⁻¹²。这个时间点不能证明饱足或后续停止摄入。
- 仍有未通过的项目。等速食管刺激对糖浓度的区分没有恢复。曾有的 35 秒约束组饮水降低只能证明受器适应能够影响饮水。上述短程试验都没有达到多日生存及谱系标准。

```bash
python tools/build_pharyngeal.py --check
node --test --test-isolation=none audit/cibarium.test.mjs audit/foregut.test.mjs audit/pharyngeal.test.mjs
node audit/animal_inventory.mjs results/audit/survival-phase15/{bi-360s,bj-72s}
node audit/duct_assay.mjs "$treeE43c4c8" "$out/prior.json" held 15 1000 priorPharynx
node audit/duct_assay.mjs "$treeE43c4c8" "$out/merged.json" held 15 1000
node audit/duct_assay.mjs "$treeE43c4c8" "$out/overlap.json" held 15 1000 phShared
```
