# 神经递质标签与身体编号复核

[MaleCNS v1.0 原始表](https://male-cns.janelia.org/download/) · [来源与摘要值](../../doomfly/data-provenance/malecns_v1/source.lock.json) · [逐数据集结果](nt-source.json) · [检验代码](../../tools/verify_nt_source.py)

对当前连接图中 165,122 个细胞，先核对神经元二进制表中的编号顺序，再把单独的递质表按 bodyId 匹配。能在递质表中找到的有 164,620 个。用 consensus_nt 与现有索引逐个比较，发现 0 项不一致。没有标准标签的 3,602 个不能当成已知兴奋性细胞，保留模型原有的连续估计。

| 共识标签 | 细胞数 | 现有基础模型的符号 |
|---|---:|---|
| unknown | 3,602 | 未定 |
| acetylcholine | 103,718 | 正 |
| gaba | 22,055 | 负 |
| glutamate | 29,296 | 负 |
| dopamine | 392 | 正 |
| serotonin | 48 | 正 |
| octopamine | 101 | 正 |
| histamine | 5,910 | 负 |

同时给出模型自动预测字段和共识标签的 149,177 个细胞中，二者递质名称有 4,820 个不同。按同一基础符号表映射，有 241 个会改变符号。不能把两个字段或无标签的情况混用。

以该规则核对有标准共识标签的细胞，模型基础符号与规则不一致的有 0 个。这里只检验字段、顺序与符号转换能否复现。这些符号是建模约定。不同受体、膜状态和调制作用都可令实际效应不同，尤其是谷氨酸与生物胺。具有单独实验证据的回路可以在下游采用另一种符号假设，详见[论文和实现对照](../../essay.md)。

## 新增子图

| 数据 | 细胞 | 未知标签 | 标签差异 |
|---|---:|---:|---:|
| [motion/retreat.json](../../motion/retreat.json) | 904 | 158 | 0 |
| [ocelli/projection.json](../../ocelli/projection.json) | 1,459 | 15 | 0 |
| [night/power.json](../../night/power.json) | 1,601 | 15 | 0 |

子图的每个细胞均按原图索引重查 bodyId 和基础符号，各子图允许重叠。再单列与后退、抬头、伸足和高度控制有关的示例群体。

| 类型 | 数量 | 标注 | 系数 |
|---|---:|---|---:|
| DNa10 | 2 | acetylcholine | +1.000 |
| DNge107 | 2 | gaba | -1.000 |
| DNp07 | 2 | acetylcholine | +1.000 |
| DNp10 | 2 | acetylcholine | +1.000 |
| DNp28 | 2 | acetylcholine | +1.000 |
| IN12B003 | 6 | gaba | -1.000 |
| LBL40 | 2 | acetylcholine | +1.000 |
| MDN | 4 | acetylcholine | +1.000 |
| OCG01a | 2 | glutamate | -1.000 |
| OCG01b | 2 | acetylcholine | +1.000 |
| OCG01c | 2 | glutamate | -1.000 |
| OCG01d | 2 | acetylcholine | +1.000 |
| OCG01e | 2 | acetylcholine | +1.000 |
| OCG01f | 2 | glutamate | -1.000 |

复现完整核查用 `python3 tools/verify_nt_source.py --check`，需先准备[本地原始数据](../../README.md)。仅重查文档和公开子图用 `python3 tools/nt_report.py --check`。
