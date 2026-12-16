# 果蝇神经调节实验室

在浏览器打开 docs/hormones.html。这个文件离线可用，需要 WebGL2。以下改动针对实时观察室，不改变旧版 MuJoCo 专项试验的外加刺激方式。

## 最值得复查的实验

先选中一只雄蝇，重置果园，观察 DM1、TyrR、MN9、停步和 P1 的先后变化。用激素干预面板固定胰岛素或 AKH 后再重置。选择雌蝇可观察 SAG、vpoDN、oviIN、oviDN。关闭 SPR 或听觉，分别观察交配前和交配后的变化。固定激素和阻断通路针对全场，会保留到下一次重置。恢复自然分泌只清除激素固定。导出包含干预和最近活动记录的文件。数值均为模拟量，不是实测激素浓度。

## 控制边界

1. life.mjs 的 sense 负责触角采样、明暗、机械接触、声强代理及外周感受。secrete 根据能量、营养、交配和卵负荷更新体内变量。控制器收不到食物列表、世界坐标或行为名。
2. brain.mjs 的 Brain.update 将激素作用于受体增益和神经群活动，计算各通路竞争。output 只读神经活动及实验阻断开关，产生运动与器官驱动。神经活动用连续的低通、整流、饱和或有符号传递表达。保留了人工增益、阈值、噪声和近似的神经群连接。把关系写成连续方程不能证明该关系由解剖数据唯一决定。
3. move 与 interact 只按肌肉指令、物理接触及物质条件改变身体。配对涉及距离和双方执行器收缩，解除取决于雄性释放信号。口器有泵送且接触食物才转移营养。产卵要有卵和合适的接触。observe 事后归类行为，不参与决策。标签有阈值，事件计数不能替代真实摄入量或轨迹。
4. 碰撞、能量守恒近似、能量耗尽、卵幼虫蛹的压缩发育时间、容量上限仍由仿真管理。幼虫取食增加一个简化的感受器与咽泵，未模拟幼虫全脑或运动。此实验台使用 FlyBody 网格与 MuJoCo 姿态样本。运动计算共用观察室的接触、重力和翼面力模型。未证明野外生存、完整激素动力学或跨物种泛化。

## 证据与假设逐项核对

