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

## 离体比较 ffb9697

[骨架读数](../results/audit/per_surface.json)从同一标本的 123 颗细胞逐段复算，来自 SWC 的面积为 1364.5 至 18536.3 平方微米。34 颗在原生理数据范围内，89 颗为外推。41 个神经元有 Shiu 2022 的对应注释。排除已在翅回路里的 Dandelion。以[接触清单](../results/audit/per_panel.json)从 420 颗已有及候选细胞清点到这 123 颗细胞的 9173 对投射，共 114176 个接触。去除自突触。离体时只驱动 LB3a 或 LB3b/c，除 123 颗外的中继和机体不参与。不重复连接原本就在动物里的细胞。

[完整比较](../results/audit/phase15bp_isolated.json)使用相同的 200 毫秒分箱。最后一秒撤刺激。速率模型沿用先前的阈值和增益，分别按本次离体网络、所有局部口器、全部解剖输入、面积推算和仅在原面积范围内用面积估算五种负荷计算。脉冲模型另保留统一突触电流、仅胆碱能按面积调整两个对照。所有脉冲使用 12 组共同初相，0.1 ms 步长，1.8 ms 延迟，5 ms 电流、20 ms 膜时常和 2.2 ms 不应期。面积关系为估计单元电位乘积，按电流脉冲经膜滤波后的峰值换算。接触数换算的参照密度为受测细胞总输入除以总面积，每平方微米约 0.580 个（每个输入对应约 1.724 平方微米）。

所有空白均静默。Lau 的实际触水波形与按高渗浴钙信号之比放大的假设波形分开。面积估计的脉冲模型两组均未引发 MN9 放电。相同模型施加 100 Hz 甜味传入时 MN9 平均 142.67 Hz，撤去后第 0.8 至 1 秒仍有 127.5 Hz。只对落在原范围的面积作修正时，高渗组 5.06 Hz，糖刺激撤去后仍有 270.42 Hz。只算局部输入作为负荷会把许多循环放大，按全部输入计数时又会丢失部分必要反应。不能把其中任意一套当成已验证的整只动物。未将这一试验替换入观察室。

```sh
python tools/measure_per_relays.py --check
python tools/per_input_panel.py --check
node --test audit/per_preparation.test.mjs
node audit/per_compare.mjs /tmp/per-12.json 12
```

## 同标本的四个共有运动神经元

旧口器回路的 16134、16892、17495、32092 同时存在于中心 MN7 和刚毛驱动的 spread 数组。后者是直接投射的和，不能同时作为单独的运动命令发给泵。后续让全部 211 个 BM_Taste 到 MN7 的接触仅在对应的运动细胞膜汇合一次。按原侧别保持输入差异，不复制另一侧。核验机械感觉、位置和张口。保持 MN8 的 5 个直接接触和已登记图 6 的输入。CNS 对 MN7 与 MN8 的肌肉分派仍不确定，须分别断开。

保留原来直接感觉增益的对照。MN9 仍控制近端姿态，MN4a/b 独立控制中间关节，MN6 按已有[实验视频与唇角标定](../results/unified/bristle/README.md)伸出唇瓣，MN7 参与外展。过往的 [Zhou 等](https://pmc.ncbi.nlm.nih.gov/articles/PMC6531006/)刚毛刺激和 [McKellar 等](https://elifesciences.org/articles/54978)图 9 支持区分伸出与外展。不能给任意动作赋目标。独立比较离体效应、真实双侧活动、解剖断路、干燥运动、撤刺激、水池、糖滴和自然生活。

## 9053a34 的同体口器与测量时间

[上一个模型](../results/audit/phase15bp_depprior.json)恢复到 c938580 的逐帧传入、神经、运动和末帧读数。[新一轮](../results/audit/phase15bp_depFree.json)与[全复接](../results/audit/phase15bp_deprejoin.json)也分别一致。四颗 MN7 的刚毛电流加入该细胞本身，四个 spread 位置只读取同一活动。MN8 保留对共同密封的贡献。两侧不强求对称。外周的口器毛输入仍按触碰信号近似，未宣称测得各毛实际的位移。唇伸出与外展在模型中独立。先前取得的约 24.17° 为视频与几何联合估计的行程，不是活动量到角度的直接实测曲线。

[切断 MN9](../results/audit/phase15bp_depMN9.json)或[共同切断 MN4a、MN4b](../results/audit/phase15bp_depMN4.json)均无唇触。[切断 MN7](../results/audit/phase15bp_depMN7.json)仍有唇触而摄入为零，按名称与按 bodyId 切断结果一致。[切 MN6](../results/audit/phase15bp_depMN6.json)有 7.184 nL，[切 MN8](../results/audit/phase15bp_depMN8.json)有 12.068 nL。完整组 12.447 nL，[只断刚毛到 MN7](../results/audit/phase15bp_depselective.json)为 1.838 nL，[再包括其他刚毛输出](../results/audit/phase15bp_depbristle.json)为 0.397 nL。各臂 5 秒。小滴 10 秒 12.5608 nL。[打包页 10 秒水池](../results/audit/phase15bp_worker.json)也只有 12.4468 nL。

[最初的对位测试](../results/audit/phase15bp_before_timing.txt)将泵送前的几何与泵送后画面作了直接比较，首次差约 1.39 微米。随后独立重建阀门采样时、液压积分结束和下一步起始三个时刻，核对位姿、吞咽及口内充液量，精度仍是 1e-11 mm。[四个新测试和其余单元试验](../results/audit/phase15bp_unit.txt)共 125 项通过。[完整断路](../results/audit/phase15bp_lesion.json)清除额外的神经和触觉投射，同时检验 MN6、MN7 无剩余活动。

[正常生活 180 秒](../results/audit/survival-phase15/bp-180s/run.json)从糖盘取走 798.865 nL，其中留在口中约 0.985 nL，吞入约 797.880 nL。水分中出现约 4.34 nL 超量。模型仍被动受容量限制。没有纯水、没有飞行。更完整的口器运动不能替代饱足反馈。
