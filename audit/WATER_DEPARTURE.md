# 为什么饮水很快停止

## 同一动物的末次触水

[逐帧记录](../results/audit/phase15bo_depFree.json)中，c938580 的前足第 10 ms 接触到水，130 ms 首次唇触并抽入液体，190 ms 首次吞下。水感受器的信号逐渐减弱，GNG588 已于 1.16 秒左右降至很低，GNG108 和 MN9 仍有活动。第 1450 ms 末次唇触，接着唇端最低点从 0.230 mm 抬至约 0.251 mm，高于液面 0.250 mm。1490 ms 末次吞下。前足在后来摆动中断续触水到 2780 ms，整段 5 秒吞入 10.939 nL。图中的时间和阈值只用于记录。未改动物的判定。

|从同一初态单独干预|摄入 nL|末次唇触 ms|
|---|---:|---:|
|[正常复跑](../results/audit/phase15bo_depSham.json)|10.939|1450|
|[500 ms 后固定躯干](../results/audit/phase15bo_depClamp.json)|10.939|1450|
|[前足持续给水味](../results/audit/phase15bo_depPad.json)|10.939|1450|
|[足、唇都持续给水味](../results/audit/phase15bo_depBath.json)|9.622|1340|
|[只保留实际前足水感](../results/audit/phase15bo_depLonePad.json)|8.037|1130|
|[只保留实际唇部水感](../results/audit/phase15bo_depLoneLip.json)|0|无|
|[解除 MN9 对关节的乘法](../results/audit/phase15bo_depJoint.json)|11.556|1500|
|[解除 MN9 对两唇的乘法](../results/audit/phase15bo_depLobe.json)|11.514|1450|
|[两处都解除](../results/audit/phase15bo_depBoth.json)|12.805|1490|

口器对照依据 [McKellar 等图 7–9](https://elifesciences.org/articles/54978)。MN9 和 MN4 分别有独立的机械作用，关节之间也存在机械联系。MN6 的唇伸展与唇张开可分离。该论文把外展支配称为 mn7，而 [Tastekin 等图 6](https://doi.org/10.1016/j.cell.2026.08.016)的 MaleCNS 标注使用 MN8。先保留标本的身份和输出，不能靠名称替换细胞。这些实验只解除两处重复相乘，仍保留杆件、姿态、阀门、泵及接触面积。单独改变身体位置或两处相乘都未解决短饮。

复算使用干净的 c938580 工作树作为 D，外部试验脚本使用当前版本，末尾参数依次可用空字符串、tether、padElectrode、padElectrode,lipElectrode、noTouch、quiet、hinge、lobes、hinge,lobes。

```sh
node audit/water_departure.mjs "$D" /tmp/water-free.json pool 500
node audit/water_departure.mjs "$D" /tmp/water-tether.json pool 500 tether
```

## 预先约定的局部权重比较

不改变接触、时间常数、味觉剂量、饥渴度和判据。[Shiu 等补表 5、6、9](https://pmc.ncbi.nlm.nih.gov/articles/PMC11446845/#MOESM2)给出细胞响应、另一标本的计算预测和水味诱发伸吻的实测结果。用[原始表的既有提取](../results/unified/dew/README.md)区分三者。干预首先观察信号是否抵达受体、沉默后方向、撤去刺激后回落。不能拿摄入量反推权重。不能把异标本钙信号或人工高频刺激直接当自然放电率。

检验旧核心、后补的投射与真实全部输入之间的比例。先限制在 MaleCNS 注释为 Shiu 2022 的口器中继、图 6 投射及其已有局部伙伴。按所有可验证的有向接触重新清点，不从行为结果选边，补全缺失的 Fudog 等时必须避免重复状态。保留相互抑制，谷氨酸符号和神经肽共释放限制须披露。至少比较按局部输入、按该细胞全部解剖输入、按同一细胞骨架表面积估算的响应。面积法沿用 [Liu 等](https://doi.org/10.1016/j.cub.2021.11.056)及[原有斜率](../results/unified/calibre/README.md)。跨类及超出实测面积的结果只作敏感性检查。任何无输入时出现自激、缺失主要味觉反应或持续高活动都保留为失败。不得按水池成功率选择某个倍率。候选需回接同一只动物，复测水滴、糖滴和正常生活。