| 回路 | 论文或数据支持 | 模型额外假设 |
|---|---|---|
| 饥饿调节第一嗅觉突触 | [Root 等，2011](https://pubmed.ncbi.nlm.nih.gov/21458672/) 显示胰岛素和 sNPFR1 对 Or42b 的调节。[双侧气味定位](https://www.nature.com/articles/nature11747) 支持左右输入不对称 | 用 1−胰岛素驱动慢变量，乘到 DM1 输入。分泌曲线、增益和时间尺度为近似 |
| 嗅觉影响转向 | [DNa02 功能实验](https://elifesciences.org/articles/102230) 支持气味影响下行转向信号。MaleCNS 中 DM1_lPN 经 LHAD1b2_b 与 CB0356、或 LHPD4c1 与 AVLP316 可达 DNa02 | 选择双侧均有的两条兴奋性候选通路，其他可能路径未全部模拟。它们的功能和相对贡献尚未得到逐段活体验证。默认减去等强输入的共模响应并校正增益。关闭校正会明显偏左 |
| 饥饿、停步、摄食 | [AKH 与胰岛素](https://pubmed.ncbi.nlm.nih.gov/27612383/)、[味觉与进食](https://doi.org/10.7554/eLife.79887)、[停步与制动](https://www.nature.com/articles/s41586-024-07854-7) | 用 AKHR 神经群、TyrR、MN9 与停步通路竞争。LB3 经选定 GNG 细胞到 GNG458 再到 DNg100 为图上候选，未证明是唯一生物通路 |
| 进食与求偶 | [酪胺调节 TyrR 和 P1](https://pubmed.ncbi.nlm.nih.gov/34358444/)、[营养诱发 Dh31 信号](https://doi.org/10.1038/s41586-022-04408-7)、[多巴胺和交配动力](https://pubmed.ncbi.nlm.nih.gov/27292538/) | 相对蛋白摄入更新 Dh31，神经群 AstC 和 Crz 分别抑制摄食和促进求偶。P1、pCd 及多巴胺为功能群近似。VA1v 为同伴气味代理，未复现真实信息素组合 |
| 视觉、步态、起飞与降落 | [追踪](https://doi.org/10.1016/j.neuron.2026.01.001)、[腿部节律](https://www.nature.com/articles/s41586-026-11195-y)、[DNg02](https://pubmed.ncbi.nlm.nih.gov/35090590/)、[足部反馈](https://pubmed.ncbi.nlm.nih.gov/42779841/) | 沿用 LC10a 等局部图。增加 DNg02、DNa08 至 DLM/DVM 翼动力肌神经元的投射。飞行招募、避边、落足反馈、步态幅度和转向肌到翼拍的映射仍有工程假说 |
| 停歇、清洁和逃逸 | [清洁抑制回路](https://elifesciences.org/articles/106446)、[巨纤维系统](https://www.eneuro.org/content/6/2/ENEURO.0423-18.2019) | 触角机械输入至 DNg07 与疲劳群竞争。积尘、内源噪声及逃逸持续性的方程由作者设定，未验证睡眠机制 |
| 求偶与配对 | [求偶鸣唱](https://doi.org/10.1016/j.cub.2024.01.015)、[雌性接受回路](https://doi.org/10.1038/s41586-020-2972-7)、[交配持续与终止](https://pubmed.ncbi.nlm.nih.gov/24209625/) | 由 pIP10 输出产生振翅和声强代理。雌性 vpoEN 与 pC1 投射至 vpoDN。雄性抓握、配对反馈和多巴胺/GABA 释放群是连续近似，未模拟声谱、精细生殖器运动或真实交配时长 |
| 产卵和幼虫 | [性肽、SAG、pC1 与产卵](https://www.nature.com/articles/s41586-020-2055-9)、[SMP550 与 oviEN](https://www.eneuro.org/content/12/9/ENEURO.0123-25.2025)、[幼虫取食运动](https://pubmed.ncbi.nlm.nih.gov/26252658/) | 性肽受体占有率、底物到 oviEN 的输入、卵负荷、幼虫咽泵均为代理。SAG、pC1、oviIN、oviEN、oviDN 使用雌蝇接触数和符号 |

使用 Consensus 检索了饥饿和求偶竞争、双侧嗅觉、运动停止和产卵等研究。以上区分已发表机制、图上候选和人工补充。文献不支持把本模型全部参数称为实测。

## 数据与干预

模型取每个个体的内分泌变量作为神经输入。实验台允许固定这些输入，身体继续消耗和摄入。酪胺在实验台使用 0–1 的调制量，观察室显示 0.7–1 的饱食参考比。详细换算、[原始表提取](extract_feeding.py)、未证实的桥接路径和文献见 [essay.md](../essay.md)。

口器伸展信号和实际摄入量分别记录。选择“等甜无糖”后再投放食物，可以检验糖的可代谢量对 IPC 的影响。这个选项保留单独设置的蛋白参数，做无营养对照时也要把蛋白量设为零。多巴胺和性肽等干预仍属于相对信号，不能从秒数直接推出体内时间。

## 验证

- [59 个场景](../results/neural/baseline.csv)包括觅食、追踪、扩张、同伴相遇和饥饿。12 次觅食中，完整组 12 次摄入，关闭嗅觉 5 次，阻断 MN9 后 0 次。
- [30 项固定输入](../results/neural/clamp.csv)检查内分泌与神经信号。strideBias 记录左右步幅调节的差，零气味差在共模校正开启时应接近零。
- [16 项闭环干预](../results/neural/lesions.csv)覆盖神经输出静默、交配、性肽作用和幼虫能量条件。另有 [16 个随机果园](../results/neural/heldout.csv)，每场 45 秒，报告包含未完成繁殖的结果。
- [因果检查](causal.mjs)把行为名替换为其他值，逐帧比较 15 秒内的运动、能量、配对与发育。另在两个能量状态下施加相同运动神经输出，比较身体响应。该试验用于发现绕过神经输入的控制逻辑。
- [泵送与分泌测试](../results/motor/assays.json)包括固定口器伸展、抑制吞咽或嗉囊相关通路、非营养甜味和配对期间转移的独立对照。

## 复现

从仓库根目录执行 `bash endocrine/reproduce.sh` 重新生成基础、钳制、断路和随机果园四组报告。用 `node endocrine/fasting.mjs` 运行撤食及三组再投食对照。网页构建、原始输入和更多步骤见[仓库首页](../README.md)。

- [MaleCNS v1.0](https://male-cns.janelia.org/)，Janelia FlyEM、Google Research 及合作者，CC BY 4.0。
- [FlyWire v783 注释](https://github.com/flyconnectome/flywire_annotations/tree/a83b2776d60d5764cef36b927f5f9679c16c47a2)，Schlegel 等，[论文](https://doi.org/10.1038/s41586-024-07686-5)。[Shiu 团队 v783 模型表](https://github.com/philshiu/Drosophila_brain_model) 提供有符号的连接计数。按原始 64 位 root_id 匹配，以字符串保存，实际版本和哈希在 extra.json 中。仅在完整工作区重建图时运行 endocrine/connect.py，需两套原始表和 pandas、pyarrow、scipy。独立包提供提取后的局部图。
- FlyBody / Lulzx fly-brain 姿态资产与 Three.js，随包和页面保留许可。前期实验目录下的文档描述旧实验，本说明针对新观察室。
