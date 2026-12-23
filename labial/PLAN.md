# 唇瓣被动形变、表面刺激和动作反馈

## 从实验分辨两种来源

文献 [1] 的外侧刚毛和内侧味栓、文献 [2] 的 sd-L 是不同对象。前者用于[位移刺激](../bristle/PLAN.md)。后者位于唇瓣与中段连接处，在口器运动时可能被拉伸。不能用同一个表面沾液值代表它们。

[Yu 等图 2–5](https://doi.org/10.1371/journal.pgen.1010562)在 sd-L 标记中观察到 iav 与 vGluT 的交集，位置在口器连接处，分支在食道下区前部偏背侧。单独刺激这个标记可以提高糖味感器末梢的钙信号。研究还提供和 GMR45G01、GMR81B12、GMR18B07 标记区域接触的证据。作者也保留经中继传递的解释。[Zhang 等](https://doi.org/10.1016/j.cub.2020.05.076)讨论产卵选择和两类唇瓣感觉。不能把卵位选择等同于吞咽或配偶反应。

## 候选池和判据

先列 MaleCNS 中从 MxLbN 入脑的已追踪感觉细胞，原注释中没有明确标为 sd-L 的条目。该神经也有嗅觉、眼周刚毛及其他感觉轴突，仅有同一个入脑口不能证明起源。保存所有个体，包括无类型注释、向腹神经索投射和其他递质的个体。使用递质预测筛查与 vGluT 标记可能相符的细胞，不能用预测代替分子证据。

1. 对每一个候选统计到 LB3b、LB3c 甜味候选和 MN4a、MN4b、MN6、MN9 的直接触点。按 [McKellar 等](https://doi.org/10.7554/eLife.54978)和当前模型另列 MN7、MN8。GMR18B07 的表达不限于 MN9。甜味细胞到感器的反向投射分开记录。
2. 检查经一个非感器、非运动细胞的可达性。感器不是中继，计入一个中继必须在同一颗细胞的两侧验证触点。传播方向、直接接触和分子身份不能互替。
3. 记录方向和同名细胞间的差异，不因某根能使 MN9 发放就赋给它 sd-L 身份。只有生理、解剖和身份依据一致时才考虑贴在动态关节上。人工光激活、药物激活和自然运动不合并计数。
4. 后续评估按食物材料改变时的口器形变、甜味末端反应、动作、实吞分开。交配状态的作用还需要从相同身体和生理初态作对照，不按性别直接增减取食倾向。

[1] [Mechanosensory circuits coordinate two opposing motor actions in Drosophila feeding](https://consensus.app/papers/details/w:30e7ee16-0f81-4c63-ae3a-c2a3afa7f934/?utm_source=unknown)

[2] [A dedicate sensorimotor circuit enables fine texture discrimination by active touch](https://consensus.app/papers/details/w:60d60212-49ac-4ea0-9edf-a08d7f898d00/?utm_source=unknown)

[View these results in Consensus](https://consensus.app/quick/?q=Drosophila+proboscis+motor+neuron+labellar+spreading+MN7+GMR18B07+patch+clamp+whole+cell+membrane+resistance+capacitance+action+potential+threshold+muscle+feeding+sugar+bitter+GABA+presynaptic&utm_source=unknown)

## 在另一个体检验解剖预测

雄性普查结束后提出一个新的、单独登记的预测。GNG654 的两颗细胞合计直达 MN4a、MN4b、MN6、MN9、MN8，未见直达 MN7。冻结这些靶点后，先由雄性注释取各型的 `flywireType`，再在雌性 FlyWire v783 检查 CB4211 是否也分别直达上述类别。所有 MxLbN 感器都纳入，不按接触数筛细胞。列出全部触点和至少五个触点的细胞对。两张表中的 LB3 亚型不能逐一匹配，雌性只计整类，不能当作甜味证据。比较同一型出现率，不对两个动物的接触数求平均。

## 单独刺激两颗 GNG654

即使另一张图匹配，也先把这两颗的刺激称为人工脉冲。比较空白、每侧各一次、双侧同时、及 200 ms 内均匀分布 2、4、8、16、32 次的传入。不给中继和运动端注入电流。在同一版中比较两颗到运动端的投射移除、仅保留该直接运动投射、移除两颗输出、复接。实际输出按感器确实发出的脉冲、运动神经放电、唇瓣关节状态和有无取液分开核对。不能将这些脉冲数赋给活体，也不把它解释成自然的探食动作。

各次从 100 ms 开始，按 200 ms 除以次数得到刺激间隔，取整到毫秒。0.1 ms 的积分时钟和 1.8 ms 的传递延迟照旧。每个传入脉冲用项目已有的 1 ms 感器电流，记录实际发放，不假定所有请求都会生效。对照只改两颗候选的输出，按整张图的运动标志区分直达和其余投射。隔离图的脉冲检查覆盖全部强度。带身体复验选原有的 0.5 µL 糖滴、0.6 µL 水滴和 0.5 µL 水滴，同样从 100 ms 开始，统一检查 0、双侧各 1、8、32 次。各组保留原始感觉和姿态反馈，不定位或移动果蝇。每次观测 800 ms 以便和已有未干预记录逐帧比对。

## 结果

见[结果汇总](../results/unified/labial/README.md)。两只动物中这对细胞都直达 MN4a、MN4b、MN6、MN9、MN8，都不直连 MN7 和任一 LB3 分型。隔离图和三个液滴开场中，200 ms 内双侧各 32 次的人工脉冲使 MN9 最高去极化 4.37 mV，未到 7 mV 阈值，没有运动端放电、口器动作或摄入。身份仍未确认，保留为候选。
